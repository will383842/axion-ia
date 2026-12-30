/**
 * @vitest-environment node
 */
// T-PHO-03 : photo nette + vision `{"codes":[]}` → publiée, pointeur basculé, validée sans administrateur.
// Aussi S-08 (journaux sans donnée personnelle), S-11 (invariant), S-12 (aucun effacement), A0-01 (a) (b) (c) (f).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 120_000 });
vi.mock("server-only", () => ({}));
const controle = vi.hoisted(() => ({ recu: vi.fn(async () => undefined) }));
vi.mock("@/server/careers/cv-storage", () => ({ controlerFichierRecu: controle.recu }));
const m = vi.hoisted(() => ({
  faux: null as unknown as ReturnType<typeof import("./faux").creerFaux>,
  revalider: vi.fn(),
  purge: vi.fn(async (_chemins: string[], ..._reste: unknown[]) => ({})),
  alerte: vi.fn(async () => "envoye"),
  modele: vi.fn(),
  plafonds: vi.fn(async (): Promise<{ ok: boolean; motif?: string }> => ({ ok: true })),
  unlink: vi.fn(),
  rm: vi.fn(),
}));
vi.mock("@/lib/prisma", async () => {
  const { creerFaux } = await import("./faux");
  m.faux = creerFaux();
  return { prisma: m.faux.prisma };
});
vi.mock("next/cache", () => ({ revalidatePath: m.revalider }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({ revalidateAndPurge: m.purge }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({
  alerterPhotoApporteur: m.alerte,
}));
vi.mock("@/server/content-gen/pages-collaborateurs/appel-modele", async (orig) => ({
  ...(await orig<typeof import("@/server/content-gen/pages-collaborateurs/appel-modele")>()),
  appelerModele: m.modele,
}));
vi.mock("@/server/equipe/textes/plafonds", () => ({ verifierPlafonds: m.plafonds }));
vi.mock("@/server/clients/claude-search", () => ({ computeClaudeCost: () => 0.01 }));
vi.mock("node:fs/promises", async (orig) => {
  const reel = await orig<typeof import("node:fs/promises")>();
  const s = { ...reel, unlink: m.unlink, rm: m.rm };
  return { ...s, default: s };
});

import { viderCacheInterrupteursEquipe } from "../../interrupteurs";
import { changerPhotoApporteur } from "../circuit";
import {
  DOSSIER,
  ID_FICHE,
  allumer,
  dossiersTemporaires,
  fiche,
  imageNette,
  vider,
  IMG_OK,
} from "./faux";
import { fichiersPublicsPresents, jetonCourant, nom640, verifierInvariant } from "./harnais";

let d: ReturnType<typeof dossiersTemporaires>;
beforeEach(() => {
  vi.clearAllMocks();
  vider(m.faux.etat);
  viderCacheInterrupteursEquipe();
  d = dossiersTemporaires();
  m.faux.etat.members.push(fiche());
  allumer(m.faux.etat, true, true);
  m.modele.mockResolvedValue({ texte: IMG_OK, jetonsEntree: 1500, jetonsSortie: 10 });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});

async function deposer() {
  return changerPhotoApporteur({ dossier: DOSSIER, octets: await imageNette(), origine: "espace" });
}

describe("T-PHO-03 : photo nette, vision ok", () => {
  it("publie : pointeur basculé, validée sans administrateur, réponse « mise à jour partout »", async () => {
    const r = await deposer();
    expect(r.etat).toBe("mise_a_jour_partout");
    const mb = m.faux.etat.members[0]!;
    const jeton = jetonCourant(m.faux.etat)!;
    expect(jeton).toMatch(/^[a-f0-9]{32}$/);
    expect(mb["photoKind"]).toBe("reelle");
    expect(mb["photoUrl256"]).toBe(`/api/equipe/photo/${jeton}/256`);
    expect(mb["photoUrl1024"]).toBe(`/api/equipe/photo/${jeton}/1024`);
    expect(mb["photoEtat"]).toBe("validee");
    expect(mb["photoValideeAt"]).toBeInstanceOf(Date);
    expect(mb["photoValideeParAdminId"]).toBeNull();
    expect(mb["photoRefusMotif"]).toBeNull();
    expect(mb["photoConsentAt"]).toBeInstanceOf(Date);
    expect(mb["consentSource"]).toBe("espace_apporteur");
    expect(mb["photoAlt"]).toBe("Photo de Éloïse");
    const ligne = m.faux.etat.photos[0]!;
    expect(ligne).toMatchObject({ etat: "publiee", origine: "espace", examenVerdict: "ok", jeton });
    expect(mb["photoStoragePath"]).toBe(ligne["originalPath"]);
    verifierInvariant(m.faux.etat);
  });

  it("variantes publiques complètes, original privé gardé, sans métadonnées", async () => {
    await deposer();
    const jeton = jetonCourant(m.faux.etat)!;
    expect(fichiersPublicsPresents(d.pub, jeton)).toHaveLength(14);
    const chemin = m.faux.etat.photos[0]!["originalPath"] as string;
    expect(chemin.startsWith(d.prive)).toBe(true);
    expect((await sharp(readFileSync(chemin)).metadata()).exif).toBeUndefined();
  });

  it("une photo à l'adresse lisible : le p640 existe", async () => {
    await deposer();
    expect(existsSync(join(d.pub, nom640(jetonCourant(m.faux.etat)!)))).toBe(true);
  });

  it("journal : candidate déposée puis publiée, identifiants seulement (S-08)", async () => {
    await deposer();
    const actions = m.faux.etat.events.map((e) => e["action"]);
    expect(actions).toEqual(["photo_candidate_deposee", "photo_publiee_auto"]);
    const brut = JSON.stringify(m.faux.etat.events);
    for (const interdit of ["Éloïse", "Lefèvre", "@", d.racine, "original.jpg", IMG_OK]) {
      expect(brut).not.toContain(interdit);
    }
    for (const e of m.faux.etat.events) expect(e["actor"]).toBe("personne");
  });

  it("alerte Telegram : une seule, « publiee »", async () => {
    await deposer();
    expect(m.alerte).toHaveBeenCalledTimes(1);
    expect(m.alerte).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: DOSSIER.id, prenom: "Éloïse", evenement: "publiee" }),
    );
  });

  it("purge : les pages publiques sont revalidées", async () => {
    await deposer();
    expect(m.purge).toHaveBeenCalledTimes(1);
    const chemins = m.purge.mock.calls[0]![0] as string[];
    expect(chemins).toContain("/fr/equipe/eloise");
    expect(chemins).toContain("/fr/equipe");
  });

  it("un deuxième dépôt met la première en précédente et met ses fichiers à l'écart, sans rien effacer", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    const premiereOriginale = m.faux.etat.photos[0]!["originalPath"] as string;
    await deposer();
    const second = jetonCourant(m.faux.etat)!;
    expect(second).not.toBe(premier);
    const [a, b] = m.faux.etat.photos;
    expect(a).toMatchObject({ etat: "precedente", jeton: premier });
    expect(a!["remplaceeAt"]).toBeInstanceOf(Date);
    expect(b).toMatchObject({ etat: "publiee", jeton: second });
    expect(fichiersPublicsPresents(d.pub, premier)).toHaveLength(0);
    expect(existsSync(join(d.pub, ".ecartees", premier, nom640(premier)))).toBe(true);
    expect(existsSync(premiereOriginale)).toBe(true);
    verifierInvariant(m.faux.etat);
    expect(m.unlink).not.toHaveBeenCalled();
    expect(m.rm).not.toHaveBeenCalled();
    // Les anciennes adresses sont purgées chez Cloudflare.
    const purgees = m.purge.mock.calls[1]![0] as string[];
    expect(purgees).toContain(`/api/equipe/photo/${premier}/256`);
  });

  it("verrou de fiche pris dans la transaction (FOR UPDATE)", async () => {
    await deposer();
    expect(m.faux.etat.verrous).toBeGreaterThanOrEqual(1);
  });
});

describe("A0-01 : ce que le circuit ne fait pas", () => {
  it("interrupteur éteint : rien d'écrit, aucun appel, aucune lecture de fiche modifiée (a)", async () => {
    allumer(m.faux.etat, false, false);
    viderCacheInterrupteursEquipe();
    const avant = JSON.stringify(m.faux.etat.members);
    const r = await deposer();
    expect(r.etat).toBe("verification_indisponible");
    expect(JSON.stringify(m.faux.etat.members)).toBe(avant);
    expect(m.faux.etat.photos).toHaveLength(0);
    expect(m.faux.etat.events).toHaveLength(0);
    expect(m.modele).not.toHaveBeenCalled();
    expect(m.alerte).not.toHaveBeenCalled();
  });

  it("sans interrupteur écrit en base : éteint par défaut (a)", async () => {
    vider(m.faux.etat);
    m.faux.etat.members.push(fiche());
    viderCacheInterrupteursEquipe();
    expect((await deposer()).etat).toBe("verification_indisponible");
  });

  it("fiche absente : renvoi vers « Ma page », aucune fiche créée", async () => {
    m.faux.etat.members.length = 0;
    const r = await deposer();
    expect(r.message).toBe("Votre photo s'ajoute depuis Ma page.");
    expect(m.faux.etat.members).toHaveLength(0);
    expect(m.faux.etat.photos).toHaveLength(0);
  });

  it.each([
    ["effacement demandé", { erasureRequestedAt: new Date() }],
    ["photo effacée", { photoEffaceeAt: new Date() }],
    ["fiche retirée", { status: "retire" }],
  ])("%s : refus neutre, rien d'écrit", async (_n, over) => {
    m.faux.etat.members[0] = fiche(over);
    const r = await deposer();
    expect(r.etat).toBe("verification_indisponible");
    expect(m.faux.etat.photos).toHaveLength(0);
    expect(m.modele).not.toHaveBeenCalled();
  });

  it("la photo ne touche jamais la fiche hors pointeur (id, slug, statut inchangés) (f)", async () => {
    await deposer();
    expect(m.faux.etat.members[0]).toMatchObject({
      id: ID_FICHE,
      slug: "eloise",
      status: "publie",
    });
  });

  it("ligne en examen depuis plus de 10 minutes : passée en non publiée / abandon", async () => {
    const vieille = new Date(Date.now() - 11 * 60_000);
    m.faux.etat.photos.push({
      id: "x",
      memberId: ID_FICHE,
      apporteurId: DOSSIER.id,
      etat: "en_examen",
      creeAt: vieille,
      examenCodes: [],
      origine: "espace",
    });
    await deposer();
    expect(m.faux.etat.photos.find((p) => p["id"] === "x")).toMatchObject({
      etat: "non_publiee",
      raisonNonPublication: "abandon",
    });
  });
});

describe("antivirus au dépôt", () => {
  it("la photo gardée en privé part au contrôle, octets reçus tels quels", async () => {
    const octets = await imageNette();
    const r = await changerPhotoApporteur({ dossier: DOSSIER, octets, origine: "espace" });
    expect(r.etat).toBe("mise_a_jour_partout");
    expect(controle.recu.mock.calls).toEqual([[octets, "photo d'apporteur"]]);
  });
});

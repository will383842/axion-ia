/**
 * @vitest-environment node
 */
// T-PHO-07 : « Revenir à ma photo précédente ». Arbitrage 0e du 10/12 : le retour est examiné et compte dans les 3 changements du jour.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.setConfig({ testTimeout: 120_000 });
vi.mock("server-only", () => ({}));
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
import {
  changerPhotoApporteur,
  retirerPhotoParLaPersonne,
  revenirPhotoPrecedente,
} from "../circuit";
import { retirerPhotoParLaConsole } from "../circuit";
import { TEXTES_PHOTO } from "../textes";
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
import { fichiersPublicsPresents, jetonCourant, verifierInvariant } from "./harnais";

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
});

const deposer = async () =>
  changerPhotoApporteur({ dossier: DOSSIER, octets: await imageNette(), origine: "espace" });

describe("retour à la photo précédente", () => {
  it("remet la précédente (fichiers ramenés), l'actuelle devient précédente, compte dans la limite", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    await deposer();
    const second = jetonCourant(m.faux.etat)!;
    m.alerte.mockClear();
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.etat).toBe("mise_a_jour_partout");
    expect(r.message).toBe(TEXTES_PHOTO.retour);
    expect(jetonCourant(m.faux.etat)).toBe(premier);
    const [a, b] = m.faux.etat.photos;
    expect(a).toMatchObject({ etat: "publiee", jeton: premier });
    expect(b).toMatchObject({ etat: "precedente", jeton: second });
    expect(fichiersPublicsPresents(d.pub, premier)).toHaveLength(14);
    expect(fichiersPublicsPresents(d.pub, second)).toHaveLength(0);
    expect(m.faux.etat.events.filter((e) => e["action"] === "photo_revenue")).toHaveLength(1);
    expect(m.alerte).toHaveBeenCalledWith(expect.objectContaining({ evenement: "revenue" }));
    verifierInvariant(m.faux.etat);
    expect(m.unlink).not.toHaveBeenCalled();
  });

  it("course C-1 : retrait console de la précédente PENDANT l'examen du retour : rien n'est republié, fichiers à l'écart", async () => {
    await deposer();
    await deposer();
    const idPrecedente = m.faux.etat.photos[0]!["id"] as string;
    const courant = jetonCourant(m.faux.etat);
    const avant = m.faux.etat.members[0]!["photoUrl256"];
    // La cible est choisie hors verrou ; le retrait console s'intercale pendant l'appel au modèle.
    m.modele.mockImplementationOnce(async () => {
      const r = await retirerPhotoParLaConsole({
        apporteurId: DOSSIER.id,
        photoId: idPrecedente,
        motif: "pas_la_personne",
        adminUserId: "99999999-9999-4999-8999-999999999999",
      });
      expect(r.ok).toBe(true);
      return { texte: IMG_OK, jetonsEntree: 1500, jetonsSortie: 10 };
    });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.etat).not.toBe("mise_a_jour_partout");
    expect(m.faux.etat.photos[0]).toMatchObject({ etat: "retiree", retraitOrigine: "console" });
    expect(m.faux.etat.photos.filter((p) => p["etat"] === "publiee")).toHaveLength(1);
    expect(jetonCourant(m.faux.etat)).toBe(courant);
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBe(avant);
    expect(m.faux.etat.events.filter((e) => e["action"] === "photo_revenue")).toHaveLength(0);
    expect(m.alerte).not.toHaveBeenCalledWith(expect.objectContaining({ evenement: "revenue" }));
    verifierInvariant(m.faux.etat);
  });

  it("le retour est examiné (arbitrage 0e) : modèle appelé, refus = rien ne change", async () => {
    await deposer();
    await deposer();
    m.modele.mockClear();
    m.modele.mockResolvedValue({ texte: '{"codes":["texte"]}', jetonsEntree: 1, jetonsSortie: 1 });
    const avant = JSON.stringify(m.faux.etat.members);
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(m.modele).toHaveBeenCalledTimes(1);
    expect(r.etat).toBe("a_refaire");
    expect(JSON.stringify(m.faux.etat.members)).toBe(avant);
    verifierInvariant(m.faux.etat);
  });

  it("vision indisponible : le retour est refusé poliment, rien ne change", async () => {
    await deposer();
    await deposer();
    allumer(m.faux.etat, true, false);
    viderCacheInterrupteursEquipe();
    const avant = JSON.stringify(m.faux.etat.members);
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.etat).toBe("verification_indisponible");
    expect(JSON.stringify(m.faux.etat.members)).toBe(avant);
  });

  it("fichiers écartés absents mais original lisible : variantes régénérées sous un jeton NEUF", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    await deposer();
    const { rmSync } = await import("node:fs");
    rmSync(join(d.pub, ".ecartees", premier), { recursive: true, force: true });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.etat).toBe("mise_a_jour_partout");
    const neuf = jetonCourant(m.faux.etat)!;
    expect(neuf).not.toBe(premier);
    expect(fichiersPublicsPresents(d.pub, neuf)).toHaveLength(14);
    expect(m.faux.etat.photos[0]).toMatchObject({ etat: "publiee", jeton: neuf });
    verifierInvariant(m.faux.etat);
  });

  it("ni fichiers écartés ni original : non éligible", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    await deposer();
    const { rmSync } = await import("node:fs");
    rmSync(join(d.pub, ".ecartees", premier), { recursive: true, force: true });
    rmSync(m.faux.etat.photos[0]!["originalPath"] as string, { force: true });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.message).toBe(TEXTES_PHOTO.aucunePrecedente);
  });

  it("sans précédente : message dédié, rien d'écrit", async () => {
    await deposer();
    const n = m.faux.etat.events.length;
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.message).toBe(TEXTES_PHOTO.aucunePrecedente);
    expect(m.faux.etat.events).toHaveLength(n);
  });

  it.each([
    ["refusée", { etat: "refusee", examenVerdict: "refus" }],
    ["retirée par la console", { etat: "retiree", retraitOrigine: "console", examenVerdict: "ok" }],
    ["reprise sans verdict", { etat: "precedente", origine: "reprise", examenVerdict: null }],
    ["non publiée", { etat: "non_publiee", examenVerdict: null }],
  ])("photo %s : jamais remise", async (_n, over) => {
    m.faux.etat.photos.push({
      id: "p0",
      memberId: ID_FICHE,
      apporteurId: DOSSIER.id,
      jeton: "d".repeat(32),
      originalPath: "/inconnu",
      examenCodes: [],
      creeAt: new Date(),
      remplaceeAt: new Date(),
      retireeAt: new Date(),
      ...over,
    });
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.message).toBe(TEXTES_PHOTO.aucunePrecedente);
  });

  it("annuler son propre retrait : la photo retirée par la personne revient", async () => {
    await deposer();
    const premier = jetonCourant(m.faux.etat)!;
    await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
    const r = await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(r.etat).toBe("mise_a_jour_partout");
    expect(jetonCourant(m.faux.etat)).toBe(premier);
    verifierInvariant(m.faux.etat);
  });

  it("interrupteur éteint : indisponible, rien d'écrit", async () => {
    await deposer();
    allumer(m.faux.etat, false, false);
    viderCacheInterrupteursEquipe();
    const n = m.faux.etat.events.length;
    expect((await revenirPhotoPrecedente({ dossier: DOSSIER })).etat).toBe(
      "verification_indisponible",
    );
    expect(m.faux.etat.events).toHaveLength(n);
  });
});

describe("retrait par la personne", () => {
  it("RGPD : le retrait aboutit même interrupteur éteint (il n'en dépend jamais)", async () => {
    await deposer();
    allumer(m.faux.etat, false, false);
    viderCacheInterrupteursEquipe();
    const r = await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    expect(r.etat).toBe("retiree_par_moi");
    expect(r.message).toBe(TEXTES_PHOTO.retrait);
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
    expect(m.faux.etat.members[0]).toMatchObject({ photoKind: "avatar", photoEtat: "aucune" });
  });

  it("initiales à la place, accord retiré, fichiers à l'écart, aucune suppression, pas de Telegram", async () => {
    await deposer();
    const jeton = jetonCourant(m.faux.etat)!;
    const original = m.faux.etat.photos[0]!["originalPath"] as string;
    m.alerte.mockClear();
    const r = await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    expect(r.message).toBe(TEXTES_PHOTO.retrait);
    expect(m.faux.etat.members[0]).toMatchObject({
      photoKind: "avatar",
      photoStoragePath: null,
      photoUrl256: null,
      photoUrl1024: null,
      photoEtat: "aucune",
      photoValideeAt: null,
      photoConsentAt: null,
      photoConsentVersion: null,
      photoEffaceeAt: null,
    });
    expect(m.faux.etat.photos[0]).toMatchObject({
      etat: "retiree",
      retraitOrigine: "personne",
      retireePar: "personne",
    });
    expect(existsSync(original)).toBe(true);
    expect(fichiersPublicsPresents(d.pub, jeton)).toHaveLength(0);
    expect(existsSync(join(d.pub, ".ecartees", jeton))).toBe(true);
    expect(m.alerte).not.toHaveBeenCalled();
    expect(m.unlink).not.toHaveBeenCalled();
    expect(m.faux.etat.events.at(-1)!["action"]).toBe("photo_retiree_personne");
    verifierInvariant(m.faux.etat);
  });
  it("le retrait ne compte pas dans les 3 changements", async () => {
    await deposer();
    await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    await retirerPhotoParLaPersonne({ dossier: DOSSIER });
    const r = await deposer();
    expect(r.etat).toBe("mise_a_jour_partout");
  });
});

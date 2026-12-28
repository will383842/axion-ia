/**
 * @vitest-environment node
 */
// Lot 1-F (correction) : le retrait par la personne aboutit même si la fiche bouge au même moment, inscrit le retrait
// d'accord au registre de preuve, part de la photo SERVIE et rafraîchit les pages qui la montrent. Données fictives.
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
import { DOSSIER, allumer, dossiersTemporaires, fiche, imageNette, vider, IMG_OK } from "./faux";
import { fichiersPublicsPresents, jetonCourant, verifierInvariant } from "./harnais";

let d: ReturnType<typeof dossiersTemporaires>;
beforeEach(() => {
  vi.clearAllMocks();
  vider(m.faux.etat);
  viderCacheInterrupteursEquipe();
  d = dossiersTemporaires();
  m.faux.etat.members.push(fiche({ contactEmailHash: "e".repeat(64) }));
  allumer(m.faux.etat, true, true);
  m.modele.mockResolvedValue({ texte: IMG_OK, jetonsEntree: 1500, jetonsSortie: 10 });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

const deposer = async () =>
  changerPhotoApporteur({ dossier: DOSSIER, octets: await imageNette(), origine: "espace" });
const retirer = () => retirerPhotoParLaPersonne({ dossier: DOSSIER });
/** Le dépôt inscrit déjà un « optin » : ces essais ne jugent que le retrait. */
const optouts = () => m.faux.etat.consentements.filter((c) => c["action"] === "optout");

/** Une écriture d'un autre auteur passe pendant l'attente du verrou. */
function bougerAuVerrou(sur: Record<string, unknown>) {
  vi.spyOn(m.faux.prisma, "$queryRaw").mockImplementationOnce(async () => {
    Object.assign(m.faux.etat.members[0]!, { updatedAt: new Date(Date.now() + 5000), ...sur });
    return [];
  });
}

describe("fiche modifiée au même moment", () => {
  it("la photo est quand même retirée", async () => {
    await deposer();
    bougerAuVerrou({ firstName: "Camille" });
    expect((await retirer()).etat).toBe("retiree_par_moi");
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
    verifierInvariant(m.faux.etat);
  });

  it("écriture refusée : « indisponible », jamais « sans photo »", async () => {
    await deposer();
    vi.spyOn(m.faux.prisma.teamMember, "updateMany").mockResolvedValueOnce({ count: 0 });
    expect((await retirer()).etat).toBe("verification_indisponible");
    expect(optouts()).toHaveLength(0);
  });

  it("effacement demandé entre-temps : rien n'est touché", async () => {
    await deposer();
    const jeton = jetonCourant(m.faux.etat)!;
    bougerAuVerrou({ erasureRequestedAt: new Date() });
    expect((await retirer()).etat).toBe("verification_indisponible");
    expect(jetonCourant(m.faux.etat)).toBe(jeton);
  });
});

describe("registre de preuve", () => {
  it("un « optout » de l'accord photo, un seul après un double clic", async () => {
    await deposer();
    const version = m.faux.etat.members[0]!["photoConsentVersion"];
    await Promise.all([retirer(), retirer()]);
    expect(optouts()).toEqual([
      expect.objectContaining({
        personKey: "e".repeat(64),
        formRef: "team-profile-photo",
        consentVersion: version,
        action: "optout",
        ipHash: null,
        userAgent: null,
      }),
    ]);
  });

  it("sans accord enregistré : aucune ligne", async () => {
    await deposer();
    m.faux.etat.members[0]!["photoConsentAt"] = null;
    await retirer();
    expect(optouts()).toHaveLength(0);
  });
});

describe("la photo retirée est celle qui est SERVIE", () => {
  const servie = "b".repeat(32);
  const poserServie = () => {
    Object.assign(m.faux.etat.members[0]!, {
      photoUrl256: `/api/equipe/photo/${servie}/256`,
      photoUrl1024: `/api/equipe/photo/${servie}/1024`,
    });
  };

  it("photo posée hors circuit : sa ligne est rangée et ses adresses purgées, l'ancienne passe en précédente", async () => {
    await deposer();
    const ancienne = jetonCourant(m.faux.etat)!;
    poserServie();
    await retirer();
    const parJeton = (j: string) => m.faux.etat.photos.find((p) => p["jeton"] === j);
    expect(parJeton(servie)).toMatchObject({ etat: "retiree", retraitOrigine: "personne" });
    expect(parJeton(ancienne)).toMatchObject({ etat: "precedente" });
    // « Revenir à la précédente » doit proposer la photo retirée à l'instant, pas la plus ancienne.
    expect((parJeton(servie)!["retireeAt"] as Date).getTime()).toBeGreaterThan(
      (parJeton(ancienne)!["remplaceeAt"] as Date).getTime(),
    );
    expect(fichiersPublicsPresents(d.pub, ancienne)).toHaveLength(0);
    expect(existsSync(join(d.pub, ".ecartees", ancienne))).toBe(true);
    expect(m.purge.mock.calls.at(-1)![0]).toContain(`/api/equipe/photo/${servie}/256`);
    verifierInvariant(m.faux.etat);
  });

  it("ligne déjà « retirée » mais encore servie : la fiche revient aux initiales", async () => {
    await deposer();
    m.faux.etat.photos[0]!["etat"] = "retiree";
    expect((await retirer()).etat).toBe("retiree_par_moi");
    expect(m.faux.etat.members[0]!["photoUrl256"]).toBeNull();
  });
});

describe("pages rafraîchies", () => {
  it("image de partage et plan des images sont purgés, sous le plafond de 30", async () => {
    await deposer();
    m.purge.mockClear();
    await retirer();
    const chemins = m.purge.mock.calls[0]![0] as string[];
    expect(chemins).toEqual(
      expect.arrayContaining(["/api/og/equipe/eloise", "/sitemaps/images-equipe.xml"]),
    );
    expect(chemins.length).toBeLessThanOrEqual(30);
  });
});

describe("registre de preuve de l'accord photo", () => {
  const registre = () => m.faux.etat.consentements.map((c) => [c["action"], c["consentVersion"]]);

  it("dépôt, retrait, retour : optin, optout, optin", async () => {
    await deposer();
    await retirer();
    await revenirPhotoPrecedente({ dossier: DOSSIER });
    expect(registre()).toEqual([
      ["optin", "team-photo-v2"],
      ["optout", "team-photo-v2"],
      ["optin", "team-photo-v2"],
    ]);
    for (const c of m.faux.etat.consentements) {
      expect(c["personKey"]).toBe("e".repeat(64));
      expect(c["formRef"]).toBe("team-profile-photo");
    }
  });

  it("accord déjà en place : changer de photo n'en ajoute pas", async () => {
    await deposer();
    await deposer();
    expect(registre()).toEqual([["optin", "team-photo-v2"]]);
  });
});

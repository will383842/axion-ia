/**
 * @vitest-environment node
 */
// T-PHO-06 : refus automatique. La photo actuelle reste en place, rien de public, pas de Telegram.
import { existsSync, readdirSync } from "node:fs";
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
import { changerPhotoApporteur } from "../circuit";
import { DOSSIER, allumer, dossiersTemporaires, fiche, fixture, imageNette, vider } from "./faux";
import { fichiersPublicsPresents } from "./harnais";
import { texteRefus } from "../textes";

let d: ReturnType<typeof dossiersTemporaires>;
const PHOTO_EN_PLACE = {
  photoKind: "reelle",
  photoUrl256: `/api/equipe/photo/${"c".repeat(32)}/256`,
  photoUrl1024: `/api/equipe/photo/${"c".repeat(32)}/1024`,
  photoStoragePath: "/prive/ancienne/original.jpg",
  photoEtat: "validee",
  photoValideeAt: new Date("2026-12-02T10:00:00Z"),
};
beforeEach(() => {
  vi.clearAllMocks();
  vider(m.faux.etat);
  viderCacheInterrupteursEquipe();
  d = dossiersTemporaires();
  m.faux.etat.members.push(fiche(PHOTO_EN_PLACE));
  allumer(m.faux.etat, true, true);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

const MOTIFS = ["plusieurs_visages", "texte", "contenu", "aucun_visage"] as const;

describe("refus du modèle", () => {
  it.each(MOTIFS)(
    "code %s : refusée, photo actuelle intacte, rien de public, pas de Telegram",
    async (code) => {
      m.modele.mockResolvedValue({
        texte: JSON.stringify({ codes: [code] }),
        jetonsEntree: 1500,
        jetonsSortie: 10,
      });
      const avant = JSON.stringify(m.faux.etat.members);
      const r = await changerPhotoApporteur({
        dossier: DOSSIER,
        octets: await imageNette(),
        origine: "espace",
      });
      expect(r.etat).toBe("a_refaire");
      expect(r.motif).toBe(code);
      expect(r.message).toBe(texteRefus(code));
      expect(r.message).toContain("Votre photo actuelle reste en place.");
      expect(JSON.stringify(m.faux.etat.members)).toBe(avant);
      const ligne = m.faux.etat.photos[0]!;
      expect(ligne).toMatchObject({
        etat: "refusee",
        refusMotif: code,
        examenVerdict: "refus",
        examenCodes: [code],
      });
      expect(ligne["jeton"]).toBeNull();
      expect(ligne["examenModele"]).toBeTruthy();
      expect(ligne["examenVersion"]).toBe("photo-seule-v1");
      expect(ligne["originalPath"]).toBeTruthy();
      expect(existsSync(ligne["originalPath"] as string)).toBe(true);
      expect(existsSync(d.pub) ? readdirSyncSafe(d.pub) : []).toEqual([]);
      expect(m.alerte).not.toHaveBeenCalled();
      expect(m.faux.etat.events.map((e) => e["action"])).toEqual([
        "photo_candidate_deposee",
        "photo_refusee_auto",
      ]);
    },
  );

  it("plusieurs codes : le motif principal suit la priorité contenu > plusieurs_visages > aucun_visage > texte > floue", async () => {
    m.modele.mockResolvedValue({
      texte: '{"codes":["texte","aucun_visage","plusieurs_visages"]}',
      jetonsEntree: 1,
      jetonsSortie: 1,
    });
    const r = await changerPhotoApporteur({
      dossier: DOSSIER,
      octets: await imageNette(),
      origine: "espace",
    });
    expect(r.motif).toBe("plusieurs_visages");
    expect(m.faux.etat.photos[0]!["examenCodes"]).toEqual([
      "texte",
      "aucun_visage",
      "plusieurs_visages",
    ]);
  });
});

describe("netteté insuffisante : refus local, sans appel au modèle", () => {
  it.each(["floue-1.jpg", "floue-2.jpg", "floue-3.jpg"])("%s", async (nom) => {
    const r = await changerPhotoApporteur({
      dossier: DOSSIER,
      octets: fixture(nom),
      origine: "espace",
    });
    expect(r).toMatchObject({ etat: "a_refaire", motif: "floue" });
    expect(m.modele).not.toHaveBeenCalled();
    expect(m.faux.etat.photos[0]).toMatchObject({ etat: "refusee", refusMotif: "floue" });
    expect(existsSync(m.faux.etat.photos[0]!["originalPath"] as string)).toBe(true);
    expect(fichiersPublicsPresents(d.pub, "c".repeat(32))).toHaveLength(0);
    expect(m.alerte).not.toHaveBeenCalled();
  });
});

describe("contrôles locaux : refus sans ligne ni fichier", () => {
  it("signature fausse", async () => {
    const r = await changerPhotoApporteur({
      dossier: DOSSIER,
      octets: Buffer.from("pas une image ".repeat(20)),
      origine: "espace",
    });
    expect(r.etat).toBe("a_refaire");
    expect(m.faux.etat.photos).toHaveLength(0);
    expect(m.faux.etat.events).toHaveLength(0);
    expect(m.modele).not.toHaveBeenCalled();
  });
});

const readdirSyncSafe = (p: string) => readdirSync(p);

/**
 * @vitest-environment node
 */
// T-PHO-10 : 3 changements par jour (heure de Paris), 10 examens par jour, sous verrou.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
// Ces essais portent sur les QUOTAS, tous avec la même photo : le vrai traitement d'image (recadrages, AVIF,
// WebP) est joué une fois par contenu, son résultat rendu ensuite tel quel (le circuit ne le modifie pas).
// Le traitement lui-même est éprouvé par `candidate.spec.ts` et `circuit-changer.spec.ts`.
vi.mock("../candidate", async (orig) => {
  const reel = await orig<typeof import("../candidate")>();
  const faites = new Map<string, ReturnType<typeof reel.preparerCandidate>>();
  return {
    ...reel,
    preparerCandidate: (octets: Buffer) => {
      const cle = octets.toString("base64");
      let c = faites.get(cle);
      if (c === undefined) faites.set(cle, (c = reel.preparerCandidate(octets)));
      return c;
    },
  };
});
import { viderCacheInterrupteursEquipe } from "../../interrupteurs";
import { changerPhotoApporteur, revenirPhotoPrecedente } from "../circuit";
import { debutJourParis } from "../jour-paris";
import { TEXTES_PHOTO } from "../textes";
import { DOSSIER, allumer, dossiersTemporaires, fiche, imageNette, vider, IMG_OK } from "./faux";
import { verifierInvariant } from "./harnais";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-10T10:00:00Z"));
  vi.clearAllMocks();
  vider(m.faux.etat);
  viderCacheInterrupteursEquipe();
  dossiersTemporaires();
  m.faux.etat.members.push(fiche());
  allumer(m.faux.etat, true, true);
  m.modele.mockResolvedValue({ texte: IMG_OK, jetonsEntree: 1, jetonsSortie: 1 });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

let photo: Promise<Buffer> | undefined;
const maPhoto = () => (photo ??= imageNette());
const deposer = async () =>
  changerPhotoApporteur({ dossier: DOSSIER, octets: await maPhoto(), origine: "espace" });

describe("jour de Paris", () => {
  it("minuit heure de Paris, été comme hiver, et jours de changement d'heure", () => {
    expect(debutJourParis(new Date("2026-12-10T10:00:00Z")).toISOString()).toBe(
      "2026-12-09T23:00:00.000Z",
    );
    expect(debutJourParis(new Date("2026-07-10T10:00:00Z")).toISOString()).toBe(
      "2026-07-09T22:00:00.000Z",
    );
    expect(debutJourParis(new Date("2026-03-29T12:00:00Z")).toISOString()).toBe(
      "2026-03-28T23:00:00.000Z",
    );
    expect(debutJourParis(new Date("2026-10-25T12:00:00Z")).toISOString()).toBe(
      "2026-10-24T22:00:00.000Z",
    );
  });
});

describe("3 changements par jour", () => {
  it("la 4e est refusée AVANT tout traitement, rien d'écrit", async () => {
    for (let i = 0; i < 3; i++) expect((await deposer()).etat).toBe("mise_a_jour_partout");
    m.modele.mockClear();
    const photos = m.faux.etat.photos.length;
    const events = m.faux.etat.events.length;
    const r = await deposer();
    expect(r.etat).toBe("limite_du_jour");
    expect(r.message).toBe(TEXTES_PHOTO.limite);
    expect(m.modele).not.toHaveBeenCalled();
    expect(m.faux.etat.photos).toHaveLength(photos);
    expect(m.faux.etat.events).toHaveLength(events);
    verifierInvariant(m.faux.etat);
  });

  it("un retour compte comme un changement", async () => {
    await deposer();
    await deposer();
    expect((await revenirPhotoPrecedente({ dossier: DOSSIER })).etat).toBe("mise_a_jour_partout");
    expect((await deposer()).etat).toBe("limite_du_jour");
  });

  it("les refus et les indisponibilités ne comptent pas", async () => {
    m.modele.mockResolvedValue({ texte: '{"codes":["texte"]}', jetonsEntree: 1, jetonsSortie: 1 });
    for (let i = 0; i < 4; i++) expect((await deposer()).etat).toBe("a_refaire");
    m.modele.mockResolvedValue({ texte: IMG_OK, jetonsEntree: 1, jetonsSortie: 1 });
    expect((await deposer()).etat).toBe("mise_a_jour_partout");
  });

  it("23 h 59 puis 00 h 01 heure de Paris : le compteur repart à minuit", async () => {
    vi.setSystemTime(new Date("2026-12-10T22:50:00Z")); // 23 h 50 à Paris
    for (let i = 0; i < 3; i++) await deposer();
    vi.setSystemTime(new Date("2026-12-10T22:59:00Z")); // 23 h 59
    expect((await deposer()).etat).toBe("limite_du_jour");
    vi.setSystemTime(new Date("2026-12-10T23:01:00Z")); // 00 h 01 le 11
    expect((await deposer()).etat).toBe("mise_a_jour_partout");
  });

  it("jour de changement d'heure (25/10/2026, 25 h) : le jour compte de minuit à minuit, heure de Paris", async () => {
    vi.setSystemTime(new Date("2026-10-25T00:30:00Z")); // 02 h 30 d'été, encore le 25
    for (let i = 0; i < 3; i++) await deposer();
    vi.setSystemTime(new Date("2026-10-25T22:30:00Z")); // 23 h 30 d'hiver : toujours le 25
    expect((await deposer()).etat).toBe("limite_du_jour");
    vi.setSystemTime(new Date("2026-10-25T23:05:00Z")); // 00 h 05 le 26
    expect((await deposer()).etat).toBe("mise_a_jour_partout");
  });

  it("deux envois simultanés à 2 changements : un seul passe", async () => {
    await deposer();
    await deposer();
    const octets = await maPhoto();
    const [a, b] = await Promise.all([
      changerPhotoApporteur({ dossier: DOSSIER, octets, origine: "espace" }),
      changerPhotoApporteur({ dossier: DOSSIER, octets, origine: "espace" }),
    ]);
    const etats = [a.etat, b.etat].sort();
    expect(etats.filter((e) => e === "mise_a_jour_partout")).toHaveLength(1);
    expect(m.faux.etat.events.filter((e) => e["action"] === "photo_publiee_auto")).toHaveLength(3);
    expect(m.faux.etat.photos.filter((p) => p["etat"] === "publiee")).toHaveLength(1);
    verifierInvariant(m.faux.etat);
  });
});

describe("10 examens par jour", () => {
  it("le 11e est refusé avec le même texte, sans appel au modèle", async () => {
    m.modele.mockResolvedValue({ texte: '{"codes":["texte"]}', jetonsEntree: 1, jetonsSortie: 1 });
    for (let i = 0; i < 10; i++) expect((await deposer()).etat).toBe("a_refaire");
    m.modele.mockClear();
    const r = await deposer();
    expect(r.etat).toBe("limite_du_jour");
    expect(r.message).toBe(TEXTES_PHOTO.limite);
    expect(m.modele).not.toHaveBeenCalled();
  });
});

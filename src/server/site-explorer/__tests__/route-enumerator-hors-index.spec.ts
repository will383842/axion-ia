// @vitest-environment node
/**
 * Galerie et presse : une page hors index EXPRÈS n'est jamais dite « à indexer », et une page à indexer
 * n'est jamais dite fermée (les deux sens, source par source).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const imagesFindMany = vi.fn();
const presseFindMany = vi.fn();
const avis = vi.fn();
const reglages = vi.fn();
vi.mock("@/server/reviews/presence", () => ({ avisPubliesStrict: () => avis() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAssetTranslation: { findMany: (a: unknown) => imagesFindMany(a) },
    pressReleaseTranslation: { findMany: (a: unknown) => presseFindMany(a) },
    setting: {
      findMany: () => reglages(),
      findUnique: async ({ where }: { where: { key: string } }) =>
        ((await reglages()) as Array<{ key: string }>).find((l) => l.key === where.key) ?? null,
    },
  },
}));

import { IMAGES_JUMELLES } from "@/content/galerie/images-jumelles";
import { IMAGES_MASQUEES } from "@/content/galerie/images-masquees";
import { computeIndexability, RAISONS_HORS_INDEX } from "../indexability";
import {
  appliquerInterrupteurs,
  enumGallery,
  enumPresse,
  type EnumeratedRoute,
} from "../route-enumerator";

const LONG = "Une description assez longue pour mériter une page à elle seule. ".repeat(3);
const fiche = (slug: string, o: Record<string, unknown> = {}, image: object = {}) => ({
  slug,
  imageId: `id-${slug}`,
  description: LONG,
  aiSummary: null,
  ...o,
  image: {
    module: "audits",
    targetCity: null,
    geoPlacename: null,
    isActive: true,
    deletedAt: null,
    publishedAt: new Date("2026-06-01"),
    ...image,
  },
});
const verdict = (r: EnumeratedRoute) => computeIndexability(r);

beforeEach(() => {
  imagesFindMany.mockReset();
  presseFindMany.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("galerie", () => {
  const [jumelle, principale] = Object.entries(IMAGES_JUMELLES)[0]!;
  const lire = async (lignes: unknown[], chemin: string) => {
    imagesFindMany.mockResolvedValue(lignes);
    const r = (await enumGallery()).find((x) => x.pathRendered === chemin);
    if (!r) throw new Error(`absente : ${chemin}`);
    return verdict(r);
  };

  it("fiche ordinaire : à indexer", async () => {
    expect(await lire([fiche("photo-a")], "/fr/galerie/photo-a")).toEqual({
      indexable: true,
      reason: "",
    });
  });

  it.each([
    ["texte trop court", fiche("photo-a", { description: "court" })],
    ["ville non indexée", fiche("photo-a", {}, { module: "ville", targetCity: "Nullepart" })],
  ])("%s : noindex exprès", async (_n, ligne) => {
    expect(await lire([ligne], "/fr/galerie/photo-a")).toEqual({
      indexable: false,
      reason: RAISONS_HORS_INDEX.ficheNoindex,
    });
  });

  it("image masquée : noindex exprès", async () => {
    const slug = IMAGES_MASQUEES[0]!.slug;
    expect((await lire([fiche(slug)], `/fr/galerie/${slug}`)).reason).toBe(
      RAISONS_HORS_INDEX.ficheNoindex,
    );
  });

  it("jumelle : adresse de référence ailleurs SEULEMENT si la fiche principale est en ligne", async () => {
    const chemin = `/fr/galerie/${jumelle}`;
    expect((await lire([fiche(jumelle), fiche(principale)], chemin)).reason).toBe(
      RAISONS_HORS_INDEX.canoniqueAilleurs,
    );
    expect((await lire([fiche(jumelle)], chemin)).indexable).toBe(true);
    const eteinte = fiche(principale, {}, { isActive: false });
    expect((await lire([fiche(jumelle), eteinte], chemin)).indexable).toBe(true);
  });

  it("téléchargement : toujours recensé (son contrôle continue), jamais à indexer", async () => {
    expect(await lire([fiche("photo-a")], "/fr/galerie/photo-a/telecharger")).toEqual({
      indexable: false,
      reason: RAISONS_HORS_INDEX.robots,
    });
  });
});

describe("presse", () => {
  const SLUG = "lancement-plateforme-axion-ia-2026";
  const publie = (o: object = {}) => ({
    slug: SLUG,
    title: "Titre",
    dek: "Chapeau",
    body: "mot ".repeat(80),
    release: { pdfStoragePath: null },
    ...o,
  });
  const lire = async () => {
    const r = (await enumPresse()).find((x) => x.pathSlug === SLUG);
    if (!r) throw new Error("communiqué absent du recensement");
    return verdict(r);
  };

  it("publié et assez long : à indexer", async () => {
    presseFindMany.mockResolvedValue([publie()]);
    expect((await lire()).indexable).toBe(true);
  });

  it.each([
    ["non publié : 404", [], RAISONS_HORS_INDEX.eteinte],
    ["forme retirée : redirigé", [publie({ dek: "en 45 min" })], RAISONS_HORS_INDEX.redirigee],
    ["trop court : noindex", [publie({ body: "court" })], RAISONS_HORS_INDEX.fermee],
  ])("%s", async (_n, lignes, reason) => {
    presseFindMany.mockResolvedValue(lignes);
    expect(await lire()).toEqual({ indexable: false, reason });
  });

  it("base en panne ou construction du site : aucune page n'est dite fermée exprès", async () => {
    presseFindMany.mockRejectedValue(new Error("panne"));
    expect((await lire()).indexable).toBe(true);
    vi.stubEnv("DATABASE_URL", "postgresql://s:s@stub.invalid:5432/s");
    presseFindMany.mockReset();
    expect((await lire()).indexable).toBe(true);
    expect(presseFindMany).not.toHaveBeenCalled();
  });
});

describe("pages éteintes par un interrupteur", () => {
  const route = (chemin: string, pathPattern = chemin): EnumeratedRoute => ({
    pathPattern,
    pathRendered: chemin,
    pathSlug: null,
    type: "static",
    section: null,
    source: "filesystem",
  });
  const lire = async (chemin: string, motif = chemin) =>
    verdict((await appliquerInterrupteurs([route(chemin, motif)]))[0]!);
  beforeEach(() => {
    avis.mockReset().mockResolvedValue(true);
    reglages.mockReset().mockResolvedValue([]);
  });

  it("avis : masqués = fermée, affichés = à indexer, base en panne = on ne conclut rien", async () => {
    expect((await lire("/fr/avis")).indexable).toBe(true);
    avis.mockResolvedValue(false);
    expect((await lire("/fr/avis")).reason).toBe(RAISONS_HORS_INDEX.fermee);
    avis.mockImplementation(async () => {
      throw new Error("panne");
    });
    expect((await lire("/fr/avis")).indexable).toBe(true);
  });

  it("vidéos et certification : l'interrupteur décide, dans les deux sens", async () => {
    vi.stubEnv("VIDEOS_SITE_ENABLED", "false");
    vi.stubEnv("OF_PUBLIC_DISCLOSURE_ENABLED", "false");
    expect((await lire("/fr/videos")).reason).toBe(RAISONS_HORS_INDEX.eteinte);
    expect((await lire("/fr/certification-qualiopi")).reason).toBe(RAISONS_HORS_INDEX.eteinte);
    vi.stubEnv("VIDEOS_SITE_ENABLED", "true");
    vi.stubEnv("OF_PUBLIC_DISCLOSURE_ENABLED", "true");
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "true");
    expect((await lire("/fr/videos")).indexable).toBe(true);
    expect((await lire("/fr/certification-qualiopi")).indexable).toBe(true);
  });

  it.each([
    ["/fr/espace-client/demander-acces", "espace_client.actif", { etat: "ouvert" }],
    ["/fr/espace-client", "espace_client.actif", { etat: "essai" }],
    ["/fr/portail/mon-espace/supports", "qualiopi.pedagogie.actif", { etat: "actif" }],
    ["/formateur/dossier/retrouver", "formateurs.dossier_en_ligne", { actif: true }],
    ["/fr/reclamations/deposer", "qualiopi.reclamations.actif", { etat: "actif" }],
  ])(
    "%s : éteinte réglage absent, privée réglage allumé, base en panne = on ne conclut rien",
    async (chemin, key, value) => {
      expect((await lire(chemin)).reason).toBe(RAISONS_HORS_INDEX.eteinte);
      reglages.mockResolvedValue([{ key, value }]);
      expect((await lire(chemin)).reason).toBe(RAISONS_HORS_INDEX.privee);
      reglages.mockRejectedValue(new Error("panne"));
      expect((await lire(chemin)).reason).toBe(RAISONS_HORS_INDEX.privee);
    },
  );

  it("dépôt de réclamation en essai : 404 pour un visiteur anonyme, donc éteinte", async () => {
    reglages.mockResolvedValue([{ key: "qualiopi.reclamations.actif", value: { etat: "essai" } }]);
    expect((await lire("/fr/reclamations/deposer")).reason).toBe(RAISONS_HORS_INDEX.eteinte);
  });

  it("pages de travail /design et /components : 404 en ligne, dites éteintes", async () => {
    for (const p of ["/fr/design", "/fr/components"])
      expect((await lire(p)).reason, p).toBe(RAISONS_HORS_INDEX.eteinte);
  });

  it("les autres pages privées ne dépendent d'aucun de ces réglages", async () => {
    for (const p of ["/fr/portail/demander-acces", "/fr/espace-formateur/connexion"])
      expect((await lire(p)).reason, p).toBe(RAISONS_HORS_INDEX.privee);
    expect(reglages).not.toHaveBeenCalled();
  });

  it("anciens cas concrets éteints ; une autre page n'est pas touchée", async () => {
    expect((await lire("/fr/cas-concrets/x", "/fr/cas-concrets/[slug]")).reason).toBe(
      RAISONS_HORS_INDEX.eteinte,
    );
    expect((await lire("/fr/journee-ia")).indexable).toBe(true);
  });
});

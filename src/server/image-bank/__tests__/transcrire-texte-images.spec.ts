// @vitest-environment node
/** G9-10a : le fichier de transcriptions versionné et les refus du script. */
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const {
  motifRefuse,
  lireTranscriptions,
  lireArguments,
  planRetablissement,
} = require("../../../../scripts/image-bank/transcrire-texte-images.cjs");

describe("transcriptions.json", () => {
  const liste: Array<{ slug: string; texte: string }> = lireTranscriptions();

  it("n'est pas vide et chaque entrée passe tous les refus", () => {
    expect(liste.length).toBeGreaterThan(0);
    for (const e of liste) expect(motifRefuse(e.slug, e.texte), e.slug).toBeNull();
  });
  it("ne porte que des slugs d'images publiques réelles", async () => {
    const { existsSync } = await import("node:fs");
    for (const e of liste) expect(existsSync(`public/images/${e.slug}.webp`), e.slug).toBe(true);
  });
});

describe("motifRefuse", () => {
  it.each([
    ["promesse", "Gagnez +30 % de productivité"],
    ["montant", "Dès 490 €"],
    ["mention IA", "Image générée par l'IA"],
    ["chevrons", "<script>x</script>"],
    ["Grenoble", "Axion-IA à Grenoble"],
    ["vide", "  "],
  ])("refuse : %s", (_n, texte) => {
    expect(motifRefuse("axion-ia-x", texte)).not.toBeNull();
  });
  it("accepte un texte neutre", () => {
    expect(motifRefuse("axion-ia-x", "Ce qui est dit. Ce qui est retenu.")).toBeNull();
  });
});

describe("lireArguments : sauvegarde seule", () => {
  const { lireArguments } = require("../../../../scripts/image-bank/transcrire-texte-images.cjs");
  it("--sauvegarder-seulement ne vaut pas --appliquer", () => {
    const o = lireArguments(["--sauvegarder-seulement", "/tmp/a.json"]);
    expect(o.appliquer).toBe(false);
    expect(o.sauvegardeSeule).toBe("/tmp/a.json");
  });
  it("par défaut : essai, aucune sauvegarde", () => {
    expect(lireArguments([])).toEqual({
      appliquer: false,
      sauvegarde: null,
      sauvegardeSeule: null,
      retablir: null,
    });
  });
});

describe("--retablir", () => {
  it("lireArguments reconnaît --retablir", () => {
    expect(lireArguments(["--retablir", "/x/avant.json"]).retablir).toBe("/x/avant.json");
    expect(lireArguments([]).retablir).toBeNull();
  });
  it("le plan remet la valeur d'avant, verrouillée sur le texte écrit", () => {
    const plan = planRetablissement(
      {
        avant: [
          { id: "a", slug: "s1", embeddedText: null },
          { id: "b", slug: "inconnu", embeddedText: "" },
        ],
      },
      [{ slug: "s1", texte: "T1" }],
    );
    expect(plan).toEqual([{ id: "a", slug: "s1", valeurAvant: null, texteEcrit: "T1" }]);
  });
  it("refuse une sauvegarde invalide", () => {
    expect(() => planRetablissement({}, [])).toThrow();
  });
});

/**
 * Exécution réelle de `principal()` (REFUS c341ebe1, défaut n° 2) : la garde « --appliquer exige
 * --sauvegarde » passait AVANT la branche --retablir, donc `--retablir x --appliquer` s'arrêtait.
 * Le client Prisma est remplacé par une table en mémoire qui APPLIQUE les clauses `where`
 * utilisées par le script (id, égalité de embeddedText, OR null/vide) : c'est le verrou qui est
 * éprouvé, pas une chaîne de caractères.
 */
describe("principal() : écrire puis rétablir, de bout en bout", () => {
  type Ligne = { id: string; slug: string; languageCode: string; embeddedText: string | null };
  type Where = {
    id?: string;
    embeddedText?: string | null;
    OR?: Array<{ embeddedText: string | null }>;
    languageCode?: string;
    slug?: { in: string[] };
  };

  function faussePrisma(lignes: Ligne[]) {
    const correspond = (l: Ligne, w: Where) =>
      (w.id === undefined || l.id === w.id) &&
      (w.languageCode === undefined || l.languageCode === w.languageCode) &&
      (w.slug === undefined || w.slug.in.includes(l.slug)) &&
      (!("embeddedText" in w) || l.embeddedText === w.embeddedText) &&
      (w.OR === undefined || w.OR.some((o) => l.embeddedText === o.embeddedText));
    return {
      deconnecte: false,
      imageAssetTranslation: {
        findMany: async ({ where }: { where: Where }) =>
          lignes
            .filter((l) => correspond(l, where))
            .map(({ id, slug, embeddedText }) => ({ id, slug, embeddedText })),
        updateMany: async ({
          where,
          data,
        }: {
          where: Where;
          data: { embeddedText: string | null };
        }) => {
          const visees = lignes.filter((l) => correspond(l, where));
          for (const l of visees) l.embeddedText = data.embeddedText;
          return { count: visees.length };
        },
      },
      async $disconnect() {
        this.deconnecte = true;
      },
    };
  }

  async function dossier() {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const d = mkdtempSync(join(tmpdir(), "transcriptions-"));
    const fichier = join(d, "transcriptions.json");
    writeFileSync(
      fichier,
      JSON.stringify([
        { slug: "s-vide", texte: "Texte un." },
        { slug: "s-chaine-vide", texte: "Texte deux." },
        { slug: "s-garde", texte: "Texte trois." },
      ]),
    );
    return { d, fichier, join };
  }

  const etatInitial = (): Ligne[] => [
    { id: "1", slug: "s-vide", languageCode: "fr", embeddedText: null },
    { id: "2", slug: "s-chaine-vide", languageCode: "fr", embeddedText: "" },
    { id: "3", slug: "s-garde", languageCode: "fr", embeddedText: "Déjà là" },
    { id: "4", slug: "s-vide", languageCode: "en", embeddedText: null },
  ];

  it("--appliquer écrit les champs vides seulement, puis --retablir --appliquer rend l'état d'avant", async () => {
    const { principal } = require("../../../../scripts/image-bank/transcrire-texte-images.cjs");
    const { d, fichier, join } = await dossier();
    const lignes = etatInitial();
    const prisma = faussePrisma(lignes);
    const sauvegarde = join(d, "avant.json");

    await principal(["--appliquer", "--sauvegarde", sauvegarde], { prisma, fichier });
    expect(lignes.map((l) => l.embeddedText)).toEqual([
      "Texte un.",
      "Texte deux.",
      "Déjà là",
      null,
    ]);

    // Sans --appliquer : essai, rien ne bouge.
    await principal(["--retablir", sauvegarde], { prisma: faussePrisma(lignes), fichier });
    expect(lignes.map((l) => l.embeddedText)).toEqual([
      "Texte un.",
      "Texte deux.",
      "Déjà là",
      null,
    ]);

    // La commande documentée : --retablir <avant.json> --appliquer, SANS --sauvegarde.
    const p2 = faussePrisma(lignes);
    await principal(["--retablir", sauvegarde, "--appliquer"], { prisma: p2, fichier });
    expect(lignes).toEqual(etatInitial());
    expect(p2.deconnecte).toBe(true);
  });

  it("--retablir ne touche pas un champ modifié depuis l'écriture (verrou sur le texte écrit)", async () => {
    const { principal } = require("../../../../scripts/image-bank/transcrire-texte-images.cjs");
    const { d, fichier, join } = await dossier();
    const lignes = etatInitial();
    const sauvegarde = join(d, "avant.json");
    await principal(["--appliquer", "--sauvegarde", sauvegarde], {
      prisma: faussePrisma(lignes),
      fichier,
    });
    lignes[0]!.embeddedText = "Corrigé à la main depuis";
    await principal(["--retablir", sauvegarde, "--appliquer"], {
      prisma: faussePrisma(lignes),
      fichier,
    });
    expect(lignes.map((l) => l.embeddedText)).toEqual([
      "Corrigé à la main depuis",
      "",
      "Déjà là",
      null,
    ]);
  });

  it("la garde d'écriture tient toujours : --appliquer sans --sauvegarde ni --retablir échoue", async () => {
    const { principal } = require("../../../../scripts/image-bank/transcrire-texte-images.cjs");
    const { fichier } = await dossier();
    const lignes = etatInitial();
    await expect(
      principal(["--appliquer"], { prisma: faussePrisma(lignes), fichier }),
    ).rejects.toThrow(/exige --sauvegarde/);
    expect(lignes).toEqual(etatInitial());
  });
});

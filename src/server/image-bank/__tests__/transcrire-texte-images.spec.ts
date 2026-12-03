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

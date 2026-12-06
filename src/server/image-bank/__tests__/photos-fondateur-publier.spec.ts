import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  NUMEROS_ATTENDUS,
  analyserArguments,
  analyserPage,
  nettoyerErreur,
  validerManifeste,
  type PhotoManifeste,
} from "../../../../prisma/seeds/image-bank/publier-photos-fondateur.logic";

const manifeste = JSON.parse(
  readFileSync(
    join(__dirname, "../../../../prisma/seeds/image-bank/manifeste-photos-fondateur.json"),
    "utf8",
  ),
) as {
  photos: PhotoManifeste[];
};

describe("manifeste des photos du fondateur", () => {
  it("contient les 7 numéros attendus et passe la garde", () => {
    expect(manifeste.photos.map((p) => p.numero).sort((a, b) => a - b)).toEqual([
      ...NUMEROS_ATTENDUS,
    ]);
    expect(validerManifeste(manifeste)).toEqual([]);
  });
  it("refuse un alt trop court ou trop long", () => {
    const m = structuredClone(manifeste);
    m.photos[0]!.alt_fr = "court";
    m.photos[1]!.alt_fr = "x".repeat(126);
    expect(validerManifeste(m)).toHaveLength(2);
  });
  it("refuse les mots interdits et les montants", () => {
    for (const mauvais of [
      "Mise en situation de l'atelier",
      "image générée par IA",
      "IA générative",
      "dès 500 €",
    ]) {
      const m = structuredClone(manifeste);
      m.photos[2]!.legende_fr = mauvais;
      expect(validerManifeste(m).length).toBeGreaterThan(0);
    }
  });
  it("refuse un manifeste incomplet", () => {
    expect(validerManifeste({ photos: manifeste.photos.slice(1) }).length).toBeGreaterThan(0);
  });
});

describe("arguments", () => {
  it("essai à blanc par défaut", () => {
    expect(analyserArguments([])).toEqual({ ecrire: false, verifierHttp: null });
  });
  it("--ecrire et --verifier-http", () => {
    expect(analyserArguments(["--ecrire", "--verifier-http", "https://exemple.test/"])).toEqual({
      ecrire: true,
      verifierHttp: "https://exemple.test",
    });
  });
  it("refuse un argument inconnu ou une URL absente", () => {
    expect(() => analyserArguments(["--x"])).toThrow();
    expect(() => analyserArguments(["--verifier-http"])).toThrow();
  });
});

describe("nettoyage des erreurs", () => {
  it("ne garde que nom, code et première ligne tronquée", () => {
    const err = Object.assign(
      new Error(`${"a".repeat(500)}\nvaleur secrète: alt='texte' SELECT *`),
      {
        name: "PrismaClientKnownRequestError",
        code: "P2000",
      },
    );
    const s = nettoyerErreur(err);
    expect(s).toContain("PrismaClientKnownRequestError");
    expect(s).toContain("P2000");
    expect(s).not.toContain("secrète");
    expect(s).not.toContain("SELECT");
    expect(s.length).toBeLessThan(260);
  });
  it("supporte une valeur non-erreur", () => {
    expect(nettoyerErreur("boom")).toContain("Error");
  });
});

describe("analyse de page", () => {
  const page = (j: string) => `<script type="application/ld+json">${j}</script>`;
  it("accepte Person sans licence", () => {
    expect(analyserPage(200, page('{"@type":"Person"}')).ok).toBe(true);
  });
  it("refuse licence ou creativecommons ou statut", () => {
    expect(analyserPage(200, page('{"@type":"Person","license":"x"}')).ok).toBe(false);
    expect(analyserPage(200, page('{"@type":"Person","u":"creativecommons.org"}')).ok).toBe(false);
    expect(analyserPage(404, page('{"@type":"Person"}')).ok).toBe(false);
  });
});

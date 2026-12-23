import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { motsInterditsSite } from "../../../src/server/epingles/mots-interdits-envoi";
import { contientPrix } from "../../../src/server/epingles/prix";
import { premierTexteInterdit } from "../../../src/server/epingles/textes-interdits";

type Exemples = {
  exemples: Array<{ texte: string; chemin?: string; interdits: string[] }>;
};
const CHEMIN = join(process.cwd(), "docs/epingles/contrat/textes-interdits.exemples.json");
// Le MÊME fichier est lu par la suite de tests du Studio (plan § 2.7).
const octets = readFileSync(CHEMIN);
const ex: Exemples = JSON.parse(octets.toString("utf8"));

// Empreinte du fichier du Studio (will383842/studio-axion-ia-public, master ad9f82f5). Elle ne change
// qu'avec une modification faite dans LES DEUX dépôts à la fois.
const SHA256_FICHIER_STUDIO = "4953ff1902cd6a52cc0007634b0460c17aefb92113c9ab1dc62156efea32a61a";

describe("textes interdits : fichier d'exemples partagé avec le Studio", () => {
  it("le fichier est identique octet pour octet à celui du Studio", () => {
    expect(createHash("sha256").update(octets).digest("hex")).toBe(SHA256_FICHIER_STUDIO);
  });
  for (const e of ex.exemples) {
    it(`${e.interdits.length ? `interdit (${e.interdits.join(", ")})` : "autorisé"} : ${e.texte}`, () => {
      expect([...motsInterditsSite(e.texte, e.chemin)].sort()).toEqual([...e.interdits].sort());
    });
  }
});

describe("textes interdits : adaptateur du contrat", () => {
  it("rend le premier mot du Studio, sinon null", () => {
    expect(premierTexteInterdit("Aucun gain garanti", "/fr/roi")?.motif).toBe("Aucun gain garanti");
    expect(premierTexteInterdit("Cinq étapes simples", "/fr/roi")).toBeNull();
  });
  it("« prix » ou « tarif » seuls passent, suivis d'un nombre ou d'un signe monétaire non", () => {
    expect(contientPrix("Le budget est limité")).toBe(false);
    expect(contientPrix("Notre prix est juste")).toBe(false);
    expect(contientPrix("Prix : 1490")).toBe(true);
    expect(contientPrix("2 500 €")).toBe(true);
    expect(premierTexteInterdit("Tarif 990", "/fr/roi")?.motif).toBe("prix");
  });
});

describe("Grenoble (siège) n'est plus un interdit sur le site", () => {
  it("passe, sur n'importe quelle page", () => {
    const t = "Notre siège est à Grenoble, nous intervenons partout en France";
    expect(motsInterditsSite(t, "/fr/exemple-page")).toEqual([]);
    expect(motsInterditsSite(t)).toEqual([]);
  });
});

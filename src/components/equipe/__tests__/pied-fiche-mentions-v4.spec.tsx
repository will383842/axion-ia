import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LIGNE_PRESENTEE = "Page présentée par Axion-IA.com.";
const LIBELLE_RETRAIT = "Demander la modification ou le retrait de cette page";
const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");

describe("pied de fiche collaborateur : mentions et droits (V4)", () => {
  const pied = lire("src/components/equipe/PiedFiche.tsx");
  it("liens vers mentions légales et confidentialité", () => {
    expect(pied).toContain('href="/mentions-legales"');
    expect(pied).toContain('href="/politique-confidentialite"');
  });
  it("ligne de présentation et lien de retrait vers le contact du site", () => {
    expect(pied).toContain(`"${LIGNE_PRESENTEE}"`);
    expect(pied).toContain(`"${LIBELLE_RETRAIT}"`);
    expect(pied).toContain("v2.hrefRetrait");
    expect(lire("src/components/equipe/ProfilCollaborateur.tsx")).toContain(
      "hrefRetrait: sansContactDirect ? contactPerso.contact?.href : hrefContact",
    );
  });
  it("aucun mot interdit ni coordonnée personnelle dans les lignes du pied", () => {
    const textes = `${LIGNE_PRESENTEE} ${LIBELLE_RETRAIT}`;
    expect(textes).not.toMatch(
      /membre|indépendant|depuis 2023|généré par IA|Grenoble|€|\d\s?h\b|@/i,
    );
  });
  it("statut affiché : Collaborateur/Collaboratrice Axion-IA.com selon l'accord", () => {
    const r = lire("src/lib/equipe/libelle-role.ts");
    expect(r).toContain('"Collaboratrice" : "Collaborateur"');
    expect(r).toContain("Axion-IA.com");
  });
});

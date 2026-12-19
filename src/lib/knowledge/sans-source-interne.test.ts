import { describe, expect, it } from "vitest";
import { sansSourceInterne } from "./sans-source-interne";
import { extractSources } from "./article-enrich";

const T = "<p>Texte de la fiche.</p>";

describe("sansSourceInterne — à retirer", () => {
  it("paragraphe avec lien vers un document interne", () => {
    const h = `${T}<p><em>Source : <a href="https://axion-ia.com/x">Axion-IA — Politique de confidentialité 2026</a></em></p>`;
    expect(sansSourceInterne(h)).toBe(T);
    expect(extractSources(sansSourceInterne(h))).toEqual([]);
  });
  it("paragraphe en texte brut", () => {
    expect(
      sansSourceInterne(`${T}<p>Source : Axion-IA — Politique de confidentialité 2026</p>`),
    ).toBe(T);
  });
  it("plusieurs documents internes", () => {
    expect(
      sansSourceInterne(
        `${T}<p>Sources : Axion-IA — Politique de confidentialité 2026 ; Axion-IA — Livrables audit type 2026</p>`,
      ),
    ).toBe(T);
  });
});

describe("sansSourceInterne — à garder", () => {
  it("source externe seule", () => {
    const h = `${T}<p><em>Source : <a href="https://insee.fr">INSEE 2025</a></em></p>`;
    expect(sansSourceInterne(h)).toBe(h);
  });
  it("sans marqueur de source", () => {
    const h = "<p>Voir notre Politique de confidentialité 2026 (Axion-IA).</p>";
    expect(sansSourceInterne(h)).toBe(h);
  });
  it("texte sans mention : inchangé", () => {
    expect(sansSourceInterne(T)).toBe(T);
    expect(sansSourceInterne("")).toBe("");
  });
  it("mixte avec liens : garde l'externe, retire l'interne", () => {
    const h = `${T}<p>Sources : <a href="https://cnil.fr">CNIL 2025</a> ; <a href="https://axion-ia.com/p">Axion-IA — Politique de confidentialité 2026</a></p>`;
    const r = sansSourceInterne(h);
    expect(r).toContain("CNIL 2025");
    expect(r).not.toContain("Politique");
    expect(r).toContain(T);
  });
  it("mixte en texte brut : garde l'externe", () => {
    const r = sansSourceInterne(
      `${T}<p>Sources : INSEE 2025 ; Axion-IA — Politique de confidentialité 2026</p>`,
    );
    expect(r).toContain("INSEE 2025");
    expect(r).not.toContain("Politique");
  });
  it("ne perd jamais le texte voisin", () => {
    const h = `<p>Avant.</p><p>Source : Axion-IA — Politique de confidentialité 2026</p><p>Après.</p>`;
    expect(sansSourceInterne(h)).toBe("<p>Avant.</p><p>Après.</p>");
  });
});

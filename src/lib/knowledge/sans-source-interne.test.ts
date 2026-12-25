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

const INTERNE = "Axion-IA — Politique de confidentialité 2026";

describe("sansSourceInterne — formes rencontrées dans les fiches", () => {
  it.each([
    `<p><strong>Source</strong> : ${INTERNE}</p>`,
    `<p>Source&nbsp;: ${INTERNE}.</p>`,
    `<p>Référence : ${INTERNE}</p>`,
    `<p>Source interne : ${INTERNE}</p>`,
    `<figcaption>Source : ${INTERNE}</figcaption>`,
    `<blockquote><p>Source : ${INTERNE}</p></blockquote>`,
    `<ul><li>Source : ${INTERNE}</li></ul>`,
  ])("retire %s", (h) => {
    const r = sansSourceInterne(T + h);
    expect(r).not.toContain("Politique");
    expect(extractSources(r)).toEqual([]);
    expect(r).toContain(T);
  });
  it("lien externe suivi d'un texte interne", () => {
    expect(
      sansSourceInterne(`<p>Sources : <a href="https://cnil.fr">CNIL 2025</a> ; ${INTERNE}</p>`),
    ).toBe(`<p>Sources : <a href="https://cnil.fr">CNIL 2025</a></p>`);
  });
  it("ligne entière en italique : la balise reste fermée", () => {
    expect(
      sansSourceInterne(
        `<p><em>Sources : <a href="https://cnil.fr">CNIL 2025</a> ; <a href="/p">${INTERNE}</a></em></p>`,
      ),
    ).toBe(`<p><em>Sources : <a href="https://cnil.fr">CNIL 2025</a></em></p>`);
  });
  it("lien interne au milieu : un seul séparateur reste", () => {
    expect(
      sansSourceInterne(
        `<p>Sources : <a href="https://a.fr">A 2025</a> ; <a href="/p">${INTERNE}</a> ; <a href="https://b.fr">B 2025</a></p>`,
      ),
    ).toBe(
      `<p>Sources : <a href="https://a.fr">A 2025</a> ; <a href="https://b.fr">B 2025</a></p>`,
    );
  });
  it("interne en premier : le marqueur en gras reste devant l'externe", () => {
    expect(
      sansSourceInterne(`<p><strong>Sources :</strong> ${INTERNE} ; INSEE&nbsp;2025</p>`),
    ).toBe(`<p><strong>Sources :</strong> INSEE&nbsp;2025</p>`);
  });
  it("garde une source externe dont le nom contient Axion", () => {
    const h = "<p>Source : Axion Partners, étude 2025</p>";
    expect(sansSourceInterne(h)).toBe(h);
  });
});

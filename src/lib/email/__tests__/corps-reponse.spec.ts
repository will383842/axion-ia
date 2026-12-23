import { describe, it, expect } from "vitest";
import {
  analyserCorps,
  corpsEnTexte,
  corpsEstVide,
  LIMITE_CARACTERES_CORPS,
} from "../corps-reponse";

const para = (texte: string, marques?: object[]) => ({
  type: "paragraph",
  content: [{ type: "text", text: texte, ...(marques ? { marks: marques } : {}) }],
});
const doc = (...content: object[]) => ({ type: "doc", content });

describe("corps-reponse — schéma strict", () => {
  it("accepte paragraphes, gras, italique, lien sûr et liste à puces", () => {
    const r = analyserCorps(
      doc(
        para("Bonjour", [{ type: "bold" }]),
        para("Voir", [{ type: "link", attrs: { href: "https://axion-ia.com/fr" } }]),
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [para("un")] }],
        },
      ),
    );
    expect(r.ok).toBe(true);
  });

  it("refuse un nœud inconnu", () => {
    expect(analyserCorps(doc({ type: "heading", attrs: { level: 1 }, content: [] })).ok).toBe(
      false,
    );
    expect(analyserCorps(doc({ type: "image", attrs: { src: "https://x.test/a.png" } })).ok).toBe(
      false,
    );
  });

  it("refuse une marque inconnue", () => {
    expect(analyserCorps(doc(para("a", [{ type: "code" }]))).ok).toBe(false);
  });

  it("refuse un lien javascript:, y compris déguisé", () => {
    for (const href of [
      "javascript:alert(1)",
      "java\tscript:alert(1)",
      "/relatif",
      "data:text/html,x",
    ]) {
      expect(analyserCorps(doc(para("x", [{ type: "link", attrs: { href } }]))).ok).toBe(false);
    }
  });

  it("refuse un attribut ou une clé en trop (strict)", () => {
    expect(analyserCorps({ type: "doc", content: [para("a")], extra: 1 }).ok).toBe(false);
    expect(
      analyserCorps(
        doc(para("a", [{ type: "link", attrs: { href: "https://a.test", onclick: "x" } }])),
      ).ok,
    ).toBe(false);
  });

  it("refuse un document trop gros", () => {
    const gros = doc(para("a".repeat(LIMITE_CARACTERES_CORPS + 1)));
    expect(analyserCorps(gros).ok).toBe(false);
  });

  it("refuse une imbrication de listes (pas de liste dans une liste)", () => {
    const interne = { type: "bulletList", content: [{ type: "listItem", content: [para("b")] }] };
    expect(
      analyserCorps(
        doc({ type: "bulletList", content: [{ type: "listItem", content: [para("a"), interne] }] }),
      ).ok,
    ).toBe(false);
  });

  it("« ** » tapé reste littéral : aucune conversion, le texte est gardé tel quel", () => {
    const r = analyserCorps(doc(para("**pas gras**")));
    expect(r.ok).toBe(true);
    if (r.ok) expect(corpsEnTexte(r.corps)).toBe("**pas gras**");
  });
});

describe("corps-reponse — lien tel que l'éditeur le sérialise", () => {
  it("accepte les cinq attributs de l'extension Link, dont title: null (relecture PR 3580, B1)", () => {
    const r = analyserCorps(
      doc(
        para("notre site", [
          {
            type: "link",
            attrs: {
              href: "https://axion-ia.com",
              target: "_blank",
              rel: "noopener noreferrer",
              class: null,
              title: null,
            },
          },
        ]),
      ),
    );
    expect(r.ok).toBe(true);
  });
});

describe("corps-reponse — rendu texte et vide", () => {
  it("rend les paragraphes séparés par une ligne vide et les puces par « - »", () => {
    const r = analyserCorps(
      doc(para("Bonjour"), {
        type: "bulletList",
        content: [
          { type: "listItem", content: [para("un")] },
          { type: "listItem", content: [para("deux")] },
        ],
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(corpsEnTexte(r.corps)).toBe("Bonjour\n\n- un\n- deux");
  });

  it("ajoute l'adresse d'un lien dont le libellé diffère", () => {
    const r = analyserCorps(
      doc(para("notre site", [{ type: "link", attrs: { href: "https://axion-ia.com" } }])),
    );
    if (r.ok) expect(corpsEnTexte(r.corps)).toBe("notre site (https://axion-ia.com)");
  });

  it("détecte un corps vide", () => {
    const r = analyserCorps(doc({ type: "paragraph" }));
    expect(r.ok).toBe(true);
    if (r.ok) expect(corpsEstVide(r.corps)).toBe(true);
  });
});

describe("corps-reponse : puces vides (relecture PR 3580, N6)", () => {
  const vide = { type: "listItem", content: [{ type: "paragraph" }] };

  it("retire les puces sans texte et garde les autres", () => {
    const r = analyserCorps(
      doc({
        type: "bulletList",
        content: [vide, { type: "listItem", content: [para("lundi 9 h")] }, vide],
      }),
    );
    expect(r.ok).toBe(true);
    if (r.ok) expect(corpsEnTexte(r.corps)).toBe("- lundi 9 h");
  });

  it("supprime une liste dont toutes les puces sont vides", () => {
    const r = analyserCorps(doc(para("Bonjour"), { type: "bulletList", content: [vide, vide] }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.corps.content).toHaveLength(1);
      expect(corpsEnTexte(r.corps)).toBe("Bonjour");
    }
  });
});

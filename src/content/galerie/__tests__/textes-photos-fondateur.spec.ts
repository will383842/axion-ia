import { existsSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  avecTextesFondateur,
  faqFicheFondateur,
  TEXTES_PHOTOS_FONDATEUR,
} from "../textes-photos-fondateur";
import { LIENS_FICHES_FONDATEUR, LIENS_FICHES_PRESSE } from "../../photos-fondateur-pages";

const entrees = Object.entries(TEXTES_PHOTOS_FONDATEUR);
const pub = (rel: string) => path.join(process.cwd(), "public", rel);

describe("textes des fiches photos du fondateur", () => {
  it("couvre les 14 fiches du fondateur", () => expect(entrees).toHaveLength(14));

  it.each(entrees)("%s : nommé et signé, sans mot interdit", (_slug, t) => {
    for (const v of Object.values(t)) {
      expect(v).not.toMatch(/!|générée? par IA|réseau|Grenoble|freelance/i);
    }
    for (const v of [
      t.metaTitle,
      t.metaDescription,
      t.ogDescription,
      t.alt,
      t.caption,
      t.description,
    ])
      expect(v).toContain("Williams Jullin");
    for (const v of [t.metaTitle, t.metaDescription, t.description])
      expect(v).toContain("Axion-IA.com");
    // Au-delà, la description est coupée dans les résultats et le texte alternatif devient long à écouter.
    expect(t.metaDescription.length).toBeLessThanOrEqual(160);
    expect(t.alt.length).toBeLessThanOrEqual(160);
  });

  it.each(entrees)("%s : aucune phrase de vente, FAQ neutre", (slug, t) => {
    const faq = faqFicheFondateur(slug);
    for (const v of [t.caption, t.description, ...faq.flatMap((q) => [q.question, q.reponse])])
      expect(v).not.toMatch(
        /accompagnement|propos(?:er|ez|e) |audit(?! et besoins)|avant tout outil|façon de travailler|illustre/i,
      );
    // Une vraie photo n'est jamais dite « mise en situation » (charte § 10) ; les 7 scènes disent leur lieu.
    expect(faq).toHaveLength(slug.startsWith("axion-ia-") ? 2 : 1);
    if (slug.startsWith("axion-ia-")) expect(faq[1]?.reponse).toMatch(/Elle se passe dans /);
  });

  it.each(entrees)("%s : le nom complet une seule fois dans la description", (_slug, t) => {
    expect(t.description.match(/Williams Jullin/g)).toHaveLength(1);
  });

  // La photo montre un porte-documents noir fermé, pas une tablette.
  it("reunion-dirigeant : un porte-documents, jamais une tablette", () => {
    const t = TEXTES_PHOTOS_FONDATEUR["axion-ia-williams-jullin-reunion-dirigeant"]!;
    for (const v of Object.values(t)) expect(v).not.toMatch(/tablette/i);
    for (const v of [t.metaDescription, t.alt, t.description])
      expect(v).toContain("porte-documents");
  });

  it("chaque champ est unique d'une photo à l'autre", () => {
    for (const champ of [
      "title",
      "metaTitle",
      "metaDescription",
      "alt",
      "caption",
      "description",
    ] as const) {
      const vals = entrees.map(([, t]) => t[champ]);
      expect(new Set(vals).size).toBe(vals.length);
    }
  });

  it("remplace les textes d'une fiche connue, laisse les autres", () => {
    const base = {
      title: "a",
      alt: "a",
      caption: null,
      description: null,
      metaTitle: null,
      metaDescription: null,
      ogTitle: null,
      ogDescription: null,
    };
    const [slug, t] = entrees[0]!;
    expect(avecTextesFondateur({ ...base, slug }).alt).toBe(t.alt);
    expect(avecTextesFondateur({ ...base, slug: "autre" }).alt).toBe("a");
  });

  it("les fichiers affichés existent", () => {
    expect(LIENS_FICHES_FONDATEUR).toHaveLength(14);
    for (const l of LIENS_FICHES_FONDATEUR) expect(existsSync(pub(l.vignette))).toBe(true);
  });

  it("pages presse : les quatre portraits déjà proposés au-dessus ne sont pas répétés", () => {
    expect(LIENS_FICHES_PRESSE).toHaveLength(10);
    for (const mot of ["muret-de-pierre", "chemise-noire", "a-son-bureau", "bord-de-la-mer"])
      expect(LIENS_FICHES_PRESSE.some((l) => l.href.includes(mot))).toBe(false);
  });
});

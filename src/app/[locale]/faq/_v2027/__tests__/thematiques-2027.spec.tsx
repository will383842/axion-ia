/**
 * Lot C3 : vue d'ensemble de la FAQ par sujet (`/fr/faq/par-thematique`) en v2027.
 * Mêmes sujets et mêmes comptes que le hub, un seul H1, aucun FAQPage (aucune réponse visible), aucun interdit.
 */
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { appelsAttendus, liensAppel } from "../../../../../../tests/unit/refonte/outils/appels";
import {
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";

import { THEMATIQUES } from "../contenu-2027";
import { QUESTIONS, THEMES, questionsDuTheme } from "../donnees-2027";
import { CorpsThematiques2027, jsonLdThematiques } from "../CorpsThematiques";

const INTERDITS_C3 = /garanti|offert|certifi|qualiopi|grenoble|diagnostic\s+ia|axion-ia(?!\.com)/i;

describe("FAQ par sujet v2027", () => {
  const html = renderToStaticMarkup(<CorpsThematiques2027 />);

  it("un seul H1, tous les sujets liés avec leur compte réel", () => {
    expect((html.match(/<h1[\s>]/g) ?? []).length).toBe(1);
    for (const t of THEMES) {
      expect(html).toContain(`/fr/faq/par-thematique/${t.slug}`);
      expect(html).toContain(`${questionsDuTheme(t.slug).length} questions`);
    }
    expect(html).toContain(`<b>${QUESTIONS.length}</b>`);
  });

  it("le gros chiffre décoratif n'est pas du texte (pas de contrôle de contraste)", () => {
    expect(html).toContain('class="fq-n" aria-hidden="true" data-n="26"');
    expect(html).not.toMatch(/<span class="fq-n"[^>]*>\d/);
  });

  it("aucun FAQPage (les réponses ne sont pas visibles ici), un CollectionPage avec ItemList", () => {
    expect(html).not.toContain("FAQPage");
    const graphe = JSON.stringify(jsonLdThematiques());
    expect(graphe).toContain("CollectionPage");
    expect(graphe).toContain("ItemList");
    expect(JSON.parse(graphe)[0].mainEntity.itemListElement).toHaveLength(THEMES.length);
  });

  it("textes conformes, un seul bouton d'appel, aucun JavaScript client", () => {
    const textes = textesDe(THEMATIQUES).join(". ");
    expect(trouverInterdits(textes)).toEqual([]);
    expect(textes.match(INTERDITS_C3)).toBeNull();
    expect(html.replace(/<script[\s\S]*?<\/script>/g, "").match(INTERDITS_C3)).toBeNull();
    // H10 : lien nu ; l'emplacement part dans l'événement Plausible « Appel clic » du même lien.
    expect(liensAppel(html)).toEqual(appelsAttendus("faq-sujets"));
    expect(html).not.toMatch(/<script(?![^>]*ld\+json)/);
  });

  it("description de la page de 120 à 155 signes, titre sans la marque", () => {
    expect(THEMATIQUES.descriptionMeta.length).toBeGreaterThanOrEqual(120);
    expect(THEMATIQUES.descriptionMeta.length).toBeLessThanOrEqual(155);
    expect(THEMATIQUES.titreMeta).not.toMatch(/Axion-IA/);
  });

  it("garde le flux RSS, l'ImageObject, primaryImageOfPage et about (#organization)", () => {
    expect(html).toContain('href="/fr/faq/feed.xml"');
    const graphe = jsonLdThematiques();
    const page = graphe[0] as Record<string, unknown>;
    expect(JSON.stringify(page.about)).toContain("#organization");
    expect(JSON.stringify(page.primaryImageOfPage)).toContain("#image");
    expect(JSON.stringify(graphe)).toContain("ImageObject");
  });
});

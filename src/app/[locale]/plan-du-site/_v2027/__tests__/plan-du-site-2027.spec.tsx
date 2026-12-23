/**
 * Plan du site v2027 : valeurs interdites, liens sur disque, un seul H1, ItemList = pages indexables, interrupteur,
 * aucun JavaScript client, feuille de style sans valeur en dur.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import { lienResolu } from "../../../../../../tests/unit/refonte/outils/liens";
import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import * as contenu from "../contenu-2027";
import { jsonLdPlan2027, pagesIndexables } from "../jsonld-2027";
import { CorpsPlan2027 } from "../Corps";

const DOSSIER = resolve(__dirname, "..");
const lire = (f: string) => readFileSync(resolve(DOSSIER, f), "utf8");
const HORS_ROUTAGE = new Set(["/apporteur/dossier/retrouver", "/sitemap-index.xml"]);

describe("Plan du site v2027", () => {
  const html = renderToStaticMarkup(<CorpsPlan2027 />);

  it("n'a qu'un seul H1 et 7 rubriques ouvertes", () => {
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html.match(/<details[^>]*pd-gr[^>]*open/g)).toHaveLength(7);
    expect(contenu.NB_LIENS).toBe(50);
  });

  it("renvoie vers la banque d'images", () => {
    expect(html).toContain('href="/fr/galerie"');
  });

  it("ne contient aucune valeur interdite", () => {
    expect(trouverInterdits(textesDe(contenu).join("\n"))).toEqual([]);
    const texte = html.replace(/<[^>]+>/g, " ");
    expect(trouverInterdits(texte)).toEqual([]);
    expect(texte).not.toMatch(/Qualiopi|Grenoble|garanti|offert|certifié/i);
    expect(texte.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA\b/);
  });

  it("ne pose aucun délai de rapport ni durée de réponse", () => {
    const texte = html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ");
    expect(texte).not.toMatch(/\b\d+\s?(h|heures?|jours?)\b/i);
    expect(html).toContain("pd-gr pd-g2 pd-brk");
  });

  it("ne lie que des pages qui existent", () => {
    for (const r of contenu.RUBRIQUES)
      for (const l of r.liens) {
        if (HORS_ROUTAGE.has(l.href)) continue;
        expect(lienResolu(l.href.replace(/^\/fr/, "")), l.href).toBe(true);
      }
  });

  it("lie chaque adresse une seule fois dans les rubriques", () => {
    const hrefs = contenu.RUBRIQUES.flatMap((r) => r.liens.map((l) => l.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("l'ItemList liste les 46 pages indexables (dont les 4 pages « Ce que l'IA fait », lot 3), sans accès ni réglage", () => {
    const liste = jsonLdPlan2027()[1];
    expect(liste.numberOfItems).toBe(46);
    expect(pagesIndexables().map((p) => p.href)).not.toContain("/fr/espace-formateur");
    expect(pagesIndexables().map((p) => p.href)).not.toContain("/fr/recherche");
    for (const it of liste.itemListElement) expect(it.url).toMatch(/^https?:\/\/[^/]+\/fr\//);
  });

  it("les 5 pages « pour » sont liées, clés allumées (rubrique Prestations)", () => {
    const hrefs = contenu.RUBRIQUES.flatMap((r) => r.liens.map((l) => l.href));
    for (const s of ["tpe", "pme", "associations", "administrations", "federations"])
      expect(hrefs).toContain(`/fr/pour/${s}`);
  });

  it("recherche en formulaire GET, sans script", () => {
    expect(html).toContain('action="/fr/recherche"');
    expect(html).not.toContain("<script src");
    for (const f of ["Corps.tsx", "visuels.tsx", "../page.tsx"])
      expect(sansCommentaires(lire(f))).not.toMatch(/["']use client["']/);
  });

  it("la page est servie (non 404) : la clé est allumée", () => {
    const page = lire("../page.tsx");
    expect(page).toContain('pageNouvelle("plan-du-site"');
    expect(page).toContain("notFound()");
    const pages = readFileSync(resolve(DOSSIER, "../../../../lib/refonte/pages.ts"), "utf8");
    expect(pages).toMatch(/"plan-du-site":\s*"nouvelle"/);
  });

  it("la feuille n'a ni hex ni rgba", () => {
    const css = readFileSync(
      resolve(DOSSIER, "../../../../../public/refonte/pages/plan-du-site.css"),
      "utf8",
    );
    expect(css.replace(/\/\*[\s\S]*?\*\//g, "")).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
});

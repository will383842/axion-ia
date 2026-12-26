import { describe, expect, it } from "vitest";

import { SITE_URL } from "@/lib/site-url";

import { chiffresPages } from "../chiffres";
import { developper } from "../jetons";
import { entreeParSlug } from "../registre";
import { donneesStructurees, filAriane, metadonnees } from "../seo";
import { TEMOIN, temoin } from "./essais";

const page = developper(temoin(), chiffresPages(true));
const entree = entreeParSlug(TEMOIN)!;
const noeuds = donneesStructurees(page, entree);
const noeud = (t: string) => noeuds.find((n) => n["@type"] === t)!;

describe("données structurées", () => {
  it("fil d'Ariane identique à l'écran, adresses réelles sauf au dernier niveau", () => {
    const liste = noeud("BreadcrumbList")["itemListElement"] as Array<Record<string, unknown>>;
    expect(liste.map((x) => x["name"])).toEqual(filAriane(page).map((n) => n.nom));
    expect(liste.slice(0, -1).every((x) => String(x["item"]).startsWith(`${SITE_URL}/fr`))).toBe(
      true,
    );
    expect(liste.at(-1)!["item"]).toBeUndefined();
  });

  it("WebPage : dates ISO et auteur avec adresse", () => {
    const w = noeud("WebPage");
    expect(w["datePublished"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(w["dateModified"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((w["author"] as { url: string }).url).toBe(`${SITE_URL}/fr/equipe/williams`);
  });

  it("jamais d'offre d'emploi, d'avis, de note ni de montant balisé", () => {
    expect(JSON.stringify(noeuds)).not.toMatch(
      /JobPosting|Review|AggregateRating|HowTo|MonetaryAmount/,
    );
  });

  it("FAQPage seulement s'il y a des questions", () => {
    expect(noeud("FAQPage")).toBeDefined();
    expect(
      donneesStructurees({ ...page, questions: [] }, entree).map((n) => n["@type"]),
    ).not.toContain("FAQPage");
  });

  it("canonique sur elle-même, titre absolu, noindex en aperçu seulement", async () => {
    const m = await metadonnees(page, false);
    expect(m.title).toEqual({ absolute: page.titre });
    expect(String(m.alternates?.canonical)).toContain(`/fr/devenir-commercial-ia/guide/${TEMOIN}`);
    expect(m.robots).toMatchObject({ index: true, follow: true });
    expect((await metadonnees(page, true)).robots).toEqual({ index: false, follow: false });
  });
});

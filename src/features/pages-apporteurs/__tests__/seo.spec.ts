import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SITE_URL } from "@/lib/site-url";

import { Fil } from "../blocs/Fil";
import { chiffresPages } from "../chiffres";
import { developper } from "../jetons";
import { entreeParSlug } from "../registre";
import { donneesStructurees, filAriane, metadonnees } from "../seo";
import { TEMOIN, temoin } from "./essais";

const page = developper({ ...temoin(), publieLe: "2026-12-26" }, chiffresPages(true));
const entree = entreeParSlug(TEMOIN)!;
const noeuds = donneesStructurees(page, entree);
const noeud = (t: string) => noeuds.find((n) => n["@type"] === t)!;

describe("données structurées", () => {
  it("fil d'Ariane identique à l'écran, chaque niveau avec son adresse", () => {
    const liste = noeud("BreadcrumbList")["itemListElement"] as Array<Record<string, unknown>>;
    expect(liste.map((x) => x["name"])).toEqual(filAriane(page).map((n) => n.nom));
    expect(liste.every((x) => String(x["item"]).startsWith(`${SITE_URL}/fr`))).toBe(true);
    expect(liste.at(-1)!["item"]).toBe(`${SITE_URL}/fr/devenir-commercial-ia/guide/${TEMOIN}`);
  });

  it("WebPage : dates ISO et auteur avec adresse", () => {
    const w = noeud("WebPage");
    expect(w["datePublished"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(w["dateModified"]).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect((w["author"] as { url: string }).url).toBe(`${SITE_URL}/fr/equipe/williams`);
    expect(w["breadcrumb"]).toEqual({ "@id": noeud("BreadcrumbList")["@id"] });
    expect(w["isPartOf"]).toMatchObject({ "@id": `${SITE_URL}/#website` });
  });

  it("à l'écran, le dernier niveau reste un texte marqué comme page courante", () => {
    const html = renderToStaticMarkup(createElement(Fil, { niveaux: filAriane(page) }));
    expect(html).toContain(`<li aria-current="page">${page.fil.replace("'", "&#x27;")}</li>`);
    expect(html).not.toContain(`/guide/${TEMOIN}`);
  });

  it("sans publieLe : ni datePublished ni dateModified", () => {
    const sans = donneesStructurees(developper(temoin(), chiffresPages(true)), entree);
    expect(JSON.stringify(sans)).not.toMatch(/datePublished|dateModified/);
  });

  it("jamais d'offre d'emploi, d'avis, de note ni de montant balisé", () => {
    expect(JSON.stringify(noeuds)).not.toMatch(
      /JobPosting|Review|AggregateRating|HowTo|MonetaryAmount/,
    );
  });

  it("sommaire : la liste balisée ne contient que les pages affichées à l'écran", () => {
    const sommaire = structuredClone(page);
    sommaire.sections[0]!.bloc = {
      type: "sommaire",
      themes: [{ titre: "Thème", slugs: ["dans-un-theme"] }],
    } as (typeof sommaire.sections)[number]["bloc"];
    const cible = { ...entree, famille: "sommaire" as const };
    const liste = (ouvertes: Array<{ slug: string; nom: string }>) =>
      donneesStructurees(sommaire, cible, ouvertes).find((n) => n["@type"] === "ItemList");
    const dedans = { slug: "dans-un-theme", nom: "Dedans" };
    const dehors = { slug: "hors-theme", nom: "Dehors" };
    const noms = (liste([dehors, dedans])!["itemListElement"] as Array<{ name: string }>).map(
      (x) => x.name,
    );
    expect(noms).toEqual(["Dedans"]);
    expect(liste([dehors])).toBeUndefined();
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
    expect(m.openGraph).toMatchObject({ type: "article" });
    expect((await metadonnees(page, true)).robots).toEqual({ index: false, follow: false });
  });
});

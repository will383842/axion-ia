import { describe, expect, it } from "vitest";
import { FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";
import {
  FICHES_HUB_STATIQUES,
  HUB_FAQ,
  HUB_META_DESCRIPTION,
  HUB_META_TITRE,
  HUB_REJOINDRE_TEXTE,
  HUB_REPONSE,
  HUB_TRANSPARENCE_TEXTE,
  HUB_TRAVAIL_ETAPES,
  HUB_TRAVAIL_INTRO,
} from "@/content/equipe/hub";
import { buildEquipeHubJsonLd, HUB_URL } from "@/lib/seo/equipe-hub-jsonld";
import { fichePublique } from "@/lib/equipe";

const TOUS_LES_TEXTES = [
  HUB_REPONSE,
  HUB_META_TITRE,
  HUB_META_DESCRIPTION,
  HUB_TRAVAIL_INTRO,
  HUB_REJOINDRE_TEXTE,
  HUB_TRANSPARENCE_TEXTE,
  ...HUB_TRAVAIL_ETAPES.map((e) => `${e.titre} ${e.texte}`),
  ...HUB_FAQ.map((q) => `${q.question} ${q.answer}`),
].join("\n");

describe("hub /fr/equipe — textes", () => {
  it("réponse de tête : start-up française, l’IA comme moyen, partout en France", () => {
    expect(HUB_REPONSE).toBe(
      "Axion-IA.com est une start-up française fondée par Williams Jullin. Ses collaborateurs aident les dirigeants à gagner du temps grâce à l’IA, partout en France : vous avez un interlocuteur Axion-IA.com : la personne qui répond à votre premier échange et suit votre dossier, toujours la même, de la première prise de contact jusqu’à la mise en place. Derrière lui, plusieurs personnes de l’équipe interviennent sur votre dossier pour une qualité optimale.",
    );
  });

  it.each([
    [/agence/i],
    [/freelance/i],
    [/grenobl/i],
    [/€|\beuros?\b|\btarifs?\b|\bprix\b|\bcommissions?\b/i],
    [/\d+\s?%/],
  ])("aucune formulation interdite : %s", (motif) => {
    expect(TOUS_LES_TEXTES).not.toMatch(motif);
  });
});

describe("hub /fr/equipe — fiches", () => {
  it("Williams seul, en Direction, sans ville ni point de carte", () => {
    const fiches = FICHES_HUB_STATIQUES.map((f) => fichePublique(f));
    expect(fiches).toHaveLength(1);
    expect(fiches[0]).toMatchObject({
      slug: "williams",
      categorie: "direction",
      nom: "Williams Jullin",
      afficherSurCarte: false,
    });
    expect(fiches[0]?.ville).toBeUndefined();
  });
});

describe("hub /fr/equipe — JSON-LD", () => {
  const graphe = buildEquipeHubJsonLd([{ slug: "williams", estDirigeantPrincipal: true }]);
  const parType = (t: string) => graphe.find((n) => n["@type"] === t);

  it("CollectionPage, ItemList, BreadcrumbList et FAQPage, sans Person redéfini", () => {
    expect(graphe.map((n) => n["@type"])).toEqual([
      "CollectionPage",
      "ItemList",
      "BreadcrumbList",
      "FAQPage",
    ]);
    expect(graphe.some((n) => n["@type"] === "Person")).toBe(false);
  });

  it("ItemList référence l'@id Person de Williams, inchangé", () => {
    expect(FOUNDER_PERSON_ID.endsWith("/fr/equipe/williams#person")).toBe(true);
    const liste = parType("ItemList") as { itemListElement: Array<{ item: unknown }> };
    expect(liste.itemListElement).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        url: founderUrl(),
        item: { "@id": FOUNDER_PERSON_ID },
      },
    ]);
  });

  it("chaque élément de l'ItemList porte l'adresse absolue de sa page", () => {
    const g = buildEquipeHubJsonLd([
      { slug: "williams", estDirigeantPrincipal: true },
      { slug: "camille-lyon", estDirigeantPrincipal: false },
    ]);
    const liste = g.find((n) => n["@type"] === "ItemList") as unknown as {
      itemListElement: Array<{ url: string }>;
    };
    expect(liste.itemListElement.map((e) => e.url)).toEqual([
      founderUrl(),
      `${SITE_URL}/fr/equipe/camille-lyon`,
    ]);
  });

  it("le fil d'Ariane et la collection pointent le même hub", () => {
    const fil = parType("BreadcrumbList") as { "@id": string; itemListElement: unknown[] };
    expect(fil["@id"]).toBe(`${HUB_URL}#breadcrumb`);
    expect(fil.itemListElement).toHaveLength(2);
    expect(parType("CollectionPage")).toMatchObject({
      "@id": `${HUB_URL}#collection`,
      url: HUB_URL,
      breadcrumb: { "@id": `${HUB_URL}#breadcrumb` },
    });
  });

  it("n'inclut dans la liste que les fiches transmises (indexables)", () => {
    const vide = buildEquipeHubJsonLd([]);
    expect((vide[1] as { numberOfItems: number }).numberOfItems).toBe(0);
  });
});

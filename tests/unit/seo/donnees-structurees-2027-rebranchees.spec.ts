// @vitest-environment node
/**
 * Données structurées rebranchées dans les pages 2027 (audit SEO/GEO du 22/12/2026, point S3).
 *
 * La refonte avait cessé d'appeler des générateurs de JSON-LD que l'ancienne version appelait : `Course`, `FAQPage`
 * du hub de la FAQ, `Service`, `ItemList`, `Person`, `WebPageElement`. Un bloc par famille de pages vérifie que le
 * nœud est de nouveau dans le graphe de la version 2027, relié à `/#organization`, et qu'il ne dit rien que la page
 * visible ne dit pas (ni prix, ni durée). Aucun `HowTo` n'est remis : leur retrait relève de l'essai D21 (PC 3).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { jsonLdAppel2027 } from "../../../src/app/[locale]/appel/_v2027/jsonld-2027";
import { EN_BREF as EN_BREF_APPEL } from "../../../src/app/[locale]/appel/_v2027/contenu-2027";
import { jsonLdAuditHub2027 } from "../../../src/app/[locale]/audit/_v2027/jsonld-2027";
import { jsonLdFiche2027 as jsonLdComparatif2027 } from "../../../src/app/[locale]/comparaisons/[slug]/_v2027/jsonld-2027";
import { FICHES_2027 } from "../../../src/app/[locale]/comparaisons/_v2027/contenu-2027";
import { HUB as HUB_FAQ } from "../../../src/app/[locale]/faq/_v2027/contenu-2027";
import {
  QUESTIONS,
  THEMES,
  questionsDuTheme,
} from "../../../src/app/[locale]/faq/_v2027/donnees-2027";
import {
  jsonLdFiche,
  jsonLdHub,
  jsonLdThematique,
  questionsVisiblesHub,
} from "../../../src/app/[locale]/faq/_v2027/jsonld-2027";
import {
  listeSlugsFiches,
  nomPublic,
  preparerFiche,
} from "../../../src/app/[locale]/formations/_v2027/fiche-donnees";
import {
  grapheFiche2027,
  grapheHub2027,
} from "../../../src/app/[locale]/formations/_v2027/jsonld-2027";
import { CONFIG_METIERS } from "../../../src/app/[locale]/formations/metiers/_v2027/contenu-2027";
import { grapheListe2027 } from "../../../src/app/[locale]/formations/metiers/_v2027/jsonld-liste";
import { CONFIG_SECTEURS } from "../../../src/app/[locale]/formations/secteurs/_v2027/contenu-2027";
import {
  jsonLdPorteParole2027,
  jsonLdPresse2027,
} from "../../../src/app/[locale]/presse/_v2027/jsonld-2027";
import { PROFILS } from "../../../src/app/[locale]/un-a-un/_v2027/contenu-2027";
import { jsonLdCoaching2027 } from "../../../src/app/[locale]/un-a-un/_v2027/jsonld-2027";
import { getFormationsV2ByCategorie } from "@/content/formations/catalog-v2";
import { FOUNDER_PERSON_ID } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";

type Noeud = Record<string, unknown>;
const ORGANISATION = `${SITE_URL}/#organization`;
const duType = (graphe: ReadonlyArray<unknown>, type: string): Noeud[] =>
  (graphe as Noeud[]).filter((n) => n["@type"] === type);
const texte = (n: unknown): string => JSON.stringify(n);

/** Mots que le texte public ne doit jamais porter (consigne du lot), cherchés dans les nœuds rebranchés. */
const INTERDITS =
  /diagnostic\sia|garanti|\boffert|qualiopi|certifi[ée]|interlocuteur unique|\bETI\b|grands groupes|cas clients/i;
/** Le nom de marque sans « .com » (les adresses en minuscules ne sont pas visées). */
const MARQUE_SEULE = /Axion-IA(?!\.com)/;
/** Ni prix ni durée : la page visible n'en donne pas (formations, coaching, appel : « sur devis », aucune durée). */
const PRIX_OU_DUREE = /"offers"|"price"|"courseWorkload"|"timeRequired"|"duration"|"totalTime"/;

describe("formations 2027 : Course et Service rebranchés", () => {
  const generales = getFormationsV2ByCategorie("generale");
  const cas = [
    { nom: "hub /fr/formations", graphe: grapheHub2027(), attendues: generales },
    {
      nom: "/fr/formations/metiers",
      graphe: grapheListe2027(CONFIG_METIERS),
      attendues: getFormationsV2ByCategorie("metier"),
    },
    {
      nom: "/fr/formations/secteurs",
      graphe: grapheListe2027(CONFIG_SECTEURS),
      attendues: getFormationsV2ByCategorie("secteur"),
    },
  ];

  it("les 21 nœuds Course perdus sont revenus : 4 au hub, 9 par métier, 8 par secteur", () => {
    expect(cas.map((c) => duType(c.graphe, "Course").length)).toEqual([4, 9, 8]);
  });

  it.each(cas)(
    "$nom : un Course par formation de la liste, le même que sur sa fiche",
    ({ graphe, attendues }) => {
      const cours = duType(graphe, "Course");
      expect(cours.map((c) => c["@id"])).toEqual(
        attendues.map((f) => `${SITE_URL}/fr/formations/${f.slugFr}#course`),
      );
      // Chaque formation balisée est bien une entrée de la liste visible (ItemList de la page).
      const liste = texte(duType(graphe, "ItemList"));
      for (const f of attendues) {
        expect(liste).toContain(`${SITE_URL}/fr/formations/${f.slugFr}`);
        const fiche = preparerFiche(f.slugFr);
        expect(fiche, f.slugFr).not.toBeNull();
        const { teaches: _t, ...coursDeLaFiche } = duType(grapheFiche2027(fiche!), "Course")[0]!;
        expect(cours.find((c) => c["name"] === nomPublic(f))).toEqual(coursDeLaFiche);
      }
      for (const c of cours) {
        expect(c["provider"]).toEqual({ "@id": ORGANISATION });
        expect(texte(c)).not.toMatch(PRIX_OU_DUREE);
        expect(texte(c)).not.toMatch(INTERDITS);
      }
    },
  );

  it("chaque fiche formation porte Course et Service, reliés à l'organisation, sans prix ni durée", () => {
    const slugs = listeSlugsFiches();
    expect(slugs.length).toBeGreaterThanOrEqual(22);
    for (const slug of slugs) {
      const graphe = grapheFiche2027(preparerFiche(slug)!);
      expect(duType(graphe, "Course"), slug).toHaveLength(1);
      const services = duType(graphe, "Service");
      expect(services, slug).toHaveLength(1);
      const service = services[0]!;
      expect(service["@id"]).toBe(`${SITE_URL}/fr/formations/${slug}#service`);
      expect(service["provider"]).toEqual({ "@id": ORGANISATION });
      expect(service["mainEntityOfPage"]).toEqual({
        "@id": `${SITE_URL}/fr/formations/${slug}#webpage`,
      });
      expect(String(service["name"])).toMatch(/· Axion-IA\.com$/);
      expect(texte(service), slug).not.toMatch(PRIX_OU_DUREE);
      expect(texte(service), slug).not.toMatch(INTERDITS);
    }
  });

  it("aucun HowTo remis (essai D21 de PC 3)", () => {
    const tout = [
      ...cas.flatMap((c) => c.graphe),
      ...grapheFiche2027(preparerFiche("ia-pour-bien-commencer")!),
    ];
    expect(duType(tout, "HowTo")).toHaveLength(0);
  });
});

describe("offres 2027 : Service de l'appel, WebPageElement de l'audit, ItemList du coaching", () => {
  it("/fr/appel : un Service relié à l'organisation, description = « En bref » visible, ni prix ni durée", () => {
    const graphe = jsonLdAppel2027();
    const services = duType(graphe, "Service");
    expect(services).toHaveLength(1);
    const service = services[0]!;
    expect(service["provider"]).toEqual({ "@id": ORGANISATION });
    expect(service["description"]).toBe(EN_BREF_APPEL);
    expect(texte(service)).not.toMatch(PRIX_OU_DUREE);
    expect(texte(service)).not.toMatch(INTERDITS);
    expect(texte(service)).not.toMatch(/\d+\s?min/i);
    // La page pointe son Service par `@id`.
    expect(duType(graphe, "WebPage")[0]!["about"]).toEqual({ "@id": service["@id"] });
  });

  it("/fr/audit : le WebPageElement du héros est revenu, rattaché à la page et à l'organisation", () => {
    const graphe = jsonLdAuditHub2027();
    const elements = duType(graphe, "WebPageElement");
    expect(elements).toHaveLength(1);
    const element = elements[0]!;
    expect(element["isPartOf"]).toEqual({ "@id": duType(graphe, "CollectionPage")[0]!["@id"] });
    expect(element["publisher"]).toEqual({ "@id": ORGANISATION });
    expect(element["cssSelector"]).toBe("#hero-heading");
    // Le sélecteur existe dans la page 2027 (pas un sélecteur mort).
    const corps = readFileSync(
      join(process.cwd(), "src/app/[locale]/audit/_v2027/Corps.tsx"),
      "utf8",
    );
    expect(corps).toContain('id="hero-heading"');
  });

  it("/fr/un-a-un : ItemList des deux formats visibles, citée par la page", () => {
    const graphe = jsonLdCoaching2027();
    const listes = duType(graphe, "ItemList");
    expect(listes).toHaveLength(1);
    const elements = listes[0]!["itemListElement"] as Array<Record<string, string>>;
    expect(elements.map((e) => e["name"])).toEqual([
      PROFILS.dirigeant.titre,
      PROFILS.collaborateur.titre,
    ]);
    expect(elements.map((e) => e["description"])).toEqual([
      PROFILS.dirigeant.phrase,
      PROFILS.collaborateur.phrase,
    ]);
    // Reliée au graphe : WebPage (éditeur = organisation) → ItemList.
    const page = duType(graphe, "WebPage")[0]!;
    expect(page["mentions"]).toEqual({ "@id": listes[0]!["@id"] });
    expect(page["publisher"]).toEqual({ "@id": ORGANISATION });
    expect(texte(listes)).not.toMatch(PRIX_OU_DUREE);
    expect(texte(listes)).not.toMatch(INTERDITS);
    expect(duType(graphe, "HowTo")).toHaveLength(0);
  });
});

describe("FAQ 2027 : FAQPage du hub, ItemList des thèmes, Person des fiches", () => {
  it("/fr/faq : un FAQPage, fait des seules questions dont la réponse est à l'écran", () => {
    const pages = duType(jsonLdHub(), "FAQPage");
    expect(pages).toHaveLength(1);
    const faq = pages[0]!;
    expect(faq["publisher"]).toEqual({ "@id": ORGANISATION });
    const questions = faq["mainEntity"] as Array<{
      name: string;
      acceptedAnswer: { text: string };
    }>;
    const visibles = questionsVisiblesHub();
    expect(visibles.map((v) => v.id)).toEqual([...HUB_FAQ.depart]);
    expect(questions.map((q) => ({ q: q.name, r: q.acceptedAnswer.text }))).toEqual(
      visibles.map((v) => ({ q: v.q, r: v.r })),
    );
    // Chaque question existe dans le corpus de la page, et aucune question de l'index (sans réponse visible) n'entre.
    for (const q of questions) expect(QUESTIONS.map((x) => x.q)).toContain(q.name);
    expect(questions.length).toBeLessThan(QUESTIONS.length);
    // Le corps affiche ces mêmes cartes, de la même source.
    const corps = readFileSync(
      join(process.cwd(), "src/app/[locale]/faq/_v2027/CorpsHub.tsx"),
      "utf8",
    );
    expect(corps).toContain("const depart = questionsVisiblesHub();");
    expect(corps).toContain("<p>{q.r}</p>");
  });

  it.each(THEMES.map((t) => t.slug))(
    "/fr/faq/par-thematique/%s : ItemList des questions visibles, vers leur fiche",
    (slug) => {
      const page = duType(jsonLdThematique(slug), "CollectionPage")[0]!;
      expect(page["publisher"]).toEqual({ "@id": ORGANISATION });
      const liste = page["mainEntity"] as {
        "@type": string;
        itemListElement: Array<{ name: string; url: string }>;
      };
      expect(liste["@type"]).toBe("ItemList");
      const questions = questionsDuTheme(slug);
      expect(liste.itemListElement.map((e) => e.name)).toEqual(questions.map((q) => q.q));
      expect(liste.itemListElement.map((e) => e.url)).toEqual(
        questions.map((q) => `${SITE_URL}/fr/faq/${q.id}`),
      );
    },
  );

  it("/fr/faq/<slug> : le Person du fondateur est défini sur la fiche qui le cite comme auteur", () => {
    const graphe = jsonLdFiche(QUESTIONS[0]!, "description");
    const personnes = duType(graphe, "Person");
    expect(personnes).toHaveLength(1);
    expect(personnes[0]!["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(personnes[0]!["worksFor"]).toEqual({ "@id": ORGANISATION });
    expect(texte(personnes[0])).not.toMatch(MARQUE_SEULE);
    expect(duType(graphe, "WebPage")[0]!["author"]).toEqual({ "@id": FOUNDER_PERSON_ID });
  });
});

describe("pages de confiance 2027 : Person de la presse et des comparatifs", () => {
  it("/fr/presse : `mentions` pointe un Person présent, relié à l'organisation", () => {
    const personne = jsonLdPorteParole2027() as Noeud;
    expect(personne["@type"]).toBe("Person");
    expect(personne["@id"]).toBe(FOUNDER_PERSON_ID);
    expect(personne["worksFor"]).toEqual({ "@id": ORGANISATION });
    expect((jsonLdPresse2027([]) as Noeud)["mentions"]).toEqual({ "@id": personne["@id"] });
    const corps = readFileSync(
      join(process.cwd(), "src/app/[locale]/presse/_v2027/Corps.tsx"),
      "utf8",
    );
    expect(corps).toContain("jsonLdPorteParole2027(),");
  });

  it.each(Object.keys(FICHES_2027))(
    "/fr/comparaisons/%s : le Person de l'auteur est défini sur la fiche",
    (slug) => {
      const graphe = jsonLdComparatif2027(slug);
      const personnes = duType(graphe, "Person");
      expect(personnes).toHaveLength(1);
      expect(personnes[0]!["@id"]).toBe(FOUNDER_PERSON_ID);
      expect(personnes[0]!["worksFor"]).toEqual({ "@id": ORGANISATION });
      expect(texte(personnes[0])).not.toMatch(MARQUE_SEULE);
      expect(duType(graphe, "Article")[0]!["author"]).toEqual({ "@id": FOUNDER_PERSON_ID });
    },
  );
});

describe("garde JSON-LD (O3) : les gabarits 2027 rebranchés ont une page témoin", () => {
  const { temoins } = JSON.parse(
    readFileSync(join(process.cwd(), "scripts/seo/temoins-gabarits.json"), "utf8"),
  ) as { temoins: Array<{ gabarit: string; chemin?: string }> };
  const chemins = temoins.map((t) => t.chemin);

  it.each([
    "/fr/formations",
    "/fr/formations/ia-pour-bien-commencer",
    "/fr/formations/metiers",
    "/fr/formations/secteurs",
    "/fr/appel",
    "/fr/audit",
    "/fr/un-a-un",
    "/fr/faq",
    "/fr/faq/par-thematique/general",
    "/fr/faq/comment-commencer",
    "/fr/presse",
    "/fr/comparaisons/fine-tuning-vs-rag",
  ])("%s est mesurée par la garde", (chemin) => {
    expect(chemins).toContain(chemin);
  });

  it("les témoins désignent des pages qui existent (fiche de formation, question, comparatif, thème)", () => {
    expect(listeSlugsFiches()).toContain("ia-pour-bien-commencer");
    expect(QUESTIONS.map((q) => q.id)).toContain("comment-commencer");
    expect(Object.keys(FICHES_2027)).toContain("fine-tuning-vs-rag");
    expect(THEMES.map((t) => t.slug)).toContain("general");
    expect(new Set(temoins.map((t) => t.gabarit)).size).toBe(temoins.length);
  });
});

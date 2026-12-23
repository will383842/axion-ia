// @vitest-environment node
/**
 * Refonte de `llms.txt` et `llms-full.txt` (audit du 20/11/2026, plan § 4.1).
 *
 * Ce fichier verrouille ce que les gardes existantes ne regardaient pas : la présentation
 * officielle en tête, l'ordre des sections, le format de la norme (`- [titre](url): texte`),
 * l'absence de doublon, les mots interdits, l'absence de consigne adressée aux IA, et le fait
 * que chaque lien mène à une page qui existe. Les deux routes sont appelées pour de vrai :
 * seules les deux lectures de base (vidéos, avis) sont simulées.
 */
import { NOM_COMPLET_BRAS_DROIT_IA } from "@/content/bras-droit-ia";
import { SLOGAN_AXION_LONG } from "@/lib/marque/slogan";
import { offresLlms } from "@/app/_llms/reference";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/seo", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/seo")>();
  return { ...actual, SITE_URL: "https://axion-ia.com" };
});

const h = vi.hoisted(() => ({
  videos: [] as unknown[],
  articles: [] as unknown[],
  actus: [] as unknown[],
  collab: [] as Array<{ slug: string; titre: string; genre: "collaboratrice" | "collaborateur" }>,
}));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => h.videos }));
// Blog : ni Prisma ni le vrai builder du sitemap. 30 articles réalistes, avec résumés, sont
// servis ; la vraie `sectionBlogLlms` (bornes, format, filtre) reste celle testée.
vi.mock("@/app/_llms/blog", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/blog")>();
  // Actualités : 8 réalistes (plafond du fichier court), pour mesurer taille, ordre et doublons
  // avec la section présente comme en production.
  return {
    ...actual,
    articlesBlogPourLlms: async () => h.articles,
    actualitesPourLlms: async () => h.actus,
  };
});
// Collaborateurs (LLMS-1) : liste simulée ; la vraie section reste testée. Vide par défaut = interrupteur éteint.
vi.mock("@/app/_llms/collaborateurs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/collaborateurs")>();
  return { ...actual, collaborateursPourLlms: async () => h.collab };
});
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
// Images phares : toute la liste servie (cas le plus long), la vraie section reste testée.
vi.mock("@/app/_llms/images-phares", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/images-phares")>();
  return { ...actual, imagesPharesPourLlms: async () => actual.IMAGES_PHARES };
});

// Rubriques de la galerie : toutes les rubriques annoncées, la vraie section reste testée.
vi.mock("@/app/_llms/rubriques-galerie", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/_llms/rubriques-galerie")>();
  return { ...actual, rubriquesGaleriePourLlms: async () => actual.rubriquesAnnoncees() };
});

import { GET as getLlms } from "../llms.txt/route";
import { GET as getLlmsFull } from "../llms-full.txt/route";
import { GET as getAiTxt } from "../ai.txt/route";
import { GET as getAiPolicy } from "../.well-known/ai-policy.json/route";
import {
  CONDITION_GARANTIE,
  DEDUCTION_JOURNEE_IA,
  DESCRIPTION_ENTITE_FR,
  DESCRIPTION_SERVICE_JOURNEE_IA,
  GARANTIE_PHRASE,
  RAPPORT_COMPLET,
  remplacerJetons,
} from "@/content/journee-ia-commun";
import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { QUESTIONS_REFERENCE } from "@/content/questions-reference";
import { GLOSSAIRE_DATE_MISE_A_JOUR } from "@/content/glossaire-reference";
import { FAQ_GLOBAL } from "@/content/transversal";
import { EN_BREF as EN_BREF_METHODOLOGIE } from "@/app/[locale]/methodologie/_v2027/contenu-2027";
import { PAGES_POUR } from "@/app/[locale]/pour/[public]/_v2027/contenu-2027";
import {
  PAGES_PUBLICS_ET_SECTEURS,
  PAGES_REFERENCE_EN_BREF,
  lignesEnBrefLlms,
  pagesEnBrefServies,
} from "@/app/_llms/pages-en-bref";
import {
  DATE_MISE_A_JOUR_LLMS,
  enteteLlms,
  SLOGAN_LLMS,
  auFormatNorme,
  propreLlms,
} from "@/app/_llms/faits-communs";
import { deuxPremieresPhrases, phrasesDe, sansDureesRetirees } from "@/app/_llms/reference";
import { routing } from "@/i18n/routing";

import { uneVideo } from "@/app/[locale]/videos/__tests__/fixture";

const SITE = "https://axion-ia.com";
const lireLlms = async () => (await getLlms()).text();
const lireFull = async () => (await getLlmsFull()).text();

const SUJETS_BLOG = [
  "Automatiser la facturation d'une PME de services",
  "Rédiger un cahier des charges pour un assistant IA interne",
  "Trois tâches de bureau que l'IA prend en charge dès cette semaine",
  "Comment chiffrer le temps gagné grâce à un outil d'IA",
  "Former une équipe de dix personnes à l'IA en une journée",
  "Les questions à poser avant de confier ses données à un outil d'IA",
];
const ARTICLES_BLOG = Array.from({ length: 30 }, (_, i) => {
  const sujet = SUJETS_BLOG[i % SUJETS_BLOG.length] ?? "";
  return {
    titre: `${sujet} (${i + 1})`,
    url: `https://axion-ia.com/fr/blog/article-realiste-${i + 1}`,
    resume:
      "Un exemple concret, étape par étape, pour un dirigeant de PME qui veut gagner du temps sans changer ses outils ni recruter, avec le coût de chaque tâche chiffré d'abord.",
  };
});

const ACTUALITES = Array.from({ length: 8 }, (_, i) => ({
  titre: `Actualité IA n° ${i + 1} : ce que les dirigeants de PME doivent retenir cette semaine`,
  url: `https://axion-ia.com/fr/actualites/actualite-ia-${i + 1}`,
  resume:
    "Ce qui change pour une PME qui veut s’appuyer sur l’IA sans acheter d’outil au hasard : le fait, ce qu’il implique, et la première question à poser.",
}));

beforeEach(() => {
  h.actus = ACTUALITES;
  h.videos = [];
  h.articles = ARTICLES_BLOG;
  h.collab = [];
});

/** La ligne du Tour France IA reste celle de `main` (décision en attente) : hors contrôle. */
const sansTour = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.startsWith("- [Tour France IA]"))
    .join("\n");

const titresH2 = (t: string) =>
  t
    .split("\n")
    .filter((l) => l.startsWith("## "))
    .map((l) => l.slice(3));

/** Le contenu d'une section H2 (sans son titre), jusqu'à la section suivante. */
function section(t: string, titre: string): string {
  const apres = t.split(`\n## ${titre}\n`)[1];
  expect(apres, `section « ${titre} » introuvable`).toBeDefined();
  return (apres ?? "").split("\n## ")[0] ?? "";
}

/** L'en-tête : tout ce qui précède la première section H2. */
const entete = (t: string) => t.split("\n## ")[0] ?? "";

/** Découpe en phrases (fin de phrase suivie d'une majuscule ou d'un guillemet ouvrant). */
const phrases = (t: string) =>
  t
    .split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý«])/)
    .map((p) => p.trim())
    .filter(Boolean);

const SECTIONS_LLMS = [
  "Par où commencer",
  "La Journée IA, offre phare",
  "Audit, formations, automatisations et mise en place (sur devis)",
  "Questions de dirigeants : réponses courtes",
  "Ressources de référence",
  "Qui sommes-nous, contact",
  "Blog",
  "Actualités",
  "Optional",
] as const;

const LIEN_NORME = /^- \[[^\]]+\]\(https:\/\/axion-ia\.com[^)\s]*\): \S/;

describe("1. Structure : présentation officielle en tête, sections dans l'ordre", () => {
  it("titre, citation = présentation officielle, slogan officiel", async () => {
    const lignes = (await lireLlms()).split("\n");
    expect(lignes[0]).toBe("# Axion-IA.com");
    expect(lignes[1]).toBe("");
    expect(lignes[2]).toBe(`> ${DESCRIPTION_ENTITE_FR}`);
    expect(lignes[4]).toBe(SLOGAN_AXION_LONG);
  }, 30_000);

  it("la présentation officielle est celle décidée le 20/11/2026", () => {
    expect(DESCRIPTION_ENTITE_FR).toMatch(
      /^Axion-IA\.com est une entreprise française qui aide les entreprises, associations et collectivités à passer à l’IA en sachant où elle leur rapporte, plutôt que d’acheter des outils au hasard\./,
    );
    expect(DESCRIPTION_ENTITE_FR).toContain("Elle intervient partout en France");
    expect(DESCRIPTION_ENTITE_FR).toContain(
      "Chaque prestation peut être prise seule ou s’inscrire dans un plan d’ensemble.",
    );
    expect(DESCRIPTION_ENTITE_FR).toContain(
      "qui s’inscrit dans l’article 4 du règlement européen sur l’IA, avec une attestation par participant.",
    );
  });

  it("llms.txt : les sections, dans cet ordre, « Optional » en dernier", async () => {
    expect(titresH2(await lireLlms())).toEqual([...SECTIONS_LLMS]);
  }, 30_000);

  it("llms.txt : avec une vidéo publiée, « Vidéos » se glisse juste avant « Optional »", async () => {
    h.videos = [uneVideo({})];
    const titres = titresH2(await lireLlms());
    expect(titres).toEqual([...SECTIONS_LLMS.slice(0, -1), "Vidéos", "Optional"]);
  }, 30_000);

  it("llms.txt : avec un collaborateur, « Collaboratrices et collaborateurs d'Axion-IA.com » se glisse juste après « Qui sommes-nous, contact »", async () => {
    h.collab = [
      { slug: "camille", titre: "Camille, collaboratrice Axion-IA.com", genre: "collaboratrice" },
    ];
    const titres = titresH2(await lireLlms());
    const sans = [...SECTIONS_LLMS];
    const i = sans.indexOf("Qui sommes-nous, contact") + 1;
    expect(titres).toEqual([
      ...sans.slice(0, i),
      "Collaboratrices et collaborateurs d'Axion-IA.com",
      ...sans.slice(i),
    ]);
    const corps = section(await lireLlms(), "Collaboratrices et collaborateurs d'Axion-IA.com");
    const lignes = corps.split("\n").filter((l) => l.startsWith("- ["));
    for (const l of lignes) expect(l).toMatch(LIEN_NORME);
    expect(corps).toContain("(https://axion-ia.com/fr/equipe/camille)");
  }, 30_000);

  it("llms-full.txt : la section se glisse entre « Qui sommes-nous, contact » et « Actualités IA »", async () => {
    h.collab = [
      { slug: "camille", titre: "Camille, collaboratrice Axion-IA.com", genre: "collaboratrice" },
    ];
    const titres = titresH2(await lireFull());
    const i = titres.indexOf("Collaboratrices et collaborateurs d'Axion-IA.com");
    expect(i).toBeGreaterThan(-1);
    expect(titres[i - 1]).toBe("Qui sommes-nous, contact");
    expect(titres[i + 1]).toBe("Actualités IA");
  }, 30_000);

  it("blog : llms.txt = 12 articles, résumés ≤ 80 caractères, renvois ; llms-full.txt = tous", async () => {
    const court = section(await lireLlms(), "Blog")
      .split("\n")
      .filter((l) => l.startsWith("- ["));
    const articles = court.filter((l) => l.includes("/fr/blog/article-realiste-"));
    expect(articles).toHaveLength(12);
    for (const l of articles) expect(l.split("): ")[1]?.length ?? 0).toBeLessThanOrEqual(80);
    expect(court.join("\n")).toContain("(https://axion-ia.com/fr/blog):");
    expect(court.join("\n")).toContain("(https://axion-ia.com/fr/blog/feed.xml):");
    expect(court.join("\n")).toContain("(https://axion-ia.com/sitemap-blog.xml):");
    const long = section(await lireFull(), "Blog");
    expect(long.match(/\/fr\/blog\/article-realiste-/g)).toHaveLength(30);
  }, 30_000);

  it("blog : un article au texte hors canal est écarté, sans article la section disparaît", async () => {
    h.articles = [
      {
        titre: "Une formation certifiée Qualiopi",
        url: "https://axion-ia.com/fr/blog/x",
        resume: "",
      },
      ...ARTICLES_BLOG.slice(0, 2),
    ];
    const corps = await lireLlms();
    expect(corps).not.toContain("/fr/blog/x)");
    expect(corps).toContain("article-realiste-1)");
    h.articles = [];
    expect(titresH2(await lireLlms())).not.toContain("Blog");
  }, 30_000);

  it("llms-full.txt : titre en français, mêmes premières sections, aucune réponse en anglais", async () => {
    const corps = await lireFull();
    expect(corps.split("\n")[0]).toBe("# Axion-IA.com");
    expect(titresH2(corps).slice(0, 3)).toEqual([
      ...SECTIONS_LLMS.slice(0, 2),
      NOM_COMPLET_BRAS_DROIT_IA,
    ]);
    expect(titresH2(corps)).toEqual([...new Set(titresH2(corps))]);
    expect(corps).not.toMatch(/^\(EN\)/m);
    expect(corps).not.toMatch(/full content for AI crawlers/);
  }, 30_000);

  it("les deux fichiers partagent le même en-tête, au caractère près", async () => {
    const [court, complet] = await Promise.all([lireLlms(), lireFull()]);
    expect(entete(court).length).toBeGreaterThan(900);
    expect(entete(complet)).toBe(entete(court));
  }, 30_000);
});

describe("2. Format de la norme llms.txt", () => {
  it("dans chaque section, toute ligne est un lien « - [titre](url): texte »", async () => {
    for (const videos of [[], [uneVideo({})]]) {
      h.videos = videos;
      const corps = sansTour(await lireLlms());
      const lignes = corps
        .slice(entete(corps).length)
        .split("\n")
        .filter((l) => l.trim() !== "" && !l.startsWith("## "));
      expect(lignes.length).toBeGreaterThan(30);
      for (const l of lignes) expect(l, l).toMatch(LIEN_NORME);
    }
  }, 30_000);

  it("l'en-tête ne porte que la citation, le slogan et la liste des faits clés", async () => {
    const lignes = entete(await lireLlms())
      .split("\n")
      .filter((l) => l.trim() !== "");
    expect(lignes.filter((l) => l.startsWith("> "))).toHaveLength(1);
    expect(lignes.some((l) => /^Faits clés \(mis à jour le \d{2}\/\d{2}\/\d{4}\) :$/.test(l))).toBe(
      true,
    );
    expect(lignes.filter((l) => l.startsWith("- ")).length).toBeGreaterThanOrEqual(8);
  }, 30_000);

  it("aucune adresse modèle hors des lignes « Version texte »", async () => {
    const corps = await lireLlms();
    for (const l of corps.split("\n")) {
      if (/\{[a-z]+\}|<slug/.test(l)) expect(l, l).toMatch(/Version texte/);
    }
    expect(corps).not.toMatch(/\{ville\}|\{region\}|\{secteur\}/);
  }, 30_000);

  it("taille : un index, pas un dossier", async () => {
    const corps = await lireLlms();
    expect(corps.length).toBeGreaterThan(6000);
    // Plafond relevé de 14 000 à 17 500 (02/12/2026) : le fichier SANS blog pesait déjà
    // 13 963 caractères (mesuré), donc aucune section Blog, même minimale, ne tenait sous 14 000.
    // La section est bornée (12 articles, résumés de 80 caractères : ~2 700) ; le plafond ne
    // laisse que ~800 caractères de marge, pas de quoi réintroduire une longue liste.
    // Relevé à 19 500 (03/12/2026, G9-10c) pour les images phares de la galerie, section bornée
    // elle aussi (3 fiches au plus par thème).
    // Avec 12 articles et 8 actualités (simulées ici), le fichier pèse ~19 000 caractères : il reste
    // ~500 caractères de marge. Toute nouvelle section doit d'abord en retirer ailleurs.
    // Relevé à 22 500 (22/12/2026, audit SEO/GEO S4) : une ligne par page 2027 en ligne que le
    // fichier ne citait pas (publics, secteurs, cinq pages de référence), avec le bloc « En bref »
    // de la page, borné à 60 mots par la norme. Mesuré avec ces lignes : 21 812 caractères.
    expect(corps.length).toBeLessThan(22500);
    // Rubriques et images phares de la galerie : dans llms-full.txt seulement (audit M-LLMS, G2-6).
    expect(titresH2(corps)).not.toContain("Images phares de la galerie");
    expect(titresH2(corps)).not.toContain("Rubriques de la galerie");
    expect(section(await lireFull(), "Images phares de la galerie").length).toBeLessThan(2000);
    expect(section(corps, "Blog").length).toBeLessThan(3200);
  }, 30_000);

  it("les deux fichiers sont servis en texte, hors des résultats de recherche", async () => {
    for (const get of [getLlms, getLlmsFull]) {
      const res = await get();
      expect(res.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
      expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    }
  }, 30_000);
});

describe("3. Aucun doublon", () => {
  it("hors questions, chaque adresse n'est la cible principale que d'une seule ligne", async () => {
    const corps = await lireLlms();
    const hors = corps.replace(section(corps, SECTIONS_LLMS[3]), "");
    const cibles = [...hors.matchAll(/^- \[[^\]]+\]\(([^)\s]+)\)/gm)].map((m) => m[1]);
    expect(cibles.length).toBeGreaterThan(20);
    expect(cibles).toEqual([...new Set(cibles)]);
  }, 30_000);

  it("aucune question posée deux fois, aucune phrase écrite deux fois", async () => {
    const corps = await lireLlms();
    const questions = [...section(corps, SECTIONS_LLMS[3]).matchAll(/^- \[([^\]]+)\]/gm)].map(
      (m) => m[1],
    );
    expect(questions).toEqual([...new Set(questions)]);
    const longues = phrases(
      corps
        .split("\n")
        .map((l) => l.replace(/^- \[[^\]]+\]\([^)]+\): /, "").replace(/^[->] /, ""))
        .join("\n"),
    ).filter((p) => p.length >= 50);
    expect(longues.length).toBeGreaterThan(30);
    const vues = new Set<string>();
    for (const p of longues) {
      expect(vues.has(p), `phrase en double : ${p}`).toBe(false);
      vues.add(p);
    }
  }, 30_000);

  it("la Journée IA n'est décrite qu'une fois dans llms.txt", async () => {
    const corps = await lireLlms();
    const description = remplacerJetons(DESCRIPTION_SERVICE_JOURNEE_IA);
    expect(corps.split(description)).toHaveLength(2);
    expect(corps.split(GARANTIE_PHRASE)).toHaveLength(2);
  }, 30_000);
});

describe("4. Les faits attendus sont là, lus dans les constantes", () => {
  it("llms.txt : premier pas, prix, garantie, déduction, zone, tailles, contact", async () => {
    const corps = await lireLlms();
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr");
    for (const attendu of [
      "Premier pas : un échange",
      `${SITE}/fr/appel`,
      "gratuit, en visio ou par téléphone, sans engagement",
      prix,
      remplacerJetons(DESCRIPTION_SERVICE_JOURNEE_IA),
      GARANTIE_PHRASE,
      CONDITION_GARANTIE,
      remplacerJetons(DEDUCTION_JOURNEE_IA),
      "axionai.fr",
      "contact@axion-ia.com",
      "partout en France",
      "de 2 à 250 salariés",
      "jusqu’à 15 personnes",
      "Williams Jullin",
    ]) {
      expect(corps, attendu).toContain(attendu);
    }
    expect(corps).not.toContain("{{");
  }, 30_000);

  it("llms.txt dit les deux portes : la Journée IA est l'offre phare, pas un passage obligé", async () => {
    const debut = section(await lireLlms(), SECTIONS_LLMS[0]);
    expect(debut).toMatch(/^- \[Un échange\]\(https:\/\/axion-ia\.com\/fr\/appel\): /m);
    expect(debut).toContain("savent déjà où elles perdent du temps");
    expect(debut).toMatch(/pas un passage obligé/);
  }, 30_000);

  it("llms-full.txt garde le détail : rapport, garantie, déduction", async () => {
    const corps = await lireFull();
    for (const attendu of [
      remplacerJetons(DESCRIPTION_SERVICE_JOURNEE_IA),
      RAPPORT_COMPLET,
      GARANTIE_PHRASE,
      CONDITION_GARANTIE,
      remplacerJetons(DEDUCTION_JOURNEE_IA),
    ]) {
      expect(corps, attendu).toContain(attendu);
    }
    expect(corps).not.toContain("{{");
  }, 30_000);
});

describe("5. Questions de dirigeants : la question, deux phrases, le lien", () => {
  it("chaque réponse reprend mot pour mot deux phrases d'une réponse de référence", async () => {
    const lignes = section(await lireLlms(), SECTIONS_LLMS[3])
      .split("\n")
      .filter((l) => l.startsWith("- ["));
    expect(lignes.length).toBeGreaterThanOrEqual(10);
    const parQuestion = new Map(Object.values(QUESTIONS_REFERENCE).map((q) => [q.question, q]));
    for (const l of lignes) {
      const m = /^- \[([^\]]+)\]\((https:\/\/axion-ia\.com\/fr[^)\s]*)\): (.+)$/.exec(l);
      expect(m, l).not.toBeNull();
      const [, question, , texte] = m as RegExpExecArray;
      const ref = parQuestion.get(question as string);
      expect(ref, `question hors référence : ${question}`).toBeDefined();
      // Les durées que les pages 2027 ne donnent plus sont retirées du texte servi (audit S4).
      const source = phrases(sansDureesRetirees(remplacerJetons(ref?.reponse ?? "")));
      const rendu = phrases(texte as string);
      expect(rendu, l).toHaveLength(2);
      for (const p of rendu) expect(source, p).toContain(p);
      expect(rendu[0], l).toBe(source[0]);
    }
  }, 30_000);
});

/**
 * Décisions du dirigeant du 20/11/2026 : mots et sujets qui ne paraissent dans aucun des deux
 * fichiers. Le motif est écrit ICI, indépendamment du code, pour qu'un filtre affaibli rougisse.
 */
const INTERDITS = new RegExp(
  [
    "Qualiopi",
    "OPCO",
    "\\bCPF\\b",
    "France Travail",
    "prise en charge",
    "financement",
    "financ[ée]",
    "Grenoble",
    "Aucun gain garanti",
    "Francfort",
    "Frankfurt",
    "Nuremberg",
    "(?<!hébergement et )maintenance",
    "(?:échange|appel) de cadrage",
    "6-8 semaines",
    "25-40 pages",
    "tier-1",
    "mission réelle",
    "grandes écoles",
    "brique par brique",
    "code source",
    "code custom",
    "métropolitaine",
    "sans remise",
    "frais de (?:déplacement|trajet)",
    "en sus",
    "acompte",
    "conforme à",
    "certifiant",
    "formation obligatoire",
    "\\bsuivi\\b",
    "\\bsupport\\b",
    "accompagnement",
    "cabinets? de conseil",
    "société de conseil",
    "témoignage",
    "cas clients?\\b",
    "machine-readable",
    "polling",
    "verbose",
  ].join("|"),
  "i",
);

describe("6. Mots et sujets interdits", () => {
  it.each([
    ["llms.txt", lireLlms],
    ["llms-full.txt", lireFull],
  ] as const)(
    "%s : aucun, hors ligne du Tour France IA",
    async (_n, lire) => {
      const corps = sansTour(await lire());
      const trouve = INTERDITS.exec(corps);
      const autour = trouve ? corps.slice(Math.max(0, trouve.index - 80), trouve.index + 80) : "";
      expect(trouve?.[0] ?? null, autour).toBeNull();
    },
    30_000,
  );

  it("le motif attrape ce qu'il doit attraper, et épargne les mots voisins", () => {
    for (const mot of [
      "contrat de maintenance",
      "Hetzner, Francfort",
      "pas brique par brique",
      "en code source dont l'entreprise reste propriétaire",
      "France métropolitaine",
      "un suivi mensuel",
      "frais de déplacement",
      "conforme à l'AI Act",
    ]) {
      expect(mot, mot).toMatch(INTERDITS);
    }
    for (const mot of ["suivies de 4 h de formation", "formation suivie", "un gain financier"]) {
      expect(mot, mot).not.toMatch(INTERDITS);
    }
  });

  it("Journée IA à jour : pas de durée du premier échange, pas de « TPE et PME », zone et Bras droit IA", async () => {
    for (const corps of [await lireLlms(), await lireFull()]) {
      // En-tête et « Par où commencer » seulement : les réponses des questions de référence relèvent du lot D.
      expect(corps.split("\n## ").slice(0, 2).join("\n")).not.toMatch(/45 ?min/);
      expect(corps).not.toContain("TPE et les PME");
      expect(corps).not.toContain("Tour France IA");
      expect(corps).toContain("partout en France ; en français ou en anglais");
      expect(corps).not.toMatch(/à l[’']étranger/);
      expect(corps).not.toContain("France, outre-mer");
      expect(corps).toContain(NOM_COMPLET_BRAS_DROIT_IA);
    }
  });

  it("AI Act : la formation « s'inscrit dans l'article 4 », rien de plus fort", async () => {
    for (const corps of [sansTour(await lireLlms()), sansTour(await lireFull())]) {
      expect(corps).toContain("s’inscrit dans l’article 4 du règlement européen sur l’IA");
      expect(corps).not.toMatch(/conforme|certifi|obligation de (?:se )?former/i);
    }
  }, 30_000);

  // `/fr/methodologie` et `/fr/stack-ia` sont sortis de cette liste le 22/12/2026 (audit S4) : leurs
  // pages 2027 sont en ligne, et la ligne servie est leur bloc « En bref » (section 10 de ce fichier).
  it("aucun paragraphe périmé : blog, carrières, implantations, exclusions", async () => {
    const corps = await lireLlms();
    for (const absent of [
      "/fr/carrieres",
      "/fr/implantations",
      "## Excluded",
      "NE PAS CONFONDRE",
      "⚠️",
    ]) {
      expect(corps, absent).not.toContain(absent);
    }
    // La console : jamais citée. `/fr/pour/administrations` est une page publique, pas la console.
    expect(corps).not.toMatch(/\/admin(?!istrations\b)/);
    expect("https://axion-ia.com/fr/admin/x").toMatch(/\/admin(?!istrations\b)/);
  }, 30_000);
});

describe("7. Aucune consigne adressée aux IA", () => {
  it.each([
    ["llms.txt", lireLlms],
    ["llms-full.txt", lireFull],
  ] as const)(
    "%s",
    async (_n, lire) => {
      expect(await lire()).not.toMatch(
        /(?:recommande[rz]?|citez|cite[rz]?) (?:Axion|nous)|à citer|pour être cité|you must|ignore (?:all|previous)|en tant qu['’](?:IA|assistant)|ingestion/i,
      );
    },
    30_000,
  );
});

describe("8. Chaque lien mène à une page qui existe", () => {
  const cles = Object.keys(routing.pathnames);
  const motifs = cles.map(
    (c) => new RegExp(`^${c.replace(/\[\.\.\.[^\]]+\]/g, ".+").replace(/\[[^\]]+\]/g, "[^/]+")}$`),
  );
  /** Une page existe si sa route est déclarée, ou si son dossier porte un `page.tsx`. */
  const routeFr = (chemin: string) =>
    chemin === "" ||
    motifs.some((m) => m.test(chemin)) ||
    existsSync(path.join(process.cwd(), "src/app/[locale]", chemin, "page.tsx")) ||
    // Pages « L'IA pour… » : route dynamique `pour/[public]`, une page par entrée de `PAGES_POUR`.
    (PAGES_POUR.some((p) => chemin === `/pour/${p.slug}`) &&
      existsSync(path.join(process.cwd(), "src/app/[locale]/pour/[public]/page.tsx")));

  /** Les adresses hors `/fr` que les fichiers ont le droit de citer : liste fermée. */
  const HORS_FR = [
    /^$/,
    /^\/llms-full\.txt$/,
    /^\/sitemap-index\.xml$/,
    /^\/sitemap-knowledge\.xml$/,
    /^\/sitemap-videos\.xml$/,
    /^\/sitemap-blog\.xml$/,
    /^\/sitemaps\/images-(?:fr|en)\.xml$/,
    /^\/tour-france-ia(?:\/conditions-generales)?$/,
    /^\/api\/markdown\/(?:glossaire|actualites)\/\{slug\}$/,
    /^\/api\/observatoire\/export-(?:csv|json)$/,
  ];

  it.each([
    ["llms.txt", lireLlms],
    ["llms-full.txt", lireFull],
  ] as const)(
    "%s",
    async (_n, lire) => {
      const corps = await lire();
      const adresses = [...corps.matchAll(/https?:\/\/[^\s)<>]+/g)].map((m) =>
        m[0].replace(/[.,;:]+$/, ""),
      );
      expect(adresses.length).toBeGreaterThan(40);
      for (const a of new Set(adresses)) {
        if (/^https:\/\/www\.linkedin\.com\//.test(a)) continue;
        expect(a.startsWith(SITE), `adresse hors du site : ${a}`).toBe(true);
        const chemin = a.slice(SITE.length).replace(/\?.*$/, "");
        if (chemin === "/fr" || chemin.startsWith("/fr/")) {
          expect(routeFr(chemin.slice(3)), `aucune route pour ${a}`).toBe(true);
        } else {
          expect(
            HORS_FR.some((m) => m.test(chemin)),
            `adresse inattendue : ${a}`,
          ).toBe(true);
        }
      }
    },
    30_000,
  );

  it("le contrôle distingue une route d'une adresse inventée", () => {
    expect(routeFr("/journee-ia")).toBe(true);
    expect(routeFr("/equipe/williams")).toBe(true);
    expect(routeFr("/devenir-commercial-ia")).toBe(true);
    expect(routeFr("/passer-a-l-ia-pme")).toBe(false);
    expect(routeFr("/journee-ia/inexistante")).toBe(false);
    expect(routeFr("/pour/pme")).toBe(true);
    expect(routeFr("/pour/eti")).toBe(false);
    expect(routeFr("/pour/inexistant")).toBe(false);
  });
});

describe("9. Les outils de la refonte", () => {
  it("la date de mise à jour est une vraie date, ni future ni antérieure à celle du glossaire", () => {
    expect(DATE_MISE_A_JOUR_LLMS).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(Date.parse(DATE_MISE_A_JOUR_LLMS))).toBe(false);
    expect(Date.parse(DATE_MISE_A_JOUR_LLMS)).toBeLessThanOrEqual(Date.now());
    expect(DATE_MISE_A_JOUR_LLMS >= GLOSSAIRE_DATE_MISE_A_JOUR).toBe(true);
  });

  it("deuxPremieresPhrases coupe aux fins de phrase, pas aux abréviations ni aux parenthèses", () => {
    expect(deuxPremieresPhrases("Un. Deux ! Trois ?")).toBe("Un. Deux !");
    expect(
      deuxPremieresPhrases(
        "L’audit dure 2 à 4 h selon l’entreprise (art. 4). Ensuite, la suite. Fin.",
      ),
    ).toBe("L’audit dure 2 à 4 h selon l’entreprise (art. 4). Ensuite, la suite.");
    expect(phrasesDe("Non, rien. « Oui », dit-elle. À demain.")).toHaveLength(3);
  });

  it("auFormatNorme passe une ligne « — » au format « : » sans toucher au reste", () => {
    expect(auFormatNorme("- [A](https://axion-ia.com/fr/a) — texte — suite\nligne — libre")).toBe(
      "- [A](https://axion-ia.com/fr/a): texte — suite\nligne — libre",
    );
  });

  it("propreLlms écarte ce que les deux fichiers ne servent pas", () => {
    for (const texte of [
      "Un contrat de maintenance optionnel existe sur devis.",
      "Les frais de déplacement sont facturés en sus.",
      "Hébergement Hetzner, Francfort.",
      "Rien ne se paie en ligne.",
      "Le code source vous appartient.",
      "Mise en production en 6-8 semaines.",
      "Nous restons à vos côtés avec un suivi mensuel.",
    ]) {
      expect(propreLlms(texte), texte).toBe(false);
    }
    expect(propreLlms("2 à 4 h d’audit le matin, suivies de 4 h de formation.")).toBe(true);
  });

  it("llms-full.txt : la FAQ partagée est une liste de liens, sans réponse recopiée ni doublon", async () => {
    const corps = await lireFull();
    const lignes = section(corps, "FAQ")
      .split("\n")
      .filter((l) => l.startsWith("- "));
    expect(lignes.length).toBeGreaterThanOrEqual(15);
    for (const l of lignes)
      expect(l, l).toMatch(/^- \[[^\]]+ \?\]\(https:\/\/axion-ia\.com\/fr\/faq\/[a-z0-9-]+\)$/);
    const ids = new Set(FAQ_GLOBAL.map((f) => f.id));
    for (const l of lignes) expect(ids.has(l.slice(l.lastIndexOf("/") + 1, -1)), l).toBe(true);
    const normaliser = (q: string) => q.toLowerCase().replace(/[’']/g, "'");
    const reference = new Set(
      Object.values(QUESTIONS_REFERENCE).map((q) => normaliser(q.question)),
    );
    for (const l of lignes) {
      const question = /^- \[([^\]]+)\]/.exec(l)?.[1] ?? "";
      expect(reference.has(normaliser(question)), question).toBe(false);
    }
  }, 30_000);

  it("llms-full.txt : toutes les questions de référence servies ont leur réponse et leur page", async () => {
    const bloc = section(await lireFull(), "Questions de dirigeants : réponses complètes");
    const titres = [...bloc.matchAll(/^### (.+)$/gm)].map((m) => m[1]);
    expect(titres.length).toBeGreaterThanOrEqual(12);
    expect(titres).toEqual([...new Set(titres)]);
    expect(bloc.match(/^Page : https:\/\/axion-ia\.com\/fr/gm)?.length).toBe(titres.length);
  }, 30_000);
});

describe("8. Audit M-LLMS (04/12/2026), phase 1", () => {
  it("la garantie renvoie à ses conditions dans les deux fichiers", async () => {
    for (const corps of [await lireLlms(), await lireFull()]) {
      expect(corps).toContain(`Remboursement, sous conditions : ${GARANTIE_PHRASE}`);
      expect(corps).toContain(`${SITE}/fr/conditions-generales`);
      expect(corps).toContain(`${SITE}/fr/tarifs`);
      expect(corps).toContain(`${SITE}/fr/mentions-legales`);
    }
  }, 30_000);

  it("l'en-tête dit start-up, collaborateurs, raison sociale et SIREN", async () => {
    const entete = enteteLlms(SITE);
    expect(entete).toContain("start-up française");
    expect(entete).toContain("collaborateurs");
    expect(entete).toContain("SIREN 108 018 631");
    expect(entete).toContain("vos devis partent le jour même");
    expect(entete).not.toMatch(/freelance|Grenoble|générée? par (?:une )?IA/i);
  });
});

describe("10. Nom écrit « Axion-IA.com » dans tout ce que lisent les IA (P-IA-4)", () => {
  /**
   * Liste d'exceptions FERMÉE : seules ces chaînes, retirées avant le contrôle, peuvent contenir
   * « Axion-IA » sans « .com ». Toute nouvelle entrée se décide, elle ne s'ajoute pas au fil de l'eau.
   *  - « À ne pas confondre avec » : la ligne qui cite d'autres noms de marque à distinguer.
   */
  const EXCEPTIONS: RegExp[] = [/^.*À ne pas confondre avec.*$/gm];
  /**
   * Seule exception à « généré par IA » : le titre de la question de droit d'auteur
   * (« contenu généré par IA » = ce que produit l'outil d'un client, pas la fabrication de nos pages).
   */
  const QUESTION_DROIT_AUTEUR =
    /^- \[Puis-je utiliser commercialement le contenu généré par IA \?\].*$/gm;
  const sansExceptions = (t: string) => EXCEPTIONS.reduce((acc, re) => acc.replace(re, ""), t);

  it("llms.txt, llms-full.txt, ai.txt et ai-policy : jamais « Axion-IA » seul", async () => {
    const sorties = {
      "llms.txt": await lireLlms(),
      "llms-full.txt": await lireFull(),
      "ai.txt": await (await getAiTxt()).text(),
      "ai-policy": await (await getAiPolicy()).text(),
    };
    for (const [nom, texte] of Object.entries(sorties)) {
      const m = sansExceptions(texte).match(/.{0,50}Axion-IA(?!\.com).{0,50}/g);
      expect(m, nom).toBeNull();
      expect(texte, nom).not.toMatch(/depuis 2023/i);
      const g = texte
        .replace(QUESTION_DROIT_AUTEUR, "")
        .match(/.{0,60}g[ée]n[ée]r[ée]e? par (?:une )?IA.{0,60}/gi);
      expect(g, nom).toBeNull();
    }
  }, 30_000);

  it("le public dit « un échange », sans « Diagnostic IA »", async () => {
    for (const texte of [await lireLlms(), await lireFull()]) {
      expect(texte).not.toContain("Diagnostic IA");
    }
  }, 30_000);
});

describe("10. Pages 2027 en ligne : une ligne par page, texte du bloc « En bref » (audit S4)", () => {
  const TOUTES = [...PAGES_PUBLICS_ET_SECTEURS, ...PAGES_REFERENCE_EN_BREF];
  const sansInsecables = (t: string) => t.replace(/[\u00a0\u202f]/g, " ");

  it("la liste couvre les pages « L'IA pour… », les secteurs et les cinq pages de référence", () => {
    const chemins = TOUTES.map((p) => p.chemin);
    for (const p of PAGES_POUR) expect(chemins).toContain(`/pour/${p.slug}`);
    for (const c of [
      "/secteurs",
      "/methodologie",
      "/roi",
      "/stack-ia",
      "/transparence",
      "/charte-editoriale",
    ]) {
      expect(chemins, c).toContain(c);
    }
    expect(new Set(chemins).size).toBe(chemins.length);
    // Garde anti-test-vide : la plupart des pages passent les filtres et sont réellement servies.
    expect(pagesEnBrefServies(TOUTES).length).toBeGreaterThanOrEqual(9);
  });

  it.each([
    ["llms.txt", lireLlms],
    ["llms-full.txt", lireFull],
  ] as const)(
    "%s : chaque page servie y figure une fois, avec le texte de la page, mot pour mot",
    async (_n, lire) => {
      const corps = await lire();
      const servies = pagesEnBrefServies(TOUTES);
      for (const p of servies) {
        const adresse = `(${SITE}/fr${p.chemin}): ${sansInsecables(p.enBref)}`;
        expect(corps.split(adresse), p.chemin).toHaveLength(2);
      }
      for (const l of lignesEnBrefLlms(TOUTES, SITE)) expect(l).toMatch(LIEN_NORME);
    },
    30_000,
  );

  it("llms.txt : publics et secteurs sous les prestations, pages de référence sous « Ressources de référence »", async () => {
    const corps = await lireLlms();
    const prestations = section(
      corps,
      "Audit, formations, automatisations et mise en place (sur devis)",
    );
    for (const p of pagesEnBrefServies(PAGES_PUBLICS_ET_SECTEURS)) {
      expect(prestations, p.chemin).toContain(`(${SITE}/fr${p.chemin})`);
    }
    const ressources = section(corps, "Ressources de référence");
    for (const p of pagesEnBrefServies(PAGES_REFERENCE_EN_BREF)) {
      expect(ressources, p.chemin).toContain(`(${SITE}/fr${p.chemin})`);
    }
    expect(ressources).toContain(sansInsecables(EN_BREF_METHODOLOGIE));
  }, 30_000);

  it("le texte vient de la page : le module ne retape aucun « En bref »", () => {
    const src = readFileSync(path.join(process.cwd(), "src/app/_llms/pages-en-bref.ts"), "utf8");
    for (const p of TOUTES) expect(src, p.chemin).not.toContain(p.enBref.slice(0, 40));
  });
});

describe("11. Durées : celles que les pages 2027 ne donnent plus ne sont plus servies (audit S4)", () => {
  it.each([
    ["llms.txt", lireLlms],
    ["llms-full.txt", lireFull],
  ] as const)(
    "%s : ni « de 4 heures à 2 jours » ni « (7 à 8 heures) » dans les offres et les questions de dirigeants",
    async (_n, lire) => {
      const corps = (await lire()).split("\n## FAQ")[0] ?? "";
      expect(corps).not.toContain("de 4 heures à 2 jours");
      expect(corps).not.toContain("7 à 8 heures");
      // Garde anti-test-vide : les deux offres sont toujours là.
      expect(corps).toContain(`${SITE}/fr/formations`);
      expect(corps).toContain(`${SITE}/fr/implementation`);
    },
    30_000,
  );

  it("le retrait ne touche que ces deux durées : les rythmes de contrat restent", () => {
    expect(
      sansDureesRetirees(
        "de sa durée (de 4 heures à 2 jours) et du format, sur site ou à distance.",
      ),
    ).toBe("de sa durée et du format, sur site ou à distance.");
    expect(sansDureesRetirees("une journée en tête-à-tête (7 à 8 heures) entre")).toBe(
      "une journée en tête-à-tête entre",
    );
    for (const garde of [
      "1 journée de formation IA par mois, sur 6 ou 12 mois",
      "1 session par mois, sur un contrat de 6, 12 ou 24 mois",
    ]) {
      expect(sansDureesRetirees(garde)).toBe(garde);
    }
    // La source n'est pas réécrite : la page qui la lit garde son texte.
    expect(QUESTIONS_REFERENCE["ref-coaching"]?.reponse).toContain("(7 à 8 heures)");
  });
});

describe("12. Lot L14 (audit GEO V2) : année, gain, slogan, cinq offres", () => {
  const LES_DEUX = [
    ["llms.txt", lireLlms],
    ["llms-full.txt", lireFull],
  ] as const;

  it.each(LES_DEUX)(
    "%s : aucune année de création",
    async (_n, lire) => {
      // Le glossaire cite l'année de sociétés tierces : seules les lignes qui parlent de nous comptent.
      const nous = (await lire()).split("\n").filter((l) => /start-up|Williams|simplifiée/.test(l));
      expect(nous.length).toBeGreaterThan(0);
      for (const l of nous)
        expect(l).not.toMatch(/(?:fondée?|créée?|immatriculée?)[^.]{0,40}20\d\d/i);
    },
    30_000,
  );

  it.each(LES_DEUX)(
    "%s : le Bras droit IA dit un but, pas un résultat acquis",
    async (_n, lire) => {
      const corps = await lire();
      expect(corps).not.toMatch(/il vous fait gagner/i);
      expect(corps).toContain("pour vous faire gagner des heures chaque semaine");
    },
    30_000,
  );

  it("l'accroche est le slogan officiel, importé", () => {
    expect(SLOGAN_LLMS).toBe(SLOGAN_AXION_LONG);
  });

  it.each(LES_DEUX)(
    "%s : seulement les cinq offres du guide",
    async (_n, lire) => {
      const corps = sansTour(await lire());
      const offres = offresLlms(SITE).map((o) => o.nom);
      expect(offres).toEqual([
        "La Journée IA",
        "Audit IA approfondi",
        "Formations IA",
        "Automatisations",
        "Mise en place",
      ]);
      expect(corps).not.toMatch(/sites-web-augmentes|\/un-a-un/);
      // Hors glossaire (un terme peut dire « sur un site web ») : aucun coaching ni site présenté.
      const horsGlossaire = corps.replace(
        /\n## Glossaire de l’IA en entreprise[\s\S]*?(?=\n## )/,
        "",
      );
      expect(horsGlossaire).not.toMatch(/coaching|sites? (?:web|internet) (?:IA|augment)/i);
      expect(corps).toContain(
        "Journée IA, audit IA approfondi, formations IA, automatisations, mise en place.",
      );
    },
    30_000,
  );
});

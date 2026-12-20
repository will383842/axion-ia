/**
 * Articles d'exemple des sept gabarits v2027, pour la page d'aperçu (`/fr/blog/apercu-gabarit/<gabarit>`).
 * Texte neutre et figé : aucun chiffre réel, aucun client, aucune donnée de l'Observatoire. La page est en
 * `noindex, nofollow` et absente du plan du site ; une pastille « Exemple » l'annonce en haut de l'article.
 */
import { bylineAuteurArticle } from "@/lib/blog/auteur-article-byline";
import type { PropsArticle2027 } from "./CorpsArticle";
import { adapterGabarit2027, gabarit2027, type Gabarit2027 } from "./gabarits-2027";

const P =
  "Une petite équipe gagne du temps quand chaque tâche répétitive a un responsable, un outil et une règle simple. Ce texte sert à contrôler la mise en page.";

const TABLE_OUI_NON =
  '<table><caption>Les deux options, point par point</caption><thead><tr><th scope="col">Critère</th><th scope="col">Option A</th><th scope="col">Option B</th></tr></thead><tbody><tr><th scope="row">Prise en main rapide</th><td>Oui</td><td>Partiel</td></tr><tr><th scope="row">Données gardées chez vous</th><td>Partiel</td><td>Oui</td></tr><tr><th scope="row">Adapté à une petite équipe</th><td>Oui</td><td>Non</td></tr></tbody></table>';

const CORPS: Record<Gabarit2027, string> = {
  analyse: `<h2 id="le-constat">Le constat</h2><p>${P}</p><h2 id="ce-qui-change">Ce qui change</h2><p>${P}</p><h2 id="notre-lecture">Notre lecture</h2><p>${P}</p>`,
  selection: `<h2 id="option-un">Première option</h2><p>${P}</p><h2 id="option-deux">Deuxième option</h2><p>${P}</p><h2 id="option-trois">Troisième option</h2><p>${P}</p><h2 id="option-quatre">Quatrième option</h2><p>${P}</p><h2 id="tableau">Tableau de synthèse</h2>${TABLE_OUI_NON}`,
  cas: `<h2 id="la-demarche">La démarche</h2><p>${P}</p><h2 id="ce-que-l-equipe-a-appris">Ce que l’équipe a appris</h2><p>${P}</p>`,
  comparatif: `<h2 id="tableau-recapitulatif">Tableau récapitulatif</h2>${TABLE_OUI_NON}<h2 id="quand-choisir-l-un">Quand choisir l’un ou l’autre</h2><p>${P}</p>`,
  definition: `<h2 id="definition">Définition</h2><p>Un terme d’exemple désigne une notion expliquée en une phrase, sans jargon.</p><h2 id="exemple">Exemple</h2><p>${P}</p>`,
  faq: `<h2 id="les-reponses">Les réponses</h2><p>${P}</p>`,
  chiffres: `<h2 id="trois-chiffres">Ce que disent les chiffres</h2><p>${P}</p>`,
};

const TITRES: Record<Gabarit2027, string> = {
  analyse: "Comment une petite équipe gagne du temps avec l’IA",
  selection: "Quatre familles d’outils pour gagner du temps",
  cas: "Une démarche concrète pour gagner du temps",
  comparatif: "Outil A ou Outil B : que choisir ?",
  definition: "Qu’est-ce qu’un terme d’exemple ?",
  faq: "Vos questions sur l’IA en entreprise",
  chiffres: "Les chiffres de l’IA en entreprise",
};

const FAQ = [
  { question: "Par où commencer ?", answer: "Par la tâche la plus répétitive de la semaine." },
  {
    question: "Faut-il changer d’outil ?",
    answer: "Pas forcément : on commence avec ceux que l’on a déjà.",
  },
  {
    question: "Combien de temps faut-il prévoir ?",
    answer: "Une demi-journée pour cadrer, puis quelques semaines pour installer l’habitude.",
  },
];

/** Propriétés complètes d'un article d'exemple pour `CorpsArticle2027`, avec le gabarit demandé. */
export function exempleArticle2027(code: string): PropsArticle2027 {
  const g = gabarit2027(code);
  const byline = bylineAuteurArticle("fr");
  const html = CORPS[g];
  const sommaire = [...html.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map((m) => ({
    anchor: m[1] ?? "",
    title: m[2] ?? "",
  }));
  const titre = TITRES[g];
  const pageUrl = `https://axion-ia.com/fr/blog/exemple-gabarit-${g}`;
  const sortie = adapterGabarit2027({
    code: g,
    html,
    sommaire,
    jsonLd: [],
    titre,
    pageUrl,
    categorie: "Exemple",
    tags: [],
    ville: null,
    releve: null,
    faqItems: g === "faq" ? FAQ : [],
    faqJsonLdParLaPage: true,
    dateMaj: "2026-12-19",
  });
  return {
    titre,
    chapo: "Un article d’exemple, figé, pour contrôler la mise en page de ce gabarit.",
    categorySlug: null,
    categorie: "Exemple",
    publieLe: "2026-12-19",
    majLe: "2026-12-19",
    lecture: "6 min",
    auteur: { nom: byline.nom, href: byline.href, role: byline.bio, avatarUrl: byline.avatarUrl },
    html,
    sommaire,
    essentiel:
      "Une tâche, un responsable, un outil : on commence petit et on mesure le temps rendu.",
    faqNode: null,
    photo: null,
    jsonLd: [],
    fil: [
      { nom: "Accueil", href: "/" },
      { nom: "Blog", href: "/blog" },
      { nom: `Exemple : gabarit ${g}`, href: `/blog/apercu-gabarit/${g}` },
    ],
    sources: [],
    sourcesVerifiees: null,
    voisins: { prev: null, next: null },
    lies: [],
    markdown: null,
    complements: null,
    fin: null,
    gabarit: sortie,
  };
}

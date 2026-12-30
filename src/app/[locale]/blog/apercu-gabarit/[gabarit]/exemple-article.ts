/**
 * Articles d'exemple figés pour la page d'aperçu des gabarits : un corps par gabarit, qui porte les
 * blocs propres à ce gabarit. Contenu volontairement « pire cas » pour un téléphone : tableau large,
 * mot très long, longue adresse, listes, citation. Texte neutre : aucun chiffre ni client réel ;
 * les valeurs du relevé d'exemple (11, 22, 33, 44) sont fictives et annoncées comme telles.
 */
import type { PropsArticle2027 } from "../../_v2027/CorpsArticle";
import { auteurArticle2027 } from "../../_v2027/rendu-commun";
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";
import type { Releve } from "@/server/content-gen/blog/charger-releve";

const PHRASE =
  "Une petite équipe gagne du temps quand chaque tâche répétitive a un responsable, un outil et une règle simple. Cet exemple sert uniquement à contrôler la mise en page : il ne décrit aucun client réel.";
const P = `<p>${PHRASE}</p>`;
const LONG = `<p>${PHRASE} Lien long : <a href="https://exemple.test/un/chemin/tres/long/pour/verifier/le/retour/a/la/ligne/sur/telephone">https://exemple.test/un/chemin/tres/long/pour/verifier/le/retour/a/la/ligne/sur/telephone</a>.</p><p>Mot très long pour contrôler la coupure : Anticonstitutionnellementetinterminablementlongpourverifierlescoupuresdelignesurtelephone.</p>`;
const CITATION =
  "<blockquote><p>Une citation courte, mise en avant, pour vérifier les marges.</p></blockquote>";
const PUCES =
  "<ul><li>Premier point de liste, assez long pour passer à la ligne sur un écran de 320 pixels de large.</li><li>Deuxième point de liste.</li></ul>";
const ligne = (nom: string, ...v: string[]) =>
  `<tr><th scope="row">${nom}</th>${v.map((x) => `<td>${x}</td>`).join("")}</tr>`;
const tableau = (legende: string, tetes: string[], lignes: string[]) =>
  `<table><caption>${legende}</caption><thead><tr>${tetes.map((t) => `<th scope="col">${t}</th>`).join("")}</tr></thead><tbody>${lignes.join("")}</tbody></table>`;
const h2 = (id: string, titre: string, corps: string) => `<h2 id="${id}">${titre}</h2>${corps}`;

const LARGE = tableau(
  "Comparaison de trois approches",
  ["Approche", "Mise en place", "Effort de l'équipe", "Coût de départ", "Risque", "Pour qui"],
  [
    ligne("Tout automatiser", "Longue", "Élevé", "Élevé", "Outil mal adopté", "Équipes outillées"),
    ligne("Pas à pas", "Courte", "Modéré", "Faible", "Progrès lent", "Petites équipes"),
    ligne("Ne rien changer", "Aucune", "Nul", "Nul", "Temps perdu", "Personne"),
  ],
);

const CORPS: Record<GabaritArticle, string> = {
  analyse:
    P +
    h2("contexte", "Le contexte", P + LONG) +
    h2("la-demarche", "La démarche", P + PUCES + CITATION) +
    h2("les-donnees", "Les données", LARGE + P) +
    h2(
      "notre-lecture",
      "Notre lecture",
      `${P}<ul><li><b>À retenir</b> <span>Le point qui compte, en une phrase.</span></li><li><b>À surveiller</b> <span>Ce qui peut encore changer.</span></li><li><b>À faire maintenant</b> <span>Une première action simple, que l’on peut vérifier.</span></li></ul>`,
    ) +
    h2("conclusion", "Ce qu'il faut retenir", P),
  guide:
    P +
    h2("contexte", "Le contexte", P + LONG) +
    h2("besoin", "Ce dont vous avez besoin", PUCES + CITATION) +
    h2("un", "Étape 1 : lister les tâches", P) +
    h2("deux", "Étape 2 : choisir une tâche et un responsable", P + PUCES) +
    h2("trois", "Étape 3 : essayer avec l’équipe", P) +
    h2("les-donnees", "Les données", LARGE + P) +
    h2(
      "verifier",
      "À vérifier avant de commencer",
      "<ul><li>La tâche revient chaque semaine.</li><li>Une personne relit chaque résultat avant de l’envoyer.</li></ul>",
    ),
  comparatif:
    P +
    h2("contexte", "Le contexte", P + LONG) +
    h2(
      "les-donnees",
      "Le tableau des données",
      tableau(
        "Deux solutions, mêmes critères",
        ["Critère", "Chatbot du site", "Assistant de messagerie"],
        [
          ligne("Répond à toute heure", "Oui", "Partiel"),
          ligne("Reprend vos documents", "Partiel", "Oui"),
          ligne("Fonctionne sans réglage", "Non", "Non"),
        ],
      ),
    ) +
    h2("quand-choisir", "Quand choisir l’un ou l’autre", P + PUCES) +
    h2("conclusion", "Ce qu'il faut retenir", P + CITATION),
  selection:
    P +
    h2("un", "L’assistant de conversation", P + PUCES) +
    h2("deux", "L’outil de votre messagerie", P + LONG) +
    h2("trois", "Le traitement de texte augmenté", P) +
    h2("quatre", "L’outil sur mesure", P + CITATION) +
    h2(
      "les-donnees",
      "Tableau récapitulatif des données",
      "<p>Les quatre familles, avec les mêmes critères.</p>" +
        tableau(
          "Synthèse des quatre familles",
          ["Famille", "Sans installation", "Reprend vos documents", "Demande une mise en place"],
          [
            ligne("Assistant de conversation", "Oui", "Partiel", "Non"),
            ligne("Outil de messagerie", "Oui", "Partiel", "Non"),
            ligne("Traitement de texte", "Oui", "Partiel", "Partiel"),
            ligne("Outil sur mesure", "Non", "Oui", "Oui"),
          ],
        ),
    ),
  cas:
    P +
    h2("contexte", "Le contexte de départ", P + LONG) +
    h2(
      "la-demarche",
      "La démarche en trois temps",
      `${P}<ol><li><b>Avant</b> <span>Le courrier arrive dans une boîte commune et se trie à la main.</span></li><li><b>Pendant</b> <span>On liste les types de messages, on essaie un tri, on le vérifie.</span></li><li><b>Après</b> <span>Un tri proposé par l’IA, relu par une personne de l’équipe.</span></li></ol>`,
    ) +
    h2(
      "appris",
      "Ce que l’équipe a appris",
      "<ul><li>Commencer par une seule famille de messages.</li><li>Garder une personne qui relit avant tout envoi.</li></ul>",
    ) +
    h2("les-donnees", "Les données", LARGE + CITATION),
  definition:
    "<p>Un prompt est la consigne écrite que l’on donne à une IA pour obtenir un résultat.</p>" +
    h2("contexte", "Dans quel contexte on l’emploie", P + LONG) +
    h2("la-demarche", "Un exemple de démarche", P + CITATION) +
    h2(
      "confondre",
      "À ne pas confondre avec",
      "<ul><li><b>Un modèle</b> <span>Le modèle est l’IA elle-même.</span></li><li><b>Un outil</b> <span>L’outil est l’application que l’on ouvre.</span></li></ul>",
    ) +
    h2("les-donnees", "Les données", LARGE) +
    h2(
      "termes",
      "Termes liés",
      "<ul><li>Hallucination</li><li>IA générative</li><li>Consigne de départ</li></ul>",
    ),
  faq:
    P +
    h2("contexte", "Le contexte", P + LONG) +
    h2(
      "questions",
      "Questions fréquentes",
      [
        "Par où commencer avec l’IA dans une entreprise ?",
        "L’IA peut-elle se tromper ?",
        "Faut-il former les équipes ?",
        "Peut-on déposer des documents clients dans un outil d’IA, même sans en avoir parlé à toute l’équipe ?",
        "Faut-il changer d’outil ?",
      ]
        .map((q) => `<h3>${q}</h3>${P}`)
        .join(""),
    ) +
    h2("les-donnees", "Les données", LARGE + P),
  chiffres:
    P +
    h2("contexte", "Le contexte", P + LONG) +
    h2("la-demarche", "La démarche", P + PUCES + CITATION) +
    h2("les-donnees", "Les données", LARGE + P),
};

const RELEVE: Releve = {
  dateIso: "2026-01-01",
  total: 111,
  constats: [
    { cle: "competitors_use_ai", pct: 11 },
    { cle: "no_formal_strategy", pct: 22 },
    { cle: "rgpd_concern", pct: 33 },
    { cle: "investment_intent", pct: 44 },
  ],
  maturite: [
    { valeur: "none", pct: 11 },
    { valeur: "exploration", pct: 22 },
    { valeur: "poc", pct: 33 },
  ],
};

const TITRES: Partial<Record<GabaritArticle, string>> = {
  comparatif: "Chatbot du site ou assistant de messagerie",
  chiffres: "Exemple de mise en page : toutes les valeurs sont fictives",
};

export function propsExempleArticle(gabarit: GabaritArticle): PropsArticle2027 {
  const html = CORPS[gabarit];
  const titre = TITRES[gabarit] ?? "Comment une petite équipe gagne du temps avec l'IA";
  return {
    gabarit,
    slug: "exemple-gabarit",
    titre,
    chapo:
      "Un article d'exemple, figé, pour contrôler la mise en page. Aucun chiffre affiché ici n'est réel.",
    categorySlug: null,
    categorie: "Exemple",
    publieLe: "2026-03-10",
    majLe: "2026-04-02",
    lecture: "6 min",
    auteur: auteurArticle2027("fr"),
    html,
    sommaire: [...html.matchAll(/<h2 id="([^"]+)">([^<]*)<\/h2>/g)].map((m) => ({
      anchor: m[1] ?? "",
      title: m[2] ?? "",
    })),
    essentiel:
      "Une tâche, un responsable, un outil. On commence petit. On mesure avant d’aller plus loin.",
    faqItems:
      gabarit === "faq"
        ? []
        : [
            {
              question: "Par où commencer ?",
              answer: "Par la tâche la plus répétitive de la semaine.",
            },
            {
              question: "Faut-il changer d'outil ?",
              answer: "Pas forcément : on commence avec ceux qu'on a.",
            },
          ],
    photo: null,
    villeNom: gabarit === "cas" ? "Grenoble" : null,
    releve: gabarit === "chiffres" ? RELEVE : null,
    jsonLd: [],
    // Exemple figé, hors index : aucune donnée structurée.
    apercu: true,
    faqSansJsonLd: true,
    fil: [
      { nom: "Accueil", href: "/" },
      { nom: "Blog", href: "/blog" },
      { nom: titre, href: "/blog/exemple-gabarit" },
    ],
    sources: [],
    sourcesVerifiees: null,
    voisins: {
      prev: { title: "Article précédent d'exemple", href: "/fr/blog" },
      next: { title: "Article suivant d'exemple, au titre un peu plus long", href: "/fr/blog" },
    },
    lies: [],
    markdown: null,
    complements: { keyTakeaway: "Une tâche, un responsable, un outil : on commence petit." },
    fin: null,
  };
}

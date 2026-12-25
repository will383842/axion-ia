/** Entrées fixes des tests de forme des sorties (L6-04) : aucune donnée réelle, aucun appel. */
const PHRASE = "Un logiciel lit la facture, puis une personne vérifie le montant avant de valider.";
export const TITRE = "Automatisation comptable : gagnez du temps chaque mois";
export const MOT_CLE = "automatisation comptable";
const p = (n: number) => `<p>${Array.from({ length: n }, () => PHRASE).join(" ")}</p>`;
export const H2 = [
  "Par où commencer ?",
  "Ce que ça change pour vous",
  "Notre recommandation",
] as const;
const LIGNES = [1, 2, 3, 4].map((i) => `<tr><td>Option ${i}</td><td>Usage ${i}</td></tr>`).join("");
/** Corps volontairement sale : script, gestionnaire d'événement ; un tableau de 4 lignes. */
export const CORPS = [
  `<h2>${H2[0]}</h2>${p(14)}<table><thead><tr><th>Option</th><th>Usage</th></tr></thead><tbody>${LIGNES}</tbody></table>`,
  `<h2>${H2[1]}</h2>${p(14)}<script>alert("piege")</script>`,
  `<h2>${H2[2]}</h2>${p(14)}<p onclick="piege()">Fin.</p>`,
].join("\n");
export const FAQ = Array.from({ length: 6 }, (_, i) => ({
  q: `Question numéro ${i + 1} sur la comptabilité ?`,
  a: `Réponse ${i + 1}. ${PHRASE}`,
}));
export const SORTIE_MODELE = {
  title: TITRE,
  metaTitle: "Automatisation comptable : gagner du temps",
  metaDescription:
    "Automatisation comptable pour une PME : les étapes, les outils et les pièges à éviter pour gagner du temps chaque mois sans perdre le contrôle.",
  slug: "automatisation-comptable",
  directAnswer: Array.from({ length: 45 }, () => "mot").join(" "),
  faq: FAQ,
  relatedFaq: FAQ,
  tags: ["ia", "comptabilite"],
  keyTakeaway: "  Commencez par une seule tâche.  ",
  expertTake: "  Commencez petit, puis élargissez.  ",
  outline: H2.map((h2) => ({ h2, brief: "Une consigne." })),
  sections: Array.from({ length: 8 }, (_, i) => ({
    position: i + 1,
    title: `Chapitre ${i + 1}`,
    brief: "Une consigne.",
  })),
  bodyHtml: CORPS,
  answerHtml: CORPS,
};
export const SECTION_GUIDE = `${p(8)}<script>alert("piege")</script>`;

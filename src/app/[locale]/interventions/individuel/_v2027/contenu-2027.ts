/**
 * Textes de /fr/interventions/individuel v2027 (coaching IA individuel).
 * Source : maquette `51-pages-isolees-2/maquette-interventions-individuel.html` (19/12/2026).
 * Doublon de `/fr/un-a-un` : canonique vers la page de référence (V2-08). Redirection proposée, non activée
 * (voir `PROPOSITION-REDIRECTION.md`). Aucun prix (sur devis).
 */
import type { ConfigIntervention } from "../../coaching-decouverte/_v2027/config-intervention";

export const CONFIG_INDIVIDUEL: ConfigIntervention = {
  slug: "individuel",
  chemin: "/interventions/individuel",
  doublonDeUnAUn: true,
  depuis: "interventions-individuel",
  objet: "individuel",
  nomFil: "Individuel",
  chip: "Coaching IA · Individuel",
  h1: { avant: "Coaching IA individuel : ", accent: "plus productif", apres: " à votre poste" },
  h1Texte: "Coaching IA individuel : plus productif à votre poste",
  appui: "Un expert, une journée, vos tâches : choisissez votre format.",
  enBref:
    "Le coaching IA individuel est une prestation sur devis : un expert d’Axion-IA.com travaille une journée avec une seule personne, sur les tâches de son poste, puis remet un livrable écrit. Il existe un format pour le collaborateur ou l’indépendant (optimisation du poste) et un format pour le dirigeant (Vision IA stratégique). La page de référence est Coaching IA.",
  puce: "Un livrable écrit",
  image: "carte-coaching-ia",
  titreEmporte: { avant: "Ce que vous ", accent: "emportez" },
  emporte: [
    { icone: "recherche", titre: "Vos tâches", texte: "Le point de départ de la journée." },
    { icone: "equipe", titre: "Un expert", texte: "Rien qu’avec vous." },
    { icone: "document", titre: "Un livrable", texte: "Écrit, à votre nom." },
    { icone: "globe", titre: "Où vous voulez", texte: "Chez vous ou à distance." },
  ],
  bloc: {
    genre: "formats",
    id: "formats",
    titre: { avant: "Le ", accent: "format", apres: " qui vous correspond" },
    tuiles: [
      {
        href: "/fr/interventions/coaching-decouverte",
        icone: "engrenage",
        titre: "Optimisation du poste",
        texte: "Pour un manager, un collaborateur clé, un indépendant.",
      },
      {
        href: "/fr/interventions/dirigeant-vision-strategique",
        icone: "audit",
        titre: "Vision IA stratégique",
        texte: "Pour un seul dirigeant : son secteur, ses leviers.",
      },
    ],
  },
  faq: [
    {
      q: "Quelle différence avec la Journée IA ?",
      r: "Le coaching individuel porte sur une seule personne et son poste. La Journée IA audite vos tâches le matin, dans vos locaux, puis forme jusqu’à 15 personnes l’après-midi, pour {prix}.",
    },
    {
      q: "Où a lieu la journée ?",
      r: "Chez vous, partout en France, ou à distance, ou un mélange des deux, selon votre préférence. Le lieu et les dates sont précisés au devis.",
    },
    {
      q: "Combien ça coûte ?",
      r: "Le coaching est sur devis. Un échange gratuit et sans engagement permet de cadrer votre besoin avant tout devis.",
    },
  ],
  titreMeta: "Coaching IA individuel, sur votre poste · Axion-IA.com",
  description:
    "Coaching IA individuel : une journée avec un expert d’Axion-IA.com sur vos tâches, pour un collaborateur, un indépendant ou un dirigeant. Sur devis.",
  nomService: "Coaching IA individuel",
};

/**
 * Textes de /fr/interventions/dirigeants v2027 (coaching IA pour dirigeants).
 * Source : maquette `51-pages-isolees-2/maquette-interventions-dirigeants.html` (19/12/2026).
 * Doublon de `/fr/un-a-un` : canonique vers la page de référence (V2-08). Redirection proposée, non activée
 * (voir `PROPOSITION-REDIRECTION.md`). Aucun prix (sur devis).
 */
import type { ConfigIntervention } from "../../coaching-decouverte/_v2027/config-intervention";

export const CONFIG_DIRIGEANTS: ConfigIntervention = {
  slug: "dirigeants",
  chemin: "/interventions/dirigeants",
  doublonDeUnAUn: true,
  depuis: "interventions-dirigeants",
  objet: "dirigeant-vision-strategique",
  nomFil: "Dirigeants",
  chip: "Coaching IA · Dirigeants",
  h1: { avant: "Coaching IA pour dirigeants : ", accent: "pilotez", apres: ", ne subissez plus" },
  h1Texte: "Coaching IA pour dirigeants : pilotez, ne subissez plus",
  appui: "Pour un seul dirigeant : des priorités claires pour sa rentabilité.",
  enBref:
    "Le coaching IA pour dirigeants est une journée en tête-à-tête avec un expert d’Axion-IA.com, pour un seul dirigeant : prendre de la hauteur, classer les leviers IA de son secteur et repartir avec des priorités claires. Le format de référence est la Vision IA stratégique. Sur devis, partout en France ou à distance.",
  puce: "Note de cadrage",
  image: "carte-audit",
  titreEmporte: { avant: "Ce que vous ", accent: "emportez" },
  emporte: [
    { icone: "recherche", titre: "Votre secteur", texte: "Un panorama ciblé." },
    { icone: "courbe", titre: "Vos leviers", texte: "Classés par impact." },
    { icone: "eclair", titre: "Vos priorités", texte: "Claires, à votre rythme." },
    { icone: "document", titre: "Votre note", texte: "Écrite, à votre nom." },
  ],
  bloc: {
    genre: "formats",
    id: "formats",
    titre: { avant: "Le ", accent: "format", apres: " qui vous correspond" },
    tuiles: [
      {
        href: "/fr/interventions/dirigeant-vision-strategique",
        icone: "audit",
        titre: "Vision IA stratégique",
        texte: "Panorama de votre secteur, 5 à 10 leviers classés.",
      },
    ],
  },
  faq: [
    {
      q: "Un dirigeant seul, ou avec son équipe ?",
      r: "Un dirigeant seul : c’est un tête-à-tête, pas un comité. Pour former une équipe, la Journée IA ou une formation conviennent mieux.",
    },
    {
      q: "Est-ce un audit ?",
      r: "Non. C’est un point de départ stratégique en une journée. Pour une analyse plus profonde, c’est l’audit IA, sur devis.",
    },
    {
      q: "Combien ça coûte ?",
      r: "Le coaching est sur devis. Un échange gratuit et sans engagement permet de cadrer votre besoin avant tout devis.",
    },
  ],
  titreMeta: "Coaching IA pour dirigeants, en tête-à-tête · Axion-IA.com",
  description:
    "Coaching IA pour dirigeants : une journée en tête-à-tête pour classer les leviers IA de votre secteur et repartir avec une note de cadrage. Sur devis.",
  nomService: "Coaching IA pour dirigeants",
};

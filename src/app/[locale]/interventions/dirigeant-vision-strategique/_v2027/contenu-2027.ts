/**
 * Textes de /fr/interventions/dirigeant-vision-strategique v2027 (Vision IA stratégique).
 * Source : maquette `51-pages-isolees-2/maquette-interventions-vision.html` (19/12/2026).
 * Doublon de `/fr/un-a-un` : canonique vers la page de référence (V2-08). Redirection proposée, non activée
 * (voir `PROPOSITION-REDIRECTION.md`). Aucun prix (sur devis), aucun délai de remise de la note.
 */
import type { ConfigIntervention } from "../../coaching-decouverte/_v2027/config-intervention";

export const CONFIG_VISION: ConfigIntervention = {
  slug: "dirigeant-vision-strategique",
  chemin: "/interventions/dirigeant-vision-strategique",
  doublonDeUnAUn: true,
  depuis: "interventions-vision",
  objet: "dirigeant-vision-strategique",
  nomFil: "Vision IA stratégique",
  chip: "Coaching IA · Dirigeants",
  h1: { avant: "Vision IA stratégique\u00a0: vos leviers de ", accent: "croissance" },
  h1Texte: "Vision IA stratégique : vos leviers de croissance",
  appui: "Une journée à deux pour voir où gagner en rentabilité et en chiffre d’affaires.",
  enBref:
    "La Vision IA stratégique est une journée en tête-à-tête avec un expert d’Axion-IA.com, pour un seul dirigeant. Elle ouvre les yeux sur ce que l’IA change dans son secteur : panorama, 5 à 10 leviers classés, et une note de cadrage écrite. Ce n’est pas un audit : c’est un point de départ clair. Sur devis, partout en France ou à distance.",
  puce: "Note de cadrage",
  image: "carte-audit",
  titreEmporte: { avant: "Ce que vous ", accent: "emportez" },
  emporte: [
    { icone: "recherche", titre: "Votre secteur", texte: "Panorama IA ciblé, des faits." },
    { icone: "courbe", titre: "Vos leviers", texte: "5 à 10, classés par impact." },
    { icone: "eclair", titre: "Un déclic", texte: "Penser autrement l’entreprise." },
    { icone: "document", titre: "Votre note", texte: "Priorités et orientations, écrites." },
  ],
  bloc: {
    genre: "deroule",
    id: "deroule",
    titre: { avant: "Une journée, ", accent: "neuf", apres: " temps" },
    legende: "Le déroulé de la journée",
    etapes: [
      { repere: "9 h 00", titre: "Accueil et état de votre entreprise" },
      {
        repere: "9 h 30",
        titre: "Panorama IA de votre secteur",
        texte: "État de l’art, mouvements des concurrents, signaux faibles.",
      },
      { repere: "11 h 00", titre: "Pause", pause: true },
      {
        repere: "11 h 15",
        titre: "Atelier 1 : la carte de votre activité",
        texte: "Forces, faiblesses, modèle économique : où l’IA accélère, où elle menace.",
      },
      { repere: "12 h 30", titre: "Déjeuner", pause: true },
      {
        repere: "14 h 00",
        titre: "Atelier 2 : 5 à 10 leviers classés",
        texte: "Nouvelles offres, optimisations majeures, services additionnels.",
      },
      { repere: "15 h 30", titre: "Pause", pause: true },
      {
        repere: "15 h 45",
        titre: "Atelier 3 : penser autrement",
        texte: "Comment l’IA peut transformer l’organisation, les métiers, la relation client.",
      },
      { repere: "17 h 00", titre: "Synthèse et note de cadrage" },
    ],
  },
  faq: [
    {
      q: "Quelle différence avec un audit IA complet ?",
      r: "La Vision IA est une journée en tête-à-tête avec vous, en surface : panorama, leviers, déclic. L’audit est une analyse plus profonde, sur plusieurs services et plusieurs entretiens, qui débouche sur un plan d’action chiffré. La Vision est un point de départ stratégique.",
    },
    {
      q: "Est-ce adapté à mon secteur ?",
      r: "Oui. La journée est construite sur votre secteur, pas sur un modèle générique. Nous vous demandons en amont trois sujets clés pour préparer un panorama utile. Industrie, services, bâtiment, commerce en ligne, professions libérales : tous les secteurs sont possibles.",
    },
    {
      q: "Et si je veux approfondir ensuite ?",
      r: "La note de cadrage identifie les priorités. Pour un audit complet, nous passons à l’audit IA, sur devis. Pour former vos équipes, nous passons aux formations.",
    },
    {
      q: "Combien coûte la Vision IA stratégique ?",
      r: "Elle est sur devis : le montant dépend du format et du lieu. Seule la Journée IA a un prix affiché sur Axion-IA.com : {prix}. Un échange gratuit et sans engagement permet de cadrer votre besoin avant tout devis.",
    },
  ],
  titreMeta: "Vision IA stratégique · 1 jour 1-to-1 · Axion-IA.com",
  description:
    "Une journée 1-to-1 pour ouvrir les yeux du dirigeant sur ce que l'IA change DANS SON SECTEUR. Panorama des opportunités stratégiques, ce que font vraiment vos concurrents, comment penser différemment votre entreprise, quels leviers stratégiques activer. Pas un audit : un déclic stratégique.",
};

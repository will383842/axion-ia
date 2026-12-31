/**
 * Textes de /fr/interventions/coaching-decouverte v2027 (coaching IA « optimisation du poste »).
 * Source : maquette `51-pages-isolees-2/maquette-interventions-coaching-decouverte.html` (19/12/2026).
 * Aucun prix (sur devis), aucun délai de rapport ; `{prix}` = prix public de la Journée IA, lu dans pricing.ts.
 */
import type { ConfigIntervention } from "./config-intervention";

export const CONFIG_DECOUVERTE: ConfigIntervention = {
  slug: "coaching-decouverte",
  chemin: "/interventions/coaching-decouverte",
  doublonDeUnAUn: false,
  depuis: "interventions-decouverte",
  objet: "coaching-decouverte-1j",
  nomFil: "Collaborateurs",
  chip: "Coaching IA · Collaborateurs",
  h1: { avant: "Coaching IA\u00a0: du temps ", accent: "retrouvé", apres: " sur votre poste" },
  h1Texte: "Coaching IA : du temps retrouvé sur votre poste",
  appui: "Une journée à deux : vos tâches répétitives allégées, vos dossiers avancent plus vite.",
  enBref:
    "Le coaching IA « optimisation du poste » est une journée en tête-à-tête avec un expert d’Axion-IA.com, pour un manager, un collaborateur clé ou un indépendant. On cartographie vos tâches chronophages, on installe les outils essentiels, on teste des automatismes sur vos dossiers et on chiffre un plan. Sur devis, dans vos locaux partout en France ou à distance.",
  puce: "Plan chiffré",
  image: "carte-coaching-ia",
  titreEmporte: { avant: "Ce que vous ", accent: "emportez" },
  emporte: [
    { icone: "recherche", titre: "Vos chronophages", texte: "Cartographiés, tâche par tâche." },
    { icone: "boite", titre: "Vos outils", texte: "Les essentiels, installés avec vous." },
    { icone: "engrenage", titre: "Vos automatismes", texte: "Testés sur vos dossiers." },
    { icone: "courbe", titre: "Votre plan", texte: "Chiffré, à votre nom." },
  ],
  bloc: {
    genre: "deroule",
    id: "deroule",
    titre: { avant: "Le coaching en ", accent: "quatre", apres: " temps" },
    legende: "Les quatre temps du coaching",
    etapes: [
      { repere: "1", titre: "On prépare", texte: "Votre poste, vos outils." },
      {
        repere: "2",
        titre: "On choisit",
        texte: "Un échange, en visio ou par téléphone, pour choisir les dossiers.",
      },
      { repere: "3", titre: "On travaille", texte: "Une journée à deux, sur du réel." },
      { repere: "4", titre: "Vous recevez", texte: "Un livrable écrit à votre nom." },
    ],
  },
  faq: [
    {
      q: "À qui s’adresse ce coaching ?",
      r: "À un manager, un collaborateur clé (secrétaire, comptable, commercial, responsable de service…) ou un indépendant, pour alléger les tâches qui reviennent sans cesse. Pour un dirigeant, la Vision IA stratégique est plus adaptée.",
    },
    {
      q: "Que reçois-je à la fin de la journée ?",
      r: "Un livrable écrit et nominatif : un cahier de consignes (les méthodes testées sur vos dossiers) et un plan d’action chiffré.",
    },
    {
      q: "Quels outils utilise-t-on ?",
      r: "Les assistants courants (ChatGPT, Claude, Gemini), choisis avec vous selon vos tâches et vos règles de confidentialité.",
    },
    {
      q: "Combien ça coûte ?",
      r: "Le coaching est sur devis : le montant dépend du profil, du format et du lieu. Seule la Journée IA a un prix affiché sur Axion-IA.com : {prix}.",
    },
  ],
  titreMeta: "Coaching IA · Découverte personnelle · 1 jour · Axion-IA.com",
  description:
    "Coaching IA individuel 1-to-1 sur votre poste de travail (1 jour). Audit chronophages, installation des outils essentiels, des automatismes opérationnels, plan d'implémentation chiffré. Pour managers, indépendants, dirigeants solo.",
};

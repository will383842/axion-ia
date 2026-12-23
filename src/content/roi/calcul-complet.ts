// Section « Le calcul complet : gains moins coûts » de /fr/roi (ancre #calcul-complet).
// Brief TRA-016 (plan éditorial 2027, lot 1). Contenu en français seulement : la page
// ne rend pas cette section en anglais.
//
// ⚠️ Tout ce qui est chiffré ici est un EXEMPLE FICTIF, étiqueté comme tel à l'écran.
// Aucun de ces montants n'est un prix, ni un résultat observé, ni un engagement. La mise
// en place de l'exemple n'est PAS un prix Axion-IA.com ; pour un prix réel : sur devis.
// Les résultats sont calculés ci-dessous (jamais tapés à la main) et verrouillés par
// `__tests__/calcul-complet.spec.ts`.

export const EXEMPLE = {
  /** Coût horaire charges comprises (fictif). */
  coutHoraire: 38,
  semaines: 45,
  /** Abonnement et licences sur 12 mois (fictif). */
  abonnementAn: 600,
  /** Relecture : une heure par semaine, au même coût horaire. */
  relectureHeuresSemaine: 1,
  /** Entretien annuel : corrections et mises à jour (fictif). */
  entretienAn: 800,
  /** Mise en place, HT (fictif, pas un prix Axion-IA.com). */
  miseEnPlace: 6000,
  /** Temps gagné brut par semaine, avant relecture. */
  scenarios: [
    { nom: "Bas", heuresSemaine: 2 },
    { nom: "Central", heuresSemaine: 4 },
    { nom: "Haut", heuresSemaine: 6 },
  ],
} as const;

const NBSP = " ";

export function euros(n: number): string {
  return `${Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP)}${NBSP}€`;
}

/** Coûts annuels hors mise en place : abonnement + relecture + entretien. */
export function coutsAnnuels(): number {
  return (
    EXEMPLE.abonnementAn +
    EXEMPLE.relectureHeuresSemaine * EXEMPLE.semaines * EXEMPLE.coutHoraire +
    EXEMPLE.entretienAn
  );
}

/** Délai de retour, arrondi prudemment vers le bas (« un peu plus de »). */
export function libelleRetour(netAnnuel: number, miseEnPlace: number): string {
  if (netAnnuel <= 0) return "jamais";
  const mois = (miseEnPlace / netAnnuel) * 12;
  if (mois > 36) return `plus de ${Math.floor(mois / 12)} ans : ne pas investir en l'état`;
  return `un peu plus de ${Math.floor(mois)} mois`;
}

export interface LigneScenario {
  nom: string;
  heures: number;
  valeurAnnuelle: number;
  netAnnuel: number;
  retour: string;
}

export function lignesScenarios(): LigneScenario[] {
  return EXEMPLE.scenarios.map((s) => {
    const valeurAnnuelle = s.heuresSemaine * EXEMPLE.semaines * EXEMPLE.coutHoraire;
    const netAnnuel = valeurAnnuelle - coutsAnnuels();
    return {
      nom: s.nom,
      heures: s.heuresSemaine,
      valeurAnnuelle,
      netAnnuel,
      retour: libelleRetour(netAnnuel, EXEMPLE.miseEnPlace),
    };
  });
}

export const ETAPES_CALCUL: readonly string[] = [
  "Temps gagné brut par semaine (avant relecture) × semaines travaillées × coût horaire, charges comprises.",
  "Moins l'abonnement et les licences, sur 12 mois.",
  "Moins le temps de relecture, valorisé au même coût horaire.",
  "Moins l'entretien : corrections et mises à jour.",
  "Résultat net annuel, comparé au prix de la mise en place : c'est le délai de retour, en mois.",
];

export const REGLES_CALCUL: readonly string[] = [
  "Une seule période pour tous les chiffres.",
  "Ne comptez pas deux fois la même heure.",
  "Ne comptez en euros que les heures réemployées ou qui évitent une dépense.",
];

export const ELEMENTS_EXEMPLE: readonly { label: string; texte: string }[] = [
  { label: "Entrée", texte: "les bons de commande reçus en PDF." },
  { label: "Traitement", texte: "l'outil prépare la saisie." },
  { label: "Exceptions", texte: "les références inconnues sont mises de côté." },
  { label: "Validation", texte: "l'assistante commerciale relit." },
  { label: "Sortie", texte: "la commande est saisie." },
  { label: "Mesure", texte: "les heures et les corrections, chaque semaine." },
];

export const OUBLIS: readonly string[] = [
  "la formation des personnes",
  "le temps de démarrage",
  "les reprises d'erreurs",
  "la sortie de l'outil : récupérer ses données",
];

export const FAQ_CALCUL: readonly { id: string; question: string; answer: string }[] = [
  {
    id: "gain-de-temps-economie",
    question: "Un gain de temps est-il une économie ?",
    answer:
      "Seulement si l'heure libérée sert à autre chose de payant, ou évite une dépense. Sinon, c'est de la capacité : utile, mais pas encore de l'argent.",
  },
  {
    id: "quel-volume-investir",
    question: "À partir de quel volume investir ?",
    answer:
      "Quand le scénario bas rembourse la mise en place dans le délai que vous acceptez. Sinon, faites un essai mesuré avant d'acheter.",
  },
  {
    id: "quel-cout-horaire",
    question: "Quel coût horaire prendre ?",
    answer:
      "Le salaire chargé de la personne qui fait la tâche, pas un taux de facturation client.",
  },
  {
    id: "temps-actuel-inconnu",
    question: "Et si je ne connais pas le temps actuel ?",
    answer: "Relevez-le pendant deux semaines sur l'un de vos propres dossiers avant tout calcul.",
  },
];

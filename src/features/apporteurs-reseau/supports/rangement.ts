/**
 * LE RANGEMENT des supports en quatre tiroirs : la seule liste. PUR : ni base, ni fichier, ni lien.
 *
 * Un support est dans UN SEUL tiroir. Une clé absente d'ici n'est pas montrée. Un tiroir sans support
 * disponible n'est pas montré. `aDire` est toujours une question, jamais une promesse.
 */

export const TIROIRS = ["premiere-rencontre", "probleme", "offre", "apres"] as const;
export type CleTiroir = (typeof TIROIRS)[number];

/** À qui le support s'adresse : tout le monde, ou les entreprises seulement. */
export type PublicSupport = "tous" | "entreprises";
/** Le choix en haut de la page. */
export type ChoixPublic = "entreprise" | "association";

export interface Rangement {
  readonly cle: string;
  readonly tiroir: CleTiroir;
  readonly public: PublicSupport;
  /** L'ordre dans le tiroir. */
  readonly rang: number;
  /** « Vous pouvez dire ». */
  readonly aDire: string;
  /** Dans « Un problème » seulement : ce que la personne dit, montré au-dessus du nom du support. */
  readonly phrase?: string;
  /** La clé de l'ancien support du même sujet : quand celui-ci est là, l'ancien n'est plus montré. */
  readonly remplace?: string;
}

/** Une situation : ce que la personne dit, la question à lui poser, à qui le flyer s'adresse. */
const situation = (
  rang: number,
  cle: string,
  publicVise: PublicSupport,
  phrase: string,
  aDire: string,
): Rangement => ({ cle, tiroir: "probleme", public: publicVise, rang, phrase, aDire });

export const RANGEMENT: readonly Rangement[] = [
  {
    cle: "catalogue",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 1,
    aDire: "Quelle page voulez-vous regarder avec moi\u00a0?",
  },
  {
    cle: "carte",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 2,
    aDire: "Puis-je vous laisser ma carte\u00a0?",
  },
  {
    cle: "ce-que-l-ia-apporte",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 3,
    aDire: "Où l’IA pourrait-elle vous aider, à votre avis\u00a0?",
  },
  {
    cle: "apports-ia",
    remplace: "ce-que-l-ia-apporte",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 4,
    aDire: "Où l’IA pourrait-elle vous aider, à votre avis\u00a0?",
  },
  {
    cle: "global",
    tiroir: "premiere-rencontre",
    // Son titre imprimé dit « votre entreprise ».
    public: "entreprises",
    rang: 5,
    aDire: "Par quoi aimeriez-vous commencer\u00a0?",
  },
  {
    cle: "offres",
    remplace: "global",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 6,
    aDire: "Par quoi aimeriez-vous commencer\u00a0?",
  },
  {
    cle: "depliant-offres",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 7,
    aDire: "Voulez-vous le parcourir avec moi\u00a0?",
  },
  {
    cle: "loi-ia",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 8,
    aDire: "Savez-vous ce que la loi européenne sur l’IA change pour vous\u00a0?",
  },
  situation(
    1,
    "tresorerie",
    "tous",
    "Je regarde ma banque tous les matins.",
    "Qu’est-ce qui rentre trop tard\u00a0?",
  ),
  situation(
    2,
    "masse-salariale",
    "entreprises",
    "Les salaires pèsent lourd.",
    "Quelles tâches prennent le plus de temps à votre équipe\u00a0?",
  ),
  situation(
    3,
    "chiffre-affaires",
    "entreprises",
    "On ne vend pas assez.",
    "Combien de demandes restent sans réponse\u00a0?",
  ),
  situation(
    4,
    "marges",
    "entreprises",
    "On travaille beaucoup pour gagner peu.",
    "Sur quoi perdez-vous de l’argent, à votre avis\u00a0?",
  ),
  situation(
    5,
    "recrutement",
    "entreprises",
    "Je ne trouve personne.",
    "Quel poste vous manque le plus\u00a0?",
  ),
  situation(
    6,
    "organisation",
    "tous",
    "On court partout.",
    "Qu’est-ce que vous refaites chaque semaine\u00a0?",
  ),
  situation(
    7,
    "rentabilite",
    "entreprises",
    "À la fin, il ne reste rien.",
    "Qu’est-ce qui vous coûte sans rien rapporter\u00a0?",
  ),
  situation(
    8,
    "clients-perdus",
    "tous",
    "Des clients partent sans rien dire.",
    "Quand un client ne répond plus, qui le rappelle\u00a0?",
  ),
  {
    cle: "journee-ia",
    tiroir: "offre",
    public: "tous",
    rang: 1,
    aDire: "Voulez-vous voir comment se passe la Journée IA\u00a0?",
  },
  {
    cle: "formations",
    tiroir: "offre",
    public: "tous",
    rang: 2,
    aDire: "Quel métier voulez-vous former en premier\u00a0?",
  },
  {
    cle: "automatisations",
    tiroir: "offre",
    public: "tous",
    rang: 3,
    aDire: "Quelle tâche vous pèse le plus\u00a0?",
  },
  {
    cle: "audit",
    tiroir: "offre",
    public: "tous",
    rang: 4,
    aDire: "Quel service voulez-vous regarder en premier\u00a0?",
  },
  {
    cle: "dirigeants",
    tiroir: "offre",
    public: "tous",
    rang: 5,
    aDire: "Voulez-vous en parler en tête-à-tête avec un expert\u00a0?",
  },
  {
    cle: "prochaine-etape",
    tiroir: "apres",
    public: "tous",
    rang: 1,
    aDire: "Quelle suite voulez-vous noter ensemble\u00a0?",
  },
];

export interface TiroirRempli<S> {
  readonly cle: CleTiroir;
  readonly supports: readonly (S & Rangement)[];
}

/**
 * Range les supports DISPONIBLES pour le public choisi : tiroirs dans l'ordre, supports par rang, tiroirs vides
 * écartés. Un support dont la clé n'est pas dans la liste est ignoré.
 */
export function ranger<S extends { readonly cle: string }>(
  disponibles: readonly S[],
  choix: ChoixPublic,
  liste: readonly Rangement[] = RANGEMENT,
): readonly TiroirRempli<S>[] {
  const presentes = new Set(disponibles.map((s) => s.cle));
  // Un sujet n'apparaît qu'une fois : le nouveau support disponible écarte l'ancien.
  const ecartees = new Set(liste.flatMap((r) => (presentes.has(r.cle) ? [r.remplace] : [])));
  const parCle = new Map(disponibles.filter((s) => !ecartees.has(s.cle)).map((s) => [s.cle, s]));
  return TIROIRS.flatMap((cle) => {
    const supports = liste
      .filter((r) => r.tiroir === cle && (choix === "entreprise" || r.public === "tous"))
      .sort((a, b) => a.rang - b.rang)
      .flatMap((r) => {
        const s = parCle.get(r.cle);
        return s ? [{ ...s, ...r }] : [];
      });
    return supports.length > 0 ? [{ cle, supports }] : [];
  });
}

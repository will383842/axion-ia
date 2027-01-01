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
  /** Dans « Un problème » seulement : ce que la personne dit, montré à la place du nom du support. */
  readonly phrase?: string;
}

/** « Un problème » n'a pas encore de support : sa place est prête, rien n'y est inventé. */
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
    cle: "global",
    tiroir: "premiere-rencontre",
    // Son titre imprimé dit « votre entreprise ».
    public: "entreprises",
    rang: 4,
    aDire: "Par quoi aimeriez-vous commencer\u00a0?",
  },
  {
    cle: "loi-ia",
    tiroir: "premiere-rencontre",
    public: "tous",
    rang: 5,
    aDire: "Savez-vous ce que la loi européenne sur l’IA change pour vous\u00a0?",
  },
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
  const parCle = new Map(disponibles.map((s) => [s.cle, s]));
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

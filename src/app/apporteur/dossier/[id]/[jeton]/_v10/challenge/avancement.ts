// Ce que les écrans attendent du lot 5-C4 (`F/challenge-avancement.ts`), pas encore livré. TYPE MINIMAL, et
// rien d'autre : aucun calcul ici. Tant que la fonction n'existe pas, la lecture ne rend RIEN, donc ni Journée,
// ni prime, ni date ne s'affiche (jamais « zéro » à la place d'une donnée absente). Au branchement de 5-C4,
// seule `lireAvancements` change.

export interface JourneeComptee {
  /** Nom d'usage du client. */
  client: string;
  /** Jour de Paris « AAAA-MM-JJ ». */
  jour: string;
}

export interface MarcheAvancement {
  /** Rang du palier publié (1 = le plus bas). */
  rang: number;
  /** « enregistree » : la prime existe en base. Une marche absente de la liste est neutre. */
  etat: "enregistree" | "versee";
  /** « À verser au plus tard le » ; puis le jour du versement. Calculés par le serveur. */
  verseeAuPlusTardLe: string | null;
  verseeLe: string | null;
}

export interface AvancementChallenge {
  journees: readonly JourneeComptee[];
  marches: readonly MarcheAvancement[];
  /** Total « en tout » des primes enregistrées, additionné par le serveur ; nul : aucune. */
  totalHtCents: number | null;
  /** Prime non retenue, avec son motif court. */
  primeRefusee: { motif: string | null } | null;
  /** Jour de la dernière mise à jour. */
  majLe: string | null;
}

/** Par identifiant de challenge, les données de CET apporteur. Vide tant que 5-C4 n'est pas là. */
export async function lireAvancements(
  apporteurId: string,
  challengeIds: readonly string[],
): Promise<ReadonlyMap<string, AvancementChallenge>> {
  void apporteurId;
  void challengeIds;
  return new Map();
}

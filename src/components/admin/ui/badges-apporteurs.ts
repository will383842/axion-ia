/**
 * Pastilles du menu « Apporteurs d'affaires » : quelle entrée porte quel compteur.
 * Module PUR (aucun composant) : la barre latérale l'appelle, les tests l'éprouvent.
 * Égalité EXACTE sur l'adresse, comme les autres pastilles : « Apporteurs signés » ne doit pas
 * capter ses sous-écrans.
 */

export interface ApporteursNavCountsProp {
  presentations: number;
  /** Rendez-vous proposés à valider ou écarter (absent = 0). */
  propositions?: number;
  pieces: number;
  virements: number;
  /**
   * Candidats à appeler (lot DS-20). Clé présente SEULEMENT console V10 allumée : absente, aucune
   * pastille sur « Candidats » et la barre est celle d'avant.
   */
  aAppeler?: number;
  /**
   * Total des files de « À traiter » (lot IMP-17), même table que l'écran : `totalATraiter`.
   * Clé présente SEULEMENT console V10 allumée.
   */
  aTraiter?: number;
  /**
   * Primes et compléments à valider (lot 6-H1). Clé présente SEULEMENT nouveau dessin allumé et
   * pour qui décide d'une prime : absente, aucune pastille sur « Challenges et primes ».
   */
  primes?: number;
}

const accord = (n: number, un: string, plusieurs: string): string => (n > 1 ? plusieurs : un);

/** « 1 élément à traiter », « 2 éléments à traiter » (bulle d'un onglet ou d'une section). */
export function libelleElementsATraiter(n: number): string {
  return `${n} ${accord(n, "élément", "éléments")} à traiter`;
}

export function badgeApporteurs(
  href: string,
  base: string,
  c: ApporteursNavCountsProp | undefined,
): {
  count: number;
  tone: "danger" | "warn";
  label: string;
  rollup?: { key: string; role: "total" | "part" };
} | null {
  if (!c) return null;
  // Console V10 : « À traiter » couvre déjà ces lignes, l'en-tête replié ne les recompte pas.
  const part =
    c.aTraiter === undefined ? {} : { rollup: { key: "apporteurs", role: "part" as const } };
  const propositions = c.propositions ?? 0;
  if (href === `${base}/apporteurs/a-traiter` && (c.aTraiter ?? 0) > 0)
    return {
      count: c.aTraiter ?? 0,
      tone: "warn",
      label: accord(c.aTraiter ?? 0, "élément à traiter", "éléments à traiter"),
      rollup: { key: "apporteurs", role: "total" },
    };
  if (href === `${base}/apporteurs/entreprises` && c.presentations + propositions > 0)
    return {
      count: c.presentations + propositions,
      tone: "danger",
      label:
        c.presentations + propositions === 1
          ? propositions === 1
            ? "rendez-vous proposé à traiter"
            : "présentation à traiter"
          : propositions > 0
            ? "présentations et rendez-vous proposés à traiter"
            : "présentations à traiter",
      ...part,
    };
  if (href === `${base}/apporteurs` && c.pieces > 0)
    return {
      count: c.pieces,
      tone: "warn",
      label: accord(c.pieces, "pièce de vigilance déposée", "pièces de vigilance déposées"),
      ...part,
    };
  if (href === `${base}/contacts/commercial` && (c.aAppeler ?? 0) > 0)
    return {
      count: c.aAppeler ?? 0,
      tone: "warn",
      label: accord(c.aAppeler ?? 0, "candidat à appeler", "candidats à appeler"),
    };
  if (href === `${base}/apporteurs/challenges` && (c.primes ?? 0) > 0)
    return {
      count: c.primes ?? 0,
      tone: "warn",
      label: accord(c.primes ?? 0, "prime à valider", "primes à valider"),
      ...part,
    };
  if (href === `${base}/apporteurs/commissions` && c.virements > 0)
    return {
      count: c.virements,
      tone: "warn",
      label: accord(c.virements, "virement à faire", "virements à faire"),
      ...part,
    };
  return null;
}

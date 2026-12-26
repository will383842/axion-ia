// Fausse base en mémoire pour les tests de cloisonnement : elle APPLIQUE le `where` reçu, pour qu'un filtre
// retiré du code fasse remonter les lignes d'autrui. Opérateurs : égalité, `in`, `not`, `OR`, `AND`.
// Un opérateur inconnu lève : un filtre qu'elle ne sait pas appliquer ne doit jamais passer pour appliqué.

export type Ligne = Record<string, unknown>;

interface Demande {
  readonly where?: Ligne;
  readonly select?: Ligne;
}

function champCorrespond(valeur: unknown, condition: unknown): boolean {
  if (condition === null || typeof condition !== "object" || condition instanceof Date)
    return (valeur ?? null) === condition;
  return Object.entries(condition).every(([operateur, attendu]) => {
    if (operateur === "in") return (attendu as unknown[]).includes(valeur);
    if (operateur === "not") return !champCorrespond(valeur, attendu);
    throw new Error(`fausse base : opérateur non géré « ${operateur} »`);
  });
}

function correspond(ligne: Ligne, where: Ligne = {}): boolean {
  return Object.entries(where).every(([cle, condition]) => {
    if (condition === undefined) return true;
    if (cle === "OR") return (condition as Ligne[]).some((w) => correspond(ligne, w));
    if (cle === "AND") return (condition as Ligne[]).every((w) => correspond(ligne, w));
    return champCorrespond(ligne[cle], condition);
  });
}

function choisir(ligne: Ligne, select?: Ligne): Ligne {
  if (!select) return { ...ligne };
  return Object.fromEntries(Object.keys(select).map((cle) => [cle, ligne[cle] ?? null]));
}

/** Un « client Prisma » en lecture : tout modèle absent de `tables` est une table vide. */
export function fausseBase(tables: () => Record<string, readonly Ligne[]>) {
  const modele = (nom: string) => {
    const trouver = (a: Demande = {}) =>
      (tables()[nom] ?? []).filter((l) => correspond(l, a.where)).map((l) => choisir(l, a.select));
    return {
      findMany: async (a?: Demande) => trouver(a),
      findFirst: async (a?: Demande) => trouver(a)[0] ?? null,
      findUnique: async (a?: Demande) => trouver(a)[0] ?? null,
      count: async (a?: Demande) => trouver(a).length,
      aggregate: async () => ({ _sum: {}, _count: 0 }),
      create: async () => ({}),
    };
  };
  return new Proxy({} as Record<string, ReturnType<typeof modele>>, {
    get: (_cible, nom) => (typeof nom === "string" && nom !== "then" ? modele(nom) : undefined),
  });
}

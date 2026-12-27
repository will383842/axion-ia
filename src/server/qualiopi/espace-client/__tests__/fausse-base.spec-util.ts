/**
 * Fausse base : évalue une clause `where` Prisma sur des lignes en mémoire, avec la logique du
 * SQL pour les NULL (toute comparaison avec NULL est fausse, sauf l'égalité explicite à `null`).
 *
 * Un opérateur ou un champ inconnu LÈVE : jamais un « vrai » par défaut.
 */

type Ligne = Record<string, unknown>;

const estObjet = (v: unknown): v is Ligne =>
  typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);

const brut = (v: unknown): unknown => (v instanceof Date ? v.getTime() : v);

function filtreChamp(valeur: unknown, filtre: Ligne): boolean {
  return Object.entries(filtre).every(([op, attendu]) => {
    if (attendu === undefined) throw new Error(`Filtre « ${op} » indéfini : Prisma l'ignorerait.`);
    switch (op) {
      case "in":
        return valeur !== null && (attendu as unknown[]).map(brut).includes(brut(valeur));
      case "notIn":
        return valeur !== null && !(attendu as unknown[]).map(brut).includes(brut(valeur));
      case "gte":
        return valeur !== null && (brut(valeur) as number) >= (brut(attendu) as number);
      case "not":
        if (attendu !== null) throw new Error("`not` n'est géré que pour NULL.");
        return valeur !== null;
      case "startsWith":
        return typeof valeur === "string" && valeur.startsWith(attendu as string);
      default:
        throw new Error(`Opérateur non géré par la fausse base : ${op}`);
    }
  });
}

export function correspond(ligne: Ligne, where: object): boolean {
  return Object.entries(where).every(([cle, filtre]) => {
    if (filtre === undefined) throw new Error(`Clause « ${cle} » indéfinie : Prisma l'ignorerait.`);
    if (cle === "OR") return (filtre as object[]).some((w) => correspond(ligne, w));
    if (cle === "AND") return (filtre as object[]).every((w) => correspond(ligne, w));
    if (!(cle in ligne)) throw new Error(`Champ absent de la fausse base : ${cle}`);
    const valeur = ligne[cle];
    if (Array.isArray(valeur)) {
      const [[op, w]] = Object.entries(filtre as Ligne) as [[string, object]];
      if (op === "some") return valeur.some((v) => correspond(v as Ligne, w));
      if (op === "none") return !valeur.some((v) => correspond(v as Ligne, w));
      throw new Error(`Opérateur de liste non géré : ${op}`);
    }
    if (!estObjet(filtre)) return brut(valeur) === brut(filtre);
    if (estObjet(valeur)) return correspond(valeur, filtre);
    // Relation absente (NULL) filtrée par un champ : aucune ligne, comme une jointure.
    const operateurs = ["in", "notIn", "gte", "not", "startsWith"];
    if (valeur === null && !Object.keys(filtre).some((k) => operateurs.includes(k))) return false;
    return filtreChamp(valeur, filtre);
  });
}

export const lire = <L extends { id: string }>(table: readonly L[], where: object): string[] =>
  table.filter((l) => correspond(l as unknown as Ligne, where)).map((l) => l.id);

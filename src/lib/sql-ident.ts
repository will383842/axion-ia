/** Un nom SQL (table, colonne) entre guillemets doubles. Pour les noms seulement : une valeur passe en paramètre. */
export function ident(nom: string): string {
  return `"${nom.replace(/"/g, '""')}"`;
}

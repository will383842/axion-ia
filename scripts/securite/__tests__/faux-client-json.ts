// Faux client SQL en mémoire pour la rotation des JSON : interprète les SEULES requêtes du script (SELECT par lot,
// relecture d'une ligne, UPDATE d'une feuille). Aucune base. Le SQL réel est éprouvé par les essais Postgres.
import type { ClientRotation } from "../rotation-cle-pii";

export type TableJson = { cle: string; colonne: string; lignes: Array<Record<string, unknown>> };

function lire(doc: unknown, chemin: readonly string[]): unknown {
  let c: unknown = doc;
  for (const k of chemin) {
    if (typeof c !== "object" || c === null) return undefined;
    c = (c as Record<string, unknown>)[k];
  }
  return c;
}

export function fauxClientSql(
  tables: Record<string, TableJson>,
  crochet: { avantEcriture?: () => void } = {},
) {
  const traces = { ecritures: 0, requetes: [] as string[] };
  const tableDe = (sql: string): TableJson => {
    const nom = /(?:FROM|UPDATE) "([^"]+)"/.exec(sql)?.[1] ?? "";
    const t = tables[nom];
    if (!t) throw new Error(`table inconnue du faux client : ${nom}`);
    return t;
  };
  const client = {
    $queryRawUnsafe: async (sql: string, ...valeurs: unknown[]) => {
      traces.requetes.push(sql);
      const nom = /FROM "([^"]+)"/.exec(sql)?.[1] ?? "";
      if (!tables[nom]) return [];
      const t = tableDe(sql);
      const id = (l: Record<string, unknown>): string => String(l[t.cle]);
      const sortir = (l: Record<string, unknown>) => ({
        cle: id(l),
        doc: l[t.colonne] === null ? null : JSON.stringify(l[t.colonne]),
      });
      if (!sql.includes("LIMIT")) return t.lignes.filter((l) => id(l) === valeurs[0]).map(sortir);
      const apres = valeurs[0] as string | undefined;
      const taille = Number(/LIMIT (\d+)/.exec(sql)?.[1]);
      return t.lignes
        .filter((l) => (JSON.stringify(l[t.colonne]) ?? "").includes("enc:v"))
        .filter((l) => apres === undefined || id(l) > apres)
        .sort((a, b) => (id(a) < id(b) ? -1 : 1))
        .slice(0, taille)
        .map(sortir);
    },
    $executeRawUnsafe: async (sql: string, ...valeurs: unknown[]) => {
      traces.requetes.push(sql);
      crochet.avantEcriture?.();
      const t = tableDe(sql);
      const [chemin, neuf, cle, ancien] = valeurs as [string[], string, string, string];
      const ligne = t.lignes.find((l) => String(l[t.cle]) === cle);
      if (!ligne || lire(ligne[t.colonne], chemin) !== ancien) return 0;
      const parent = lire(ligne[t.colonne], chemin.slice(0, -1)) as Record<string, unknown>;
      parent[chemin[chemin.length - 1] as string] = neuf;
      traces.ecritures += 1;
      return 1;
    },
  };
  return { client: client as unknown as ClientRotation, traces };
}

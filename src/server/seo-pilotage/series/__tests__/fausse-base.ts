/** Base en mémoire pour les tests des séries et de la conservation (aucune vraie base). */
export type Ligne = Record<string, unknown>;

function correspond(l: Ligne, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([champ, attendu]) => {
    const v = l[champ];
    if (attendu instanceof Date) return v instanceof Date && v.getTime() === attendu.getTime();
    if (typeof attendu === "object" && attendu !== null) {
      const c = attendu as { gte?: Date; lt?: Date };
      const t = (v as Date).getTime();
      return (!c.gte || t >= c.gte.getTime()) && (!c.lt || t < c.lt.getTime());
    }
    return v === attendu;
  });
}

export function fausseBase() {
  const journal: string[] = [];
  let id = 0;
  function table(nom: string) {
    const lignes: Ligne[] = [];
    return {
      lignes,
      async findMany(a: {
        where?: Record<string, unknown>;
        take?: number;
        cursor?: { id: number };
      }) {
        const tous = lignes
          .filter((l) => correspond(l, a?.where))
          .sort((x, y) => (x.id as number) - (y.id as number));
        const depuis = a.cursor ? tous.findIndex((l) => l.id === a.cursor!.id) + 1 : 0;
        return tous.slice(depuis, a.take ? depuis + a.take : undefined);
      },
      async findFirst(a: { where?: Record<string, unknown>; orderBy: Record<string, "asc"> }) {
        const champ = Object.keys(a.orderBy)[0]!;
        return (
          lignes
            .filter((l) => correspond(l, a.where))
            .sort((x, y) => (x[champ] as Date).getTime() - (y[champ] as Date).getTime())[0] ?? null
        );
      },
      async findUnique(a: { where: Record<string, Record<string, unknown>> }) {
        const cle = Object.values(a.where)[0]!;
        return lignes.find((l) => correspond(l, cle)) ?? null;
      },
      async count(a: { where?: Record<string, unknown> }) {
        return lignes.filter((l) => correspond(l, a?.where)).length;
      },
      async aggregate(a: { where?: Record<string, unknown> }) {
        const n = lignes
          .filter((l) => correspond(l, a.where))
          .reduce((s, l) => s + (l.nombre as number), 0);
        return { _sum: { nombre: n } };
      },
      async upsert(a: {
        where: Record<string, Record<string, unknown>>;
        create: Ligne;
        update: Ligne;
      }) {
        journal.push(`upsert:${nom}`);
        const cle = Object.values(a.where)[0]!;
        const l = lignes.find((x) => correspond(x, cle));
        if (l) Object.assign(l, a.update);
        else lignes.push({ id: ++id, purgeLe: null, ...a.create });
        return {};
      },
      async update(a: { where: Record<string, Record<string, unknown>>; data: Ligne }) {
        const cle = Object.values(a.where)[0]!;
        Object.assign(
          lignes.find((x) => correspond(x, cle))!,
          a.data,
        );
        return {};
      },
      async deleteMany(a: { where: Record<string, unknown> }) {
        journal.push(`delete:${nom}`);
        const garder = lignes.filter((l) => !correspond(l, a.where));
        const count = lignes.length - garder.length;
        lignes.splice(0, lignes.length, ...garder);
        return { count };
      },
      ajouter(l: Ligne) {
        lignes.push({ id: ++id, ...l });
      },
    };
  }
  const robotIaJour = table("robot");
  const gscInspectionEnrichi = table("enrichis");
  const seoSerieJour = table("serieJour");
  const seoSerieMois = table("serieMois");
  const tables = { robotIaJour, gscInspectionEnrichi, seoSerieJour, seoSerieMois };
  const base = {
    ...tables,
    journal,
    async $transaction<T>(f: (tx: typeof tables) => Promise<T>): Promise<T> {
      const copie = Object.values(tables).map((t) => t.lignes.map((l) => ({ ...l })));
      try {
        return await f(tables);
      } catch (e) {
        Object.values(tables).forEach((t, i) => t.lignes.splice(0, t.lignes.length, ...copie[i]!));
        throw e;
      }
    },
  };
  return base;
}

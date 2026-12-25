/** Faux Prisma en mémoire pour les tests des motifs quotidiens (K5). Compte chaque appel. */
export interface LigneInventaire {
  adresse: string;
  chemin: string;
  famille: string;
  etatAttendu: string;
  dernierCode: string | null;
  inspecteLe: Date | null;
  codePrecedent?: string | null;
  codeChangeLe?: Date | null;
}
export interface LigneMotif {
  date: Date;
  source: string;
  motif: string;
  famille: string;
  nombre: number;
}

export function fauxPrisma(init: {
  inventaire?: LigneInventaire[];
  motifs?: LigneMotif[];
  erreur?: unknown;
}) {
  const appels = { total: 0 };
  const motifs: LigneMotif[] = [...(init.motifs ?? [])];
  const config = new Map<string, unknown>();
  const inventaire = init.inventaire ?? [];
  const garde = () => {
    appels.total += 1;
    if (init.erreur) throw init.erreur;
  };
  const prisma = {
    seoUrlConnue: {
      groupBy: async (a: { where: { inspecteLe: { gte: Date } } }) => {
        garde();
        const m = new Map<string, number>();
        for (const l of inventaire) {
          if (l.dernierCode === null || l.inspecteLe === null) continue;
          if (l.inspecteLe < a.where.inspecteLe.gte) continue;
          const k = `${l.dernierCode}\u0000${l.famille}`;
          m.set(k, (m.get(k) ?? 0) + 1);
        }
        return [...m].map(([k, n]) => {
          const [dernierCode, famille] = k.split("\u0000");
          return { dernierCode, famille, _count: { _all: n } };
        });
      },
      count: async (a: { where: { codeChangeLe: { gte: Date } } }) => {
        garde();
        return entrees(inventaire, a.where.codeChangeLe.gte).length;
      },
      findMany: async (a: { where: { codeChangeLe: { gte: Date } }; take: number }) => {
        garde();
        return entrees(inventaire, a.where.codeChangeLe.gte)
          .slice(0, a.take)
          .map((l) => ({ chemin: l.chemin, dernierCode: l.dernierCode }));
      },
    },
    seoMotifJour: {
      findMany: async (a: { where: { date: { gte: Date; lt: Date } } }) => {
        garde();
        return motifs.filter(
          (m) => m.date >= a.where.date.gte && m.date < a.where.date.lt && m.famille === "",
        );
      },
      upsert: async (a: {
        where: {
          date_source_motif_famille: { date: Date; source: string; motif: string; famille: string };
        };
        create: LigneMotif;
        update: { nombre: number };
      }) => {
        garde();
        const k = a.where.date_source_motif_famille;
        const e = motifs.find(
          (m) =>
            m.date.getTime() === k.date.getTime() &&
            m.source === k.source &&
            m.motif === k.motif &&
            m.famille === k.famille,
        );
        if (e) e.nombre = a.update.nombre;
        else motifs.push({ ...a.create });
        return {};
      },
    },
    contentGenConfig: {
      upsert: async (a: {
        where: { key: string };
        create: { value: unknown };
        update: { value: unknown };
      }) => {
        garde();
        config.set(a.where.key, a.update.value);
        return {};
      },
      findUnique: async (a: { where: { key: string } }) => {
        garde();
        return config.has(a.where.key) ? { value: config.get(a.where.key) } : null;
      },
    },
  };
  return { prisma, appels, motifs, config };
}

function entrees(inventaire: LigneInventaire[], depuis: Date): LigneInventaire[] {
  return inventaire.filter(
    (l) =>
      l.codeChangeLe != null &&
      l.codeChangeLe >= depuis &&
      l.dernierCode !== "indexe" &&
      (l.codePrecedent === "indexe" || l.etatAttendu === "indexable"),
  );
}

/**
 * Faux client Prisma EN MÉMOIRE pour les tests unitaires de la réservation. Il reproduit la
 * sémantique de la table (clé d'idempotence unique, montant compté = coût sinon réservation,
 * compte `forfait` exclu des plafonds) ; la vraie SQL est prouvée par `tests/integration/
 * seo-equipe-depenses` sur un vrai Postgres.
 */
export interface Ligne {
  id: string;
  cleIdem: string;
  semaine: string;
  mode: string;
  compte: string;
  etat: string;
  reserveUsd: number;
  coutUsd: number | null;
  coutDeclareUsd: number | null;
  coutRecalculeUsd: number | null;
  depassement: boolean;
  alerte: string | null;
  runId: string | null;
  jetonsEntree: bigint;
  jetonsSortie: bigint;
  jetonsCacheEcriture: bigint;
  jetonsCacheLecture: bigint;
  parModele: unknown;
  reserveLe: Date;
  soldeLe: Date | null;
}

const dec = (n: number | null) => (n === null ? null : { toNumber: () => n, valueOf: () => n });

export function fauxPrisma(opts: { tableAbsente?: boolean } = {}) {
  const lignes: Ligne[] = [];
  let seq = 0;
  const compte = (l: Ligne) => (l.coutUsd !== null ? l.coutUsd : l.reserveUsd);
  const sortie = (l: Ligne | undefined) =>
    l
      ? {
          ...l,
          reserveUsd: dec(l.reserveUsd),
          coutUsd: dec(l.coutUsd),
        }
      : null;
  const verifier = () => {
    if (opts.tableAbsente) throw Object.assign(new Error("table absente"), { code: "P2021" });
  };
  const tx = {
    $executeRaw: async () => {
      verifier();
      return 1;
    },
    // Cumuls (dix-millièmes, texte) : toutes les lignes sont « maintenant » dans ce faux.
    $queryRaw: async () => {
      verifier();
      const somme = lignes.filter((l) => l.compte !== "forfait");
      const dm = (xs: Ligne[]) => String(Math.round(xs.reduce((s, l) => s + compte(l), 0) * 10000));
      const dernier = lignes[lignes.length - 1];
      const passage = somme.filter(
        (l) => dernier && l.semaine === dernier.semaine && l.mode === dernier.mode,
      );
      return [{ passage: dm(passage), jour: dm(somme), semaine: dm(somme), mois: dm(somme) }];
    },
    seoEquipeDepense: {
      findUnique: async ({ where }: { where: { cleIdem?: string; id?: string } }) => {
        verifier();
        return sortie(
          lignes.find((l) =>
            where.cleIdem !== undefined ? l.cleIdem === where.cleIdem : l.id === where.id,
          ),
        );
      },
      create: async ({ data }: { data: Partial<Ligne> & { reserveUsd: number } }) => {
        verifier();
        if (lignes.some((l) => l.cleIdem === data.cleIdem))
          throw Object.assign(new Error("unique"), { code: "P2002" });
        const l: Ligne = {
          id: `dep_${++seq}`,
          cleIdem: "",
          semaine: "",
          mode: "",
          compte: "",
          etat: "reservee",
          coutUsd: null,
          coutDeclareUsd: null,
          coutRecalculeUsd: null,
          depassement: false,
          alerte: null,
          runId: null,
          jetonsEntree: 0n,
          jetonsSortie: 0n,
          jetonsCacheEcriture: 0n,
          jetonsCacheLecture: 0n,
          parModele: null,
          reserveLe: new Date(),
          soldeLe: null,
          ...data,
        };
        lignes.push(l);
        return sortie(l)!;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { id: string; etat: string };
        data: Partial<Ligne>;
      }) => {
        verifier();
        const l = lignes.find((x) => x.id === where.id && x.etat === where.etat);
        if (!l) return { count: 0 };
        Object.assign(l, data);
        return { count: 1 };
      },
    },
  };
  const prisma = {
    ...tx,
    // Disjoncteur (P-autonomie-10) : jamais déclenché, aucun verdict nuisible.
    contentGenConfig: { findUnique: async () => null, upsert: async () => ({}) },
    seoModification: { findMany: async () => [] },
    $transaction: async <T>(fn: (t: typeof tx) => Promise<T>): Promise<T> => {
      const avant = lignes.map((l) => ({ ...l }));
      try {
        return await fn(tx);
      } catch (e) {
        lignes.splice(0, lignes.length, ...avant);
        throw e;
      }
    },
  };
  return { prisma, lignes };
}

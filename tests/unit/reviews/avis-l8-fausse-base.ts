// Fausse base en mémoire pour les tests du lot L8 : seulement ce que le service d'invitations et le
// balayage utilisent (`reviewInvitation`, `apporteurReseau`). Sémantique de `where` : égalité,
// `null`, `{ gt, gte, lte, not }`, `OR`.
import type { BaseBalayage } from "@/server/reviews/balayage-invitations";
import type { LigneInvitation } from "@/server/reviews/invitations";

type Ligne = LigneInvitation & Record<string, unknown>;

function egal(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function opOk(valeur: unknown, cond: unknown): boolean {
  if (cond === null) return valeur === null || valeur === undefined;
  if (cond instanceof Date || typeof cond !== "object") return egal(valeur, cond);
  const c = cond as Record<string, unknown>;
  const v = valeur as Date | number | null | undefined;
  if ("not" in c && (c["not"] === null ? v == null : egal(v, c["not"]))) return false;
  if ("gt" in c && !(v != null && (v as Date) > (c["gt"] as Date))) return false;
  if ("gte" in c && !(v != null && (v as Date) >= (c["gte"] as Date))) return false;
  if ("lte" in c && !(v != null && (v as Date) <= (c["lte"] as Date))) return false;
  return true;
}

function correspond(l: Ligne, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (k === "OR") return (cond as Array<Record<string, unknown>>).some((w) => correspond(l, w));
    return opOk(l[k], cond);
  });
}

export interface FausseBase extends BaseBalayage {
  lignes: Ligne[];
  apporteursSignes: Set<string>;
  /** Fait lever Prisma P2021 à chaque accès. */
  migrationAbsente: boolean;
}

export function fausseBase(): FausseBase {
  const lignes: Ligne[] = [];
  const apporteursSignes = new Set<string>();
  const base = { lignes, apporteursSignes, migrationAbsente: false } as FausseBase;
  const garde = () => {
    if (base.migrationAbsente) throw Object.assign(new Error("table absente"), { code: "P2021" });
  };
  const cle = (l: Record<string, unknown>) =>
    [l["publicCible"], l["motif"], l["entiteType"], l["entiteId"]].join("|");
  base.reviewInvitation = {
    async createMany({ data }) {
      garde();
      let count = 0;
      for (const d of data) {
        // Comme Postgres : un NULL dans la clé unique n'est jamais égal à un autre NULL.
        if (d["entiteId"] != null && lignes.some((l) => cle(l) === cle(d))) continue;
        lignes.push({
          role: null,
          offre: null,
          prenomEnc: null,
          envoyeeAt: null,
          relanceAt: null,
          relanceCount: 0,
          utiliseeAt: null,
          revoqueeAt: null,
          ...d,
        } as Ligne);
        count++;
      }
      return { count };
    },
    async findFirst({ where }) {
      garde();
      return lignes.find((l) => correspond(l, where)) ?? null;
    },
    async findMany({ where, take }) {
      garde();
      return lignes.filter((l) => correspond(l, where)).slice(0, take ?? 1000);
    },
    async count({ where }) {
      garde();
      return lignes.filter((l) => correspond(l, where)).length;
    },
    async updateMany({ where, data }) {
      garde();
      const cibles = lignes.filter((l) => correspond(l, where));
      for (const l of cibles) Object.assign(l, data);
      return { count: cibles.length };
    },
  };
  base.apporteurReseau = {
    async findFirst({ where }) {
      garde();
      const id = where["id"] as string;
      return apporteursSignes.has(id) ? { id } : null;
    },
  };
  return base;
}

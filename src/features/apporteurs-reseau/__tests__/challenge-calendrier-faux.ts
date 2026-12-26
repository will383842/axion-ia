// Base en mémoire des tests du calendrier : challenges, niveaux, historique, réglages.
type Ligne = Record<string, unknown>;

export function baseVide() {
  const tables: Record<"challenges" | "paliers" | "historique" | "reglages" | "admins", Ligne[]> = {
    challenges: [],
    paliers: [],
    historique: [],
    reglages: [],
    admins: [{ id: "super", status: "active", role: "super_admin" }],
  };
  let n = 0;
  let lectures = 0;
  const horodatage = () => new Date(Date.UTC(2027, 0, 1, 0, 0, ++n));
  const colle = (l: Ligne, where: Ligne = {}): boolean =>
    Object.entries(where).every(([k, v]) => {
      const x = l[k] ?? null;
      if (v instanceof Date) return x instanceof Date && x.getTime() === v.getTime();
      if (v && typeof v === "object") {
        const o = v as Record<string, unknown>;
        if ("in" in o) return (o["in"] as unknown[]).includes(x);
        if ("not" in o) return x !== o["not"];
      }
      return x === v;
    });
  const table = (nom: keyof typeof tables) => ({
    findMany: async (a: { where?: Ligne; orderBy?: unknown } = {}) => {
      lectures += 1;
      const l = tables[nom].filter((x) => colle(x, a.where));
      return nom === "historique" ? [...l].reverse() : l;
    },
    findFirst: async (a: { where: Ligne }) => tables[nom].find((x) => colle(x, a.where)) ?? null,
    findUnique: async (a: { where: Ligne }) => tables[nom].find((x) => colle(x, a.where)) ?? null,
    count: async (a: { where?: Ligne } = {}) => tables[nom].filter((x) => colle(x, a.where)).length,
    create: async ({ data }: { data: Ligne }) => {
      const l = {
        id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
        creeAt: horodatage(),
        majAt: horodatage(),
        publieAt: null,
        archiveAt: null,
        publicationProgrammeeLe: null,
        suspenduLe: null,
        affiche: null,
        ...data,
      };
      tables[nom].push(l);
      return l;
    },
    createMany: async ({ data }: { data: Ligne[] }) => {
      tables[nom].push(...data);
      return { count: data.length };
    },
    updateMany: async ({ where, data }: { where: Ligne; data: Ligne }) => {
      const l = tables[nom].filter((x) => colle(x, where));
      l.forEach((x) => Object.assign(x, data, { majAt: horodatage() }));
      return { count: l.length };
    },
  });
  const prisma = {
    challengeApporteur: table("challenges"),
    challengePalier: table("paliers"),
    challengeHistorique: table("historique"),
    challengeReglage: table("reglages"),
    adminUser: table("admins"),
    $transaction: async (f: (tx: unknown) => unknown) => f(prisma),
  };
  return { tables, prisma, lectures: () => lectures };
}

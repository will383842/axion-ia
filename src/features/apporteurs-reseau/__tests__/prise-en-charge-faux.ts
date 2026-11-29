// Base en mémoire pour les tests de la prise en charge Société (art. 3.5). Comprend les filtres
// utilisés par `prise-en-charge-societe.ts` (égalité, in, not, gte, gt, lt, lte).

type Ligne = Record<string, unknown>;

function egal(a: unknown, b: unknown): boolean {
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

function valeurOk(v: unknown, f: unknown): boolean {
  if (f && typeof f === "object" && !(f instanceof Date)) {
    const c = f as Record<string, unknown>;
    if ("in" in c) return (c.in as unknown[]).some((x) => egal(x, v));
    if ("not" in c) return !egal(v, c.not);
    if ("gte" in c) return v instanceof Date && v.getTime() >= (c.gte as Date).getTime();
    if ("gt" in c) return v instanceof Date && v.getTime() > (c.gt as Date).getTime();
    if ("lte" in c) return v instanceof Date && v.getTime() <= (c.lte as Date).getTime();
    if ("lt" in c) return v instanceof Date && v.getTime() < (c.lt as Date).getTime();
  }
  return egal(v, f);
}

function correspond(l: Ligne, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([k, f]) => valeurOk(l[k], f));
}

export function creerFauxPrisesEnCharge(init: { prises?: Ligne[]; file?: Ligne[] } = {}) {
  const etat = {
    prises: (init.prises ?? []).map((l) => ({ ...l })),
    file: (init.file ?? []).map((l) => ({ ...l })),
    seq: 0,
  };
  const priseEnChargeSociete = {
    create: async (a: { data: Ligne }) => {
      const l = {
        id: `PEC${++etat.seq}`,
        creeAt: D("2026-11-01T10:00:00Z"),
        rendezVousPrisAt: null,
        rendezVousAt: null,
        commandeAt: null,
        protegeeJusquAt: null,
        prolongeeAt: null,
        echueAt: null,
        termineeAt: null,
        ...a.data,
      };
      etat.prises.push(l);
      return l;
    },
    findUnique: async (a: { where: { id: string } }) =>
      etat.prises.find((l) => l.id === a.where.id) ?? null,
    findMany: async (a: { where?: Ligne; select?: Ligne; take?: number }) =>
      etat.prises.filter((l) => correspond(l, a.where)),
    updateMany: async (a: { where: Ligne; data: Ligne }) => {
      const ls = etat.prises.filter((l) => correspond(l, a.where));
      for (const l of ls) Object.assign(l, a.data);
      return { count: ls.length };
    },
  };
  const declarationEnAttente = {
    findMany: async (a: { where?: Ligne; select?: Ligne; take?: number }) =>
      etat.file.filter((l) => correspond(l, a.where)),
  };
  const db = {
    priseEnChargeSociete,
    declarationEnAttente,
    presentationEntreprise: { findMany: async () => [] },
  };
  return { etat, db: db as never };
}

export const D = (iso: string) => new Date(iso);

export function prise(o: Partial<Record<string, unknown>> & { id: string }): Ligne {
  return {
    siren: "123456782",
    siret: "12345678200017",
    enregistreeAt: D("2026-11-01T10:00:00Z"),
    reserveeJusquAt: D("2026-12-31T22:59:59.999Z"),
    rendezVousPrisAt: null,
    rendezVousAt: null,
    commandeAt: null,
    protegeeJusquAt: null,
    prolongeeAt: null,
    echueAt: null,
    termineeAt: null,
    parId: "ADMIN",
    motif: null,
    creeAt: D("2026-11-01T10:00:00Z"),
    ...o,
  };
}

export function ligneFile(o: Partial<Record<string, unknown>> & { id: string }): Ligne {
  return {
    siren: "123456782",
    siret: "12345678200017",
    statut: "informee",
    fenetreFinAt: D("2026-12-31T22:59:59.999Z"),
    ...o,
  };
}

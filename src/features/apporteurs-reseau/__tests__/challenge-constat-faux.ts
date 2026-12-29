// Faux Prisma en mémoire pour les tests du constat des primes de challenge (lot I, #2464). Valeurs fictives.
export interface Etat {
  challenges: Array<Record<string, unknown>>;
  /** Accords donnés sur un règlement : `{ challengeId, apporteurId }`. */
  acceptations?: Array<Record<string, unknown>>;
  commissions: Array<Record<string, unknown>>;
  factures: Array<Record<string, unknown>>;
  devis: Array<Record<string, unknown>>;
  paiements: Map<string, Date | null>;
  primes: Array<Record<string, unknown>>;
  paliers?: Array<Record<string, unknown>>;
  origines?: Array<Record<string, unknown>>;
  historique?: Array<Record<string, unknown>>;
  clients?: Array<Record<string, unknown>>;
  versements?: Array<Record<string, unknown>>;
  garanties?: Array<Record<string, unknown>>;
  alertes: string[];
  traces?: Array<Record<string, unknown>>;
  refuserCreation: boolean;
  /** Fiches apporteur ; un identifiant absent de la liste est une fiche ordinaire. */
  apporteurs?: Array<Record<string, unknown>>;
  /** Code d'erreur Prisma de la création refusée (défaut : erreur sans code). */
  codeRefus?: string;
}

export const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
export const A1 = "a1000000-0000-4000-8000-000000000001";
export const A2 = "a2000000-0000-4000-8000-000000000002";
export const A3 = "a3000000-0000-4000-8000-000000000003";

export function neuf(): Etat {
  return {
    challenges: [challenge()],
    commissions: [],
    factures: [],
    devis: [],
    paiements: new Map(),
    primes: [],
    alertes: [],
    refuserCreation: false,
  };
}

export function challenge(o: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: CH,
    titre: "Challenge de décembre",
    debutLe: new Date("2026-12-01T00:00:00Z"),
    finLe: new Date("2026-12-31T00:00:00Z"),
    paiementJusquAu: new Date("2027-03-31T00:00:00Z"),
    produit: "journee-ia",
    seuil: 10,
    primeHtCents: 200_000,
    reglement: "Règlement de test, sans condition de prix.",
    statut: "publie",
    publieAt: new Date("2026-12-01T00:00:00Z"),
    archiveAt: null,
    ...o,
  };
}

let n = 0;
/** Une commande de `journees` Journées IA, facturée à `emiseAt`, payée en entier à `payeLe`. */
export function commande(
  e: Etat,
  o: {
    apporteurId: string;
    journees: number;
    emiseAt?: string;
    payeLe?: string | null;
    montantHtCents?: number;
    avoirHtCents?: number;
    gesteCommercial?: boolean;
    parrainage?: boolean;
    statut?: string;
    journeeIa?: boolean;
  },
): string {
  n += 1;
  const id = `f${String(n).padStart(7, "0")}-0000-4000-8000-000000000000`;
  const devisId = `d${String(n).padStart(7, "0")}-0000-4000-8000-000000000000`;
  const emiseAt = new Date(o.emiseAt ?? "2026-12-10T10:00:00Z");
  e.devis.push({
    id: devisId,
    journeeIa: o.journeeIa ?? true,
    lignes: [{ offreCode: "journee-ia", designation: "Journée IA", quantite: o.journees }],
  });
  e.factures.push({
    id,
    devisId,
    numero: `FA-${n}`,
    statut: "payee",
    avoirDeId: null,
    montantHtCents: o.montantHtCents ?? 150_000 * o.journees,
    emiseAt,
    paidAt: new Date(o.payeLe === undefined ? "2026-12-20T10:00:00Z" : (o.payeLe ?? "x")),
  });
  if (o.avoirHtCents)
    e.factures.push({
      id: `${id}-avoir`,
      // Réel : genererAvoirFacture ne recopie PAS devisId sur l'avoir (facture-libre.ts) ; on le lit par avoirDeId.
      devisId: null,
      numero: `AV-${n}`,
      statut: "payee",
      avoirDeId: id,
      gesteCommercial: o.gesteCommercial ?? false,
      montantHtCents: -o.avoirHtCents,
      emiseAt,
      paidAt: emiseAt,
    });
  e.paiements.set(id, o.payeLe === null ? null : new Date(o.payeLe ?? "2026-12-20T10:00:00Z"));
  e.commissions.push({
    id: `c${id}`,
    apporteurId: o.apporteurId,
    factureId: id,
    parrainage: o.parrainage ?? false,
    activite: "formation",
    palier: null,
    factureHtCents: o.montantHtCents ?? 150_000 * o.journees,
    statut: o.statut ?? "due",
  });
  return id;
}

const ok = (v: unknown, c: unknown): boolean => {
  if (v instanceof Date && c instanceof Date) return v.getTime() === c.getTime();
  if (c && typeof c === "object") {
    const o = c as { in?: unknown[]; notIn?: unknown[]; not?: unknown };
    if (o.in) return o.in.includes(v);
    if (o.notIn) return !o.notIn.includes(v);
    if ("not" in o) return (v ?? null) !== o.not;
  }
  return (v ?? null) === (c ?? null);
};
const filtre = (rows: Array<Record<string, unknown>>, w: Record<string, unknown> = {}) =>
  rows.filter((r) => Object.entries(w).every(([k, c]) => k === "OR" || ok(r[k], c)));

export function creerPrisma(e: Etat) {
  const un = (rows: Array<Record<string, unknown>>, id: unknown) => {
    const r = rows.find((x) => x["id"] === id);
    return r ? { ...r } : null;
  };
  // Le garde-fou de la base : les versements VALIDÉS ne dépassent jamais le montant de la prime. En
  // attente, un versement n'engage rien.
  const totalPermis = (v: Record<string, unknown>) => {
    if (v["statut"] !== "validee") return;
    const plafond = e.primes.find((p) => p["id"] === v["primeId"])?.["montantHtCents"];
    const autres = (e.versements ?? [])
      .filter((x) => x["primeId"] === v["primeId"] && x["id"] !== v["id"])
      .filter((x) => ["validee", "a_reprendre"].includes(x["statut"] as string))
      .reduce((n, x) => n + (x["montantHtCents"] as number), 0);
    if (typeof plafond !== "number" || autres + (v["montantHtCents"] as number) > plafond)
      throw new Error("le total versé dépasse le montant de la prime");
  };
  // Le verrou consultatif : les transactions passent l'une derrière l'autre.
  let file: Promise<unknown> = Promise.resolve();
  const base = {
    $executeRaw: async () => 1,
    $transaction: async (cb: (tx: unknown) => Promise<unknown>) => {
      const suite = file.then(() => cb(prisma));
      file = suite.catch(() => {});
      return suite;
    },
    client: {
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.clients ?? [], a.where),
    },
    apporteurReseau: {
      // Le contrat d'une fiche ordinaire : signé avant les challenges d'essai, sans fin.
      findUnique: async (a: { where: { id: string } }) => ({
        signeParSocieteAt: new Date("2026-01-02T10:00:00Z"),
        resilieAt: null,
        ...e.apporteurs?.find((d) => d["id"] === a.where.id),
      }),
      findMany: async (a: { where: { id: { in: string[] } } }) =>
        a.where.id.in.map(
          (id) =>
            e.apporteurs?.find((d) => d["id"] === id) ?? {
              id,
              siren: "123456789",
              nom: "Fictif",
              email: "fictif@exemple.test",
              noteInterne: null,
            },
        ),
    },
    challengeApporteur: {
      findUnique: async (a: { where: { id: string } }) => un(e.challenges, a.where.id),
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.challenges, a.where),
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const l = filtre(e.challenges, a.where);
        for (const r of l) Object.assign(r, a.data);
        return { count: l.length };
      },
    },
    commissionApporteur: {
      findUnique: async (a: { where: { id: string } }) => un(e.commissions, a.where.id),
      findFirst: async (a: { where?: Record<string, unknown> }) =>
        filtre(e.commissions, a.where)[0] ?? null,
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.commissions, a.where),
      create: async (a: { data: Record<string, unknown> }) => {
        // Unicité réelle : (factureId, apporteurId, parrainage).
        if (
          e.commissions.some(
            (c) =>
              c["factureId"] === a.data["factureId"] &&
              c["apporteurId"] === a.data["apporteurId"] &&
              !!c["parrainage"] === !!a.data["parrainage"],
          )
        )
          throw Object.assign(new Error("unique"), { code: "P2002" });
        const l = { id: `com${e.commissions.length + 1}`, litigeDepuis: null, ...a.data };
        e.commissions.push(l);
        return { id: l.id };
      },
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const l = filtre(e.commissions, a.where);
        for (const r of l) Object.assign(r, a.data);
        return { count: l.length };
      },
    },
    activityLog: {
      create: async (a: { data: Record<string, unknown> }) => {
        (e.traces ??= []).push(a.data);
        return a.data;
      },
    },
    factureFormation: {
      findUnique: async (a: { where: { id: string } }) => un(e.factures, a.where.id),
      findMany: async (a: {
        where: { OR?: Array<Record<string, { in: string[] }>> } & Record<string, unknown>;
      }) => {
        const { OR, ...reste } = a.where;
        if (!OR) return filtre(e.factures, reste as Record<string, unknown>);
        return filtre(e.factures, reste as Record<string, unknown>).filter((f) =>
          OR.some((c) => Object.entries(c).every(([k, v]) => ok(f[k], v))),
        );
      },
    },
    devis: {
      findUnique: async (a: { where: { id: string } }) => un(e.devis, a.where.id),
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.devis, a.where),
    },
    garantieJourneeIa: {
      findMany: async (a: { where?: Record<string, unknown> }) =>
        filtre(e.garanties ?? [], a.where),
    },
    challengeHistorique: {
      findMany: async (a: { where?: Record<string, unknown> }) =>
        filtre(e.historique ?? [], a.where),
      create: async (a: { data: Record<string, unknown> }) => {
        (e.historique ??= []).push(a.data);
        return a.data;
      },
    },
    // Lot 5-D12 : aucune décision à la main dans ces scénarios.
    challengeDecisionJournee: { findMany: async () => [] },
    venteOrigine: {
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const l = filtre(e.origines ?? [], a.where);
        for (const r of l) Object.assign(r, a.data);
        return { count: l.length };
      },
      create: async (a: { data: Record<string, unknown> }) => {
        (e.origines ??= []).push({ ...a.data });
        return a.data;
      },
      upsert: async (a: {
        where: { factureId: string };
        create: Record<string, unknown>;
        update: Record<string, unknown>;
      }) => {
        const l = (e.origines ??= []).find((o) => o["factureId"] === a.where.factureId);
        if (l) return Object.assign(l, a.update);
        e.origines.push({ ...a.create });
        return a.create;
      },
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.origines ?? [], a.where),
    },
    challengePalier: {
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.paliers ?? [], a.where),
      createMany: async (a: { data: Array<Record<string, unknown>> }) => {
        let count = 0;
        for (const d of a.data) {
          const paliers = (e.paliers ??= []);
          if (
            paliers.some(
              (p) =>
                p["challengeId"] === d["challengeId"] &&
                p["versionReglement"] === d["versionReglement"] &&
                p["rang"] === d["rang"],
            )
          )
            continue;
          paliers.push({ ...d });
          count += 1;
        }
        return { count };
      },
    },
    // Aucun lot (lot 5-G1) : la reprise d'une prime les consulte.
    challengeRemiseLot: {
      findFirst: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    challengePrimeVersement: {
      findMany: async (a: { where?: Record<string, unknown> }) =>
        filtre(e.versements ?? [], a.where).map((r) => ({ ...r })),
      create: async (a: { data: Record<string, unknown> }) => {
        const l = (e.versements ??= []);
        if (
          l.some(
            (v) => v["primeId"] === a.data["primeId"] && v["palierRang"] === a.data["palierRang"],
          )
        )
          throw Object.assign(new Error("unique"), { code: "P2002" });
        const v = {
          id: `v${l.length + 1}`,
          commissionId: null,
          decideePar: null,
          motif: null,
          ...a.data,
        };
        totalPermis(v);
        l.push(v);
        return { ...v };
      },
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const l = filtre(e.versements ?? [], a.where);
        for (const r of l) {
          totalPermis({ ...r, ...a.data });
          Object.assign(r, a.data);
        }
        return { count: l.length };
      },
    },
    challengeMandatFacture: { findMany: async () => [] },
    challengeAcceptation: {
      findFirst: async (a: { where: Record<string, unknown> }) =>
        (e.acceptations ?? []).find(
          (x) =>
            x["challengeId"] === a.where["challengeId"] &&
            x["apporteurId"] === a.where["apporteurId"],
        ) ?? null,
    },
    challengePrime: {
      findUnique: async (a: { where: { id: string } }) => un(e.primes, a.where.id),
      findMany: async (a: { where?: Record<string, unknown> }) => filtre(e.primes, a.where),
      findFirst: async (a: { where: Record<string, unknown> }) =>
        filtre(e.primes, a.where)[0] ?? null,
      create: async (a: { data: Record<string, unknown> }) => {
        if (e.refuserCreation)
          throw Object.assign(new Error("une seule prime par période"), { code: e.codeRefus });
        if (
          e.primes.some(
            (p) =>
              p["challengeId"] === a.data["challengeId"] &&
              p["apporteurId"] === a.data["apporteurId"],
          )
        )
          throw Object.assign(new Error("unique"), { code: "P2002" });
        const p = { id: `p${e.primes.length + 1}`, statut: "a_valider", ...a.data };
        e.primes.push(p);
        return p;
      },
      update: async (a: { where: { id: string }; data: Record<string, unknown> }) => {
        const p = e.primes.find((x) => x["id"] === a.where.id)!;
        Object.assign(p, a.data);
        return p;
      },
      updateMany: async (a: { where: Record<string, unknown>; data: Record<string, unknown> }) => {
        const l = filtre(e.primes, a.where);
        for (const r of l) Object.assign(r, a.data);
        return { count: l.length };
      },
    },
  };
  const prisma = base;
  return prisma;
}

// @vitest-environment node

/**
 * Suites de #4749 — une issue INCONNUE ne se renvoie jamais : le relais a pu prendre le message.
 * L'action à l'unité, le lot, le compte du bouton, l'écran et la sonde lisent la même règle.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

const d = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  count: vi.fn(),
  updateMany: vi.fn(),
  getJob: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const emailLog = {
    findUnique: (...a: unknown[]) => d.findUnique(...a),
    findMany: (...a: unknown[]) => d.findMany(...a),
    findFirst: (...a: unknown[]) => d.findFirst(...a),
    count: (...a: unknown[]) => d.count(...a),
    updateMany: (...a: unknown[]) => d.updateMany(...a),
  };
  return {
    prisma: {
      emailLog,
      $transaction: async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ $queryRaw: (...a: unknown[]) => d.queryRaw(...a), emailLog }),
    },
  };
});
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u1", role: "admin" }),
  logQualiopiActivity: async () => {},
}));
vi.mock("@/server/email/suppression", () => ({
  verdictAvantEnvoi: async () => ({ retenu: false }),
}));
vi.mock("@/server/queue/queues", () => ({
  emailsQueue: { getJob: (...a: unknown[]) => d.getJob(...a) },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

import { PREFIXE_ISSUE_INCONNUE } from "@/lib/email/reponse-manuelle-etat";
import { whereEnvoisBloques, whereIssueInconnue } from "@/server/email/health";
import { MOTIF_LIEN_RETIRE_AU_DEPART } from "@/server/email/lien-signature-echec";
import { MOTIF_LIEN_REFUSE_AU_RENDU } from "@/server/email/lien-signature-refuse-au-rendu";
import { renvoyerEchecsEnLotAction, renvoyerEmailAction } from "../actions";
import { resumerEchecsRenvoyables } from "../query";

const DOUTEUX = [
  `${PREFIXE_ISSUE_INCONNUE}read ECONNRESET`,
  `${PREFIXE_ISSUE_INCONNUE}Reached maximum number of retries after connection was closed`,
  "read ECONNRESET",
  "Timeout",
  "Connection closed unexpectedly",
  "Unexpected socket close",
  "Envoi trop long : durée maximale dépassée",
  "Timeout | renvoi : Job purgé de la file.",
];
const SURS = [
  null,
  "535 Authentication Failed",
  "Connection timeout",
  "Greeting never received",
  // Coupure à l'accueil (`ECONNECTION`) : le worker la classe « rien parti », elle reste renvoyable.
  "Reached maximum number of retries after connection was closed",
];

/** Évalue un `where` sur la seule colonne `error`, avec la logique NULL de SQL. */
function vaut(w: unknown, error: string | null): boolean | null {
  const et = (v: (boolean | null)[]): boolean | null =>
    v.includes(false) ? false : v.includes(null) ? null : true;
  const non = (v: boolean | null): boolean | null => (v === null ? null : !v);
  const champ = (f: unknown): boolean | null => {
    if (f === null) return error === null;
    if (error === null) return null;
    if (typeof f === "string") return error === f;
    const o = f as { startsWith?: string; in?: string[]; not?: string };
    if (o.startsWith !== undefined) return error.startsWith(o.startsWith);
    if (o.in !== undefined) return o.in.includes(error);
    return error !== o.not;
  };
  return et(
    Object.entries(w as Record<string, unknown>).map(([cle, v]) => {
      if (cle === "error") return champ(v);
      if (cle === "AND") return et((v as unknown[]).map((x) => vaut(x, error)));
      if (cle === "OR") return non(et((v as unknown[]).map((x) => non(vaut(x, error)))));
      if (cle === "NOT") return non(vaut(v, error));
      return true; // autres colonnes : hors sujet ici
    }),
  );
}
/** Seules les conditions sur le motif : les bornes de date sont hors sujet. */
const surLeMotif = (w: unknown): unknown => {
  const { AND = [], OR } = w as { AND?: unknown[]; OR?: unknown[] };
  // Un `OR` de tête sur des dates n'est pas un filtre de motif.
  return { AND, ...(JSON.stringify(OR ?? "").includes('"error"') ? { OR } : {}) };
};

const ID = "6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const vieille = new Date(Date.now() - 20 * 60_000);
const ligne = {
  id: ID,
  status: "failed",
  jobId: "job-42",
  template: "x",
  recipient: "a@b.fr",
  attempts: 1,
  dueAt: vieille,
  createdAt: vieille,
};
const retry = vi.fn();
const job = { getState: async () => "failed", retry, finishedOn: vieille.getTime() - 1000 };

beforeEach(() => {
  vi.clearAllMocks();
  d.getJob.mockResolvedValue(job);
  d.updateMany.mockResolvedValue({ count: 1 });
  d.findMany.mockResolvedValue([]);
  d.findFirst.mockResolvedValue(null);
  d.count.mockResolvedValue(0);
  d.queryRaw.mockResolvedValue([{ locked: true }]);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("à l'unité", () => {
  it.each(DOUTEUX)("échec « %s » : refus, ni écriture ni appel à la file", async (error) => {
    d.findUnique.mockResolvedValue({ ...ligne, error });
    const r = await renvoyerEmailAction({ id: ID });
    expect((r as { error: string }).error).toContain("peut-être déjà arrivé");
    expect((r as { error: string }).error).toContain("auprès du destinataire");
    expect(d.getJob).not.toHaveBeenCalled();
    expect(d.updateMany).not.toHaveBeenCalled();
  });

  it.each([{ attempts: 0 }, { dueAt: null }])(
    "reprise que l'écran ne propose pas (%o) : refusée",
    async (autre) => {
      d.findUnique.mockResolvedValue({ ...ligne, status: "pending", error: null, ...autre });
      expect((await renvoyerEmailAction({ id: ID })).ok).toBe(false);
      expect(retry).not.toHaveBeenCalled();
      expect(d.updateMany).not.toHaveBeenCalled();
    },
  );
});

describe("le lot et le compte du bouton", () => {
  const verifie = (where: unknown): void => {
    for (const e of DOUTEUX) expect(vaut(surLeMotif(where), e), e).not.toBe(true);
    for (const e of SURS) expect(vaut(surLeMotif(where), e), String(e)).toBe(true);
    expect(vaut(surLeMotif(where), MOTIF_LIEN_REFUSE_AU_RENDU)).toBe(false);
    expect(vaut(surLeMotif(where), MOTIF_LIEN_RETIRE_AU_DEPART)).toBe(false);
  };

  it("le lot écarte les motifs douteux et les liens refusés", async () => {
    await renvoyerEchecsEnLotAction({
      confirmation: "oui",
      attendus: 5,
      jusquA: new Date().toISOString(),
    });
    verifie((d.findMany.mock.calls[0]![0] as { where: unknown }).where);
  });

  it("le compte du bouton écarte les mêmes", async () => {
    await resumerEchecsRenvoyables("admin");
    verifie((d.findMany.mock.calls[0]![0] as { where: unknown }).where);
  });

  it("le titre « jamais arrivés » ne compte ni douteux ni lien refusé, compté à part", async () => {
    d.count.mockResolvedValueOnce(2).mockResolvedValueOnce(3);
    const r = await resumerEchecsRenvoyables("admin");
    verifie((d.count.mock.calls[0]![0] as { where: unknown }).where);
    expect(r.sansJob).toBe(2);
    expect(r.lienRefuse).toBe(3);
    // Le compte à part couvre les deux motifs de lien mort.
    expect((d.count.mock.calls[1]![0] as { where: { OR: unknown[] } }).where.OR).toEqual([
      { error: { startsWith: MOTIF_LIEN_REFUSE_AU_RENDU } },
      { error: { startsWith: MOTIF_LIEN_RETIRE_AU_DEPART } },
    ]);
  });

  it("panne en cours et dernier motif « lien refusé » : ce motif est dit", async () => {
    const t = Date.now();
    const echec = (min: number, error: string) => ({
      recipient: `${min}@x.fr`,
      template: "x",
      error,
      failedAt: new Date(t - min * 60_000),
      createdAt: new Date(t - min * 60_000),
    });
    const ancien = echec(30, "535 Authentication Failed");
    d.findMany
      .mockResolvedValueOnce([ancien])
      .mockResolvedValueOnce([ancien, echec(20, "451 x"), echec(5, MOTIF_LIEN_REFUSE_AU_RENDU)]);
    const r = await resumerEchecsRenvoyables("admin");
    expect(r.panneEnCours).toBe(true);
    expect(MOTIF_LIEN_REFUSE_AU_RENDU.startsWith(r.motif!)).toBe(true);
  });
});

describe("la sonde", () => {
  const depuis = new Date();
  it.each(DOUTEUX)("« %s » : pas « bloqué en file », signalé en issue inconnue", (e) => {
    expect(vaut(surLeMotif(whereEnvoisBloques(depuis)), e)).not.toBe(true);
    expect(vaut(surLeMotif(whereIssueInconnue(depuis)), e)).toBe(true);
  });

  it.each(SURS)("« %s » : reste un vrai blocage", (e) => {
    expect(vaut(surLeMotif(whereEnvoisBloques(depuis)), e)).toBe(true);
    expect(vaut(surLeMotif(whereIssueInconnue(depuis)), e)).not.toBe(true);
  });
});

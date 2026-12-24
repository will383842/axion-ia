// W1-S6 (relecture) — une ligne « en attente » laissée par un envoi abandonné à la durée maximale
// n'est pas une « file non consommée » ; et un envoi d'issue douteuse n'est jamais « rien parti ».
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  status: string;
  error: string | null;
  failedAt: Date | null;
  dueAt: Date | null;
  createdAt: Date;
};

const h = vi.hoisted(() => ({
  lignes: [] as unknown[],
  alerte: vi.fn(),
  notify: vi.fn(async () => ({ ok: true })),
  resolues: [] as string[],
}));

/** Applique un `where` comme la base : une comparaison sur une colonne NULL est toujours fausse. */
function garde(ligne: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([cle, v]) => {
    if (cle === "NOT") return !garde(ligne, v as Record<string, unknown>);
    if (cle === "OR") return (v as Record<string, unknown>[]).some((w) => garde(ligne, w));
    if (cle === "AND") return (v as Record<string, unknown>[]).every((w) => garde(ligne, w));
    const x = ligne[cle];
    if (v === null || typeof v !== "object") return x === v;
    const op = v as { lt?: Date; gte?: Date; not?: unknown; startsWith?: string };
    if (op.startsWith !== undefined) return typeof x === "string" && x.startsWith(op.startsWith);
    if ("not" in op) return op.not === null ? x !== null : x !== null && x !== op.not;
    if (op.lt) return x instanceof Date && x < op.lt;
    if (op.gte) return x instanceof Date && x >= op.gte;
    throw new Error(`filtre non simulé : ${cle}`);
  });
}

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      count: vi.fn(
        async (a: { where: Record<string, unknown> }) =>
          (h.lignes as Record<string, unknown>[]).filter((l) => garde(l, a.where)).length,
      ),
      findFirst: vi.fn(async () => null),
      aggregate: vi.fn(async (a: { where: Record<string, unknown> }) => {
        const l = (h.lignes as Ligne[]).filter((x) =>
          garde(x as unknown as Record<string, unknown>, a.where),
        );
        const max = (d: (Date | null)[]) =>
          d.reduce<Date | null>((m, x) => (x && (!m || x > m) ? x : m), null);
        return {
          _max: { dueAt: max(l.map((x) => x.dueAt)), createdAt: max(l.map((x) => x.createdAt)) },
        };
      }),
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(),
    },
    emailOutbox: { findMany: vi.fn(async () => []), updateMany: vi.fn() },
    alerteSysteme: {
      updateMany: vi.fn(async () => ({ count: 0 })),
      findFirst: vi.fn(async (a: { where: { message: string } }) =>
        h.resolues.includes(a.where.message) ? { id: "a1" } : null,
      ),
    },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { get: vi.fn(async () => null), set: vi.fn() } }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuActualiser: (...a: unknown[]) => h.alerte(...a),
  resoudreAlertesParCode: vi.fn(async () => 0),
}));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));

import { noterIssueInconnue } from "./email-log";
import { verifierSanteEmails } from "./health";
import { prisma } from "@/lib/prisma";
import {
  MOTIF_ENVOI_TROP_LONG,
  estMotifIssueDouteuse,
  motifIssueDouteuse,
} from "./motif-issue-inconnue";
import { trancherApprouveAncien, type EtatTacheOutbox } from "./outbox-en-cours";

const MAINT = new Date("2026-12-23T10:00:00Z");
const ilYA = (min: number) => new Date(MAINT.getTime() - min * 60_000);
const ligne = (over: Partial<Ligne> = {}): Ligne => ({
  status: "pending",
  error: null,
  failedAt: null,
  dueAt: ilYA(60),
  createdAt: ilYA(60),
  ...over,
});
const inconnue = (over: Partial<Ligne> = {}) => ligne({ error: MOTIF_ENVOI_TROP_LONG, ...over });
const codes = () => h.alerte.mock.calls.map((c) => (c[0] as { code: string }).code);

beforeEach(() => {
  vi.clearAllMocks();
  h.lignes = [];
  h.resolues = [];
  process.env["ZEPTOMAIL_WEBHOOK_KEY"] = "cle";
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("santé e-mail — issue d'envoi inconnue", () => {
  it("ligne d'issue inconnue seule : alerte « à vérifier », aucune alerte de file", async () => {
    h.lignes = [inconnue()];
    const s = await verifierSanteEmails(MAINT);
    expect(s.bloquesEnFile).toBe(0);
    expect(codes()).toEqual(["emails_abandonnes_issue_inconnue"]);
    const alerte = h.alerte.mock.calls[0]?.[0] as { titre: string; message: string };
    expect(alerte.titre).toContain("à vérifier");
    expect(`${alerte.titre} ${alerte.message}`).not.toContain("@");
  });

  it("file arrêtée : l'alerte de file part toujours, même avec des lignes d'issue inconnue", async () => {
    h.lignes = [inconnue(), inconnue(), ligne(), ligne({ error: "450 réessayer plus tard" })];
    const s = await verifierSanteEmails(MAINT);
    expect(s.bloquesEnFile).toBe(2);
    expect(codes()).toContain("emails_bloques_en_file");
    expect(codes()).toContain("emails_abandonnes_issue_inconnue");
  });

  it("ligne remise en file à la main (motif effacé, failedAt gardé) : de nouveau surveillée", async () => {
    h.lignes = [ligne({ failedAt: ilYA(600) })];
    const s = await verifierSanteEmails(MAINT);
    expect(s.bloquesEnFile).toBe(1);
    expect(codes()).toEqual(["emails_bloques_en_file"]);
  });

  it("au-delà de 7 jours, l'alerte n'est plus relancée", async () => {
    h.lignes = [inconnue({ dueAt: ilYA(8 * 1440), createdAt: ilYA(8 * 1440) })];
    await verifierSanteEmails(MAINT);
    expect(codes()).toEqual([]);
  });
});

describe("santé e-mail — marqueur, date du dernier cas et alerte déjà résolue", () => {
  const messages = () => h.alerte.mock.calls.map((c) => (c[0] as { message: string }).message);

  it.each([
    "read ECONNRESET",
    "read ECONNRESET | renvoi : Job purgé de la file (rétention dépassée).",
  ])("« %s » marqué : issue inconnue, jamais « file non consommée »", async (brut) => {
    h.lignes = [ligne({ error: motifIssueDouteuse(brut) })];
    const s = await verifierSanteEmails(MAINT);
    expect(s.issuesInconnues).toBe(1);
    expect(s.bloquesEnFile).toBe(0);
  });

  it("failedAt rempli n'écarte plus une ligne marquée", async () => {
    h.lignes = [ligne({ error: motifIssueDouteuse("read ECONNRESET"), failedAt: ilYA(600) })];
    const s = await verifierSanteEmails(MAINT);
    expect(s.issuesInconnues).toBe(1);
    expect(s.bloquesEnFile).toBe(0);
  });

  it("un nouvel incident change le message de l'alerte, sans aucune adresse", async () => {
    h.lignes = [inconnue({ dueAt: ilYA(300), createdAt: ilYA(300) })];
    await verifierSanteEmails(MAINT);
    h.lignes.push(inconnue({ dueAt: ilYA(30), createdAt: ilYA(30) }));
    await verifierSanteEmails(MAINT);
    const [avant, apres] = messages();
    expect(avant).toContain("Dernier cas : 23/12/2026");
    expect(apres).not.toBe(avant);
    expect(`${avant}${apres}`).not.toContain("@");
  });

  it("Telegram ne répète pas une alerte déjà résolue, mais annonce le cas suivant", async () => {
    h.lignes = [inconnue()];
    await verifierSanteEmails(MAINT);
    expect(h.notify).toHaveBeenCalledTimes(1);
    h.resolues = messages();
    await verifierSanteEmails(MAINT);
    expect(h.notify).toHaveBeenCalledTimes(1);
    h.lignes.push(inconnue({ dueAt: ilYA(30), createdAt: ilYA(30) }));
    await verifierSanteEmails(MAINT);
    expect(h.notify).toHaveBeenCalledTimes(2);
  });
});

describe("santé e-mail — l'alerte porte l'heure de l'incident, pas l'échéance de la ligne", () => {
  beforeEach(() => {
    vi.mocked(prisma.emailLog.updateMany).mockImplementation((async (a: {
      where: Record<string, unknown>;
      data: Record<string, unknown>;
    }) => {
      const vises = (h.lignes as Record<string, unknown>[]).filter((l) => garde(l, a.where));
      for (const l of vises) Object.assign(l, a.data);
      return { count: vises.length };
    }) as never);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const incident = async (jobId: string, quand: Date) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(quand);
    await noterIssueInconnue({
      template: "x",
      recipient: "a@exemple.invalid",
      locale: "fr",
      marketing: false,
      jobId,
      attempts: 1,
      error: motifIssueDouteuse("read ECONNRESET"),
    });
  };
  const enFile = (jobId: string, min: number) => ({
    ...ligne({ dueAt: ilYA(min), createdAt: ilYA(min) }),
    jobId,
  });

  it("alerte résolue, puis incident sur une ligne d'échéance plus ancienne : nouvelle alerte", async () => {
    h.lignes = [enFile("recent", 300)];
    await incident("recent", ilYA(200));
    await verifierSanteEmails(MAINT);
    expect(h.notify).toHaveBeenCalledTimes(1);
    h.resolues = h.alerte.mock.calls.map((c) => (c[0] as { message: string }).message);
    h.lignes.push(enFile("ancien", 2000));
    await incident("ancien", ilYA(30));
    await verifierSanteEmails(MAINT);
    expect(h.notify).toHaveBeenCalledTimes(2);
  });

  it("ligne dont l'échéance avait plus de 7 jours : l'incident est signalé", async () => {
    h.lignes = [enFile("vieux", 8 * 1440)];
    await incident("vieux", ilYA(5));
    const s = await verifierSanteEmails(MAINT);
    expect(s.issuesInconnues).toBe(1);
    expect(codes()).toEqual(["emails_abandonnes_issue_inconnue"]);
  });
});

describe("motif d'issue douteuse — marqueur et anciens motifs", () => {
  it.each([
    motifIssueDouteuse("read ECONNRESET"),
    `${motifIssueDouteuse("read ECONNRESET")} | renvoi : Job « active » côté file, pas en échec.`,
    "Timeout | renvoi : Job purgé de la file (rétention dépassée).",
  ])("« %s » est reconnu", (motif) => {
    expect(estMotifIssueDouteuse(motif)).toBe(true);
  });
});

describe("balayage des « approuvé » — une issue douteuse n'est jamais « rien parti »", () => {
  const trancher = (tache: EtatTacheOutbox, status: string, error: string | null) =>
    trancherApprouveAncien({
      tache,
      journal: { status, error },
      approuveAt: ilYA(120),
      maintenant: MAINT,
    });

  it.each([
    MOTIF_ENVOI_TROP_LONG,
    "Timeout",
    "Connection closed unexpectedly",
    "Unexpected socket close",
    "read ECONNRESET",
  ])("« %s » : issue inconnue, tâche échouée ou absente", (motif) => {
    for (const tache of ["echouee", "absente"] as const) {
      for (const status of ["pending", "failed"]) {
        expect(trancher(tache, status, motif)).toBe("issue_inconnue");
      }
    }
  });

  it.each([
    "Connection timeout",
    "Greeting never received",
    "Reached maximum number of retries after connection was closed",
    "550 boîte inconnue",
    null,
  ])("« %s » : rien n'est parti", (motif) => {
    expect(trancher("echouee", "failed", motif)).toBe("rien_parti");
  });
});

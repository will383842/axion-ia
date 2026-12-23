// W1-S6 (relecture) — une ligne « en attente » laissée par un envoi abandonné à la durée maximale
// n'est pas une « file non consommée » ; et un envoi d'issue douteuse n'est jamais « rien parti ».
import { beforeEach, describe, expect, it, vi } from "vitest";

type Ligne = {
  status: string;
  error: string | null;
  failedAt: Date | null;
  dueAt: Date | null;
  createdAt: Date;
};

const h = vi.hoisted(() => ({ lignes: [] as unknown[], alerte: vi.fn() }));

/** Applique un `where` comme la base : une comparaison sur une colonne NULL est toujours fausse. */
function garde(ligne: Record<string, unknown>, where: Record<string, unknown>): boolean {
  return Object.entries(where).every(([cle, v]) => {
    if (cle === "OR") return (v as Record<string, unknown>[]).some((w) => garde(ligne, w));
    if (cle === "AND") return (v as Record<string, unknown>[]).every((w) => garde(ligne, w));
    const x = ligne[cle];
    if (v === null || typeof v !== "object") return x === v;
    const op = v as { lt?: Date; gte?: Date; not?: unknown };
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
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(),
    },
    emailOutbox: { findMany: vi.fn(async () => []), updateMany: vi.fn() },
    alerteSysteme: { updateMany: vi.fn(async () => ({ count: 0 })) },
  },
}));
vi.mock("@/lib/redis", () => ({ redis: { get: vi.fn(async () => null), set: vi.fn() } }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  creerOuActualiser: (...a: unknown[]) => h.alerte(...a),
  resoudreAlertesParCode: vi.fn(async () => 0),
}));
vi.mock("@/server/notifications", () => ({ notify: vi.fn(async () => ({ ok: true })) }));

import { verifierSanteEmails } from "./health";
import { MOTIF_ENVOI_TROP_LONG } from "./motif-issue-inconnue";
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

  it("ligne remise en file à la main après un échec (failedAt gardé) : de nouveau surveillée", async () => {
    h.lignes = [inconnue({ failedAt: ilYA(600) })];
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
    "Reached maximum number of retries after connection was closed",
  ])("« %s » : issue inconnue, tâche échouée ou absente", (motif) => {
    for (const tache of ["echouee", "absente"] as const) {
      for (const status of ["pending", "failed"]) {
        expect(trancher(tache, status, motif)).toBe("issue_inconnue");
      }
    }
  });

  it.each(["Connection timeout", "Greeting never received", "550 boîte inconnue", null])(
    "« %s » : rien n'est parti, comme avant",
    (motif) => {
      expect(trancher("echouee", "failed", motif)).toBe("rien_parti");
    },
  );
});

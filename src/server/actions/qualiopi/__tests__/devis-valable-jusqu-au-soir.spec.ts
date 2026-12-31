/**
 * Sans date saisie, un devis (création, révision, formules) est enregistré valable jusqu'à la fin
 * de la journée, heure de Paris, sans changer le jour imprimé.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { offreFictive } from "@/server/qualiopi/devis/offre-fixtures.spec-util";

import { CLIENT, fausseBaseDevis } from "./_devis-transactionnel";

const h = vi.hoisted(() => ({ db: null as unknown }));

vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.db;
  },
}));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({
    userId: "55555555-5555-4555-8555-555555555555",
    role: "admin",
  }),
  requireHabilitation: async () => ({ userId: "u", role: "admin" }),
  logQualiopiActivity: async () => undefined,
}));
vi.mock("@/server/qualiopi/config/site-settings", () => ({
  getQualiopiConfig: async () => "assujetti",
}));
vi.mock("@/server/qualiopi/devis/interrupteur-formules", () => ({
  formulesActives: async () => true,
}));
vi.mock("@/server/qualiopi/documents/documents-service", () => ({ generateDocument: vi.fn() }));
vi.mock("@/server/actions/qualiopi/documents", () => ({ genererConventionAction: vi.fn() }));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));

import { createDevisAction, reviseDevisAction } from "../devis";
import { creerDevisFormulesAction } from "../devis-formules";

const ORIGINE = "66666666-6666-4666-8666-666666666666";

/** 00 h 30 à Paris le 16 juillet 2026 : le serveur (UTC) est encore le 15. */
const CREATION = new Date("2026-07-15T22:30:00Z");
/** 30 jours après le 16 juillet, jour de Paris : le 15 août, enregistré à 23 h 59 min 59 s à Paris. */
const ATTENDUE = "2026-08-15T21:59:59.000Z";

function base() {
  const f = fausseBaseDevis({ collisionsAuCreate: 0 });
  const db = f.db as unknown as { client: { findUnique: unknown } };
  const client = db.client.findUnique as (a: unknown) => Promise<object | null>;
  db.client.findUnique = async (a: unknown) => ({ ...(await client(a)), type: "entreprise" });
  h.db = f.db;
  return f.etat;
}

const date = (d: Record<string, unknown> | undefined) =>
  (d?.["dateValidite"] as Date | undefined)?.toISOString();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(CREATION);
});
afterEach(() => {
  vi.useRealTimers();
});

describe("date de validité par défaut", () => {
  it("devis classique", async () => {
    const etat = base();
    const r = await createDevisAction({
      clientId: CLIENT,
      lignes: [{ designation: "Journée", quantite: 1, prixUnitaireHtCents: 100000 }],
    } as never);
    expect(r).not.toHaveProperty("error");
    expect(date(etat.devis[0])).toBe(ATTENDUE);
  });

  it("devis à formules", async () => {
    const etat = base();
    const o = offreFictive();
    const r = await creerDevisFormulesAction({
      clientId: CLIENT,
      offre: { ...o, abonnement: { ...o.abonnement!, indemniteSortieTauxBps: 0 } },
      activite: "implementation",
    } as never);
    expect(r).not.toHaveProperty("error");
    expect(date(etat.devis[0])).toBe(ATTENDUE);
  });

  it("révision", async () => {
    const etat = base();
    etat.devis.push({
      id: ORIGINE,
      numero: "AXI-DEV-2026-001",
      statut: "envoye",
      clientId: CLIENT,
      lignes: [],
      activite: null,
      refClient: null,
      financementSuggere: null,
      mentionTva: "x",
      montantTotalHtCents: 100000,
      montantOpcoEstimeCents: null,
      resteAChargeCents: null,
      conditionsParticulieres: null,
      journeeIa: false,
    });
    const r = await reviseDevisAction(ORIGINE);
    expect(r).not.toHaveProperty("error");
    expect(date(etat.devis.find((d) => d["replacesDevisId"] === ORIGINE))).toBe(ATTENDUE);
  });
});

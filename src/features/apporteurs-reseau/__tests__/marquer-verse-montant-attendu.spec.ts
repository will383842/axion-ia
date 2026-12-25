import { beforeEach, describe, expect, it, vi } from "vitest";

// Option `montantAttenduCents` de marquerVerse (bouton Telegram « Payé », fiche F4) : refus si le total à
// verser diffère de celui annoncé, rien n'est écrit.

// Ces tests simulent la base : les tables de l'examen d'appel n'y existent pas. « Aucun examen » = comportement d'avant.
vi.mock("../examen-commission", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  examenDisponible: async () => false,
}));
vi.mock("@/lib/prisma", async () => ({ prisma: (await import("./simulateur-tva")).prisma }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(async (siren: string) => ({
    ok: true,
    entreprise: { siren, active: true },
  })),
}));
vi.mock("@/server/queue/lib/sentry-worker", async () => ({
  captureWorkerError: vi.fn((_a: string, _b: string, _c: unknown, err: Error) => {
    await_etat().sentry.push(err.message);
  }),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("@/lib/destinataires-internes", () => ({
  destinataireAlertesInternes: () => "will@interne",
}));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../envois", async () => {
  const h = await import("./simulateur-tva");
  return {
    envoyer: vi.fn(async (e: Record<string, unknown>) => {
      h.etat.envoyes.push(e);
      if (typeof e["jobId"] === "string") h.etat.jobIds.add(e["jobId"]);
      return "envoye";
    }),
    jobIdVirementFait: (numeros: readonly string[]) => `virement-${[...numeros].join("-")}`,
    envoyerConfirmationVirement: vi.fn(async (e: Record<string, unknown>) => {
      h.etat.confirmations.push(e);
      return "envoye";
    }),
  };
});
vi.mock("@/server/queue/queues", async () => {
  const h = await import("./simulateur-tva");
  return {
    enqueueEmail: vi.fn(
      async (
        _g: string,
        _d: string,
        _l: string,
        payload: Record<string, unknown>,
        opts: { jobId: string },
      ) => {
        h.etat.alertes.push({ jobId: opts.jobId, payload });
        h.etat.jobIds.add(opts.jobId);
        return { enqueued: true };
      },
    ),
  };
});
vi.mock("@/server/qualiopi/documents/organisme", () => ({
  getOrganismeIdentite: async () => ({ raisonSociale: "Axion IA" }),
}));
vi.mock("@/server/qualiopi/documents/render", () => ({
  renderPdfToBuffer: async () => ({ buffer: Buffer.from("pdf") }),
  storeAndSignPdf: vi.fn(async () => "https://signe"),
}));
vi.mock("@/server/qualiopi/documents/templates/autofacture-honoraires", () => ({
  AutofactureHonorairesPdf: () => null,
}));

import * as h from "./simulateur-tva";
import { facturerApporteur, marquerVerse } from "../facturation";
import { oublierPiecesFigeesDisponible } from "../tva-pieces";
import { oublierLitigeDisponible } from "../litige";

// Petit détour : le mock Sentry est hoisté avant l'import du simulateur.
function await_etat() {
  return (globalThis as unknown as { __etatTva: typeof h.etat }).__etatTva;
}
(globalThis as unknown as { __etatTva: typeof h.etat }).__etatTva = h.etat;

const { etat, ligne } = h;
const MARDI = new Date("2026-10-06T09:00:00Z");
const FRANCHISE = { regimeTva: "franchise_293b", numeroTva: null };

beforeEach(() => {
  h.remettreAZero();
  oublierPiecesFigeesDisponible();
  oublierLitigeDisponible();
});

describe("marquerVerse : montantAttenduCents", () => {
  it("montant différent : refus, rien n'est écrit ni envoyé", async () => {
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.lignes = [ligne("c1", "due", 50_000)];
    await facturerApporteur("APP1", MARDI);
    const r = await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001", {
      montantAttenduCents: 49_999,
    });
    expect(r.ok).toBe(false);
    expect(etat.lignes[0]!.statut).toBe("due");
    expect(etat.confirmations).toHaveLength(0);
  });

  it("montant identique : virement enregistré", async () => {
    etat.apporteurs["APP1"] = FRANCHISE;
    etat.lignes = [ligne("c1", "due", 50_000)];
    await facturerApporteur("APP1", MARDI);
    const r = await marquerVerse("APP1", MARDI, "AXI-APP-2026-0001", {
      montantAttenduCents: 50_000,
    });
    expect(r).toMatchObject({ ok: true, totalCents: 50_000 });
    expect(etat.lignes[0]!.statut).toBe("versee");
  });
});

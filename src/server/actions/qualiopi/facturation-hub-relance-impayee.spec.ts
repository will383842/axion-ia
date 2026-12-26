/**
 * Lot S6 — relance d'impayé : le débiteur est nommé d'après la FACTURE, et le
 * contact de la fiche n'est salué que s'il est le débiteur ET le destinataire.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  relance: vi.fn(),
  facture: vi.fn(),
  update: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    relanceProposee: { findUnique: h.relance, update: h.update, updateMany: h.update },
    factureFormation: { findUnique: h.facture },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: h.enqueue }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  requireHabilitation: vi.fn().mockResolvedValue({ userId: "adm", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));

import {
  NOM_ACHETEUR_A_COMPLETER,
  NOM_CLIENT_SANS_RAISON_SOCIALE,
  NOM_ENTREPRISE_SANS_RAISON_SOCIALE,
  NOM_BENEFICIAIRE_RESTE_A_CHARGE,
} from "@/server/qualiopi/financements/destinataire-facture";
import { NOM_OPCO_A_PRECISER } from "@/server/qualiopi/financements/opco-referentiel";

import { envoyerRelanceAction } from "./facturation-hub";

const RELANCE = "33333333-3333-4333-8333-333333333333";

function facture(over: Record<string, unknown> = {}) {
  return {
    id: "f1",
    numero: "AXI-FACT-2026-099",
    statut: "emise",
    avoirDeId: null,
    montantHtCents: 100_000,
    montantTtcCents: 120_000,
    echeanceAt: new Date("2026-08-11T12:00:00Z"),
    destinataire: "entreprise",
    destinataireNom: "Société Témoin SAS",
    clientId: "c1",
    dossierFinancement: null,
    client: {
      raisonSociale: "Société Témoin",
      contactEmail: "contact@example.invalid",
      contactNom: "Zoé Sentinelle",
      contactCivilite: "Mme",
      contactPrenom: "Zoé",
      contactNomFamille: "SENTINELLE",
      penalitesRetardActives: false,
    },
    payments: [],
    avoirs: [],
    ...over,
  };
}

async function charge(
  over: Record<string, unknown> = {},
  to?: string,
): Promise<Record<string, unknown>> {
  h.facture.mockResolvedValue(facture(over));
  await envoyerRelanceAction({
    relanceId: RELANCE,
    confirmationReleveBancaire: true,
    ...(to !== undefined ? { to } : {}),
  });
  expect(h.enqueue).toHaveBeenCalledTimes(1);
  return h.enqueue.mock.calls[0]![3] as Record<string, unknown>;
}

const SALUTATION = { civilite: "madame", nomFamille: "Sentinelle" };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost:5432/test");
  h.relance.mockResolvedValue({
    id: RELANCE,
    statut: "a_traiter",
    palier: "j30",
    factureFormationId: "f1",
  });
  h.enqueue.mockResolvedValue({ enqueued: true });
});

describe("relance d'impayé — le débiteur est celui de la facture", () => {
  it("nomSurFacture vaut le nom imprimé, pas le contact", async () => {
    const c = await charge();
    expect(c["nomSurFacture"]).toBe("Société Témoin SAS");
    expect(c["destinataireNom"]).toBe("Zoé Sentinelle");
  });

  it("nom de facture vide : clé omise", async () => {
    expect(await charge({ destinataireNom: "  " })).not.toHaveProperty("nomSurFacture");
  });
});

describe("relance d'impayé — nom provisoire ou absent", () => {
  it.each([
    NOM_ACHETEUR_A_COMPLETER,
    NOM_BENEFICIAIRE_RESTE_A_CHARGE,
    NOM_OPCO_A_PRECISER,
    NOM_ENTREPRISE_SANS_RAISON_SOCIALE,
    NOM_CLIENT_SANS_RAISON_SOCIALE,
  ])("nom de facture provisoire « %s » : clé omise", async (destinataireNom) => {
    expect(await charge({ destinataireNom })).not.toHaveProperty("nomSurFacture");
  });

  it("nom réel qui contient un repli : il est repris", async () => {
    const c = await charge({ destinataireNom: "Entreprise Témoin" });
    expect(c["nomSurFacture"]).toBe("Entreprise Témoin");
  });

  it("destinataire sans nom : clé omise", async () => {
    expect(await charge({ destinataireNom: null })).not.toHaveProperty("nomSurFacture");
  });
});

describe("relance d'impayé — salutation", () => {
  it("contact de la fiche, débiteur = client : civilité et nom", async () => {
    expect((await charge())["salutation"]).toEqual(SALUTATION);
  });

  it("même adresse saisie à la main : saluée pareil", async () => {
    expect((await charge({}, "Contact@Example.invalid"))["salutation"]).toEqual(SALUTATION);
  });

  it("autre adresse saisie à la main : « Bonjour, »", async () => {
    expect(await charge({}, "compta@example.invalid")).not.toHaveProperty("salutation");
  });

  it("gestionnaire d'OPCO, même avec l'adresse du contact : « Bonjour, »", async () => {
    const c = await charge(
      { destinataire: "opco", destinataireNom: "OPCO Témoin" },
      "contact@example.invalid",
    );
    expect(c).not.toHaveProperty("salutation");
    expect(c["nomSurFacture"]).toBe("OPCO Témoin");
  });

  it("stagiaire (reste à charge) : « Bonjour, »", async () => {
    const c = await charge({ destinataire: "stagiaire" }, "contact@example.invalid");
    expect(c).not.toHaveProperty("salutation");
  });
});

describe("relance d'impayé — facture éteinte par avoir", () => {
  it("HT annulé, 1 centime de TVA restant : rien n'est envoyé", async () => {
    h.facture.mockResolvedValue(
      facture({
        montantHtCents: 1_000,
        montantTvaCents: 201,
        montantTtcCents: 1_201,
        avoirs: [
          {
            statut: "emise",
            montantHtCents: -1_000,
            montantTvaCents: -200,
            montantTtcCents: -1_200,
          },
        ],
      }),
    );
    const r = await envoyerRelanceAction({ relanceId: RELANCE, confirmationReleveBancaire: true });
    expect(r).toMatchObject({ error: expect.stringContaining("est soldée") });
    expect(h.enqueue).not.toHaveBeenCalled();
    const select = h.facture.mock.calls[0]![0].select;
    expect(select.montantTvaCents).toBe(true);
    expect(select.avoirs.select.montantTvaCents).toBe(true);
  });
});

describe("relance d'impayé — TTC non renseigné", () => {
  it("le reste dû réclamé est HT + TVA", async () => {
    const c = await charge({ montantTvaCents: 20_000, montantTtcCents: null });
    expect(Object.values(c).join(" ")).toMatch(/1\s200,00\s€/);
  });
});

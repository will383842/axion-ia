/**
 * ⛔ LA PAIE NE PART PAS AU CRM.
 *
 * Les indicateurs d'un apporteur portent son département, ses cooptations et ses ventes par jour :
 * jamais son IBAN, ses commissions, son taux, son palier ni son adresse. Cet essai joue le VRAI
 * chemin (calcul puis envoi) sur des lignes piégées et lit le corps réellement posté.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const APPORTEUR = "00000000-0000-4000-8000-000000000001";
  const FACTURE = "00000000-0000-4000-8000-0000000000f1";
  const piege = {
    iban: "SENTINELLE_IBAN",
    montantCents: 777_111,
    tauxBps: 777_222,
    palier: "SENTINELLE_PALIER",
    adresseLibre: "SENTINELLE_ADRESSE",
  };
  // La doublure rend la ligne ENTIÈRE, `select` ignoré : la garde porte sur ce qui sort.
  const lignes = <T>(l: T[]) => vi.fn(async () => l);
  const prisma = {
    apporteurReseau: {
      findMany: vi.fn(async (a: { where: Record<string, unknown> }) =>
        "parrainId" in a.where
          ? []
          : [
              {
                ...piege,
                id: APPORTEUR,
                emailHash: "e",
                // Lus par le filtre des dossiers d'essai : une fiche ordinaire.
                siren: null,
                // « Connu actif » (ADR 0051 § m) : émis après la contresignature.
                signeParSocieteAt: new Date("2026-03-02T10:00:00Z"),
                noteInterne: null,
                nom: "SENTINELLE_NOM",
                email: "sentinelle@exemple.invalid",
                adresse: "12 SENTINELLE_ADRESSE, 38000 Grenoble",
              },
            ],
      ),
    },
    apporteurChangementEmail: { findMany: lignes<unknown>([]) },
    emailOpposition: { findMany: lignes<unknown>([]) },
    commissionApporteur: {
      findMany: lignes([
        {
          ...piege,
          apporteurId: APPORTEUR,
          factureId: FACTURE,
          factureHtCents: 50_000,
        },
      ]),
    },
    factureFormation: {
      findMany: vi.fn(async (a: { where: Record<string, unknown> }) =>
        "avoirDeId" in a.where && !("devisId" in a.where) && !("id" in a.where)
          ? []
          : [
              {
                ...piege,
                id: FACTURE,
                devisId: null,
                statut: "payee",
                avoirDeId: null,
                montantHtCents: 50_000,
                emiseAt: new Date("2026-06-01T10:00:00Z"),
                paidAt: new Date("2026-06-05T10:00:00Z"),
              },
            ],
      ),
    },
    devis: { findMany: lignes<unknown>([]) },
    empreinteInterdite: { findMany: lignes([]) },
    crmReseauSynchro: {
      findMany: lignes([
        {
          ...piege,
          apporteurId: APPORTEUR,
          empreinteIndicateurs: null,
          emisLe: new Date("2026-04-01T00:00:00Z"),
        },
      ]),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  return { APPORTEUR, FACTURE, piege, prisma };
});

vi.mock("@/lib/prisma", () => ({ prisma: h.prisma }));
vi.mock("@/features/apporteurs-reseau/geste-commercial", () => ({
  gesteCommercialDisponible: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/paiement-integral", () => ({
  lirePaiementsIntegrauxParFacture: async () =>
    new Map([[h.FACTURE, new Date("2026-06-05T10:00:00Z")]]),
}));
vi.mock("@/server/crm-sync/alerts", () => ({ alertCrmSync: vi.fn() }));

import { balayerIndicateursReseau } from "@/server/crm-sync/reseau-indicateurs";

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  fetchMock
    .mockReset()
    .mockImplementation(
      async () => new Response(JSON.stringify({ ok: true, resultat: "cree" }), { status: 200 }),
    );
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_RESEAU_INDICATEURS_ENABLED", "true");
  vi.stubEnv(
    "CRM_RESEAU_URL",
    "https://crm.exemple.invalid/api/internal/partners/v1/reseau-apporteur-synchro",
  );
  vi.stubEnv("CRM_RESEAU_KID", "kid-1");
  vi.stubEnv("CRM_RESEAU_SECRET", "x".repeat(40));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("la paie ne part pas au CRM", () => {
  it("le corps posté ne porte ni IBAN, ni montant de commission, ni taux, palier ou adresse", async () => {
    await balayerIndicateursReseau(new Date("2026-12-23T12:00:00Z"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const brut = fetchMock.mock.calls[0]![1].body as string;
    for (const interdit of [
      "SENTINELLE",
      "Grenoble",
      "38000",
      String(h.piege.montantCents),
      String(h.piege.tauxBps),
    ])
      expect(brut).not.toContain(interdit);
    const corps = JSON.parse(brut) as { ventes: object[] };
    expect(Object.keys(corps)).toEqual([
      "reference_externe",
      "departement",
      "cooptations",
      "ventes",
      "emis_le",
    ]);
    // Témoin : la vente est bien là, avec ses trois seules clés.
    expect(corps.ventes).toEqual([{ jour: "2026-06-05", nombre: 1, ca_centimes: 50_000 }]);
  });
});

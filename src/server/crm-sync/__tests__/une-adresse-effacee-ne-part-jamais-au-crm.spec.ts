/**
 * Plan 39-4 (relecture) : une adresse NEUTRALISÉE (`effaceLe` posé, e-mail
 * `erased:<empreinte>@erased.local`) ne part JAMAIS au CRM — ni l'e-mail pseudonyme, ni
 * l'empreinte. La base simulée applique le `where` posé sur la relation `adresses`.
 *
 * Mutation qui fait rougir : retirer `where: { effaceLe: null }` de la relation `adresses`
 * dans `lire-dossier.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CLIENT = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

const base = vi.hoisted(() => {
  const PSEUDO = "erased:" + "b".repeat(64) + "@erased.local";
  const sortie: Array<Record<string, unknown>> = [];
  const tx = {
    crmSyncOutbox: {
      create: vi.fn(async (a: { data: Record<string, unknown> }) => {
        sortie.push(a.data);
        return { id: "ligne-1" };
      }),
    },
    crmDossierSynchro: { upsert: vi.fn(async () => undefined) },
  };
  const adresses = [
    { email: PSEUDO, nature: "pro", ajouteeLe: new Date("2026-01-01"), effaceLe: new Date() },
    {
      email: "vivante@exemple.fr",
      nature: "perso",
      ajouteeLe: new Date("2026-02-01"),
      effaceLe: null as Date | null,
    },
  ];
  const client = {
    id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    numero: "AXI-CLI-004",
    type: "entreprise",
    raisonSociale: "Pharmacie Fictive",
    siren: "552100554",
    siret: null,
    adresseRue: "1 rue des Tests",
    adresseCodePostal: "75001",
    adresseVille: "Paris",
    effectif: 12,
    updatedAt: new Date("2026-10-25T08:00:00Z"),
    fusionsAbsorbee: [] as unknown[],
    fusionsAbsorbante: [] as unknown[],
    contacts: [
      {
        id: "c1",
        nom: "Marie Dupont",
        fonction: "Titulaire",
        telephone: null,
        statut: "actif",
        origine: "saisie",
        partiLe: null,
        updatedAt: new Date("2026-10-25T09:00:00Z"),
        adresses,
      },
    ],
  };
  type Args = {
    select?: {
      contacts?: { select?: { adresses?: { where?: { effaceLe?: null } } } };
    };
  };
  const prisma = {
    client: {
      // Applique le filtre `effaceLe: null` de la relation, comme Prisma.
      findUnique: vi.fn(async (a: Args) => {
        const filtre = a.select?.contacts?.select?.adresses?.where;
        return {
          ...client,
          contacts: client.contacts.map((c) => ({
            ...c,
            adresses: c.adresses.filter((x) =>
              filtre?.effaceLe === null ? x.effaceLe === null : true,
            ),
          })),
        };
      }),
      findMany: vi.fn(async () => [{ id: "x" }]),
    },
    factureFormation: { findMany: vi.fn(async () => [] as unknown[]) },
    questionnaireAvantAudit: { findMany: vi.fn(async () => [] as unknown[]) },
    emailOpposition: { findMany: vi.fn(async () => [] as unknown[]) },
    crmDossierSynchro: { findUnique: vi.fn(async () => null) },
    $queryRaw: vi.fn(async () => [{ ok: false }]),
    $transaction: vi.fn(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { sortie, prisma, client };
});

vi.mock("@/lib/prisma", () => ({ prisma: base.prisma }));
vi.mock("@/server/queue/queues", () => ({ crmSyncQueue: null }));

import { synchroniserDossierClient } from "@/server/crm-sync/dossier-client";

beforeEach(() => {
  vi.stubEnv("CRM_SYNC_ENABLED", "true");
  vi.stubEnv("CRM_SYNC_DOSSIER_ENABLED", "true");
});
afterEach(() => {
  vi.unstubAllEnvs();
  base.sortie.length = 0;
  vi.clearAllMocks();
});

describe("une adresse effacée ne part jamais au CRM", () => {
  it("ni le pseudonyme, ni son empreinte ne sont poussés ; l'adresse vivante reste", async () => {
    await synchroniserDossierClient(CLIENT, new Date("2026-10-25T12:00:00Z"));
    const texte = JSON.stringify(base.sortie);
    expect(texte).not.toContain("erased");
    expect(texte).not.toContain("b".repeat(64));
    expect(texte).toContain('"ref":"c1"');
  });

  it("seule adresse effacée : le contact part sans adresse", async () => {
    const [c] = base.client.contacts;
    const gardee = c!.adresses.splice(1, 1);
    try {
      await synchroniserDossierClient(CLIENT, new Date("2026-10-25T12:00:00Z"));
      const texte = JSON.stringify(base.sortie);
      expect(texte).not.toContain("erased");
      expect(texte).not.toContain("b".repeat(64));
    } finally {
      c!.adresses.push(...gardee);
    }
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  presentations: vi.fn(async () => [] as unknown[]),
  piecesCount: vi.fn(async () => 0),
  groupBy: vi.fn(async () => [] as unknown[]),
  pieces: vi.fn(async () => [] as unknown[]),
  devis: vi.fn(async () => [] as unknown[]),
  apporteurs: vi.fn(async () => [] as unknown[]),
  facturer: vi.fn(async () => ({ autofactures: 2, commissions: 3, ecartees: 0, erreurs: 0 })),
}));

// Contrat 2.6 : présentations d'avant la 2.6 (sans établissement), elles couvrent l'entreprise.
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
  };
});
// Étape « avoirs-clients » (art. 4.5) : testée à part (avoir-client.spec.ts).
vi.mock("../avoir-client", () => ({ reprendreApresAvoirsClients: vi.fn(async () => ({})) }));
// Étapes dont seul l'ordre d'appel est vérifié ici.
const etapes = vi.hoisted(() => ({
  presentations: vi.fn(async () => {}),
  primes: vi.fn(async (_m: Date) => ({})),
}));
vi.mock("../etape-presentations", () => ({ passerPresentations: etapes.presentations }));
vi.mock("../constat-primes-etape", () => ({ etapeConstatPrimes: etapes.primes }));
const rafraichir = vi.hoisted(() => vi.fn(async (_m: Date) => {}));
vi.mock("../challenge-public-rafraichir", () => ({ rafraichirAuChangementDeJour: rafraichir }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));
vi.mock("../jeton", () => ({ urlDossier: () => null }));
vi.mock("../envois", () => ({ envoyer: vi.fn(async () => "envoye") }));
vi.mock("../alerte-vigilance", () => ({ alerterPiecesVigilanceDeposees: vi.fn(async () => 0) }));
vi.mock("../facturation", () => ({ facturerCommissionsDues: () => d.facturer() }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findMany: () => d.presentations() },
    presentationReservation: { findMany: vi.fn(async () => []) },
    commissionApporteur: { groupBy: () => d.groupBy(), findMany: vi.fn(async () => []) },
    pieceApporteur: { findMany: () => d.pieces(), count: () => d.piecesCount() },
    devis: { findMany: () => d.devis() },
    apporteurReseau: { findMany: () => d.apporteurs() },
    emailLog: { count: vi.fn(async () => 0), findMany: vi.fn(async () => []) },
  },
}));

import { passerFacturationApporteurs, passerReseauApporteurs } from "../passage-quotidien";

beforeEach(() => {
  for (const f of Object.values(d)) (f as ReturnType<typeof vi.fn>).mockClear();
});

describe("passage HORAIRE : seulement « commissions » et « autofacturation »", () => {
  it("lit les présentations protégées UNE fois (étape commissions), facture, et ne touche ni la vigilance ni les rappels", async () => {
    const bilan = await passerFacturationApporteurs(new Date("2026-10-06T09:10:00Z"));
    expect(d.presentations).toHaveBeenCalledTimes(1);
    expect(d.facturer).toHaveBeenCalledTimes(1);
    expect(d.groupBy).not.toHaveBeenCalled(); // étape vigilance
    expect(d.apporteurs).not.toHaveBeenCalled(); // rappels du dossier
    expect(d.devis).not.toHaveBeenCalled(); // commande signée
    expect(bilan).toMatchObject({ autofacturesEmises: 2, commissionsFacturees: 3, erreurs: 0 });
  });

  it("appelle à part le rafraîchissement de la page publique, le passage quotidien non", async () => {
    rafraichir.mockClear();
    const instant = new Date("2026-10-06T22:10:00Z");
    await passerFacturationApporteurs(instant);
    expect(rafraichir).toHaveBeenCalledTimes(1);
    expect(rafraichir).toHaveBeenCalledWith(instant);
    await passerReseauApporteurs(instant);
    expect(rafraichir).toHaveBeenCalledTimes(1);
  });

  it("le passage quotidien garde toutes les étapes, autofacturation comprise", async () => {
    await passerReseauApporteurs(new Date("2026-10-06T07:00:00Z"));
    expect(d.facturer).toHaveBeenCalled();
    expect(d.groupBy).toHaveBeenCalled(); // vigilance
    expect(d.apporteurs).toHaveBeenCalled(); // rappels du dossier
  });

  it("le passage quotidien reprend les présentations AVANT le constat des primes", async () => {
    etapes.presentations.mockClear();
    etapes.primes.mockClear();
    await passerReseauApporteurs(new Date("2026-10-06T07:00:00Z"));
    expect(etapes.presentations).toHaveBeenCalledTimes(1);
    expect(etapes.presentations.mock.invocationCallOrder[0]!).toBeLessThan(
      etapes.primes.mock.invocationCallOrder[0]!,
    );
  });

  it("une autofacturation en échec est comptée sans empêcher le passage de finir", async () => {
    d.facturer.mockRejectedValueOnce(new Error("R2 en panne"));
    const bilan = await passerFacturationApporteurs(new Date("2026-10-06T09:10:00Z"));
    expect(bilan.erreurs).toBe(1);
  });
});

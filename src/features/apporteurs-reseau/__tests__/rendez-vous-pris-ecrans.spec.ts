// N8 : les DEUX écrans branchent « Rendez-vous pris », y compris le lendemain du terme.
import { readFileSync } from "node:fs";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  propositions: vi.fn(),
  presentations: [] as unknown[],
  reservations: new Map<string, unknown>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findMany: async () => h.presentations },
    apporteurAvenant: { findMany: async () => [] },
    propositionRendezVousPresentation: { findMany: h.propositions },
  },
}));
vi.mock("../statut-rendez-vous", async (orig) => ({
  ...(await orig<typeof import("../statut-rendez-vous")>()),
  lireSourceRendezVous: async () => ({ calendlyStatus: "scheduled", tenuAt: null }),
}));
vi.mock("../reservation-presentation", () => ({
  lireReservations: async () => h.reservations,
  lireIdsEnGrace: async () => [],
}));
vi.mock("../file-attente", () => ({
  lireIdsEnAttente: async () => new Set(),
  consommerSiRedeclaration: vi.fn(),
}));
vi.mock("../prestation-presentation", () => ({
  etatPrestation: () => null,
  horsGrilleEnCours: () => false,
  lireCommissionsDesPresentations: async () => new Map(),
}));
vi.mock("../alerte-telegram", () => ({ alerterEntreprisePresentee: vi.fn() }));
vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn() }));
vi.mock("../presentations", () => ({
  creerPresentation: vi.fn(),
  nomComplet: () => "",
  presentationOccupe: () => false,
}));
vi.mock("../envois", () => ({ envoyer: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { lireDeclarationsDe } from "../declaration-entreprise";
import { assemblerEspaceCommissions } from "../espace-commissions-assemblage";
import { finReservation } from "../regle-attribution";
import { lireRendezVousPris } from "../rendez-vous-pris";

const ID = "p1";
const RECUE = new Date("2026-10-03T08:00:00Z");
const TERME = finReservation(RECUE);
const jour = (n: number) => new Date(RECUE.getTime() + n * 86_400_000);
const LENDEMAIN = new Date(TERME.getTime() + 86_400_000);

const presentation = {
  id: ID,
  denomination: "MENUISERIE DURAND",
  recueAt: RECUE,
  statut: "reservee",
  contactEnvoyeAt: jour(1),
  protegeeJusquAt: null,
};
const ligne = {
  presentationId: ID,
  reserveeJusquAt: TERME,
  valideeAt: null,
  rendezVousPrisAt: null,
};

const assembler = (maintenant: Date, pris: ReadonlySet<string>) =>
  assemblerEspaceCommissions({
    apporteurId: "a",
    regimeTva: "assujetti",
    maintenant,
    presentations: [presentation],
    reservations: [ligne],
    commissions: [],
    rendezVousPris: pris,
    tronque: false,
  }).entreprises[0]!;

const proposer = (prisAt: Date) =>
  h.propositions.mockResolvedValue([{ presentationId: ID, rendezVousCle: "calendly:1", prisAt }]);

beforeEach(() => {
  vi.useFakeTimers();
  h.presentations = [presentation];
  h.reservations = new Map([[ID, ligne]]);
  h.propositions.mockReset().mockResolvedValue([]);
});
afterEach(() => vi.useRealTimers());

describe.each([
  ["pendant la réservation", jour(30), TERME],
  ["le lendemain du terme, rendez-vous à trancher", LENDEMAIN, null],
])("%s", (_, maintenant, terme) => {
  it("Mes entreprises : réservée, rendez-vous pris, sans compte à rebours", async () => {
    vi.setSystemTime(maintenant);
    proposer(jour(20)); // e-mail exact ou lien de déclaration, pris avant le terme
    expect((await lireDeclarationsDe("a"))[0]).toMatchObject({
      etat: "reservee",
      jusquAu: terme,
      joursRestants: null,
      rendezVousPris: true,
    });
  });
  it("Mes commissions : la même chose", () => {
    expect(assembler(maintenant, new Set([ID]))).toMatchObject({
      etat: "reservee",
      reserveeJusquAu: terme,
      jusquAu: terme,
      joursRestants: null,
      rendezVousPris: true,
    });
  });
});

describe("terme passé sans rendez-vous qui retienne", () => {
  it("reste « Expirée » sur les deux écrans", async () => {
    vi.setSystemTime(LENDEMAIN);
    expect((await lireDeclarationsDe("a"))[0]).toMatchObject({ etat: "expiree", jusquAu: TERME });
    expect(assembler(LENDEMAIN, new Set())).toMatchObject({ etat: "expiree", jusquAu: TERME });
  });
  it("un rendez-vous pris APRÈS le terme ne compte pas, proposé ou noté sur la ligne", async () => {
    proposer(LENDEMAIN);
    expect((await lireRendezVousPris(new Map([[ID, ligne]]), [ID])).size).toBe(0);
    h.propositions.mockResolvedValue([]);
    const notee = new Map([[ID, { ...ligne, rendezVousPrisAt: LENDEMAIN }]]);
    expect((await lireRendezVousPris(notee, [ID])).size).toBe(0);
  });
});

it("la lecture de « Mes commissions » passe bien les rendez-vous pris à l'écran", () => {
  // Le champ est facultatif : sans cette ligne, ni les types ni les autres essais ne le diraient.
  const source = readFileSync("src/features/apporteurs-reseau/espace-commissions.ts", "utf8");
  expect(source).toMatch(/assemblerEspaceCommissions\(\{\s+rendezVousPris,/);
});

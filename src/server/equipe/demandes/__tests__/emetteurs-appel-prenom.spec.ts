// L8-4 (D31) : la charge d'un e-mail d'appel à l'apporteur porte SON prénom (salutation), jamais une coordonnée du client.
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ apporteur: {} as Record<string, unknown> }));
const envoi = vi.hoisted(() => vi.fn(async (_e: unknown) => "envoye"));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findUnique: vi.fn(async () => ({
        id: "11111111-2222-4333-8444-555555555555",
        submissionId: "s",
        apporteurId: "a",
        regime: "appel_v4",
        appelPrisAt: new Date(),
        appelJusquAt: new Date("2026-12-17T17:00:00Z"),
        repriseAt: null,
      })),
    },
    submission: { findUnique: vi.fn(async () => ({ companyName: "Atelier Démo" })) },
    apporteurReseau: { findUnique: vi.fn(async () => db.apporteur) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string | null) => v }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: envoi }));

import { emettreCoordonnees } from "../emetteurs-appel";

const charge = () => (envoi.mock.calls[0]![0] as { payload: Record<string, unknown> }).payload;

beforeEach(() => envoi.mockClear());

describe("prénom de l'apporteur dans la charge", () => {
  it("présent : transmis", async () => {
    db.apporteur = { email: "a@exemple.invalid", prenom: "Sacha" };
    await emettreCoordonnees("11111111-2222-4333-8444-555555555555");
    expect(charge()["prenom"]).toBe("Sacha");
  });

  it("absent : champ omis", async () => {
    db.apporteur = { email: "a@exemple.invalid", prenom: null };
    await emettreCoordonnees("11111111-2222-4333-8444-555555555555");
    expect(charge()).not.toHaveProperty("prenom");
  });
});

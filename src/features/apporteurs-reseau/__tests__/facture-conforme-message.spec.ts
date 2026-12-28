/** Le message après contrôle d'une facture reçue nomme le bloc qui existe à l'écran. */
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "a", role: "super_admin", email: "essai@example.test" } }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: vi.fn() } } }));
vi.mock("../donnees", () => ({ alerterAntivirusIndisponible: vi.fn() }));
vi.mock("../interrupteur-primes-sur-facture", () => ({ primesSurFactureActives: () => true }));
vi.mock("../facture-recue", () => ({
  TAILLE_MAX_FACTURE: 1,
  enregistrerFacture: vi.fn(),
  lirePrimesAttendues: vi.fn(),
  refuserFacture: vi.fn(),
  declarerConforme: vi.fn(async () => ({ ok: true, memePersonne: false })),
}));

import { declarerConformeAction } from "../actions-facture-recue";

afterEach(() => vi.unstubAllEnvs());

it.each([
  ["", "« Virements à faire »"],
  ["true", "le versement du mois"],
])("versement mensuel « %s » : %s", async (reglage, bloc) => {
  vi.stubEnv("APPORTEUR_VERSEMENT_MENSUEL_ENABLED", reglage);
  const fd = new FormData();
  fd.set("confirmer", "oui");
  fd.set("id", "00000000-0000-4000-8000-000000000001");
  const r = await declarerConformeAction({ etat: "initial" } as never, fd);
  expect(r).toEqual({ etat: "ok", message: `Facture conforme : elle est dans ${bloc}.` });
});

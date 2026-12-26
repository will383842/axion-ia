// @vitest-environment node
// Console : un challenge que les apporteurs ne voient pas n'a aucune affiche à télécharger.
import { beforeEach, describe, expect, it, vi } from "vitest";

const lireChallenge = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u", role: "admin" } }) }));
vi.mock("@/server/auth/garde-route-console", () => ({ refuserSiHorsConsole: async () => null }));
vi.mock("@/server/auth/habilitations", () => ({ peutConsulter: () => true }));
vi.mock("../interrupteur-challenges-console", () => ({ challengesConsoleActifs: () => true }));
vi.mock("../challenge-donnees", () => ({ lireChallenge: () => lireChallenge() }));

const BASE = "../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/affiche";
const CHALLENGE = {
  id: "11111111-1111-4111-8111-111111111111",
  titre: "Essai",
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 11_100,
  debutLe: "2031-03-01",
  finLe: "2031-03-31",
  paiementJusquAu: null,
  affiche: null,
  reglement: "Règlement d'essai.",
};
const params = Promise.resolve({ locale: "fr", adminPrefix: "x", id: CHALLENGE.id });

describe("routes d'affiche de la console", () => {
  beforeEach(() => lireChallenge.mockReset());

  it.each(["route", "pdf/route"])(
    "%s : 404 si rien n'est montré aux apporteurs",
    async (r) => {
      const { GET } = await import(/* @vite-ignore */ `${BASE}/${r}`);
      lireChallenge.mockResolvedValue({ ...CHALLENGE, aTaire: true });
      expect((await GET(new Request("http://x"), { params })).status).toBe(404);
      lireChallenge.mockResolvedValue(CHALLENGE);
      expect((await GET(new Request("http://x"), { params })).status).toBe(200);
    },
    60_000,
  );
});

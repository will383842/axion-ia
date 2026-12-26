// L'affiche A4 n'est servie QU'À un apporteur signé, par son lien personnel, pour un challenge
// lisible ; jamais indexée, jamais en cache partagé ; tout autre cas : 404 neutre.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: null as Record<string, unknown> | null,
  actif: true,
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireAfficheChallenge: vi.fn(async () => h.vue),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.actif,
}));

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { GET } from "./route";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const CH = "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const appel = (id = ID, challengeId = CH) =>
  GET(new Request("https://axion-ia.com/x"), {
    params: Promise.resolve({ id, jeton: "jeton-valide", challengeId }),
  });
const signe = { id: ID, prenom: "Marie", restreint: false, statut: "signe" };

beforeEach(() => {
  h.actif = true;
  h.dossier = { ...signe };
  h.vue = {
    id: CH,
    titre: "Challenge de test",
    produit: "journee-ia",
    seuil: 10,
    primeHtCents: 200000,
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: "2027-03-31",
    affiche: null,
  };
});

describe("l'affiche A4", () => {
  it("apporteur signé : la page, privée et non indexée", async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/html");
    expect(r.headers.get("cache-control")).toBe("private, no-store");
    expect(r.headers.get("x-robots-tag")).toContain("noindex");
    expect(r.headers.get("referrer-policy")).toBe("same-origin");
    const html = await r.text();
    expect(html).toContain("Challenge de test");
    expect(html).not.toContain("jeton-valide");
    expect(html).not.toContain(ID);
  });

  it.each([
    [
      "interrupteur éteint",
      () => {
        h.actif = false;
      },
      ID,
      CH,
    ],
    [
      "lien invalide",
      () => {
        h.dossier = null;
      },
      ID,
      CH,
    ],
    [
      "dossier non signé",
      () => {
        h.dossier = { ...signe, statut: "a_verifier" };
      },
      ID,
      CH,
    ],
    [
      "fiche restreinte",
      () => {
        h.dossier = { ...signe, restreint: true };
      },
      ID,
      CH,
    ],
    ["lien d'exemple", () => {}, ID_DOSSIER_EXEMPLE, CH],
    ["identifiant de challenge invalide", () => {}, ID, "pas-un-uuid"],
    [
      "challenge illisible",
      () => {
        h.vue = null;
      },
      ID,
      CH,
    ],
  ] as const)("%s : 404 neutre, sans rien dire du cas", async (_c, regler, id, ch) => {
    regler();
    const r = await appel(id, ch);
    expect(r.status).toBe(404);
    expect(await r.text()).toBe("Page introuvable.");
  });
});

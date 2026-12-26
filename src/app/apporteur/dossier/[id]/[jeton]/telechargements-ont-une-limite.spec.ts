/**
 * @vitest-environment node
 */
// Les routes de téléchargement de l'espace ont toutes une limite de fréquence (par IP hachée, panne = laisser passer).
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ debit: vi.fn(), lien: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: m.debit }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "empreinte" }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: m.lien }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/server/equipe/demandes/acces-collaborateur", () => ({
  accesDemandesContactAllume: async () => true,
  lireAccesDemandesContact: async () => ({}),
}));

import { GET as charte } from "./charte/route";
import { GET as affiche } from "./challenge/affiche/[challengeId]/route";
import { GET as affichePdf } from "./challenge/affiche/[challengeId]/pdf/route";
import { GET as demandes } from "./ma-page/demandes-contact/export/route";

const params = Promise.resolve({
  id: "33333333-3333-4333-8333-333333333333",
  jeton: "jeton",
  challengeId: "44444444-4444-4444-8444-444444444444",
});
const requete = new Request("https://exemple.invalid/");

const ROUTES = [
  ["charte", "charte", charte],
  ["affiche", "affiche", affiche],
  ["affiche PDF", "affiche-pdf", affichePdf],
  ["demandes de contact", "demandes-contact", demandes],
] as const;

describe("limite de fréquence des téléchargements de l'espace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.lien.mockResolvedValue(null);
  });

  it.each(ROUTES)("%s : refus 429 avec un message, sans lire le dossier", async (_n, cle, get) => {
    m.debit.mockResolvedValue({ allowed: false });
    const r = await get(requete, { params });
    expect(r.status).toBe(429);
    expect(await r.text()).toContain("Réessayez dans quelques minutes");
    expect(m.lien).not.toHaveBeenCalled();
    expect(m.debit).toHaveBeenCalledWith(`apporteur-dossier:${cle}:empreinte`, {
      limit: 60,
      windowSec: 900,
      surPanne: "laisser-passer",
    });
  });

  it.each(ROUTES)("%s : sous la limite, le contrôle du lien s'applique", async (_n, _c, get) => {
    m.debit.mockResolvedValue({ allowed: true });
    expect((await get(requete, { params })).status).toBe(404);
    expect(m.lien).toHaveBeenCalled();
  });
});

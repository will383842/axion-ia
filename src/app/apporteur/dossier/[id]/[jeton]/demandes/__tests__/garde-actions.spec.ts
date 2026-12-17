import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  ligne: null as null | Record<string, unknown>,
  changer: vi.fn(async () => ({ ok: true, etat: "RESERVEE" })),
  propre: true,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "1.1.1.1" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => ({ id: "app1", restreint: false, statut: "signe" }),
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: { findFirst: async () => (h.propre ? { id: "x" } : null) } },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => h.allume,
}));
vi.mock("@/server/equipe/demandes/garde-repository", () => ({
  REGIME_GARDE: "garde_v3",
  lireGarde: async () => h.ligne,
  changerEtatGarde: h.changer,
}));

import { formulaireGarde } from "../garde-actions";

const ID = "11111111-1111-4111-8111-111111111111";
const fd = (choix: string) => {
  const f = new FormData();
  f.set("id", "app1");
  f.set("jeton", "j");
  f.set("demandeId", ID);
  f.set("choix", choix);
  return f;
};
const gardee = (finMs: number) => ({
  regime: "garde_v3",
  etat: "GARDEE",
  gardeJusquAt: new Date(Date.now() + finMs),
});

describe("formulaireGarde", () => {
  beforeEach(() => {
    h.allume = true;
    h.propre = true;
    h.ligne = gardee(3_600_000);
    h.changer.mockClear();
  });
  it("interrupteur éteint : rien n'est écrit", async () => {
    h.allume = false;
    await formulaireGarde(fd("joint"));
    expect(h.changer).not.toHaveBeenCalled();
  });
  it("« Je l'ai eu » avant l'heure : RESERVEE", async () => {
    await formulaireGarde(fd("joint"));
    expect(h.changer).toHaveBeenCalledWith(
      ID,
      "RESERVEE",
      expect.objectContaining({ rappelPersonneIssue: "joint" }),
    );
  });
  it("message laissé : RESERVEE_MESSAGE avec second essai", async () => {
    await formulaireGarde(fd("message_laisse"));
    expect(h.changer).toHaveBeenCalledWith(
      ID,
      "RESERVEE_MESSAGE",
      expect.objectContaining({
        rappelPersonneIssue: "message_laisse",
        secondEssaiAvantAt: expect.any(Date),
      }),
    );
  });
  it("après l'heure : refusé côté serveur, message dédié", async () => {
    h.ligne = gardee(-1000);
    await formulaireGarde(fd("joint"));
    expect(h.changer).not.toHaveBeenCalled();
  });
  it("demande d'un autre apporteur : refusé", async () => {
    h.propre = false;
    await formulaireGarde(fd("joint"));
    expect(h.changer).not.toHaveBeenCalled();
  });
  it("choix inconnu : refusé", async () => {
    await formulaireGarde(fd("autre"));
    expect(h.changer).not.toHaveBeenCalled();
  });
});

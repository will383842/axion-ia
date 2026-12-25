// @vitest-environment node
// « J'ai rappelé le client » : tout régime autre que vide ou garde_v3 est refusé proprement, sans écriture.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: vi.fn(),
  trouve: vi.fn(),
  maj: vi.fn(),
  clic: vi.fn(),
  essai: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "iphash" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({ lireDossierParLien: h.dossier }));
vi.mock("@/features/apporteurs-reseau/signature", () => ({
  etatDeLaPage: (s: string) => (s === "signe" ? "signe" : "autre"),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "f" },
  interrupteurEquipeActif: async () => true,
}));
vi.mock("@/server/equipe/demandes/garde-clic", () => ({ enregistrerClicGarde: h.clic }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findFirst: h.trouve, updateMany: h.maj },
    teamMemberEvent: { create: h.essai, findFirst: async () => null },
  },
}));

import { indiquerEssaiPersonneAction, indiquerRappelPersonneAction } from "../actions";

const APPORTEUR = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DEMANDE = "11111111-1111-4111-8111-111111111111";
const fd = () => {
  const f = new FormData();
  f.set("id", APPORTEUR);
  f.set("jeton", "jeton");
  f.set("demandeId", DEMANDE);
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier.mockResolvedValue({ id: APPORTEUR, statut: "signe", restreint: false });
  h.maj.mockResolvedValue({ count: 1 });
  h.clic.mockResolvedValue({ ok: true });
});

describe("indiquerRappelPersonneAction : régimes", () => {
  it.each(["appel_v4", "regime_futur"])("régime %s : refusé, aucune écriture", async (regime) => {
    h.trouve.mockResolvedValue({ id: DEMANDE, memberId: "m", regime });
    const r = await indiquerRappelPersonneAction(fd());
    expect(r.ok).toBe(false);
    expect(h.maj).not.toHaveBeenCalled();
    expect(h.clic).not.toHaveBeenCalled();
  });
  it("sans régime : écrit comme avant", async () => {
    h.trouve.mockResolvedValue({ id: DEMANDE, memberId: "m", regime: null });
    expect(await indiquerRappelPersonneAction(fd())).toEqual({ ok: true });
    expect(h.maj).toHaveBeenCalledTimes(1);
  });
  it("garde_v3 : passe par le clic de la garde", async () => {
    h.trouve.mockResolvedValue({ id: DEMANDE, memberId: "m", regime: "garde_v3" });
    expect(await indiquerRappelPersonneAction(fd())).toEqual({ ok: true });
    expect(h.clic).toHaveBeenCalledTimes(1);
    expect(h.maj).not.toHaveBeenCalled();
  });
});

describe("indiquerEssaiPersonneAction : régimes", () => {
  it.each(["garde_v3", "appel_v4", "regime_futur"])(
    "régime %s : refusé, aucune trace d'essai",
    async (regime) => {
      h.trouve.mockResolvedValue({ id: DEMANDE, memberId: "m", regime });
      const r = await indiquerEssaiPersonneAction(fd());
      expect(r.ok).toBe(false);
      expect(h.essai).not.toHaveBeenCalled();
    },
  );
  it("sans régime : écrit comme avant", async () => {
    h.trouve.mockResolvedValue({ id: DEMANDE, memberId: "m", regime: null });
    expect(await indiquerEssaiPersonneAction(fd())).toEqual({ ok: true });
    expect(h.essai).toHaveBeenCalledTimes(1);
  });
});

/**
 * @vitest-environment node
 *
 * [CON-2c] Action de la liste : administrateur d'abord, interrupteurs ensuite, puis la sélection.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  admin: vi.fn(),
  groupe: vi.fn(),
  v2: vi.fn(),
  inviter: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/equipe-garde", () => ({ exigerAdministrateur: m.admin }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationGroupee: "equipe.invitation_groupee" },
  interrupteurEquipeActif: m.groupe,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({ maPageV2Active: m.v2 }));
vi.mock("@/features/apporteurs-reseau/page-equipe-invitation-groupee", () => ({
  inviterSelection: m.inviter,
  messageSelection: () => "message",
}));

import { inviterSelectionAction } from "../page-equipe-invitation-groupee";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.resetAllMocks();
  m.admin.mockResolvedValue({ userId: "u" });
  m.groupe.mockResolvedValue(true);
  m.v2.mockResolvedValue(true);
  m.inviter.mockResolvedValue({ ok: true, bilan: {} });
});

describe("inviterSelectionAction", () => {
  it("non-administrateur : refus, aucune lecture d'interrupteur", async () => {
    m.admin.mockRejectedValue(new Error("forbidden"));
    expect((await inviterSelectionAction([ID])).ok).toBe(false);
    expect(m.groupe).not.toHaveBeenCalled();
    expect(m.inviter).not.toHaveBeenCalled();
  });
  it("interrupteur groupé éteint : rien n'est envoyé", async () => {
    m.groupe.mockResolvedValue(false);
    expect(await inviterSelectionAction([ID])).toEqual({
      ok: false,
      erreur: "L'envoi groupé n'est pas encore allumé.",
    });
    expect(m.inviter).not.toHaveBeenCalled();
  });
  it("interrupteur de la page éteint : rien n'est envoyé", async () => {
    m.v2.mockResolvedValue(false);
    expect((await inviterSelectionAction([ID])).ok).toBe(false);
    expect(m.inviter).not.toHaveBeenCalled();
  });
  it("identifiant invalide : refus", async () => {
    expect((await inviterSelectionAction(["x"])).ok).toBe(false);
    expect(m.inviter).not.toHaveBeenCalled();
  });
  it("sélection valide : message rendu", async () => {
    expect(await inviterSelectionAction([ID])).toEqual({ ok: true, message: "message" });
    expect(m.inviter.mock.calls[0]![0]).toEqual([ID]);
  });
  it("refus du plafond relayé", async () => {
    m.inviter.mockResolvedValue({ ok: false, erreur: "50 au plus." });
    expect(await inviterSelectionAction([ID])).toEqual({ ok: false, erreur: "50 au plus." });
  });
});

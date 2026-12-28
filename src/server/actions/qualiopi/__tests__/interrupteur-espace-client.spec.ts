/** L'action de la carte « Espace client » (ADR 0086) : le droit, la confirmation, les états permis. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ ecriture: vi.fn(), basculer: vi.fn(), revalider: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: m.revalider }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({ requireAdminWrite: m.ecriture }));
vi.mock("@/server/espace-client/bascule", () => ({ basculerEspaceClient: m.basculer }));

import { MOTIF_REFUS } from "@/server/auth/habilitations";

import { basculerEspaceClientAction } from "../interrupteur-espace-client";

beforeEach(() => {
  vi.clearAllMocks();
  m.ecriture.mockResolvedValue({ userId: "u1", role: "admin" });
  m.basculer.mockImplementation(async (e: { etat: string }) => ({
    avant: e.etat === "eteint" ? "ouvert" : "eteint",
    apres: e.etat,
  }));
});

describe("basculerEspaceClientAction", () => {
  it("sans droit d'écriture : refus, rien n'est écrit", async () => {
    m.ecriture.mockRejectedValue(new Error("forbidden"));
    await expect(basculerEspaceClientAction({ etat: "eteint" })).rejects.toThrow("forbidden");
    expect(m.basculer).not.toHaveBeenCalled();
  });

  it.each(["editor", "secretaire", "responsable_qualite", "reader", ""])(
    "rôle « %s » : refus, même confirmé",
    async (role) => {
      m.ecriture.mockResolvedValue({ userId: "u2", role });
      expect(
        await basculerEspaceClientAction({ etat: "ouvert", confirmerOuverture: true }),
      ).toEqual({ ok: false, error: MOTIF_REFUS.piloter_interrupteurs });
      expect(m.basculer).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, false, "true", 1])("ouvrir avec confirmation = %j : refus", async (c) => {
    const r = await basculerEspaceClientAction({
      etat: "ouvert",
      ...(c === undefined ? {} : { confirmerOuverture: c as boolean }),
    });
    expect(r.ok).toBe(false);
    expect(m.basculer).not.toHaveBeenCalled();
  });

  it.each(["actif", "Ouvert", "", "allume"])("état « %s » : refus, même confirmé", async (etat) => {
    const r = await basculerEspaceClientAction({ etat, confirmerOuverture: true });
    expect(r).toEqual({ ok: false, error: expect.stringContaining("Choix inconnu") });
    expect(m.basculer).not.toHaveBeenCalled();
  });

  it.each(["admin", "super_admin"])("rôle « %s » : ouvre si c'est confirmé", async (role) => {
    m.ecriture.mockResolvedValue({ userId: "u3", role });
    expect(
      await basculerEspaceClientAction({ etat: "ouvert", confirmerOuverture: true }),
    ).toMatchObject({ ok: true, etat: "ouvert" });
    expect(m.basculer).toHaveBeenCalledWith({ etat: "ouvert", adminUserId: "u3" });
    expect(m.revalider).toHaveBeenCalledWith(expect.stringContaining("qualiopi/interrupteurs"));
  });

  it.each(["essai", "eteint"])("« %s » ne demande pas de confirmation", async (etat) => {
    expect(await basculerEspaceClientAction({ etat })).toMatchObject({ ok: true, etat });
  });

  it("échec de l'écriture : message simple, sans détail technique", async () => {
    m.basculer.mockRejectedValue(new Error("P2003 activity_logs"));
    expect(await basculerEspaceClientAction({ etat: "essai" })).toEqual({
      ok: false,
      error: "Le changement a échoué : rien n'a été modifié. Réessayez.",
    });
    expect(m.revalider).not.toHaveBeenCalled();
  });
});

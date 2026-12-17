// IMP-42 : la bascule d'un interrupteur `equipe.*` depuis la console. Les refus sont verrouillés autant que le succès.
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdminRead = vi.fn();
const ecrire = vi.fn();
const lire = vi.fn();
const journaliser = vi.fn();

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { __client: true } }));
vi.mock("@/server/actions/knowledge/_guards", () => ({
  requireAdminRead: () => requireAdminRead(),
}));
vi.mock("@/server/journal/journaliser", () => ({
  journaliser: (...a: unknown[]) => journaliser(...a),
}));
vi.mock("@/server/equipe/interrupteurs", async (importOriginal) => {
  const reel = await importOriginal<typeof import("@/server/equipe/interrupteurs")>();
  return {
    ...reel,
    ecrireInterrupteurEquipe: (...a: unknown[]) => ecrire(...a),
    lireInterrupteursEquipe: (...a: unknown[]) => lire(...a),
  };
});

import { MOTIF_REFUS } from "@/server/auth/habilitations";
import { basculerInterrupteurEquipeAction as bascule } from "../interrupteurs";

const SUPER = { userId: "11111111-1111-4111-8111-111111111111", role: "super_admin" };

beforeEach(() => {
  vi.clearAllMocks();
  requireAdminRead.mockResolvedValue(SUPER);
  lire.mockImplementation(async (cles: string[]) =>
    Object.fromEntries(cles.map((c) => [c, { actif: false }])),
  );
  journaliser.mockResolvedValue(true);
});

describe("basculerInterrupteurEquipeAction", () => {
  it("refuse tout rôle non habilité, sans rien écrire", async () => {
    requireAdminRead.mockResolvedValue({ ...SUPER, role: "admin" });
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(r).toEqual({ ok: false, error: MOTIF_REFUS.piloter_interrupteurs_apporteurs });
    expect(requireAdminRead).toHaveBeenCalled();
    expect(ecrire).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
  });

  it("refuse une clé hors de la liste fermée", async () => {
    const r = await bascule({ cle: "equipe.inventee", actif: true, confirmer: true });
    expect(r).toEqual({ ok: false, error: "Interrupteur inconnu." });
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("refuse sans le second temps de confirmation", async () => {
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true });
    expect(r.ok).toBe(false);
    expect(ecrire).not.toHaveBeenCalled();
  });

  it("un interrupteur sensible exige l'accusé de lecture de l'avertissement", async () => {
    const r = await bascule({ cle: "equipe.relances_entreprise", actif: true, confirmer: true });
    expect(r.ok).toBe(false);
    expect(ecrire).not.toHaveBeenCalled();
    const ok = await bascule({
      cle: "equipe.relances_entreprise",
      actif: true,
      confirmer: true,
      accuseRisque: true,
    });
    expect(ok.ok).toBe(true);
  });

  it("allume par l'écriture existante et trace qui, ancien et nouvel état", async () => {
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(r).toMatchObject({ ok: true, actif: true });
    expect(ecrire).toHaveBeenCalledWith("equipe.acces_demandes_contact", true, SUPER.userId);
    expect(journaliser).toHaveBeenCalledTimes(1);
    const [, entree, options] = journaliser.mock.calls[0]!;
    expect(entree).toMatchObject({
      action: "apporteurs.interrupteur_bascule",
      changes: { cle: "equipe.acces_demandes_contact", avant: false, apres: true },
      session: { userId: SUPER.userId },
    });
    expect(options).toEqual({ exiger: true });
  });

  it("ne change rien et ne journalise pas si l'état est déjà celui demandé", async () => {
    const r = await bascule({
      cle: "equipe.acces_demandes_contact",
      actif: false,
      confirmer: true,
    });
    expect(r).toMatchObject({ ok: true, message: "Aucun changement." });
    expect(ecrire).not.toHaveBeenCalled();
    expect(journaliser).not.toHaveBeenCalled();
  });

  it("dit l'échec si la trace ne peut pas être écrite", async () => {
    journaliser.mockRejectedValue(new Error("db"));
    const r = await bascule({ cle: "equipe.acces_demandes_contact", actif: true, confirmer: true });
    expect(r.ok).toBe(false);
    expect(ecrire).not.toHaveBeenCalled();
  });
});

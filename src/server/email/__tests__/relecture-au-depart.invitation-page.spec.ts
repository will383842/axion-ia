/**
 * @vitest-environment node
 *
 * Invitation à créer sa page, rang 0 (15 minutes après la contresignature) : l'éligibilité est relue AU DÉPART.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ elig: vi.fn(), ligne: vi.fn(), allume: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamPageInvitation: { findFirst: m.ligne } } }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationAuto: "equipe.invitation_auto" },
  interrupteurEquipeActif: m.allume,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-eligibilite", () => ({
  eligibiliteInvitationPage: m.elig,
}));

import { RELECTURES_AU_DEPART } from "../relecture-au-depart";

const lecteur = RELECTURES_AU_DEPART.get("apporteur-page-invitation")!;
const job = (payload: unknown) => ({
  template: "apporteur-page-invitation",
  entityType: "ApporteurReseau",
  entityId: "app-1",
  payload,
});

beforeEach(() => {
  m.elig.mockReset();
  m.elig.mockResolvedValue({ ok: true });
  m.ligne.mockReset();
  m.ligne.mockResolvedValue({ source: "auto" });
  m.allume.mockReset();
  m.allume.mockResolvedValue(true);
});

describe("relecture au départ — invitation à créer sa page (rang 0)", () => {
  it("le gabarit est relu au départ", () => {
    expect(lecteur).toBeTypeOf("function");
  });

  it("éligible : l'envoi part", async () => {
    expect(await lecteur(job({ variante: "invitation", rappel: 0 }))).toBeNull();
    expect(m.elig).toHaveBeenCalledWith("app-1");
  });

  it.each(["page_demandee", "brouillon", "refus", "preavis", "retire", "non_signe"])(
    "inéligible (%s) entre-temps : retenu, jamais envoyé",
    async (motif) => {
      m.elig.mockResolvedValue({ ok: false, motif });
      const r = await lecteur(job({ variante: "invitation", rappel: 0 }));
      expect(r).toContain(motif);
    },
  );

  it("charge sans rang (ancienne forme) : traitée comme le rang 0", async () => {
    m.elig.mockResolvedValue({ ok: false, motif: "page_demandee" });
    expect(await lecteur(job({ prenom: "Camille" }))).not.toBeNull();
  });

  it("rappels et accord v2 : inchangés, aucune relecture supplémentaire", async () => {
    m.elig.mockResolvedValue({ ok: false, motif: "page_demandee" });
    for (const p of [
      { variante: "invitation", rappel: 1 },
      { variante: "invitation", rappel: 2 },
      { variante: "accord_v2", rappel: 0 },
    ]) {
      expect(await lecteur(job(p))).toBeNull();
    }
    expect(m.elig).not.toHaveBeenCalled();
  });

  it("base muette : l'erreur remonte (le job réessaie, jamais d'envoi sans relecture)", async () => {
    m.elig.mockRejectedValue(new Error("base indisponible"));
    await expect(lecteur(job({ variante: "invitation", rappel: 0 }))).rejects.toThrow();
  });

  it("🔴 invitation automatique + interrupteur equipe.invitation_auto éteint pendant les 15 min : retenue", async () => {
    m.allume.mockResolvedValue(false);
    const r = await lecteur(job({ variante: "invitation", rappel: 0 }));
    expect(r).toContain("equipe.invitation_auto");
    expect(m.allume).toHaveBeenCalledWith("equipe.invitation_auto");
  });

  it.each(["console", "groupe"])(
    "invitation %s : interrupteur automatique éteint sans effet, l'envoi part",
    async (source) => {
      m.ligne.mockResolvedValue({ source });
      m.allume.mockResolvedValue(false);
      expect(await lecteur(job({ variante: "invitation", rappel: 0 }))).toBeNull();
    },
  );

  it("sans ligne de rang 0 : interrupteur non appliqué, l'envoi part", async () => {
    m.ligne.mockResolvedValue(null);
    m.allume.mockResolvedValue(false);
    expect(await lecteur(job({ variante: "invitation", rappel: 0 }))).toBeNull();
  });
});

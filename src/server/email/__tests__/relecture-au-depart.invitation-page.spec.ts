/**
 * @vitest-environment node
 *
 * Invitation à créer sa page, rang 0 (15 minutes après la contresignature) : l'éligibilité est relue AU DÉPART.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ elig: vi.fn(), allume: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { invitationAuto: "equipe.invitation_auto", rappels: "equipe.rappels" },
  interrupteurEquipeActif: m.allume,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-eligibilite", () => ({
  eligibiliteInvitationPage: m.elig,
}));

import { RELECTURES_AU_DEPART } from "../relecture-au-depart";

const lecteur = RELECTURES_AU_DEPART.get("apporteur-page-invitation")!;
const JOB_AUTO = "apporteur-page-invitation-app-1-r0-contresignature";
const job = (payload: unknown, jobId: string = JOB_AUTO) => ({
  template: "apporteur-page-invitation",
  entityType: "ApporteurReseau",
  entityId: "app-1",
  payload,
  jobId,
});

beforeEach(() => {
  m.elig.mockReset();
  m.elig.mockResolvedValue({ ok: true });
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

  it("rappel en file + interrupteur equipe.rappels éteint au départ : rien ne part", async () => {
    m.allume.mockImplementation(async (cle: string) => cle !== "equipe.rappels");
    for (const rappel of [1, 2]) {
      const r = await lecteur(
        job({ variante: "invitation", rappel }, `apporteur-page-invitation-app-1-r${rappel}`),
      );
      expect(r).toContain("equipe.rappels");
    }
  });

  it("rappel en file + interrupteur equipe.rappels allumé : le rappel part", async () => {
    expect(await lecteur(job({ variante: "invitation", rappel: 1 }, "x-r1"))).toBeNull();
    expect(m.allume).toHaveBeenCalledWith("equipe.rappels");
  });

  it("accord v2 : indifférent à equipe.rappels", async () => {
    m.allume.mockResolvedValue(false);
    expect(await lecteur(job({ variante: "accord_v2", rappel: 0 }))).toBeNull();
  });

  it("rappels et accord v2 : inchangés, aucune relecture d'éligibilité", async () => {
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

  it.each([
    ["console", "apporteur-page-invitation-app-1-r0-20261209"],
    ["groupe", "apporteur-page-invitation-app-1-r0-20261210"],
  ])(
    "invitation %s (clé datée) : interrupteur automatique éteint sans effet, l'envoi part",
    async (_source, jobId) => {
      m.allume.mockResolvedValue(false);
      expect(await lecteur(job({ variante: "invitation", rappel: 0 }, jobId))).toBeNull();
      expect(m.allume).not.toHaveBeenCalled();
    },
  );

  it("🔴 (a) envoi console après une invitation automatique déjà partie, interrupteur éteint : le renvoi part", async () => {
    // Une ligne de rang 0 `auto` existe déjà (l'automatique est partie) ; le job qui part est le renvoi console.
    m.allume.mockResolvedValue(false);
    const r = await lecteur(
      job({ variante: "invitation", rappel: 0 }, "apporteur-page-invitation-app-1-r0-20261209"),
    );
    expect(r).toBeNull();
  });

  it("🔴 (b) envoi console pendant l'attente : l'invitation AUTOMATIQUE reste soumise à l'interrupteur éteint", async () => {
    // Une ligne de rang 0 `console` a pu être posée entre-temps : le job automatique est retenu quand même.
    m.allume.mockResolvedValue(false);
    const r = await lecteur(job({ variante: "invitation", rappel: 0 }, JOB_AUTO));
    expect(r).toContain("equipe.invitation_auto");
  });

  it("job sans identifiant : interrupteur non appliqué", async () => {
    m.allume.mockResolvedValue(false);
    expect(
      await lecteur({ ...job({ variante: "invitation", rappel: 0 }), jobId: undefined }),
    ).toBeNull();
  });
});

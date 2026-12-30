import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  allume: true,
  propre: true,
  clic: vi.fn(async (_e: unknown) => ({ ok: true, deja: false }) as Record<string, unknown>),
  rappel: vi.fn(async (_id: string, _actif: boolean) => true),
  lien: true,
  emprunt: null as string | null,
  redir: vi.fn((_u: string) => undefined),
  emailsAppel: false,
  demandeAppel: false,
}));
vi.mock("../garde-lecture", () => ({
  rappelAppelAllume: async () => h.emailsAppel,
  existeDemandeAppel: async () => h.demandeAppel,
}));
vi.mock("next/navigation", () => ({ redirect: h.redir }));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => h.emprunt,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "1.1.1.1" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () =>
    h.lien ? { id: "app1", restreint: false, statut: "signe" } : null,
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/lib/prisma", () => ({
  prisma: { teamMemberDemande: { findFirst: async () => (h.propre ? { id: "x" } : null) } },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: async () => h.allume,
}));
vi.mock("@/server/equipe/demandes/garde-repository", () => ({ ISSUE_ACCEPTEE: "acceptee" }));
vi.mock("@/server/equipe/demandes/garde-clic", () => ({ enregistrerClicGarde: h.clic }));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({ choisirRappelGarde: h.rappel }));

import { RAISONS_REFUS } from "@/server/equipe/demandes/garde-messages";
import { TEXTES_GARDE } from "../textes-garde";
import { formulaireGarde, formulaireRappelGarde } from "../garde-actions";

const ID = "11111111-1111-4111-8111-111111111111";
const fd = (extra: Record<string, string> = {}) => {
  const f = new FormData();
  f.set("id", "app1");
  f.set("jeton", "j");
  f.set("demandeId", ID);
  for (const [k, v] of Object.entries(extra)) f.set(k, v);
  return f;
};

beforeEach(() => {
  h.allume = true;
  h.propre = true;
  h.lien = true;
  h.emprunt = null;
  h.emailsAppel = false;
  h.demandeAppel = false;
  h.redir.mockClear();
  h.clic.mockReset();
  h.clic.mockResolvedValue({ ok: true, deja: false });
  h.rappel.mockClear();
});

describe("formulaireGarde (« Je prends cette demande »)", () => {
  it("acceptation avant l'heure : enregistrerClicGarde crée la réservation", async () => {
    await formulaireGarde(fd({ choix: "acceptee" }));
    expect(h.clic).toHaveBeenCalledTimes(1);
    expect(h.clic).toHaveBeenCalledWith({
      demandeId: ID,
      apporteurId: "app1",
      issue: "acceptee",
    });
  });
  it("après l'heure : le refus du moteur est rendu, sans autre écriture", async () => {
    h.clic.mockResolvedValue({
      ok: false,
      raison: "apres_heure",
      message: "L'offre est terminée : Axion-IA.com s'occupe de cette demande.",
    });
    await formulaireGarde(fd());
    expect(h.clic).toHaveBeenCalledTimes(1);
    expect(h.redir.mock.calls[0]?.[0]).toContain(`?refus=heure&demande=${ID}`);
  });
  it("« Agir comme lui » : l'acceptation est refusée côté serveur, rien n'est écrit, le refus s'affiche", async () => {
    h.emprunt = "Cette action doit être faite par l'apporteur lui-même.";
    await formulaireGarde(fd());
    expect(h.clic).not.toHaveBeenCalled();
    expect(h.redir.mock.calls[0]?.[0]).toContain("?refus=emprunt");
  });
  it("chaque raison de refus du moteur a une phrase affichable", async () => {
    for (const raison of RAISONS_REFUS) {
      h.redir.mockClear();
      h.clic.mockResolvedValue({ ok: false, raison, message: "x" });
      await formulaireGarde(fd());
      const code = /refus=([a-z_]+)/.exec(String(h.redir.mock.calls[0]?.[0]))?.[1] ?? "";
      expect(TEXTES_GARDE.refusParCode[code], raison).toBeTruthy();
    }
  });
  it("interrupteur éteint : une offre déjà posée reste prenable (le moteur tranche, jamais l'interrupteur)", async () => {
    h.allume = false;
    await formulaireGarde(fd());
    expect(h.clic).toHaveBeenCalledTimes(1);
  });
  it("lien faux : rien n'est écrit", async () => {
    h.lien = false;
    await formulaireGarde(fd());
    expect(h.clic).not.toHaveBeenCalled();
    expect(h.redir).not.toHaveBeenCalled();
  });
  it("demande d'un autre apporteur : refusé", async () => {
    h.propre = false;
    await formulaireGarde(fd());
    expect(h.clic).not.toHaveBeenCalled();
    expect(h.redir).not.toHaveBeenCalled();
  });
  it("identifiant mal formé : refusé", async () => {
    await formulaireGarde(fd({ demandeId: "pas-un-uuid" }));
    expect(h.clic).not.toHaveBeenCalled();
    expect(h.redir).not.toHaveBeenCalled();
  });
});

describe("formulaireRappelGarde", () => {
  it("case cochée : le choix est écrit actif", async () => {
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.rappel).toHaveBeenCalledWith("app1", true);
  });
  it("case non cochée (rien envoyé) : le choix est retiré", async () => {
    await formulaireRappelGarde(fd());
    expect(h.rappel).toHaveBeenCalledWith("app1", false);
  });
  it("interrupteur éteint : la case de rappel n'écrit rien", async () => {
    h.allume = false;
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.rappel).not.toHaveBeenCalled();
  });
  it("lien faux : rien n'est écrit", async () => {
    h.lien = false;
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.rappel).not.toHaveBeenCalled();
  });

  it("offre d'appel : e-mails de suivi allumés et demande d'appel → le choix est écrit, même sans l'offre de priorité", async () => {
    h.allume = false;
    h.emailsAppel = true;
    h.demandeAppel = true;
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.rappel).toHaveBeenCalledWith("app1", true);
  });
  it("offre d'appel : sans demande d'appel, ou e-mails de suivi éteints → rien n'est écrit", async () => {
    h.allume = false;
    h.emailsAppel = true;
    await formulaireRappelGarde(fd({ rappel: "1" }));
    h.emailsAppel = false;
    h.demandeAppel = true;
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.rappel).not.toHaveBeenCalled();
  });
  it("offre d'appel : lien faux → rien n'est écrit", async () => {
    h.allume = false;
    h.emailsAppel = true;
    h.demandeAppel = true;
    h.lien = false;
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.rappel).not.toHaveBeenCalled();
  });
});

describe("aucun geste technique sans réponse", () => {
  it("panne du moteur : le refus revient dans la carte", async () => {
    h.clic.mockRejectedValue(new Error("base"));
    await formulaireGarde(fd());
    expect(h.redir).toHaveBeenCalledWith(
      `/apporteur/dossier/app1/j/demandes?geste=geste_refuse&demande=${ID}#demande-${ID}`,
    );
  });
  it("case de rappel : enregistrée ou non, la page le dit", async () => {
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.redir).toHaveBeenLastCalledWith(
      "/apporteur/dossier/app1/j/demandes?geste=rappel_enregistre#retour-rappel",
    );
    h.rappel.mockResolvedValueOnce(false);
    await formulaireRappelGarde(fd({ rappel: "1" }));
    expect(h.redir).toHaveBeenLastCalledWith(
      "/apporteur/dossier/app1/j/demandes?geste=rappel_echec#retour-rappel",
    );
  });
});

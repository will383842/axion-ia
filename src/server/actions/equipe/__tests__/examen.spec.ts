/**
 * @vitest-environment node
 */
// RED-4i : « Publier quand même », « Retenir les textes retravaillés et mettre en ligne ».
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  autorises: ["admin-1"] as string[],
  actif: true,
  examen: null as Record<string, unknown> | null,
  gardes: { ok: true } as { ok: boolean },
  etatGardes: {
    status: "a_valider",
    apporteurReseauId: null,
    publicationConsentVersion: null,
    publicationConsentAt: new Date("2026-12-01T10:00:00Z"),
    withdrawnAt: null,
    erasureRequestedAt: null,
    photoKind: "avatar",
    photoConsentAt: null,
    photoValideeAt: null,
    refusActif: false,
    textesPersonne: ["J'accompagne les artisans du bâtiment à Lyon."],
    textesPage: ["Camille, collaboratrice Axion-IA.com à Lyon"],
    villePropre: "Lyon",
  } as Record<string, unknown>,
  empreinte: "E1",
  empreinteApres: "E1",
  publier: vi.fn(),
  retenir: vi.fn(),
  dossier: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("@/server/equipe-garde", () => ({
  exigerAdministrateur: async () => ({ userId: "admin-1", role: "admin" }),
}));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => m.actif,
  lireAutorisesForcage: async () => m.autorises,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamPageExamen: {
      findFirst: async () => m.examen,
      findUnique: async () => ({ propositions: ["t1"] }),
    },
    teamMember: { findUnique: async () => ({ id: "x" }) },
  },
}));
vi.mock("@/server/equipe/examen/dossier", () => ({ construireDossierPage: m.dossier }));
vi.mock("@/server/equipe/examen/propositions", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/examen/propositions")>()),
  surchargesDesPropositions: async () => ({}),
}));
vi.mock("@/server/equipe/examen/demander", () => ({ demanderExamen: async () => ({ ok: true }) }));
vi.mock("@/server/actions/equipe/collaborateurs", () => ({ publierCollaborateur: m.publier }));
vi.mock("@/server/equipe/textes/retenir", () => ({ retenirProposition: m.retenir }));

import { publierQuandMemeAction, retenirEtPublierAction } from "../examen";

const ID = "11111111-1111-4111-8111-111111111111";
const EX = "22222222-2222-4222-8222-222222222222";
const MOTIF = "Relu à la main avec la personne, texte confirmé.";

function form(o: Record<string, string>): FormData {
  const fd = new FormData();
  fd.set("retour", "/c/a-valider");
  fd.set("memberId", ID);
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
}
async function url(p: Promise<void>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const t = (e as Error).message;
    if (t.startsWith("REDIRECT:")) return t.slice("REDIRECT:".length);
    throw e;
  }
  throw new Error("pas de redirection");
}
const forcer = (o: Record<string, string> = {}) =>
  url(publierQuandMemeAction(form({ examenId: EX, motif: MOTIF, lu: "on", ...o })));

beforeEach(() => {
  m.autorises = ["admin-1"];
  m.actif = true;
  m.empreinte = "E1";
  m.empreinteApres = "E1";
  m.examen = { id: EX, etat: "termine", verdict: "a_refaire", empreinteDossier: "E1" };
  m.gardes = { ok: true };
  m.publier.mockReset().mockResolvedValue({ ok: true, slug: "camille-lyon" });
  m.retenir.mockReset().mockResolvedValue({ memberId: ID, slug: "camille-lyon", publiee: false });
  m.dossier.mockReset().mockImplementation(async () => ({
    empreinte: m.empreinte,
    etatGardes: m.etatGardes,
  }));
});

describe("publierQuandMemeAction", () => {
  it("1 · administrateur non autorisé ⇒ refus, aucune écriture", async () => {
    m.autorises = [];
    expect(await forcer()).toBe("/c/a-valider?examen=reserve");
    expect(m.publier).not.toHaveBeenCalled();
  });
  it("2 · motif de 19 caractères ⇒ refus ; case non cochée ⇒ refus", async () => {
    expect(await forcer({ motif: "x".repeat(19) })).toBe("/c/a-valider?examen=motif");
    expect(await forcer({ lu: "" })).toBe("/c/a-valider?examen=motif");
    expect(m.publier).not.toHaveBeenCalled();
  });
  it("3 · verdict bloquee ⇒ refus", async () => {
    m.examen = { ...m.examen!, verdict: "bloquee" };
    expect(await forcer()).toBe("/c/a-valider?examen=bloquee");
    expect(m.publier).not.toHaveBeenCalled();
  });
  it("un examen qui n'est plus le dernier ⇒ refus", async () => {
    expect(await forcer({ examenId: "33333333-3333-4333-8333-333333333333" })).toBe(
      "/c/a-valider?examen=changee",
    );
  });
  it("une page prête et fraîche ne se force pas", async () => {
    m.examen = { ...m.examen!, verdict: "prete" };
    expect(await forcer()).toBe("/c/a-valider?examen=prete");
  });
  it("5 · cas valide ⇒ publication demandée une fois, avec le forçage", async () => {
    expect(await forcer()).toBe("/c/a-valider?examen=forcee");
    expect(m.publier).toHaveBeenCalledTimes(1);
    expect(m.publier).toHaveBeenCalledWith(ID, { examenId: EX, motif: MOTIF });
  });
  it("examen périmé (page changée depuis) ⇒ forçable", async () => {
    m.examen = { ...m.examen!, verdict: "prete" };
    m.empreinte = "E2";
    expect(await forcer()).toBe("/c/a-valider?examen=forcee");
  });
});

describe("retenirEtPublierAction", () => {
  const retenir = () => url(retenirEtPublierAction(form({})));
  it("7 · examen périmé ⇒ refus, rien n'est retenu", async () => {
    m.examen = { ...m.examen!, verdict: "prete" };
    m.empreinte = "E2";
    expect(await retenir()).toBe("/c/a-valider?examen=changee");
    expect(m.retenir).not.toHaveBeenCalled();
    expect(m.publier).not.toHaveBeenCalled();
  });
  it("7 · examen « à refaire » ⇒ refus", async () => {
    expect(await retenir()).toBe("/c/a-valider?examen=changee");
    expect(m.retenir).not.toHaveBeenCalled();
  });
  it("7 · examen frais ⇒ textes retenus puis publication", async () => {
    m.examen = { ...m.examen!, verdict: "prete" };
    expect(await retenir()).toBe("/c/a-valider?examen=publiee");
    expect(m.retenir).toHaveBeenCalledWith("t1", "admin-1");
    expect(m.publier).toHaveBeenCalledTimes(1);
  });
  it("la page réelle après la retenue n'est pas celle jugée ⇒ pas de publication", async () => {
    m.examen = { ...m.examen!, verdict: "prete" };
    let n = 0;
    m.dossier.mockImplementation(async () => ({
      empreinte: ++n <= 1 ? "E1" : "E9",
      etatGardes: m.etatGardes,
    }));
    expect(await retenir()).toBe("/c/a-valider?examen=changee");
    expect(m.publier).not.toHaveBeenCalled();
  });
});

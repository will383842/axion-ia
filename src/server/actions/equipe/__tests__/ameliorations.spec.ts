/**
 * @vitest-environment node
 */
// RED-3 : relancer, améliorer encore, garder / écarter une proposition. TXT-1 et RED-1c sont simulés.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  demander: vi.fn(),
  texte: { findUnique: vi.fn() },
  ev: { create: vi.fn() },
  ecrire: vi.fn(),
  changer: vi.fn(),
  revalider: vi.fn(),
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
}));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/navigation", () => ({ redirect: m.redirect }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFicheEquipe: m.revalider }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMemberTexte: m.texte,
    teamMemberEvent: m.ev,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/server/equipe/textes/demander", () => ({ demanderAmelioration: m.demander }));
vi.mock("@/server/equipe/textes/ecrire", () => ({
  ecrireTexte: m.ecrire,
  changerStatutTexte: m.changer,
}));

import {
  ameliorerEncoreAction,
  ecarterPropositionAction,
  garderPropositionAction,
  relancerAmeliorationAction,
} from "../ameliorations";

const ID = "11111111-1111-4111-8111-111111111111";
const TID = "22222222-2222-4222-8222-222222222222";
const ADMIN = { user: { id: "admin-1", role: "admin" } };

function form(o: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return fd;
}
async function cible(p: Promise<void>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return String((e as Error).message).replace(/^REDIRECT:/, "");
  }
  return "";
}
const proposition = (over: Record<string, unknown> = {}) => ({
  id: TID,
  memberId: ID,
  section: "presentation",
  statut: "proposition",
  texte: "Texte proposé.",
  member: { slug: "camille-lyon", status: "publie" },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue(ADMIN);
  m.demander.mockResolvedValue({ ok: true, id: "a1" });
  m.texte.findUnique.mockResolvedValue(proposition());
  m.ecrire.mockResolvedValue({ id: "t9" });
  m.changer.mockResolvedValue(undefined);
  m.ev.create.mockResolvedValue({});
  m.revalider.mockResolvedValue({});
});

describe("RED-3 : actions de console", () => {
  it("rôle refusé : rien n'est demandé, rien n'est écrit", async () => {
    m.auth.mockResolvedValue({ user: { id: "u", role: "secretaire" } });
    for (const [action, fd] of [
      [relancerAmeliorationAction, form({ memberId: ID, retour: "/x" })],
      [ameliorerEncoreAction, form({ memberId: ID, retour: "/x" })],
      [garderPropositionAction, form({ texteId: TID, retour: "/x" })],
      [ecarterPropositionAction, form({ texteId: TID, retour: "/x" })],
    ] as const) {
      expect(await cible(action(fd))).toContain("amelioration=refus");
    }
    expect(m.demander).not.toHaveBeenCalled();
    expect(m.ecrire).not.toHaveBeenCalled();
    expect(m.changer).not.toHaveBeenCalled();
  });

  it("relancer pose une tâche (origine console_relancer) et redirige « lancee »", async () => {
    const r = await cible(relancerAmeliorationAction(form({ memberId: ID, retour: "/c/f" })));
    expect(m.demander).toHaveBeenCalledWith({
      memberId: ID,
      origine: "console_relancer",
      demandePar: "admin-1",
    });
    expect(r).toBe("/c/f?amelioration=lancee");
  });

  it("améliorer encore : origine console_ameliorer_encore ; motifs traduits", async () => {
    m.demander.mockResolvedValue({ ok: false, motif: "eteint" });
    expect(await cible(ameliorerEncoreAction(form({ memberId: ID, retour: "/c" })))).toBe(
      "/c?amelioration=eteinte",
    );
    expect(m.demander.mock.calls[0]![0].origine).toBe("console_ameliorer_encore");
    m.demander.mockResolvedValue({ ok: false, motif: "deja_en_cours" });
    expect(await cible(relancerAmeliorationAction(form({ memberId: ID, retour: "/c" })))).toBe(
      "/c?amelioration=en-cours",
    );
    m.demander.mockResolvedValue({ ok: false, motif: "limite" });
    expect(await cible(relancerAmeliorationAction(form({ memberId: ID, retour: "/c" })))).toBe(
      "/c?amelioration=limite",
    );
  });

  it("identifiant invalide : aucune demande", async () => {
    await cible(relancerAmeliorationAction(form({ memberId: "pas-un-uuid", retour: "/c" })));
    expect(m.demander).not.toHaveBeenCalled();
  });

  it("retour extérieur refusé (jamais d'adresse externe)", async () => {
    const r = await cible(
      relancerAmeliorationAction(form({ memberId: ID, retour: "//evil.test" })),
    );
    expect(r.startsWith("//")).toBe(false);
  });

  it("retour « /\\evil » refusé (le navigateur lit « /\\ » comme « // »)", async () => {
    const r = await cible(
      relancerAmeliorationAction(form({ memberId: ID, retour: "/\\evil.test" })),
    );
    expect(r.startsWith("/\\")).toBe(false);
    expect(r.startsWith("//")).toBe(false);
  });

  it("garder crée une ligne `will` et écarte la proposition ; jamais d'écrasement", async () => {
    const r = await cible(garderPropositionAction(form({ texteId: TID, retour: "/c" })));
    expect(m.ecrire).toHaveBeenCalledWith(
      expect.objectContaining({
        memberId: ID,
        section: "presentation",
        version: "will",
        statut: "en_vigueur",
        texte: "Texte proposé.",
        auteur: "admin-1",
        changeLeFond: false,
      }),
      expect.anything(),
    );
    expect(m.changer).toHaveBeenCalledWith(TID, "proposition", "ecartee", expect.anything());
    expect(m.ev.create.mock.calls[0]![0].data).toMatchObject({
      memberId: ID,
      action: "texte_version_retenue",
      actor: "admin-1",
    });
    expect(m.revalider).toHaveBeenCalledWith("camille-lyon");
    expect(r).toBe("/c?amelioration=gardee");
  });

  it("fiche non publiée : pas de republication", async () => {
    m.texte.findUnique.mockResolvedValue(
      proposition({ member: { slug: "x", status: "a_valider" } }),
    );
    await cible(garderPropositionAction(form({ texteId: TID, retour: "/c" })));
    expect(m.ecrire).toHaveBeenCalled();
    expect(m.revalider).not.toHaveBeenCalled();
  });

  it("une proposition déjà écartée ne peut pas être gardée", async () => {
    m.texte.findUnique.mockResolvedValue(proposition({ statut: "ecartee" }));
    const r = await cible(garderPropositionAction(form({ texteId: TID, retour: "/c" })));
    expect(m.ecrire).not.toHaveBeenCalled();
    expect(m.changer).not.toHaveBeenCalled();
    expect(r).toBe("/c?amelioration=indisponible");
  });

  it("écarter : changerStatutTexte(proposition → ecartee), rien d'écrit", async () => {
    const r = await cible(ecarterPropositionAction(form({ texteId: TID, retour: "/c" })));
    expect(m.changer).toHaveBeenCalledWith(TID, "proposition", "ecartee");
    expect(m.ecrire).not.toHaveBeenCalled();
    expect(r).toBe("/c?amelioration=ecartee");
  });
});

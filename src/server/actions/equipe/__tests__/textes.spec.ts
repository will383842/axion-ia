/**
 * @vitest-environment node
 */
// CON-1a : la version de Will s'écrit par `ecrireTexte` seulement ; TXT-1 est simulé.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  tm: { findUnique: vi.fn() },
  ev: { create: vi.fn() },
  ecrire: vi.fn(),
  enVigueur: vi.fn(),
  revalider: vi.fn(),
  similarite: vi.fn(),
}));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/equipe/textes/demander", () => ({ demanderSimilarite: m.similarite }));
vi.mock("@/lib/equipe/revalider", () => ({ revaliderFicheEquipe: m.revalider }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});
vi.mock("@/server/equipe/textes/ecrire", async () => {
  const reel = await vi.importActual<typeof import("@/server/equipe/textes/ecrire")>(
    "@/server/equipe/textes/ecrire",
  );
  return { ...reel, ecrireTexte: m.ecrire };
});
vi.mock("@/server/equipe/textes/lecture", async () => {
  const reel = await vi.importActual<typeof import("@/server/equipe/textes/lecture")>(
    "@/server/equipe/textes/lecture",
  );
  return { ...reel, lireTextesEnVigueur: m.enVigueur };
});

import { enregistrerTexteDeWill } from "../textes";

const ID = "11111111-1111-4111-8111-111111111111";
const ADMIN = { user: { id: "admin-1", role: "admin" } };

const fiche = (over: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "camille-lyon",
  status: "a_valider",
  citySlug: "lyon",
  locationLabel: "Lyon (69)",
  erasureRequestedAt: null,
  categoryAnswers: { commun: { presentation: "Je présente l'IA aux dirigeants." }, categorie: {} },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.auth.mockResolvedValue(ADMIN);
  m.tm.findUnique.mockResolvedValue(fiche());
  m.enVigueur.mockResolvedValue({});
  m.ecrire.mockResolvedValue({ id: "t1" });
  m.ev.create.mockResolvedValue({});
  m.revalider.mockResolvedValue({});
});

describe("enregistrerTexteDeWill", () => {
  it("refuse sans administrateur, avant toute lecture", async () => {
    m.auth.mockResolvedValue({ user: { id: "u", role: "user" } });
    const r = await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false);
    expect(r).toEqual({ ok: false, erreur: "Accès réservé aux administrateurs." });
    expect(m.tm.findUnique).not.toHaveBeenCalled();
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("refuse une section inconnue", async () => {
    const r = await enregistrerTexteDeWill(ID, "n_importe_quoi", "Un texte.", false);
    expect(r).toEqual({ ok: false, erreur: "Section inconnue." });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("refuse un identifiant de fiche qui n'est pas un UUID", async () => {
    const r = await enregistrerTexteDeWill("pas-un-uuid", "presentation", "Un texte.", false);
    expect(r.ok).toBe(false);
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("refuse « Vous devez » (garde A10)", async () => {
    const r = await enregistrerTexteDeWill(ID, "presentation", "Vous devez nous appeler.", false);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erreur).toMatch(/^Ce texte contient : .*Reformulez avant d'enregistrer\.$/);
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("refuse une fiche introuvable, une fiche en cours d'effacement, une fiche retirée", async () => {
    m.tm.findUnique.mockResolvedValueOnce(null);
    expect(await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false)).toEqual({
      ok: false,
      erreur: "Fiche introuvable.",
    });
    m.tm.findUnique.mockResolvedValueOnce(fiche({ erasureRequestedAt: new Date() }));
    expect(await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false)).toEqual({
      ok: false,
      erreur: "Une demande d'effacement est en cours : fiche verrouillée.",
    });
    m.tm.findUnique.mockResolvedValueOnce(fiche({ status: "retire" }));
    expect(await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false)).toEqual({
      ok: false,
      erreur: "La page est retirée : republiez-la avant de modifier ses textes.",
    });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("refuse une fiche en_apercu", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "en_apercu" }));
    const r = await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false);
    expect(r).toEqual({
      ok: false,
      erreur: "La personne relit encore l'aperçu : attendez qu'elle l'envoie.",
    });
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("refuse les balises, les caractères de contrôle, un texte vide ou trop long", async () => {
    for (const t of ["<b>gras</b>", "a\u0007b", "   ", "x".repeat(4001)]) {
      const r = await enregistrerTexteDeWill(ID, "presentation", t, false);
      expect(r.ok, t.slice(0, 10)).toBe(false);
    }
    expect(m.ecrire).not.toHaveBeenCalled();
  });

  it("[DUP-1b] après un enregistrement réussi : la similarité est demandée ; un texte identique n'en demande pas", async () => {
    await enregistrerTexteDeWill(ID, "presentation", "Un texte neuf.", false);
    expect(m.similarite).toHaveBeenCalledWith(ID, "console_texte");
    m.similarite.mockClear();
    await enregistrerTexteDeWill(ID, "presentation", "<b>refusé</b>", false);
    expect(m.similarite).not.toHaveBeenCalled();
  });

  it("enregistre : ecrireTexte appelé une fois (version will, changeLeFond), événement sans texte", async () => {
    const r = await enregistrerTexteDeWill(ID, "presentation", "  Un texte\r\nneuf.  ", true);
    expect(r).toEqual({ ok: true });
    expect(m.ecrire).toHaveBeenCalledTimes(1);
    expect(m.ecrire.mock.calls[0]![0]).toEqual({
      memberId: ID,
      section: "presentation",
      version: "will",
      texte: "Un texte\nneuf.",
      auteur: "admin-1",
      changeLeFond: true,
    });
    expect(m.ev.create).toHaveBeenCalledTimes(1);
    const ev = m.ev.create.mock.calls[0]![0].data;
    expect(ev).toEqual({
      memberId: ID,
      action: "texte_modifie_par_axion",
      actor: "admin-1",
      details: { section: "presentation", changeLeFond: true },
    });
    expect(JSON.stringify(ev)).not.toContain("neuf");
    expect(m.revalider).not.toHaveBeenCalled();
  });

  it("changeLeFond n'est vrai que pour la valeur booléenne true", async () => {
    await enregistrerTexteDeWill(ID, "presentation", "Un texte.", "true");
    expect(m.ecrire.mock.calls[0]![0].changeLeFond).toBe(false);
  });

  it("n'écrit jamais sur teamMemberTexte autrement que par ecrireTexte", async () => {
    await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false);
    // Le mock de prisma ne définit ni teamMemberTexte ni update : tout autre accès aurait levé.
    expect(m.ecrire).toHaveBeenCalledTimes(1);
  });

  it("texte identique au texte en vigueur, ou à la réponse brute : rien n'est écrit", async () => {
    m.enVigueur.mockResolvedValueOnce({ presentation: { texte: "Déjà là.", version: "personne" } });
    expect(await enregistrerTexteDeWill(ID, "presentation", "Déjà là.", false)).toEqual({
      ok: true,
    });
    expect(
      await enregistrerTexteDeWill(ID, "presentation", "Je présente l'IA aux dirigeants.", false),
    ).toEqual({
      ok: true,
    });
    expect(m.ecrire).not.toHaveBeenCalled();
    expect(m.ev.create).not.toHaveBeenCalled();
  });

  it("fiche publiée : la page est revalidée avec son slug", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "publie" }));
    await enregistrerTexteDeWill(ID, "presentation", "Un texte.", false);
    expect(m.revalider).toHaveBeenCalledWith("camille-lyon");
  });

  it("fiche publiée : un changement de sens est refusé, rien n'est écrit ; une correction de forme passe", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "publie" }));
    const r = await enregistrerTexteDeWill(ID, "presentation", "Un autre texte.", true);
    expect(r).toEqual({
      ok: false,
      erreur:
        "La page est en ligne : un changement de sens n'y est pas permis. Corrigez seulement la forme, ou retirez la page.",
    });
    expect(m.ecrire).not.toHaveBeenCalled();
    expect(m.ev.create).not.toHaveBeenCalled();
    expect(m.revalider).not.toHaveBeenCalled();
    expect(await enregistrerTexteDeWill(ID, "presentation", "Un autre texte.", false)).toEqual({
      ok: true,
    });
    expect(m.ecrire).toHaveBeenCalledTimes(1);
  });

  it("« Grenoble » passe pour la fiche d'une personne de Grenoble seulement", async () => {
    const t = "Je travaille à Grenoble avec les dirigeants.";
    m.tm.findUnique.mockResolvedValue(fiche({ citySlug: "lyon", locationLabel: "Lyon (69)" }));
    expect((await enregistrerTexteDeWill(ID, "presentation", t, false)).ok).toBe(false);
    m.tm.findUnique.mockResolvedValue(
      fiche({ citySlug: "grenoble", locationLabel: "Grenoble (38)" }),
    );
    expect((await enregistrerTexteDeWill(ID, "presentation", t, false)).ok).toBe(true);
  });
});

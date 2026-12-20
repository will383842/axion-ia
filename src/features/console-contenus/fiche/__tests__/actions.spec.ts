import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  findUnique: vi.fn(),
  approveReview: vi.fn(),
  requestEdits: vi.fn(),
  rafraichirCompteurs: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => h.auth(...a) }));
vi.mock("next/cache", () => ({ revalidatePath: (...a: unknown[]) => h.revalidatePath(...a) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: { reviewQueue: { findUnique: h.findUnique } } }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "pfx" }));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: (...a: unknown[]) => h.approveReview(...a),
  requestEdits: (...a: unknown[]) => h.requestEdits(...a),
}));
vi.mock("../../contrat-serveur", () => ({
  rafraichirCompteurs: () => h.rafraichirCompteurs(),
}));

import { approuverDepuisFiche, demanderModificationsDepuisFiche } from "../actions";

function form(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
const BASE = { adminPrefix: "pfx", cle: "j-job1" };
const RETOUR = "/fr/pfx/contenus/article/j-job1";
const ERREUR_PANNE = encodeURIComponent("Action non aboutie : rien n'est publié, réessayez.");

async function redirige(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as Error).message;
  }
  return "aucune redirection";
}

describe("actions de la fiche", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.auth.mockResolvedValue({ user: { role: "super_admin" } });
    h.findUnique.mockResolvedValue({ id: "rev1" });
    h.approveReview.mockResolvedValue({ ok: true, message: "ok" });
    h.requestEdits.mockResolvedValue({ ok: true, message: "ok" });
  });

  it("approuver : id de relecture relu en base, empreinte transmise, compteurs rafraîchis", async () => {
    const m = await redirige(approuverDepuisFiche(form({ ...BASE, empreinteTexte: "abc" })));
    expect(h.findUnique).toHaveBeenCalledWith({ where: { jobId: "job1" }, select: { id: true } });
    expect(h.approveReview).toHaveBeenCalledWith("rev1", undefined, "abc");
    expect(h.rafraichirCompteurs).toHaveBeenCalledTimes(1);
    expect(m).toBe(`NEXT_REDIRECT:${RETOUR}?fait=approuve`);
  });

  it("demander des modifications : consigne transmise, compteurs rafraîchis", async () => {
    const m = await redirige(
      demanderModificationsDepuisFiche(form({ ...BASE, consigne: "Raccourcir l'intro svp" })),
    );
    expect(h.requestEdits).toHaveBeenCalledWith("rev1", "Raccourcir l'intro svp");
    expect(h.rafraichirCompteurs).toHaveBeenCalledTimes(1);
    expect(m).toBe(`NEXT_REDIRECT:${RETOUR}?fait=modifications`);
  });

  it("clé a-, s- ou mauvais préfixe : 404, rien n'est lu ni écrit", async () => {
    for (const champs of [
      { ...BASE, cle: "a-123" },
      { ...BASE, cle: "s-E01" },
      { ...BASE, cle: "x-1" },
      { ...BASE, adminPrefix: "autre" },
    ]) {
      expect(await redirige(approuverDepuisFiche(form(champs)))).toBe("NEXT_NOT_FOUND");
    }
    expect(h.findUnique).not.toHaveBeenCalled();
    expect(h.approveReview).not.toHaveBeenCalled();
  });

  it("rôle lecteur : refusé avec un message, aucune action", async () => {
    h.auth.mockResolvedValue({ user: { role: "lecteur" } });
    const m = await redirige(approuverDepuisFiche(form(BASE)));
    expect(m).toContain(`NEXT_REDIRECT:${RETOUR}?erreur=`);
    expect(h.approveReview).not.toHaveBeenCalled();
  });

  it("ok:false : le message de l'action revient en ?erreur=", async () => {
    h.approveReview.mockResolvedValue({ ok: false, message: "Texte modifié depuis" });
    const m = await redirige(approuverDepuisFiche(form(BASE)));
    expect(m).toBe(`NEXT_REDIRECT:${RETOUR}?erreur=${encodeURIComponent("Texte modifié depuis")}`);
  });

  it("exception de l'action : ?erreur= neutre, jamais un succès", async () => {
    h.approveReview.mockRejectedValue(new Error("boom"));
    expect(await redirige(approuverDepuisFiche(form(BASE)))).toBe(
      `NEXT_REDIRECT:${RETOUR}?erreur=${ERREUR_PANNE}`,
    );
    h.requestEdits.mockRejectedValue(new Error("boom"));
    expect(
      await redirige(demanderModificationsDepuisFiche(form({ ...BASE, consigne: "x".repeat(20) }))),
    ).toBe(`NEXT_REDIRECT:${RETOUR}?erreur=${ERREUR_PANNE}`);
  });

  it("panne de lecture de la relecture : ?erreur= neutre, pas « aucune relecture »", async () => {
    h.findUnique.mockRejectedValue(new Error("base indisponible"));
    expect(await redirige(approuverDepuisFiche(form(BASE)))).toBe(
      `NEXT_REDIRECT:${RETOUR}?erreur=${ERREUR_PANNE}`,
    );
    expect(h.approveReview).not.toHaveBeenCalled();
  });

  it("aucune ligne de relecture : message dédié", async () => {
    h.findUnique.mockResolvedValue(null);
    const m = await redirige(approuverDepuisFiche(form(BASE)));
    expect(m).toContain(encodeURIComponent("Aucune relecture en attente"));
  });

  it("consigne contrôlée côté serveur : 10 à 5 000 caractères", async () => {
    for (const consigne of ["court", "   court   ", "x".repeat(5001)]) {
      const m = await redirige(demanderModificationsDepuisFiche(form({ ...BASE, consigne })));
      expect(m).toContain("?erreur=");
    }
    expect(h.requestEdits).not.toHaveBeenCalled();
  });
});

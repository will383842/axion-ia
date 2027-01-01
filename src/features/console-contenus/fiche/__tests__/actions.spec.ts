import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  findUnique: vi.fn(),
  approveReview: vi.fn(),
  requestEdits: vi.fn(),
  rejectReview: vi.fn(),
  restaurer: vi.fn(),
  corriger: vi.fn(),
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
  rejectReview: (...a: unknown[]) => h.rejectReview(...a),
  restaurerVersionPrecedente: (...a: unknown[]) => h.restaurer(...a),
}));
vi.mock("@/server/actions/content-gen/corriger-passage", () => ({
  corrigerPassageRelecture: (...a: unknown[]) => h.corriger(...a),
}));
vi.mock("../../contrat-serveur", () => ({
  rafraichirCompteurs: () => h.rafraichirCompteurs(),
}));

import {
  approuverDepuisFiche,
  corrigerDepuisFiche,
  demanderModificationsDepuisFiche,
  ecarterDepuisFiche,
  restaurerDepuisFiche,
} from "../actions";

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

describe("corriger, écarter, remettre une version", () => {
  const CHANGEE =
    "La fiche ou son texte vient de changer : rechargez la page. Rien n'a été modifié.";

  beforeEach(() => {
    vi.clearAllMocks();
    h.auth.mockResolvedValue({ user: { role: "admin" } });
    h.findUnique.mockResolvedValue({ id: "rev1" });
    h.corriger.mockResolvedValue({ ok: true, message: "Passage corrigé." });
    h.rejectReview.mockResolvedValue({ ok: true });
    h.restaurer.mockResolvedValue({ ok: true });
  });

  it("corriger : empreinte, endroit et cases transmis à l'action existante", async () => {
    const m = await redirige(
      corrigerDepuisFiche(
        null,
        form({
          ...BASE,
          ancien: "a",
          nouveau: "b",
          endroit: "title",
          empreinteTexte: "e1",
          toutes: "oui",
        }),
      ),
    );
    expect(h.corriger).toHaveBeenCalledWith("rev1", "a", "b", "title", "e1", {
      toutes: true,
      retirerCaches: false,
    });
    expect(m).toContain(`${RETOUR}?fait=passage&info=`);
  });

  it("texte changé entre-temps : le refus revient dans le formulaire", async () => {
    h.corriger.mockResolvedValue({ ok: false, message: CHANGEE });
    await expect(
      corrigerDepuisFiche(null, form({ ...BASE, ancien: "a", nouveau: "b" })),
    ).resolves.toEqual({ ok: false, message: CHANGEE });
  });

  it("écarter : motif de 5 caractères exigé", async () => {
    await expect(ecarterDepuisFiche(null, form({ ...BASE, motif: "non" }))).resolves.toMatchObject({
      ok: false,
    });
    expect(h.rejectReview).not.toHaveBeenCalled();
    const m = await redirige(ecarterDepuisFiche(null, form({ ...BASE, motif: "hors sujet" })));
    expect(h.rejectReview).toHaveBeenCalledWith("rev1", "hors sujet");
    expect(m).toBe(`NEXT_REDIRECT:${RETOUR}?fait=ecarte`);
  });

  it("version : index et date transmis, index absent refusé", async () => {
    await expect(restaurerDepuisFiche(null, form(BASE))).resolves.toMatchObject({ ok: false });
    expect(h.restaurer).not.toHaveBeenCalled();
    await redirige(restaurerDepuisFiche(null, form({ ...BASE, index: "1", versionDu: "d" })));
    expect(h.restaurer).toHaveBeenCalledWith("rev1", 1, "d");
  });

  it("lecteur : aucune écriture", async () => {
    h.auth.mockResolvedValue({ user: { role: "reader" } });
    await redirige(ecarterDepuisFiche(null, form({ ...BASE, motif: "hors sujet" })));
    expect(h.rejectReview).not.toHaveBeenCalled();
  });
});

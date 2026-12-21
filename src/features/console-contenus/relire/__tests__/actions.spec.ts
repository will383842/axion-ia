import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  auth: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  edits: vi.fn(),
  formeSeule: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  rafraichir: vi.fn(),
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: h.set, delete: h.del }),
}));
vi.mock("next/navigation", () => ({ redirect: h.redirect }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "px" }));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => h.auth(...a) }));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: h.rafraichir }));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: h.approve,
  rejectReview: h.reject,
  requestEdits: h.edits,
  approveReviewFormeSeule: h.formeSeule,
}));

import { MESSAGE_FICHE_DEJA_TRAITEE } from "@/server/actions/content-gen/review-errors";
import {
  approuverDepuisConsole,
  demanderModifsDepuisConsole,
  ecarterDepuisConsole,
  publierQuandMemeDepuisConsole,
} from "../actions";
import { COOKIE_MESSAGE, MESSAGE_ECHEC, MESSAGE_ROLE_LECTURE } from "../message";

function form(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}

/** Dernier message posé dans le cookie. */
function dernierMessage(): { ok: boolean; message: string } {
  const appel = h.set.mock.calls.at(-1);
  expect(appel?.[0]).toBe(COOKIE_MESSAGE);
  return JSON.parse(appel?.[1] as string);
}

describe("enveloppes de la page « À relire »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.auth.mockResolvedValue({ user: { role: "admin" } });
  });

  it("rôle lecture : refusé, aucune action appelée", async () => {
    h.auth.mockResolvedValue({ user: { role: "lecteur" } });
    await approuverDepuisConsole(form({ id: "r1" }));
    expect(h.approve).not.toHaveBeenCalled();
    expect(dernierMessage()).toEqual({ ok: false, message: MESSAGE_ROLE_LECTURE, id: "r1" });
    expect(h.rafraichir).not.toHaveBeenCalled();
  });

  it("approuver : l'empreinte est transmise, les compteurs rafraîchis", async () => {
    h.approve.mockResolvedValue({ ok: true });
    await approuverDepuisConsole(form({ id: "r1", empreinteTexte: "abc" }));
    expect(h.approve).toHaveBeenCalledWith("r1", undefined, "abc");
    expect(h.rafraichir).toHaveBeenCalledTimes(1);
    expect(dernierMessage().ok).toBe(true);
    expect(h.set).toHaveBeenCalledWith(COOKIE_MESSAGE, "", expect.objectContaining({ maxAge: 0 }));
  });

  it("approuver : refus rendu tel quel (fiche déjà traitée)", async () => {
    h.approve.mockResolvedValue({ ok: false, message: MESSAGE_FICHE_DEJA_TRAITEE });
    await approuverDepuisConsole(form({ id: "r1" }));
    expect(dernierMessage()).toEqual({ ok: false, message: MESSAGE_FICHE_DEJA_TRAITEE, id: "r1" });
    expect(h.approve).toHaveBeenCalledWith("r1", undefined, undefined);
  });

  it("exception de l'action : message propre, jamais le texte de l'erreur", async () => {
    h.approve.mockRejectedValue(new Error("secret interne"));
    await approuverDepuisConsole(form({ id: "r1" }));
    expect(dernierMessage()).toEqual({ ok: false, message: MESSAGE_ECHEC, id: "r1" });
  });

  it("écarter : motif trop court refusé avant tout appel", async () => {
    await ecarterDepuisConsole(form({ id: "r1", motif: "ab" }));
    expect(h.reject).not.toHaveBeenCalled();
    expect(dernierMessage().ok).toBe(false);
  });

  it("écarter : motif valide transmis", async () => {
    h.reject.mockResolvedValue({ ok: true });
    await ecarterDepuisConsole(form({ id: "r1", motif: "  hors sujet  " }));
    expect(h.reject).toHaveBeenCalledWith("r1", "hors sujet");
    expect(h.rafraichir).toHaveBeenCalled();
  });

  it("demander des modifications : consigne de 10 à 5 000 caractères", async () => {
    await demanderModifsDepuisConsole(form({ id: "r1", consigne: "court" }));
    await demanderModifsDepuisConsole(form({ id: "r1", consigne: "x".repeat(5001) }));
    expect(h.edits).not.toHaveBeenCalled();
    h.edits.mockResolvedValue({ ok: true });
    await demanderModifsDepuisConsole(
      form({ id: "r1", consigne: "Raccourcissez l'introduction." }),
    );
    expect(h.edits).toHaveBeenCalledWith("r1", "Raccourcissez l'introduction.");
    expect(h.rafraichir).toHaveBeenCalledTimes(1);
  });

  it("publier quand même : rôle lecture refusé, action jamais appelée", async () => {
    h.auth.mockResolvedValue({ user: { role: "lecteur" } });
    await publierQuandMemeDepuisConsole(form({ id: "r1", motif: "x".repeat(40) }));
    expect(h.formeSeule).not.toHaveBeenCalled();
    expect(dernierMessage()).toEqual({ ok: false, message: MESSAGE_ROLE_LECTURE, id: "r1" });
    expect(String(h.redirect.mock.calls.at(-1)?.[0])).toMatch(/#fiche-r1$/);
  });

  it("publier quand même : motif de moins de 30 caractères refusé avant tout appel", async () => {
    await publierQuandMemeDepuisConsole(form({ id: "r1", motif: "trop court" }));
    expect(h.formeSeule).not.toHaveBeenCalled();
    expect(dernierMessage()).toMatchObject({ ok: false, id: "r1" });
    expect(dernierMessage().message).toMatch(/30 et 1000/);
    expect(String(h.redirect.mock.calls.at(-1)?.[0])).toMatch(/#fiche-r1$/);
  });

  it("publier quand même : motif et empreinte transmis, refus rendu sous la fiche", async () => {
    const motif = "Relu à la main, la forme est fidèle au fond de l'article.";
    h.formeSeule.mockResolvedValue({ ok: false, message: "Ce qui bloque : B03." });
    await publierQuandMemeDepuisConsole(form({ id: "r1", motif, empreinteTexte: "abc" }));
    expect(h.formeSeule).toHaveBeenCalledWith("r1", motif, "abc");
    expect(dernierMessage()).toEqual({ ok: false, message: "Ce qui bloque : B03.", id: "r1" });
  });

  it("un refus redirige vers l'ancre de la fiche ; un succès non", async () => {
    h.approve.mockResolvedValueOnce({ ok: false, message: "refus" });
    await approuverDepuisConsole(form({ id: "r1" }));
    expect(h.redirect).toHaveBeenCalledTimes(1);
    expect(String(h.redirect.mock.calls[0]?.[0])).toMatch(/#fiche-r1$/);
    h.redirect.mockClear();
    h.approve.mockResolvedValueOnce({ ok: true });
    await approuverDepuisConsole(form({ id: "r1" }));
    expect(h.redirect).not.toHaveBeenCalled();
  });
});

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "admin" as string | null,
  approve: vi.fn(),
  reject: vi.fn(),
  edits: vi.fn(),
  rafraichir: vi.fn(),
  cookieSet: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: h.cookieSet }) }));
vi.mock("next/cache", () => ({ revalidatePath: h.revalidatePath }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("@/lib/prefixe-admin", () => ({ prefixeAdminAttendu: () => "px" }));
vi.mock("@/server/actions/content-gen/review", () => ({
  approveReview: h.approve,
  rejectReview: h.reject,
  requestEdits: h.edits,
}));
vi.mock("../../contrat-serveur", () => ({ rafraichirCompteurs: h.rafraichir }));

import { SUCCES_DEMANDE_ENVOYEE } from "@/server/content-gen/quality/demande-humaine";
import {
  approuverDepuisConsole,
  demanderModifsDepuisConsole,
  ecarterDepuisConsole,
} from "../actions";
import { MESSAGE_ROLE_LECTURE } from "../message";

function form(champs: Record<string, string>): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) f.set(k, v);
  return f;
}
const message = () => JSON.parse(h.cookieSet.mock.calls.at(-1)![1] as string);

describe("enveloppes de la page « À relire »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.role = "admin";
  });

  describe("approuverDepuisConsole", () => {
    it("rôle lecture : refusé, rien n'est appelé", async () => {
      h.role = "reader";
      await approuverDepuisConsole(form({ id: "r1" }));
      expect(h.approve).not.toHaveBeenCalled();
      expect(h.rafraichir).not.toHaveBeenCalled();
      expect(message()).toEqual({ ok: false, message: MESSAGE_ROLE_LECTURE });
    });
    it("transmet l'id et l'empreinte, puis rafraîchit les compteurs", async () => {
      h.approve.mockResolvedValue({ ok: true });
      await approuverDepuisConsole(form({ id: "r1", empreinteTexte: "abc" }));
      expect(h.approve).toHaveBeenCalledWith("r1", undefined, "abc");
      expect(h.rafraichir).toHaveBeenCalledTimes(1);
      expect(message()).toEqual({ ok: true, message: "Fiche approuvée." });
    });
    it("refus de l'action : ok:false affiché tel quel", async () => {
      h.approve.mockResolvedValue({ ok: false, message: "Fiche déjà traitée." });
      await approuverDepuisConsole(form({ id: "r1" }));
      expect(message()).toEqual({ ok: false, message: "Fiche déjà traitée." });
    });
  });

  describe("ecarterDepuisConsole", () => {
    it("motif trop court : refusé côté serveur", async () => {
      await ecarterDepuisConsole(form({ id: "r1", motif: "non" }));
      expect(h.reject).not.toHaveBeenCalled();
      expect(message().ok).toBe(false);
    });
  });

  describe("demanderModifsDepuisConsole", () => {
    it("rôle lecture : refusé", async () => {
      h.role = "reader";
      await demanderModifsDepuisConsole(form({ id: "r1", consigne: "x".repeat(20) }));
      expect(h.edits).not.toHaveBeenCalled();
      expect(message().message).toBe(MESSAGE_ROLE_LECTURE);
    });
    it.each(["", "court", "x".repeat(5001)])("consigne hors limites (%#) : refusée", async (c) => {
      await demanderModifsDepuisConsole(form({ id: "r1", consigne: c }));
      expect(h.edits).not.toHaveBeenCalled();
      expect(message().ok).toBe(false);
    });
    it("succès : consigne rognée transmise, compteurs rafraîchis", async () => {
      h.edits.mockResolvedValue({ ok: true });
      await demanderModifsDepuisConsole(form({ id: "r1", consigne: "  Raccourcir l'intro svp  " }));
      expect(h.edits).toHaveBeenCalledWith("r1", "Raccourcir l'intro svp");
      expect(h.rafraichir).toHaveBeenCalledTimes(1);
      expect(message()).toEqual({ ok: true, message: SUCCES_DEMANDE_ENVOYEE });
    });
    it("refus de l'action : message rendu tel quel", async () => {
      h.edits.mockResolvedValue({ ok: false, message: "Budget atteint." });
      await demanderModifsDepuisConsole(form({ id: "r1", consigne: "x".repeat(20) }));
      expect(message()).toEqual({ ok: false, message: "Budget atteint." });
    });
    it("exception : message propre, pas de crash", async () => {
      h.edits.mockRejectedValue(new Error("boom interne"));
      await expect(
        demanderModifsDepuisConsole(form({ id: "r1", consigne: "x".repeat(20) })),
      ).resolves.toBeUndefined();
      expect(message().ok).toBe(false);
      expect(message().message).not.toContain("boom");
    });
  });
});

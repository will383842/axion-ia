// RELECTURE-407 (2, 4, 5) : la vraie action de dépôt, garde et stockage simulés.
import { beforeEach, describe, expect, it, vi } from "vitest";

const garde = vi.fn();
const deposer = vi.fn();
vi.mock("../_auth", () => ({ requireAdminWriteRateLimited: (a: string) => garde(a) }));
vi.mock("@/server/seo-pilotage/ecran/lecture-manuelle-stockage", async (orig) => ({
  ...(await orig<object>()),
  deposerFiche: (...a: unknown[]) => deposer(...a),
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT ${u}`);
  },
}));

import { deposerLectureMensuelleSeo } from "../pilotage-lecture-mensuelle";

const formulaire = (): FormData => {
  const f = new FormData();
  f.set("lueLe", "2026-12-01");
  f.set("copilot_0", "réponse tapée");
  return f;
};

describe("deposerLectureMensuelleSeo", () => {
  beforeEach(() => {
    garde.mockReset().mockResolvedValue({ userId: "u" });
    deposer.mockReset();
  });

  it("fiche refusée : motif, erreurs, saisie rendue et essai compté", async () => {
    deposer.mockResolvedValue({ ok: false, erreurs: ["Ligne « Sécurité » : note obligatoire."] });
    const un = await deposerLectureMensuelleSeo(null, formulaire());
    expect(un).toEqual({
      essai: 1,
      refus: "lecture_refusee",
      erreurs: ["Ligne « Sécurité » : note obligatoire."],
      saisie: { lueLe: "2026-12-01", copilot_0: "réponse tapée" },
    });
    expect((await deposerLectureMensuelleSeo(un, formulaire())).essai).toBe(2);
  });

  it("stockage qui lève : « indisponible », saisie rendue", async () => {
    deposer.mockRejectedValue(new Error("redis"));
    const r = await deposerLectureMensuelleSeo(null, formulaire());
    expect(r.refus).toBe("lecture_indisponible");
    expect(r.saisie.copilot_0).toBe("réponse tapée");
  });

  it.each([
    ["unauthorized", "session_expiree"],
    ["rate_limited:seo-lecture-mensuelle:61/60", "trop_d_envois"],
  ])("la garde lève %s : saisie rendue, rien n'est écrit", async (erreur, refus) => {
    garde.mockRejectedValue(new Error(erreur));
    const r = await deposerLectureMensuelleSeo(null, formulaire());
    expect(r.refus).toBe(refus);
    expect(r.saisie.copilot_0).toBe("réponse tapée");
    expect(deposer).not.toHaveBeenCalled();
  });

  it("toute autre levée de la garde (droit refusé) remonte, rien n'est écrit", async () => {
    garde.mockRejectedValue(new Error("forbidden"));
    await expect(deposerLectureMensuelleSeo(null, formulaire())).rejects.toThrow("forbidden");
    expect(deposer).not.toHaveBeenCalled();
  });
});

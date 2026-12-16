// @vitest-environment node
// Recette de la PR 3825, D2 : un refus du formulaire de suivi recharge la page avec son code ; D1 : SIRET seul.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  redirect: vi.fn((u: string) => {
    throw new Error(`REDIRECT:${u}`);
  }),
  geste: vi.fn(),
  siret: vi.fn(),
  cookieSet: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: (u: string) => h.redirect(u) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: h.cookieSet }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.1" }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: (v: string) => `h:${v}` }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => ({ id: "a1", restreint: false, statut: "signe" }),
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: () => "signe" }));
vi.mock("@/features/apporteurs-reseau/suivi-demande-page", () => ({
  LIBELLE_REFUS_SUIVI: {
    rappel_manquant: "Indiquez la date à laquelle vous rappellerez l'entreprise.",
    siret_invalide: "Numéro SIRET invalide",
    siret_manquant: "Indiquez le SIRET de l'entreprise : 14 chiffres.",
    indisponible: "Cette action n'est pas disponible. Réessayez plus tard.",
  },
  suiviAllume: async () => true,
  enregistrerGeste: (...a: unknown[]) => h.geste(...a),
  enregistrerSiretSeul: (...a: unknown[]) => h.siret(...a),
}));

import { formulaireSuivi, noterSuiviAction } from "../actions-suivi";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DEM = "11111111-1111-4111-8111-111111111111";
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ id: ID, jeton: "jt", demandeId: DEM, ...o })) f.set(k, v);
  return f;
};

beforeEach(() => vi.clearAllMocks());

describe("D2 : refus du formulaire de suivi", () => {
  it("« Je rappellerai » sans date : la page recharge avec le code et la demande", async () => {
    h.geste.mockResolvedValue({ ok: false, motif: "rappel_manquant" });
    await expect(formulaireSuivi(fd({ geste: "prevu" }))).rejects.toThrow(
      `REDIRECT:/apporteur/dossier/${ID}/jt/demandes?suivi=rappel_manquant&d=${DEM}`,
    );
  });
  it("succès : aucune redirection", async () => {
    h.geste.mockResolvedValue({ ok: true, affectation: "gardee" });
    await formulaireSuivi(fd({ geste: "joint" }));
    expect(h.redirect).not.toHaveBeenCalled();
  });
  it("le résultat porte le message ET le code", async () => {
    h.geste.mockResolvedValue({ ok: false, motif: "rappel_manquant" });
    const r = await noterSuiviAction(fd({ geste: "prevu" }));
    expect(r).toMatchObject({ ok: false, motif: "rappel_manquant" });
  });
});

describe("D1 : SIRET seul", () => {
  it("aiguille vers enregistrerSiretSeul, jamais vers un geste", async () => {
    h.siret.mockResolvedValue({ ok: true, affectation: "provisoire" });
    await formulaireSuivi(fd({ siretSeul: "1", siret: "73282932000074" }));
    expect(h.siret).toHaveBeenCalledWith(
      expect.objectContaining({ demandeId: DEM, apporteurId: "a1", siret: "73282932000074" }),
    );
    expect(h.geste).not.toHaveBeenCalled();
  });
  it("SIRET invalide : refus rendu par rechargement", async () => {
    h.siret.mockResolvedValue({ ok: false, motif: "siret_invalide" });
    await expect(formulaireSuivi(fd({ siretSeul: "1", siret: "12" }))).rejects.toThrow(
      "suivi=siret_invalide",
    );
  });
});

describe("relecture de la PR 3825, parcours 4 et 5", () => {
  it("parcours 4 : un refus neutre (panne, lien expiré) n'est plus un rechargement muet", async () => {
    h.geste.mockRejectedValue(new Error("panne"));
    await expect(formulaireSuivi(fd({ geste: "joint" }))).rejects.toThrow(
      `REDIRECT:/apporteur/dossier/${ID}/jt/demandes?suivi=indisponible&d=${DEM}`,
    );
  });

  it("parcours 5 : la note, le geste et le choix sont rendus par un cookie court, sous le seul chemin de la rubrique", async () => {
    h.geste.mockResolvedValue({ ok: false, motif: "rappel_manquant" });
    const note = "Rappeler après le salon,\r\nvoir avec la gérante";
    await expect(
      formulaireSuivi(fd({ geste: "prevu", choix: "a_rappeler", note })),
    ).rejects.toThrow("suivi=rappel_manquant");
    expect(h.cookieSet).toHaveBeenCalledTimes(1);
    const [nom, valeur, options] = h.cookieSet.mock.calls[0]!;
    expect(nom).toBe("axion_suivi_saisie");
    expect(JSON.parse(valeur)).toEqual({ d: DEM, g: "prevu", c: "a_rappeler", n: note });
    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      maxAge: 120,
      path: `/apporteur/dossier/${ID}/jt/demandes`,
    });
  });

  it("succès : aucun cookie", async () => {
    h.geste.mockResolvedValue({ ok: true, affectation: "gardee" });
    await formulaireSuivi(fd({ geste: "joint", note: "ok" }));
    expect(h.cookieSet).not.toHaveBeenCalled();
  });
});

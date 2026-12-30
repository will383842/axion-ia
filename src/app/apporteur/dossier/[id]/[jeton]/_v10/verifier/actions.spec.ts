/** Accès, plafonds et réponse de « Vérifier une entreprise ». Données inventées. */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as unknown,
  allowed: true,
  panne: false,
  parEntreprise: true,
  calcul: vi.fn(async (..._a: unknown[]) => "disponible"),
  debit: vi.fn(),
  refus: null as string | null,
  duree: vi.fn(),
  cookie: vi.fn(),
  ecrire: vi.fn(async (..._a: unknown[]) => undefined),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: h.cookie }) }));
vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
  redirect: (url: string) => {
    throw new Error(`> ${url}`);
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => h.dossier,
}));
vi.mock("@/features/apporteurs-reseau/emprunt/garde-acte", () => ({
  refusActeEnEmprunt: async () => h.refus,
}));
vi.mock("@/features/apporteurs-reseau/signature", () => ({ etatDeLaPage: (s: string) => s }));
vi.mock("@/features/apporteurs-reseau/verifier-disponibilite", () => ({
  DUREE_REPONSE_MS: 1234,
  aDureeFixe: (ms: number, f: () => unknown) => {
    h.duree(ms);
    return f();
  },
  verifierDisponibilite: h.calcul,
}));
vi.mock("@/features/apporteurs-reseau/verifications-enregistrees", () => ({
  enregistrerVerification: h.ecrire,
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async (...a: unknown[]) => {
    h.debit(...a);
    const entreprise = String(a[0]).split(":").length === 3;
    return { allowed: entreprise ? h.parEntreprise : h.allowed, panne: h.panne };
  },
}));

import { verifierEntrepriseAction } from "./actions";

const SIRET = "12345678200010";
const lancer = (siret = SIRET) => {
  const fd = new FormData();
  fd.set("id", "d1");
  fd.set("jeton", "jj");
  fd.set("siret", siret);
  return verifierEntrepriseAction(fd);
};
const vers = (r: string) =>
  `> /apporteur/dossier/d1/jj/entreprises?verification=${r}#verifier-reponse`;

beforeEach(() => {
  h.dossier = { id: "d1", statut: "signe", restreint: false };
  h.allowed = true;
  h.panne = false;
  h.parEntreprise = true;
  h.refus = null;
  h.calcul.mockClear();
  h.debit.mockClear();
  h.duree.mockClear();
  h.cookie.mockClear();
  h.ecrire.mockReset().mockResolvedValue(undefined);
  vi.stubEnv("APPORTEUR_VERIFIER_ENABLED", "true");
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("verifierEntrepriseAction", () => {
  it("interrupteur éteint, espace éteint, lien faux ou mode restreint : 404, aucun calcul", async () => {
    vi.stubEnv("APPORTEUR_VERIFIER_ENABLED", "");
    await expect(lancer()).rejects.toThrow("404");
    vi.stubEnv("APPORTEUR_VERIFIER_ENABLED", "true");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    await expect(lancer()).rejects.toThrow("404");
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    for (const d of [
      null,
      { id: "d1", statut: "signe", restreint: true },
      { id: "d1", statut: "resilie", restreint: false },
    ]) {
      h.dossier = d;
      await expect(lancer()).rejects.toThrow("404");
    }
    expect(h.calcul).not.toHaveBeenCalled();
  });

  it("réponse dans l'adresse sans le SIRET ; plafond par apporteur, fermé sur panne", async () => {
    await expect(lancer()).rejects.toThrow(vers("disponible"));
    expect(h.debit).toHaveBeenCalledWith("apporteur-verifier:d1", {
      limit: 15,
      windowSec: 86_400,
      surPanne: "refuser",
    });
  });

  it("plafond atteint : message neutre, aucun calcul", async () => {
    h.allowed = false;
    await expect(lancer()).rejects.toThrow(vers("plafond"));
    h.panne = true;
    await expect(lancer()).rejects.toThrow(vers("indisponible"));
    expect(h.calcul).not.toHaveBeenCalled();
  });

  it("second plafond : par entreprise et par jour, sans le numéro dans la clé", async () => {
    await expect(lancer()).rejects.toThrow(vers("disponible"));
    await expect(lancer("12345678200028")).rejects.toThrow(vers("disponible"));
    const cles = h.debit.mock.calls
      .map((c) => String(c[0]))
      .filter((c) => c.split(":").length === 3);
    expect(cles[0]).toMatch(/^apporteur-verifier:d1:[0-9a-f]{64}$/);
    // Deux établissements d'une même entreprise : le même compteur.
    expect(cles[1]).toBe(cles[0]);
    expect(cles[0]).not.toContain("123456782");
    expect(h.debit.mock.calls[1]![1]).toEqual({
      limit: 3,
      windowSec: 86_400,
      surPanne: "refuser",
    });
  });

  it("plafond par entreprise atteint : même message, aucun calcul", async () => {
    h.parEntreprise = false;
    await expect(lancer()).rejects.toThrow(vers("plafond"));
    expect(h.calcul).not.toHaveBeenCalled();
  });

  it("SIRET invalide : rien n'est compté ; emprunt d'un apporteur réel : refusé", async () => {
    await expect(lancer("123")).rejects.toThrow(vers("siret"));
    h.refus = "non";
    await expect(lancer()).rejects.toThrow(vers("emprunt"));
    expect(h.debit).not.toHaveBeenCalled();
    expect(h.calcul).not.toHaveBeenCalled();
  });

  it("durée fixe demandée pour toute réponse ; rappel du numéro hors de l'adresse", async () => {
    await expect(lancer()).rejects.toThrow(vers("disponible"));
    await expect(lancer("123")).rejects.toThrow(vers("siret"));
    expect(h.duree.mock.calls).toEqual([[1234], [1234]]);
    const options = {
      httpOnly: true,
      sameSite: "strict",
      secure: false,
      path: "/apporteur/dossier/d1/jj/entreprises",
      maxAge: 60,
    };
    expect(h.cookie.mock.calls).toEqual([
      ["verification_entreprise", `disponible:${SIRET}`, options],
      ["verification_entreprise", "siret", options],
    ]);
  });

  it.each(["disponible", "non_disponible", "deja_a_vous"])(
    "article 3.5 : la réponse « %s » est enregistrée une fois",
    async (r) => {
      h.calcul.mockResolvedValueOnce(r);
      await expect(lancer()).rejects.toThrow(vers(r));
      expect(h.ecrire.mock.calls).toEqual([["d1", SIRET, r]]);
    },
  );

  it("écriture en échec : la réponse n'est donnée ni dans l'adresse ni dans le cookie", async () => {
    h.ecrire.mockRejectedValueOnce(new Error("base"));
    await expect(lancer()).rejects.toThrow(vers("indisponible"));
    expect(h.cookie.mock.calls[0]![1]).toBe("indisponible");
  });

  it("sans réponse sur l'entreprise, ou éteint : rien n'est enregistré", async () => {
    await expect(lancer("123")).rejects.toThrow(vers("siret"));
    h.allowed = false;
    await expect(lancer()).rejects.toThrow(vers("plafond"));
    vi.stubEnv("APPORTEUR_VERIFIER_ENABLED", "");
    await expect(lancer()).rejects.toThrow("404");
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("panne du calcul : jamais « disponible »", async () => {
    h.calcul.mockRejectedValueOnce(new Error("base"));
    await expect(lancer()).rejects.toThrow(vers("indisponible"));
  });
});

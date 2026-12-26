// La page du budget : éteinte = introuvable ; lecture par les administrateurs ; écriture par le
// super administrateur ; aucun nom. Montants inventés.
import { renderToStaticMarkup } from "react-dom/server";
import { isValidElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin",
  ecrire: vi.fn(async () => ({ change: true })),
  lire: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`REDIRECT ${u}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role, peutEcrire: true }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/challenge-budget", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/challenge-budget")>()),
  ecrireEnveloppe: h.ecrire,
  lireBudgetChallenges: h.lire,
}));

import Page from "../page";

const rendre = () =>
  Page({
    params: Promise.resolve({ adminPrefix: "x" }),
    searchParams: Promise.resolve({ annee: "2027" }),
  });

const budget = {
  annee: 2027,
  chiffres: {
    encaisseHtCents: 100_000,
    primesCents: 5_000,
    apporteursCents: 30_000,
    complementairesHtCents: 20_000,
    nbJournees: 3,
    margeParJourneeCents: 1_200,
    nbAQualifier: 0,
  },
  primesSurEncaissePct: 5,
  verseSurEncaissePct: 30,
  complementairesSurEncaissePct: 20,
  seuilPrimesPct: 4,
  seuilVersePct: null,
  coutJourneeCents: 7_000,
  enveloppes: [
    "mensuel",
    "temps_fort",
    "demarrage",
    "annuel",
    "cooptation",
    "entrants_decembre",
    "nature",
    "reserve",
  ].map((bloc) => ({ bloc, montantCents: 10_000, consommeCents: 100, palier: null })),
};

function actionDe(n: ReactNode): ((fd: FormData) => Promise<void>) | null {
  if (Array.isArray(n)) {
    for (const e of n) {
      const a = actionDe(e);
      if (a) return a;
    }
    return null;
  }
  if (!isValidElement<{ action?: unknown; children?: ReactNode }>(n)) return null;
  if (n.type === "form") return n.props.action as (fd: FormData) => Promise<void>;
  return actionDe(n.props.children);
}

const saisie = (motif = "essai") => {
  const fd = new FormData();
  fd.set("annee", "2027");
  fd.set("bloc", "mensuel");
  fd.set("montant", "250");
  fd.set("motif", motif);
  return fd;
};

beforeEach(() => {
  h.role = "super_admin";
  h.ecrire.mockClear();
  h.lire.mockClear().mockResolvedValue(budget);
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("page du budget des primes", () => {
  it("réglage neuf éteint, anciens allumés : introuvable, rien n'est lu", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("chiffres, alerte sans blocage, consigne « aucun nom »", async () => {
    const html = renderToStaticMarkup(await rendre());
    expect(html).toContain("Au-dessus du seuil réglé");
    expect(html).toContain("Aucun seuil réglé");
    expect(html).toContain("n&#x27;écrivez aucun nom");
  });

  it("un autre rôle qu'administrateur ne lit rien", async () => {
    for (const role of ["secretaire", "responsable_qualite", "editor", "reader"]) {
      h.role = role;
      expect(renderToStaticMarkup(await rendre())).toContain("réservé aux administrateurs");
    }
    expect(h.lire).not.toHaveBeenCalled();
  });

  it("administrateur : lit, sans formulaire, et l'action le refuse", async () => {
    h.role = "admin";
    expect(renderToStaticMarkup(await rendre())).not.toContain("<form");
    h.role = "super_admin";
    const action = actionDe(await rendre())!;
    h.role = "admin";
    await expect(action(saisie())).rejects.toThrow("erreur=role");
    expect(h.ecrire).not.toHaveBeenCalled();
  });

  it("super administrateur : écrit ; sans motif, refus", async () => {
    const action = actionDe(await rendre())!;
    await expect(action(saisie(" "))).rejects.toThrow("erreur=motif");
    expect(h.ecrire).not.toHaveBeenCalled();
    await expect(action(saisie())).rejects.toThrow("retour=enregistre");
    expect(h.ecrire).toHaveBeenCalledWith(
      expect.objectContaining({ bloc: "mensuel", annee: 2027, montantHtCents: 25_000 }),
    );
  });

  it("« 0 » remet une enveloppe à zéro ; un texte illisible ou au-delà du plafond est refusé", async () => {
    const action = actionDe(await rendre())!;
    const avec = (montant: string) => {
      const fd = saisie();
      fd.set("montant", montant);
      return fd;
    };
    await expect(action(avec("0"))).rejects.toThrow("retour=enregistre");
    expect(h.ecrire).toHaveBeenCalledWith(expect.objectContaining({ montantHtCents: 0 }));
    h.ecrire.mockClear();
    for (const brut of ["-1", "abc", "", "10000000,01"])
      await expect(action(avec(brut))).rejects.toThrow("erreur=valeur");
    expect(h.ecrire).not.toHaveBeenCalled();
    await expect(action(avec("2 000 000 €"))).rejects.toThrow("retour=enregistre");
  });

  it("en janvier, une prime validée sans vente encaissée : jamais « aucune prime »", async () => {
    const zero = { encaisseHtCents: 0, apporteursCents: 5_000, complementairesHtCents: 0 };
    const enveloppes = budget.enveloppes.map((e) => ({ ...e, consommeCents: 0 }));
    h.lire.mockResolvedValue({
      ...budget,
      enveloppes,
      chiffres: { ...budget.chiffres, ...zero, primesCents: 5_000 },
    });
    expect(renderToStaticMarkup(await rendre())).not.toContain("Aucune vente encaissée ni prime");
    h.lire.mockResolvedValue({
      ...budget,
      enveloppes,
      chiffres: { ...budget.chiffres, ...zero, primesCents: 0, apporteursCents: 0 },
    });
    expect(renderToStaticMarkup(await rendre())).toContain("Aucune vente encaissée ni prime");
  });

  it("pas de lien vers une année antérieure à la première", async () => {
    const lire = async (annee: string) =>
      renderToStaticMarkup(
        await Page({
          params: Promise.resolve({ adminPrefix: "x" }),
          searchParams: Promise.resolve({ annee }),
        }),
      );
    expect(await lire("2026")).not.toContain("Année 2025");
    expect(await lire("2027")).toContain("Année 2026");
  });

  it("chaque formulaire d'enveloppe porte le nom de son bloc ; la règle d'année est écrite", async () => {
    const html = renderToStaticMarkup(await rendre());
    const noms = [...html.matchAll(/<form[^>]*aria-label="([^"]+)"/g)].map((m) => m[1]);
    expect(noms).toHaveLength(8);
    expect(new Set(noms).size).toBe(8);
    expect(html).toContain("l&#x27;année où le seuil a été atteint");
  });
});

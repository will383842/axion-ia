// L'état du programme : éteint = introuvable ; refusé sans droit ; aucun bouton n'écrit.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  autorise: true,
  ecritures: [] as string[],
  alertes: [] as { jobId: string }[],
  paliers: [] as object[],
  baseEnPanne: false,
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () =>
    h.autorise ? { autorise: true, role: "admin" } : { autorise: false, motif: "role" },
}));
vi.mock("@/components/admin/ui/AccesRefuse", () => ({ AccesRefuse: () => <p>refus</p> }));
vi.mock("@/lib/prisma", () => {
  const modele = (lire: () => unknown) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => async () => {
          if (/^(create|update|upsert|delete)/.test(methode)) h.ecritures.push(methode);
          if (h.baseEnPanne) throw new Error("base");
          return methode === "count" ? 0 : lire();
        },
      },
    );
  return {
    prisma: {
      emailLog: modele(() => h.alertes),
      challengeApporteur: modele(() => [{ id: "c1", titre: "Essai", version: null }]),
      challengePalier: modele(() => h.paliers),
      challengePrimeVersement: modele(() => []),
      challengeReglage: modele(() => []),
    },
  };
});
vi.mock("@/features/apporteurs-reseau/surveillance-passages", () => ({
  lireDernierPassage: async () => new Date("2026-12-26T05:00:00Z"),
}));
vi.mock("@/server/seo-pilotage/interrupteurs/releve", () => ({
  chargerInterrupteurs: async () => ({ worker: { connu: false, raison: "absent" }, lignes: [] }),
}));

import EtatChallengesPage from "../page";

const rendre = async () =>
  renderToStaticMarkup(await EtatChallengesPage({ params: Promise.resolve({ adminPrefix: "x" }) }));

beforeEach(() => {
  h.autorise = true;
  h.ecritures = [];
  h.alertes = [];
  h.paliers = [];
  h.baseEnPanne = false;
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("état du programme", () => {
  it("les anciens réglages allumés, le neuf éteint : introuvable", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
  });

  it("sans le droit : refus, rien d'autre", async () => {
    h.autorise = false;
    expect(await rendre()).toBe("<p>refus</p>");
  });

  it("dit ce qui manque en mots simples, sans formulaire ni bouton, sans rien écrire", async () => {
    const html = await rendre();
    expect(html).toContain("Manque : Avenant qui prévoit les primes");
    expect(html).toContain("Manque : Prix minimum");
    expect(html).toContain("Prêt : Base de données à jour");
    expect(html).toContain("Non vérifié : Worker");
    expect(html).toContain("26/12/2026 à 06:00");
    expect(html).not.toMatch(/<form|<button|<input/);
    expect(h.ecritures).toEqual([]);
  });

  it("étapes en erreur lues des alertes ; niveaux illisibles nommés par le titre", async () => {
    h.alertes = [{ jobId: "apporteur-surveillance-etape-constat-primes-2026-12-25" }];
    h.paliers = [
      { challengeId: "c1", versionReglement: 1, rang: 1, seuilJournees: 0, montantHtCents: 100 },
    ];
    const html = await rendre();
    expect(html).toContain("Étape « constat-primes » en erreur : 25/12/2026");
    expect(html).toContain("Niveaux illisibles (aucune prime créée) : Essai.");
  });

  it("base en panne : rien n'est annoncé prêt à sa place", async () => {
    h.baseEnPanne = true;
    const html = await rendre();
    expect(html).toContain("Manque : Base de données à jour");
    expect(html).toContain("Non vérifié : Niveaux");
    expect(html).toContain("Les étapes en erreur ne se lisent pas.");
  });
});

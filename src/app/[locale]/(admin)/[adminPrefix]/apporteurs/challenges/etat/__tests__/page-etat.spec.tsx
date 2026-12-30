// L'état du programme : éteint = introuvable ; refusé sans droit ; aucun bouton n'écrit.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  autorise: true,
  ecritures: [] as string[],
  alertes: [] as { jobId: string; createdAt: Date }[],
  challenges: [] as object[],
  reglages: [] as object[],
  niveauDemande: "",
  paliers: [] as object[],
  baseEnPanne: false,
  erreurBase: null as string | null,
  dernierPassage: null as Date | null,
}));

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async (niveau: string) => (
    (h.niveauDemande = niveau),
    h.autorise ? { autorise: true, role: "admin" } : { autorise: false, motif: "role" }
  ),
}));
vi.mock("@/components/admin/ui/AccesRefuse", () => ({ AccesRefuse: () => <p>refus</p> }));
vi.mock("@/lib/prisma", () => {
  const modele = (lire: () => unknown) =>
    new Proxy(
      {},
      {
        get: (_c, methode: string) => async () => {
          if (/^(create|update|upsert|delete)/.test(methode)) h.ecritures.push(methode);
          if (h.baseEnPanne) throw Object.assign(new Error("base"), { code: h.erreurBase });
          return methode === "count" ? 0 : lire();
        },
      },
    );
  return {
    prisma: {
      emailLog: modele(() => h.alertes),
      challengeApporteur: modele(() => h.challenges),
      challengePrime: modele(() => null),
      challengeHistorique: modele(() => null),
      challengePalier: modele(() => h.paliers),
      challengePrimeVersement: modele(() => []),
      challengeReglage: modele(() => h.reglages),
    },
  };
});
vi.mock("@/features/apporteurs-reseau/surveillance-passages", async (original) => ({
  ...(await original<object>()),
  lireDernierPassage: async () => h.dernierPassage,
}));
vi.mock("@/server/seo-pilotage/interrupteurs/releve", () => ({
  chargerInterrupteurs: async () => ({ worker: { connu: false, raison: "absent" }, lignes: [] }),
}));

import { empreinteChallenge } from "@/features/apporteurs-reseau/challenge-regles";

import EtatChallengesPage from "../page";

const rendre = async () =>
  renderToStaticMarkup(await EtatChallengesPage({ params: Promise.resolve({ adminPrefix: "x" }) }));

beforeEach(() => {
  h.autorise = true;
  h.ecritures = [];
  h.alertes = [];
  h.paliers = [];
  h.baseEnPanne = false;
  h.erreurBase = null;
  h.reglages = [];
  h.challenges = [
    { id: "c1", titre: "Essai", version: null, niveau: null, seuil: 1, primeHtCents: 100 },
  ];
  h.dernierPassage = new Date("2026-12-26T05:00:00Z");
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("état du programme", () => {
  it("niveaux et primes éteints : introuvable", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    await expect(rendre()).rejects.toThrow("NOT_FOUND");
  });

  it("primes allumées sans les niveaux : ouverte, la panne du constat reste visible (F-M1)", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIMES_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "");
    expect(await rendre()).toContain("Conditions d’allumage");
  });

  it("sans le droit : refus, rien d'autre", async () => {
    h.autorise = false;
    expect(await rendre()).toBe("<p>refus</p>");
    expect(h.niveauDemande).toBe("apporteurs_consultation");
  });

  it("dit ce qui manque en mots simples, sans formulaire ni bouton, sans rien écrire", async () => {
    const html = await rendre();
    expect(html).toContain("Manque : Avenant qui prévoit les primes");
    expect(html).toContain("Manque : Prix minimum");
    expect(html).toContain("Prêt : Tables des challenges en place");
    expect(html).toContain("Non vérifié : Worker");
    expect(html).toContain("26/12/2026 à 06:00");
    expect(html).toContain(
      "Aucune alerte d’arrêt du passage ou du constat des primes depuis 7 jours.",
    );
    expect(html).not.toMatch(/<form|<button|<input/);
    expect(h.ecritures).toEqual([]);
  });

  it("étapes en erreur lues des alertes ; niveaux illisibles nommés par le titre", async () => {
    h.alertes = [
      { jobId: "apporteur-surveillance-etape-constat-primes-2026-12-25", createdAt: new Date() },
      {
        jobId: "challenge-constat-interrompu-2026-12-24",
        createdAt: new Date("2026-12-24T05:00:00Z"),
      },
    ];
    h.paliers = [
      { challengeId: "c1", versionReglement: 1, rang: 1, seuilJournees: 0, montantHtCents: 100 },
    ];
    const html = await rendre();
    expect(html).toContain("Alerte « constat-primes » : 25/12/2026");
    // Le constat s'arrête sans mettre l'étape en erreur : son alerte est lue aussi.
    expect(html).toContain("Alerte « constat des primes interrompu » : 24/12/2026");
    expect(html).toContain(
      "Niveaux illisibles ou changés depuis la publication (aucune prime créée) : Essai.",
    );
  });

  it("base en panne : rien n'est annoncé prêt à sa place", async () => {
    h.baseEnPanne = true;
    const html = await rendre();
    expect(html).toContain("Non vérifié : Tables des challenges en place");
    expect(html).toContain("Non vérifié : Niveaux");
    expect(html).toContain("Les étapes en erreur ne se lisent pas.");
  });

  it("prix minimum : celui de la console ne suffit pas, le calcul lit le serveur", async () => {
    h.reglages = [{ cle: "prix_net_minimum_cents", valeur: 12300, modifieLe: new Date() }];
    expect(await rendre()).toContain("Manque : Prix minimum");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "45600");
    expect(await rendre()).toContain("Manque : Prix minimum");
    vi.stubEnv("APPORTEUR_CHALLENGES_PRIX_MINIMUM_CENTS", "12300");
    expect(await rendre()).toContain("Prêt : Prix minimum");
  });

  it("colonne absente : manque, et non une panne", async () => {
    h.baseEnPanne = true;
    h.erreurBase = "P2022";
    expect(await rendre()).toContain("Manque : Tables des challenges en place");
  });

  it("challenge à niveaux dont toutes les lignes manquent : illisible", async () => {
    h.challenges = [
      { id: "c2", titre: "Sans ligne", version: 1, niveau: "annuel", seuil: 1, primeHtCents: 100 },
    ];
    expect(await rendre()).toContain(
      "Niveaux illisibles ou changés depuis la publication (aucune prime créée) : Sans ligne.",
    );
  });

  it("niveau changé depuis la publication : le constat n'en crée rien, la page le dit", async () => {
    const regle = {
      titre: "Publié",
      debutLe: "2031-01-01",
      finLe: "2031-01-31",
      paiementJusquAu: null,
      produit: "journee-ia" as const,
      critere: "facturees_dans_la_periode" as const,
      seuil: 1,
      primeHtCents: 100,
      reglement: "Texte",
      affiche: null,
    };
    const marches = [
      { marche: 1, seuil: 1, montantHtCents: 100 },
      { marche: 2, seuil: 3, montantHtCents: 300 },
    ];
    h.challenges = [
      {
        ...regle,
        id: "c3",
        version: 1,
        niveau: "mensuel",
        debutLe: new Date(regle.debutLe),
        finLe: new Date(regle.finLe),
        publieAt: new Date("2030-12-01"),
        reglementSha256: empreinteChallenge(regle, marches),
      },
    ];
    const lignes = (montant2: number) =>
      marches.map((m) => ({
        challengeId: "c3",
        versionReglement: 1,
        rang: m.marche,
        seuilJournees: m.seuil,
        montantHtCents: m.marche === 2 ? montant2 : m.montantHtCents,
      }));
    h.paliers = lignes(300);
    expect(await rendre()).toContain("Prêt : Niveaux");
    h.paliers = lignes(400);
    const html = await rendre();
    expect(html).toContain("Manque : Niveaux");
    expect(html).toContain("(aucune prime créée) : Publié.");
    // Il ne reste que le premier niveau : le constat refuse aussi, la page ne rassure pas.
    h.paliers = lignes(300).slice(0, 1);
    expect(await rendre()).toContain("(aucune prime créée) : Publié.");
  });

  it("passage trop ancien ou inconnu : en retard", async () => {
    h.dernierPassage = new Date(Date.now() - 3_600_000);
    expect(await rendre()).not.toContain("En retard");
    h.dernierPassage = new Date(Date.now() - 27 * 3_600_000);
    expect(await rendre()).toContain("En retard");
    h.dernierPassage = null;
    expect(await rendre()).toContain("En retard");
  });

  it("annonce : la suite au passage suivant n'est pas une erreur ; une annonce expirée, si", async () => {
    h.alertes = [{ jobId: "challenge-annonce-plafond-c1-2026-12-24", createdAt: new Date() }];
    expect(await rendre()).not.toContain("annonce par e-mail");
    h.alertes = [{ jobId: "challenge-annonce-expiree-c1", createdAt: new Date() }];
    expect(await rendre()).toContain("annonce par e-mail");
  });
});

// Lot 5-D12 : ce que la page des primes propose avant le versement. Données INVENTÉES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-console", () => ({
  creerPrimeManuelleAction: vi.fn(),
  validerPrimeAction: vi.fn(),
  // Lecture du niveau vérifiable faite par la page : sans réponse ici.
  validerPrime: async () => ({ ok: false }),
  refuserPrimeAction: vi.fn(),
  confirmerReprisePrimeAction: vi.fn(),
  garderPrimeAction: vi.fn(),
  relancerConstatAction: vi.fn(),
  reprendrePrimePourFraudeAction: vi.fn(),
  corrigerMontantPrimeAction: vi.fn(),
  deciderJourneeAction: vi.fn(),
  ramenerAuNiveauAction: vi.fn(),
  retablirPrimeAction: vi.fn(),
  retirerCorrectionAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/actions-primes-lot", () => ({
  validerPrimesEnLotAction: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireChallenge: async () => ({
    id: CH,
    titre: "Challenge d'essai",
    reglement: "",
    finLe: "2020-01-31",
    primeHtCents: 11_100,
  }),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-console", () => ({
  challengesConsoleActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-primes", () => ({
  challengesPrimesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  voiesDesPrimes: async (a: Array<{ id: string }>) => new Map(a.map((x) => [x.id, "autofacture"])),
}));
vi.mock("@/features/apporteurs-reseau/prime-challenge", () => ({
  STATUTS_COMMISSION_ETEINTE: ["annulee", "reprise"],
  commissionsDeLaPrime: async () => [
    {
      commission: {
        statut: "due",
        litigeDepuis: new Date(),
        litigeMotif: "[niveau à vérifier] essai",
      },
    },
  ],
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: unknown) => v }));

const prime = (id: string, statut: string, o: Record<string, unknown> = {}) => ({
  id,
  apporteurId: `A-${id}`,
  statut,
  nbJournees: 6,
  atteintLe: new Date("2020-01-15T00:00:00Z"),
  palierRang: 2,
  montantHtCents: 33_300,
  montantCorrigeHtCents: null,
  preuves: [{ numero: `F-${id}`, journees: 6 }],
  ...o,
});

/** Niveau du challenge, personnes lues et prime de présentation : variés par les essais. */
const h = vi.hoisted(() => ({
  niveau: null as string | null,
  presente: null as string | null,
  noms: [] as Array<{ id: string; prenom: string; nom: string }>,
}));

/** Compléments refusés par une personne. */
const refuses = vi.hoisted(() => [] as Array<{ id: string; primeId: string }>);

vi.mock("@/lib/prisma", () => ({
  prisma: {
    // Aucun accord demandé par le règlement d'essai.
    challengeApporteur: {
      findUnique: async () => ({
        id: CH,
        acceptationRequise: false,
        version: null,
        reglement: "",
        niveau: h.niveau,
      }),
    },
    challengeMandatFacture: { findMany: async () => [] },
    challengePrime: {
      findMany: async () => [
        prime("p1", "a_valider", { montantCorrigeHtCents: 15_000, presenteId: h.presente }),
        prime("p2", "validee"),
        prime("p3", "refusee"),
        ...(refuses.length ? [prime("p4", "validee", { montantCorrigeHtCents: 20_000 })] : []),
      ],
    },
    challengePrimeVersement: {
      findMany: async (a: { where: { statut: unknown } }) =>
        a.where.statut === "a_valider"
          ? [{ id: "v9", primeId: "p2", montantHtCents: 44_400 }]
          : refuses,
    },
    apporteurReseau: { findMany: async () => h.noms },
    commissionApporteur: { findMany: async () => [] },
  },
}));

import { MESSAGE_REGISTRE_PRIME } from "@/features/apporteurs-reseau/message-registre-prime";

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page";

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "x", id: CH }),
      searchParams: Promise.resolve(sp),
    }),
  ).replace(/&#x27;/g, "'");

describe("primes de la console : avant le versement", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("paliers allumés : correction, décision sur une Journée, complément et ramener", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    const html = await rendre();
    expect(html).toContain("corrigé à la main");
    expect(html.match(/Corriger le montant/g)).toHaveLength(2);
    expect(html).toContain("N'écrivez aucun nom");
    expect(html).toContain("Complément à valider");
    expect(html).toContain('name="versement" value="v9"');
    expect(html.match(/Ramener au niveau atteint/g)).toHaveLength(1);
    expect(html).toContain("F-p1 (6)");
    // Prime refusée : la Journée se décide encore et la prime se rétablit ; le montant, non.
    expect(html).toContain("F-p3 (6)");
    expect(html.match(/>Rétablir</g)).toHaveLength(1);
    expect(html.match(/Retirer la correction<\/button>/g)).toHaveLength(1);
    expect(html).toContain("du niveau qu'il atteint");
  });

  it("complément refusé : rétablissable, sauf sur une prime corrigée à la main", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    refuses.push({ id: "v2", primeId: "p2" }, { id: "v4", primeId: "p4" });
    const html = await rendre();
    refuses.length = 0;
    expect(html).toContain('name="versement" value="v2"');
    expect(html).not.toContain('name="versement" value="v4"');
  });

  it("« Prime enregistrée » avant validation : seulement pour un challenge à niveaux", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true");
    expect(await rendre()).not.toContain("Prime enregistrée »");
    h.niveau = "mensuel";
    expect(await rendre()).toContain("Prime enregistrée »");
    h.niveau = null;
  });

  it("prime de présentation : la page dit qui a été présenté", async () => {
    h.presente = "P-1";
    h.noms = [{ id: "P-1", prenom: "Dominique", nom: "Essai" }];
    const html = await rendre();
    h.presente = null;
    h.noms = [];
    expect(html).toContain("a présenté Dominique Essai");
  });

  it("registre muet : la page dit la même phrase que l'action serveur", async () => {
    const html = await rendre({ erreur: "registre" });
    expect(html).toContain(MESSAGE_REGISTRE_PRIME);
    expect(MESSAGE_REGISTRE_PRIME).toContain("indisponible, introuvable ou SIREN invalide");
  });

  it("paliers éteints : rien de tout cela", async () => {
    const html = await rendre();
    expect(html).toContain("gagne la même prime");
    for (const t of ["Montant HT", "Corriger", "Complément", "Ramener", "Rétablir", "F-p1"])
      expect(html).not.toContain(t);
  });
});

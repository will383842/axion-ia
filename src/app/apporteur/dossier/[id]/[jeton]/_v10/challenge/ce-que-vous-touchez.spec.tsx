/**
 * Lot 5-F4 — « Ce que vous touchez » : un seul calculateur, rien d'une personne présentée, chacun ses
 * primes (deux apporteurs), réglage éteint sans aucune lecture. Montants de challenge INVENTÉS.
 */
// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  challenge: vi.fn(),
  lien: vi.fn(),
  primes: vi.fn(),
  fiche: vi.fn(),
  affiche: vi.fn(),
  couverts: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: { findMany: m.challenge },
    presentationContact: { findUnique: m.lien },
    challengePrime: { findMany: m.primes },
    apporteurReseau: { findUnique: m.fiche },
  },
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireReglementChallenge: m.affiche,
}));
vi.mock("@/features/apporteurs-reseau/primes-contrat-en-vigueur", () => ({
  apporteursCouvertsParLesPrimes: m.couverts,
}));
vi.mock("@/features/apporteurs-reseau/challenge-cooptation", () => ({
  departReel: (c: { debutLe: Date }) => c.debutLe.toISOString().slice(0, 10),
  CARENCE_JOURS_DEFAUT: 30,
  FENETRE_MOIS_DEFAUT: 6,
  PLAFOND_PRESENTES_DEFAUT: 20,
}));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));

import {
  commissionJourneeIaCents,
  euros,
  partParrainage,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
} from "@/features/apporteurs-reseau/regles";

import { CeQueVousTouchez } from "./CeQueVousTouchez";
import {
  exemplesDeGains,
  lireGainsPresentation,
  type GainsPresentation,
} from "./lecture-gains-presentation";

const PRIME = 1_234;
const MOI = "moi";
const AUTRE = "autre";

const ligne = (apporteurId: string, presenteId: string, montant: number) => ({
  apporteurId,
  presenteId,
  statut: apporteurId === presenteId ? "a_valider" : "validee",
  montantHtCents: montant,
  montantCorrigeHtCents: null,
});

const SIGNE = new Date("2030-02-10T10:00:00Z");
const LE_JOUR = new Date("2030-03-01T10:00:00Z");
const CHALLENGE = {
  id: "c1",
  debutLe: new Date("2030-01-01"),
  finLe: new Date("2030-12-31"),
  publieAt: new Date("2030-01-01"),
  seuil: 2,
  primeHtCents: PRIME,
  fenetreMois: null,
  carenceJours: null,
  plafondBeneficiaires: null,
};

beforeEach(() => {
  vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "true");
  m.challenge.mockResolvedValue([CHALLENGE]);
  m.affiche.mockResolvedValue({});
  m.lien.mockResolvedValue(null);
  m.fiche.mockImplementation(({ where }) => ({
    id: where.id,
    signatureApporteur: {},
    signeParSocieteAt: SIGNE,
  }));
  m.couverts.mockImplementation(async (l) => new Set(l.map((a: { id: string }) => a.id)));
  const toutes = [ligne(MOI, "filleul", 111), ligne(AUTRE, "filleul-2", 222)];
  m.primes.mockImplementation(async ({ where }) =>
    toutes.filter((p) => p.apporteurId === where.apporteurId),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const lus = async (id: string) => (await lireGainsPresentation(id, LE_JOUR)) as GainsPresentation;
const page = (gains: GainsPresentation | "erreur") =>
  render(<CeQueVousTouchez gains={gains} hrefReessayer="/r" hrefReglement="/regle" />).container;

describe("Ce que vous touchez", () => {
  it("un seul calculateur : la part de l'exemple est celle du contrat", () => {
    for (const l of exemplesDeGains({ seuil: 2, primeHtCents: PRIME })) {
      const commission = commissionJourneeIaCents(
        PRIX_REFERENCE_JOURNEE_IA_CENTS * l.journees,
        l.journees,
      );
      const t = new Date(0);
      expect(l.partCents).toBe(
        partParrainage({
          commissionFilleulCents: commission,
          filleulSigneAt: t,
          commandeSigneeAt: t,
        }),
      );
      expect(l.primeCents).toBe(l.journees >= 2 ? PRIME : 0);
      expect(l.totalCents).toBe(l.partCents + l.primeCents);
    }
  });

  it("deux apporteurs : chacun ne lit que ses primes", async () => {
    expect((await lus(MOI)).primesParrain).toEqual([{ montantHtCents: 111, etat: "validee" }]);
    expect((await lus(AUTRE)).primesParrain).toEqual([{ montantHtCents: 222, etat: "validee" }]);
  });

  it("état normal : règle, prime publiée, aucun identifiant de la personne présentée", async () => {
    const c = page(await lus(MOI));
    expect(c.textContent).toContain(`${euros(PRIME)} HT`);
    expect(c.textContent).toContain("Suivre votre lien ne suffit pas");
    expect(c.textContent).not.toContain("filleul");
    expect(c.textContent).not.toContain("Vous avez été présenté");
    expect(c.querySelector('a[href="/regle"]')).not.toBeNull();
  });

  it("côté présenté : sa carte, sa prime, sans dire par qui", async () => {
    m.lien.mockResolvedValue({ presentateurId: "parrain-secret", coupeLe: null });
    m.primes.mockResolvedValue([ligne(MOI, MOI, 333)]);
    const c = page(await lus(MOI));
    expect(c.textContent).toContain("Vous avez été présenté");
    expect(c.querySelector("[data-prime-presente]")?.textContent).toContain(euros(333));
    expect(c.querySelector("[data-primes-parrain]")).toBeNull();
    expect(c.textContent).not.toContain("parrain-secret");
  });

  it("prime de qui présente : lue seulement une fois validée (article 4.8.7)", async () => {
    await lus(MOI);
    expect(m.primes.mock.calls[0]![0].where.OR).toEqual([
      { statut: "validee" },
      { statut: "a_valider", presenteId: MOI },
    ]);
  });

  it.each([
    ["dans les conditions : la prime et son dernier jour de commande", SIGNE, "10/08/2030"],
    ["contrat signé avant le premier jour : rien n'est promis", new Date("2029-12-01"), null],
  ])("côté présenté, %s", async (_, signeParSocieteAt, limite) => {
    m.lien.mockResolvedValue({ presentateurId: "p", coupeLe: null });
    m.primes.mockResolvedValue([]);
    m.fiche.mockResolvedValue({ id: MOI, signatureApporteur: {}, signeParSocieteAt });
    const texte = page(await lus(MOI)).textContent;
    expect(texte).toContain("Vous avez été présenté");
    if (limite) expect(texte).toContain(limite);
    else expect(texte).not.toContain("est prévue pour vous");
  });

  it("lien coupé par un effacement : sa prime reste à l'écran", async () => {
    m.lien.mockResolvedValue({ presentateurId: null, coupeLe: new Date() });
    m.primes.mockResolvedValue([ligne(MOI, MOI, 333)]);
    expect(page(await lus(MOI)).querySelector("[data-prime-presente]")).not.toBeNull();
  });

  it("après le dernier jour : la règle reste, avec sa date", async () => {
    const g = await lireGainsPresentation(MOI, new Date("2031-01-10T10:00:00Z"));
    expect(page(g as GainsPresentation).textContent).toContain("au plus tard le 31/12/2030");
  });

  it("lien coupé : pas de carte « présenté »", async () => {
    m.lien.mockResolvedValue({ presentateurId: "p", coupeLe: new Date() });
    expect((await lus(MOI)).estPresente).toBe(false);
  });

  it("état vide : aucune prime publiée, aucun montant de prime", async () => {
    m.challenge.mockResolvedValue([]);
    m.primes.mockResolvedValue([]);
    const c = page(await lus(MOI));
    expect(c.textContent).toContain("Aucune prime de présentation n’est publiée");
    expect(c.textContent).not.toContain(euros(PRIME));
  });

  it("contrat sans ces primes : c'est dit", async () => {
    m.couverts.mockResolvedValue(new Set());
    expect(page(await lus(MOI)).textContent).toContain("ne prévoit pas encore ces primes");
  });

  it("panne : un lien pour réessayer", async () => {
    m.primes.mockRejectedValue(new Error("panne"));
    const gains = await lireGainsPresentation(MOI);
    expect(gains).toBe("erreur");
    expect(page("erreur").querySelector('a[href="/r"]')).not.toBeNull();
  });

  it("réglage éteint, les trois anciens allumés : aucune lecture, rien à l'écran", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_COOPTATION_ENABLED", "");
    for (const n of ["CONSOLE", "ESPACE", "PRIMES"])
      vi.stubEnv(`APPORTEUR_CHALLENGES_${n}_ENABLED`, "true");
    expect(await lireGainsPresentation(MOI)).toBeNull();
    expect(m.challenge).not.toHaveBeenCalled();
    expect(m.primes).not.toHaveBeenCalled();
    expect(page("erreur").innerHTML).toBe("");
  });
});

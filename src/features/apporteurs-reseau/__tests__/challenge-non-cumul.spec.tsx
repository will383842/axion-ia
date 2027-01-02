// La clause de non-cumul n'est dite par l'encart que si le règlement DU challenge la porte, sur
// chaque surface : encart, annonce, accueil V10, console (aperçus) et e-mail. Montants inventés.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ reglement: "" }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => {
  const ligne = async () => ({
    id: "c1",
    titre: "Challenge d'essai",
    produit: "journee-ia",
    seuil: 3,
    primeHtCents: 12_300,
    debutLe: new Date("2027-04-01T00:00:00Z"),
    finLe: new Date("2027-04-30T00:00:00Z"),
    paiementJusquAu: null,
    affiche: null,
    reglement: h.reglement,
    statut: "publie",
    publieAt: new Date("2027-03-15T00:00:00Z"),
    archiveAt: null,
  });
  return { prisma: { challengeApporteur: { findFirst: ligne } } };
});

import {
  AnnonceChallenge,
  EncartChallenge,
} from "@/app/apporteur/dossier/[id]/[jeton]/challenge/EncartChallenge";
import { ChallengeCourt } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/accueil/ChallengeCourt";
import {
  AnnonceChallengeConsole,
  EncartChallengeConsole,
} from "@/app/apporteur/dossier/[id]/[jeton]/_vues/ChallengeConsole";
import { EncartApercu } from "@/components/admin/apporteurs/challenges/EncartApercu";

import {
  lireAfficheChallenge,
  lireAnnonceChallenge,
  lireEncartChallenge,
  type ChallengeConsole,
  type VueEncartChallenge,
} from "../challenge-donnees";
import { reglementDitNonCumul } from "../challenge-encart";
import { vueDeChallenge } from "../challenge-vue-console";

const CLAUSE = "ne se cumule pas";
const AVEC =
  "Article 4. Cette prime ne se cumule pas avec une autre prime de challenge\nsur la même période.";
const SANS = "Article 4. La prime est versée après vérification.";

const lectures: Array<[string, () => Promise<VueEncartChallenge | null>]> = [
  ["encart", () => lireEncartChallenge("2027-04-10", null)],
  ["annonce", () => lireAnnonceChallenge("2027-03-25", null)],
  ["affiche", () => lireAfficheChallenge("c1", "2027-04-10")],
  [
    "console",
    async () => {
      const lue = (await lireEncartChallenge("2027-04-10", null))!;
      return vueDeChallenge({ ...lue, reglement: h.reglement } as unknown as ChallengeConsole);
    },
  ],
];

const contexte = { base: "/espace", console: false } as never;
const rendus = (vue: VueEncartChallenge): Array<[string, React.ReactElement]> => [
  ["encart", <EncartChallenge key="e" vue={vue} id="a" jeton="b" />],
  ["annonce", <AnnonceChallenge key="a" vue={vue} id="a" jeton="b" />],
  ["accueil V10", <ChallengeCourt key="p" vue={vue} contexte={contexte} />],
  ["encart console", <EncartChallengeConsole key="c" vue={vue} />],
  ["annonce console", <AnnonceChallengeConsole key="d" vue={vue} />],
  ["aperçu console", <EncartApercu key="x" vue={vue} />],
];

beforeEach(() => vi.stubEnv("APPORTEUR_CHALLENGES_ESPACE_ENABLED", "true"));
afterEach(() => vi.unstubAllEnvs());

describe.each(lectures)("vue « %s »", (_nom, lire) => {
  it.each([
    [SANS, false],
    [AVEC, true],
  ])("règlement %j : clause dite = %s, sur chaque écran", async (reglement, attendu) => {
    h.reglement = reglement;
    const vue = (await lire())!;
    for (const [ecran, element] of rendus(vue)) {
      const html = renderToStaticMarkup(element);
      expect(html, ecran).toContain("123 € HT");
      expect(html.includes(CLAUSE), ecran).toBe(attendu);
    }
  });
});

describe("la clause, mot pour mot", () => {
  it("une autre formulation ne suffit pas", () => {
    expect(reglementDitNonCumul("Les primes ne se cumulent pas.")).toBe(false);
    expect(reglementDitNonCumul("")).toBe(false);
    expect(reglementDitNonCumul(AVEC)).toBe(true);
  });
});

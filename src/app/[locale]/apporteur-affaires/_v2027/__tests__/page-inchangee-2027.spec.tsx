/**
 * Le bloc branché sur la VRAIE lecture publique (seule la base est simulée) : réglage éteint ou rien de publié, la page
 * est identique, au caractère près, à la page sans le bloc ; un challenge, deux, et plusieurs niveaux s'affichent.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const base = vi.hoisted(() => ({ lignes: [] as unknown[], paliers: [] as unknown[], appels: 0 }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengePalier: {
      findMany: async () => base.paliers,
      count: async () => base.paliers.length,
    },
    challengeApporteur: {
      findMany: async () => {
        base.appels += 1;
        return base.lignes;
      },
    },
  },
}));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";

import { PageAnnexeApporteurs2027 } from "../../../devenir-commercial-ia/_v2027/PageAnnexe";
import { BlocChallengesDuMois } from "../BlocChallengesDuMois";

const Mesure = () => null;
const page = (challenges?: React.ReactNode) =>
  renderToStaticMarkup(
    PageAnnexeApporteurs2027({
      locale: "fr",
      annexe: "facebook",
      Mesure,
      Coquille: TunnelFacebookShell,
      ...(challenges === undefined ? {} : { challenges }),
    }),
  );
const pageAvecBloc = async () => page(await BlocChallengesDuMois());

const ligne = (id: string, plus: Record<string, unknown> = {}) => ({
  id,
  version: 1,
  titre: `Challenge ${id}`,
  statut: "publie",
  produit: "journee-ia",
  critere: "facturees_dans_la_periode",
  seuil: 3,
  primeHtCents: 12_300,
  reglement: "Règlement d'essai.",
  debutLe: new Date("2027-03-01T00:00:00Z"),
  finLe: new Date("2027-03-31T00:00:00Z"),
  paiementJusquAu: null,
  suspenduLe: null,
  ...plus,
});
const cartes = (html: string) =>
  [
    ...new DOMParser()
      .parseFromString(html, "text/html")
      .querySelectorAll("#challenges-du-mois article"),
  ].map((a) => (a.textContent ?? "").replace(/[\u00a0\u202f]/g, " "));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-03-10T12:00:00Z"));
  vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "true");
  base.lignes = [];
  base.paliers = [];
  base.appels = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("la page ne change pas", () => {
  it("réglage éteint, même avec un challenge publié : page identique, base non lue", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PAGE_PUBLIQUE_ENABLED", "");
    base.lignes = [ligne("a")];
    expect(await pageAvecBloc()).toBe(page());
    expect(base.appels).toBe(0);
  });

  it("réglage allumé, aucun challenge publié : page identique", async () => {
    expect(await pageAvecBloc()).toBe(page());
    expect(base.appels).toBe(1);
  });
});

describe("la page avec des challenges publiés", () => {
  it("un challenge", async () => {
    base.lignes = [ligne("a")];
    const rendues = cartes(await pageAvecBloc());
    expect(rendues).toHaveLength(1);
    expect(rendues[0]).toContain("Une prime s’ajoute à la commission");
    expect(rendues[0]).not.toMatch(/\d\s*(?:€|HT\b)/);
    expect(rendues[0]).toContain("payées en entier");
  });

  it("deux challenges", async () => {
    base.lignes = [ligne("a"), ligne("b", { primeHtCents: 45_600 })];
    const [a, b, ...reste] = cartes(await pageAvecBloc());
    expect(reste).toEqual([]);
    expect(a).toContain("Challenge a");
    expect(b).toContain("Challenge b");
    expect(`${a} ${b}`).not.toMatch(/\d\s*(?:€|HT\b)/);
  });

  it("plusieurs niveaux (paliers)", async () => {
    vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
    base.lignes = [ligne("a", { primeHtCents: 11_100 })];
    base.paliers = [
      [1, 3, 11_100],
      [2, 8, 22_200],
      [3, 12, 33_300],
    ].map(([rang, seuilJournees, montantHtCents]) => ({
      challengeId: "a",
      versionReglement: 1,
      rang,
      seuilJournees,
      montantHtCents,
    }));
    const html = await pageAvecBloc();
    const [a] = cartes(html);
    for (const montant of ["111", "222", "333"]) expect(html).not.toContain(`${montant}\u00a0€`);
    expect(a).not.toMatch(/111|222|333|\d\s*(?:€|HT\b)|À partir de|Chaque montant/);
  });
});

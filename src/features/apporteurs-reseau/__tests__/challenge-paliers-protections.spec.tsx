// @vitest-environment node
// Trois protections de l'affiche à plusieurs niveaux. Montants, dates et seuils INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { extractText, getDocumentProxy } from "unpdf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ aTaire: false, niveaux: false }));

const REGLEMENT =
  "Une Journée compte seulement si son prix net facturé, remises déduites, est d'au moins 777 € HT. Chaque niveau atteint est versé au plus tard le 9 juin 2031.";
const NIVEAUX = [
  { seuil: 3, montantHtCents: 11_100 },
  { seuil: 5, montantHtCents: 22_200 },
  { seuil: 8, montantHtCents: 33_300 },
];
const BASE = {
  id: "11111111-1111-4111-8111-111111111111",
  titre: "Essai",
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 11_100,
  paiementJusquAu: null,
  affiche: null,
  reglement: REGLEMENT,
};

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => null }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      // Aucun état à montrer : la fiche reste celle que ce test regarde.
      findUnique: async () => null,
      findFirst: async () => ({
        ...BASE,
        debutLe: new Date("2031-03-01T00:00:00Z"),
        finLe: new Date("2031-03-31T00:00:00Z"),
        statut: "publie",
        publieAt: new Date("2031-02-15T00:00:00Z"),
        archiveAt: null,
        version: 1,
        niveau: null,
      }),
    },
    challengePalier: {
      findMany: async () =>
        NIVEAUX.map((n, i) => ({
          challengeId: BASE.id,
          versionReglement: 1,
          rang: i + 1,
          seuilJournees: n.seuil,
          montantHtCents: n.montantHtCents,
        })),
    },
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin" }),
}));
vi.mock("../interrupteur-challenges-console", () => ({ challengesConsoleActifs: () => true }));
vi.mock("../challenge-donnees", async (original) => ({
  ...(await original<typeof import("../challenge-donnees")>()),
  lireChallenge: async () => ({
    ...BASE,
    statut: "archive",
    publieAt: null,
    annonceDecision: null,
    debutLe: "2031-03-01",
    finLe: "2031-03-31",
    ...(h.aTaire ? { aTaire: true } : {}),
    ...(h.niveaux ? { niveaux: NIVEAUX } : {}),
  }),
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/page";

import { modeleAffiche } from "../challenge-affiche";
import { pdfDemande, rendreAffichePdf } from "../challenge-affiche-pdf";
import { lireAfficheChallenge } from "../challenge-donnees";
import { lier } from "../supports/challenge-paliers/mise-en-forme";

beforeEach(() => {
  h.aTaire = false;
  h.niveaux = false;
  vi.stubEnv("APPORTEUR_CHALLENGES_PALIERS_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

const ficheConsole = async () =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "x", id: BASE.id }),
      searchParams: Promise.resolve({}),
    }),
  );

describe("protections de l'affiche à plusieurs niveaux", () => {
  it("fiche console : rien à montrer aux apporteurs, aucun « Ouvrir le PDF »", async () => {
    expect(await ficheConsole()).toContain("Ouvrir le PDF");
    h.aTaire = true;
    expect(await ficheConsole()).not.toContain("Ouvrir le PDF");
  });

  it("la lecture de l'affiche transmet ce qui est lu au règlement", async () => {
    const vue = (await lireAfficheChallenge(BASE.id, "2031-03-10"))!;
    expect(vue.niveaux).toHaveLength(3);
    expect(vue.faits?.versement).not.toBeNull();
    expect(vue.faits?.prixMinimumCents).toBe(77_700);
  });

  it("le PDF dit « HT en tout » à chaque niveau et à l'exemple", async () => {
    const vue = (await lireAfficheChallenge(BASE.id, "2031-03-10"))!;
    const modele = modeleAffiche(vue);
    expect(modele.paliers!.exemple).not.toBeNull();
    const pdf = await getDocumentProxy(new Uint8Array(await rendreAffichePdf(modele)));
    const { text } = await extractText(pdf, { mergePages: true });
    expect(text.replace(/\s+/g, " ").match(/HT en tout/g)).toHaveLength(NIVEAUX.length + 1);
  }, 60_000);

  it("fiche console : les deux liens de la fiche à plusieurs niveaux, aucun à un seul", async () => {
    expect(await ficheConsole()).not.toContain("doc=fiche");
    h.niveaux = true;
    const html = await ficheConsole();
    expect(html).toContain('/affiche/pdf?doc=fiche"');
    expect(html).toContain("/affiche/pdf?doc=fiche&amp;sortie=imprimeur&amp;dl=1");
  });

  it("la fiche servie : « HT en tout » partout, 210 mm au bureau, 216 mm à l'imprimeur", async () => {
    const vue = (await lireAfficheChallenge(BASE.id, "2031-03-10"))!;
    for (const [sortie, largeur] of [
      ["bureau", 210],
      ["imprimeur", 216],
    ] as const) {
      const r = await pdfDemande(
        modeleAffiche(vue),
        vue.debutLe,
        `http://x/pdf?doc=fiche&sortie=${sortie}`,
      );
      const pdf = await getDocumentProxy(new Uint8Array(await r!.arrayBuffer()));
      const { width } = (await pdf.getPage(1)).getViewport({ scale: 1 });
      expect(Math.round((width * 25.4) / 72)).toBe(largeur);
      const { text } = await extractText(pdf, { mergePages: true });
      expect(text.replace(/\s+/g, " ").match(/HT en tout/g)).toHaveLength(NIVEAUX.length + 1);
    }
  }, 60_000);

  it("« Journée IA » ne se coupe jamais en fin de ligne", () => {
    expect(lier("À partir de 1 Journée IA")).toContain("1\u00a0Journée\u00a0IA");
    expect(lier("À partir de 3 Journées IA")).toContain("3\u00a0Journées\u00a0IA");
  });
});

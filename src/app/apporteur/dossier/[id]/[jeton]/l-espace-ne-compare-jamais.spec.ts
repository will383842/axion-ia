// L'espace apporteur ne COMPARE jamais : ni classement, ni rang, ni moyenne, ni objectif, ni
// relance, ni pourcentage d'évolution. La garde couvre les textes, les sources des trois pages et
// la sortie de l'assemblage des statistiques (jeu riche).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: null as unknown,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => h.vue),
}));

import {
  assemblerStats,
  type CommissionStat,
  type PresentationStat,
  type StatsEspaceVue,
} from "@/features/apporteurs-reseau/stats-espace";

import StatsPage from "./stats/page";
import { ONGLETS, TEXTES_ESPACE } from "./textes-espace";

/**
 * Les mots et signes qui font d'un espace un tableau de comparaison ou une relance. Aucun ne doit
 * entrer dans les textes, les pages ni les chiffres de l'apporteur.
 */
export const INTERDITS_ESPACE =
  /classement|\brang\b|objectif|moyenne|record|bravo|félicitations|performance|progression|il vous reste|plus que|jours restants|dépêchez|quota|vs\b|▲|▼|compar(?:aison|er|ez|atif|é|ée)|meilleur|devance|palmar[èe]s|leader|\bscore\b|\b1er\b|\btop\b|Grenoble|Aucun gain garanti/i;

const TEXTES_ESPACE_NORMAL = "Vos commissions versées en novembre";

const ICI = dirname(fileURLToPath(import.meta.url));
const source = (chemin: string): string => readFileSync(join(ICI, chemin), "utf8");

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const APP = "aaaaaaaa-0000-4000-8000-000000000001";
// Novembre 2026 : période de 3 mois = septembre, octobre, novembre 2026.
const MAINTENANT = new Date("2026-11-15T12:00:00Z");

const presentation = (
  id: string,
  recueAt: string,
  statut: string,
  confirmeeAt: string | null = null,
): PresentationStat => ({
  id,
  recueAt: new Date(recueAt),
  statut,
  confirmeeAt: confirmeeAt === null ? null : new Date(confirmeeAt),
});

const commission = (o: Partial<CommissionStat> = {}): CommissionStat => ({
  presentationId: "p1",
  presentationApporteurId: APP,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 10_000,
  statut: "versee",
  verseeAt: new Date("2026-11-05T10:00:00Z"),
  ...o,
});

/** Un jeu RICHE : plusieurs mois, un entonnoir complet, parrainage et prime hors parcours. */
const riche: StatsEspaceVue = assemblerStats(
  APP,
  MAINTENANT,
  3,
  [
    presentation("p1", "2026-09-05T10:00:00Z", "terminee", "2026-09-10T10:00:00Z"),
    presentation("p2", "2026-10-06T10:00:00Z", "confirmee", "2026-10-09T10:00:00Z"),
    presentation("p3", "2026-11-07T10:00:00Z", "reservee"),
  ],
  [{ presentationId: "p3", valideeAt: new Date("2026-11-08T10:00:00Z") }],
  [
    commission({ montantCents: 50_000, verseeAt: new Date("2026-09-20T10:00:00Z") }),
    commission({
      presentationId: "p2",
      activite: "audit",
      montantCents: 30_000,
      statut: "due",
      verseeAt: null,
    }),
    commission({
      presentationId: null,
      presentationApporteurId: null,
      parrainage: true,
      montantCents: 5_000,
      verseeAt: new Date("2026-10-03T10:00:00Z"),
    }),
    commission({
      presentationId: null,
      presentationApporteurId: null,
      activite: "prime_challenge",
      montantCents: 20_000,
      verseeAt: new Date("2026-11-04T10:00:00Z"),
    }),
  ],
  true,
);

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(
    await StatsPage({
      params: Promise.resolve({ id: ID, jeton: "jeton-valide" }),
      searchParams: Promise.resolve({ mois: "3" }),
    }),
  );

/** Le texte VISIBLE : les balises (et donc les `style=` avec des pourcentages) sont retirées. */
const texte = (x: string): string =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

beforeEach(() => {
  h.dossier = { id: ID, statut: "signe", prenom: "Marie", restreint: false };
  h.vue = riche;
});

describe("les textes de l'espace", () => {
  it("ONGLETS et TEXTES_ESPACE ne portent aucun mot interdit", () => {
    expect(JSON.stringify(ONGLETS)).not.toMatch(INTERDITS_ESPACE);
    expect(JSON.stringify(TEXTES_ESPACE)).not.toMatch(INTERDITS_ESPACE);
  });

  it("les sources des pages stats, factures et du dossier sont propres", () => {
    for (const chemin of [
      "stats/page.tsx",
      "factures/page.tsx",
      "page.tsx",
      "_v10/VueActiviteV10.tsx",
      "_v10/PageActiviteV10.tsx",
    ]) {
      expect(source(chemin), chemin).not.toMatch(INTERDITS_ESPACE);
    }
  });

  it("[DEM-1e] la rubrique « Demandes reçues » (page, vue, textes) est propre", () => {
    for (const chemin of [
      "demandes/page.tsx",
      "demandes/VueDemandes.tsx",
      "demandes/BoutonRappel.tsx",
      "demandes/textes-demandes.ts",
    ]) {
      expect(source(chemin).replace(/^\s*\/\/.*$/gm, ""), chemin).not.toMatch(INTERDITS_ESPACE);
    }
  });
});

describe("la garde rougit vraiment", () => {
  it.each([
    "Grenoble",
    "Aucun gain garanti",
    "Comparaison entre apporteurs",
    "Comparez-vous aux autres",
    "Vous êtes le meilleur",
    "Un classement des apporteurs",
    "Palmarès des apporteurs",
    "Vous êtes 1er sur 12",
    "Vous êtes le leader",
  ])("reconnaît « %s »", (phrase) => {
    expect(phrase).toMatch(INTERDITS_ESPACE);
  });

  it("ne bloque pas un texte normal", () => {
    expect(TEXTES_ESPACE_NORMAL).not.toMatch(INTERDITS_ESPACE);
  });

  it("les modules de textes affichés sont propres (commentaires exclus)", () => {
    for (const chemin of [
      "textes.ts",
      "textes-compte.ts",
      "textes-declaration.ts",
      "textes-comment.ts",
      "mes-commissions/textes.ts",
      "demandes/textes-demandes.ts",
      "_v10/textes-v10/activite.ts",
      "_v10/textes-v10/challenge.ts",
    ]) {
      const sansCommentaires = source(chemin).replace(/^\s*\/\/.*$/gm, "");
      expect(sansCommentaires, chemin).not.toMatch(
        /Grenoble|Aucun gain garanti|compar(?:aison|er|ez|atif)|meilleur|devance|classement|palmar[èe]s|leader/i,
      );
    }
  });
});

describe("l'assemblage des statistiques", () => {
  it("sur un jeu riche, ne produit aucun mot interdit", () => {
    expect(JSON.stringify(riche)).not.toMatch(INTERDITS_ESPACE);
  });
});

describe("la page de statistiques", () => {
  it("ne rend aucun pourcentage chiffré dans le texte visible", async () => {
    // Les largeurs en `%` vivent dans `style=` : le texte visible, lui, ne porte aucun « N % ».
    expect(texte(await rendre())).not.toMatch(/\d\s?%/);
  });

  it("ne rend aucun mot interdit dans le texte visible", async () => {
    expect(texte(await rendre())).not.toMatch(INTERDITS_ESPACE);
  });
});

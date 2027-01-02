// @vitest-environment node
// Lot D des corrections : l'Accueil à l'ordinateur (G2) : ordre, challenges courts, aucun trou. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const h = vi.hoisted(() => ({
  dossier: {} as Record<string, unknown>,
  declarations: [] as Array<Record<string, unknown>>,
  avenant: null as { statut: string } | null,
  vigilance: false,
  rappel: false,
  fin: null as { dernierJourLe: string } | null,
  encart: null as Record<string, unknown> | null,
  htCents: 100000 as number | null,
  verses: [0, 20000, 0, 50000, 50000, 0] as number[],
  verseTotal: 120000,
  pageEnLigne: false,
  rdv: true,
  carte: null as string | null,
}));
const dem = vi.hoisted(() => ({ liste: [] as unknown[] }));
const pp = vi.hoisted(() => ({ challenges: null as unknown[] | null }));
vi.mock("../challenge/lecture", () => ({ lireVosChallenges: vi.fn(async () => pp.challenges) }));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => true,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurAvenant: { findFirst: vi.fn(async () => h.avenant) } },
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => true,
  lireVuePageEquipe: async () => ({
    eligible: true,
    etat: h.pageEnLigne ? "en_ligne" : "aucune",
    slug: "camille",
    aUnePhoto: true,
    motifPhoto: null,
    prenom: "Camille",
  }),
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => h.fin,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  etatLienDossier: vi.fn(async () => "ok"),
  vigilanceDemandeeA: vi.fn(async () => h.vigilance),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", () => ({
  empreinte: () => "",
  texteDuContrat: () => "",
}));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return {
    etatDeLaPage: regles.etatDeLaPage,
    libelleMotif: regles.libelleMotif,
    manquesDuDossier: regles.manquesDuDossier,
    valeursDuContrat: regles.valeursDuContrat,
    piecesDemandees: () => [],
    piecesDeposables: () => [],
    registreIndisponibleMarque: () => false,
  };
});
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => h.encart),
  lireAnnonceChallenge: vi.fn(async () => h.encart),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async () => ({
    entreprises: [],
    horsEntreprise: [],
    virements: [
      {
        numero: "V1",
        echeanceLe: new Date("2027-01-15T10:00:00Z"),
        montants:
          h.htCents === null ? null : { htCents: h.htCents, tvaCents: null, ttcCents: h.htCents },
      },
    ],
    pieces: [],
    tronque: false,
  })),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => ({
    periode: 12,
    mois: h.verses.map((v, i) => ({
      cle: `2026-0${i + 7}`,
      libelle: `m${i}`,
      verseCents: v,
      declarees: 0,
    })),
    entonnoir: { declarees: 4, validees: 3, reglees: 2, versees: 2 },
    parType: [],
    verseCentsPeriode: h.verseTotal,
    maxVerseCents: 50000,
    maxDeclarees: 2,
    tronque: false,
    vide: false,
  })),
  lireProchainRendezVous: vi.fn(async () =>
    h.rdv ? { denomination: "Garage du Pont", le: new Date("2026-12-20T09:00:00Z") } : null,
  ),
}));
vi.mock("../../demandes/lecture", () => ({
  lireAccueilDemandes: vi.fn(async () => ({ fenetreOuverte: h.rappel, lien: h.rappel })),
  fenetreRappelAllumee: vi.fn(async () => true),
  lireDemandesPourEspace: vi.fn(async () => dem.liste),
}));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  lireCodeCarte: vi.fn(async () => h.carte),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));
vi.mock("../../DepotPiece", () => ({ DepotPiece: () => <div id="depot-mock" /> }));
vi.mock("../../DossierEnLigne", () => ({ DossierEnLigne: () => <div id="dossier-mock" /> }));
vi.mock("../../ContratLisible", () => ({ ContratLisible: () => null }));
vi.mock("../../MonCompteBancaire", () => ({ MonCompteBancaire: () => <div id="compte-mock" /> }));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async () => ({
    fin4: null,
    demandeId: null,
    etat: { etat: "absente" },
  })),
}));

import Page from "../../page";

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import tailwind from "@tailwindcss/postcss";

// `postcss` n'est pas une dépendance directe : il est pris chez le greffon Tailwind, qui en dépend.
const requis = createRequire(join(process.cwd(), "package.json"));
const postcss = createRequire(requis.resolve("@tailwindcss/postcss"))("postcss") as (
  greffons: unknown[],
) => { process(source: string, options: { from: string }): Promise<{ css: string }> };

const BASE = `/apporteur/dossier/${ID}/jeton-valide`;
const params = Promise.resolve({ id: ID, jeton: "jeton-valide" });
const SIGNE = {
  id: ID,
  prenom: "Camille",
  nom: "Martin",
  restreint: false,
  statut: "signe",
  aContratSigne: true,
  ibanSaisi: true,
  pieces: [],
  declarations: [],
  signeParSocieteAt: new Date("2026-06-01T10:00:00Z"),
};
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
const principal = (html: string) => /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? "";
const rendre = async () => principal(renderToStaticMarkup(await Page({ params })));

const entreprise = (i: number) => ({
  id: `e${i}`,
  denomination: `Entreprise Exemple ${i}`,
  etat: "a_l_etude",
  jusquAu: null,
  recueAt: new Date("2027-01-02T10:00:00Z"),
  prestation: null,
  horsGrille: false,
  joursRestants: null,
  etape: "declaree",
  rendezVousPris: false,
});

const vueChallenge = (i: number) => ({
  id: `c${i}`,
  titre: `Challenge inventé ${i}`,
  produit: "journee-ia",
  seuil: 1,
  primeHtCents: 3000,
  debutLe: "2027-01-01",
  finLe: "2027-01-31",
  paiementJusquAu: "2027-03-31",
  affiche: null,
  niveaux: [
    { seuil: 1, montantHtCents: 3000 },
    { seuil: 2, montantHtCents: 7000 },
    { seuil: 3, montantHtCents: 12000 },
  ],
});
const challenge = (i: number, p: Record<string, unknown> = {}) => ({
  vue: vueChallenge(i),
  moment: "en_cours",
  arreteLe: null,
  aujourdhui: "2027-01-10",
  paliers: vueChallenge(i).niveaux.map((n, k) => ({ marche: k + 1, ...n })),
  acceptation: { demandee: false },
  aAccepter: false,
  avancement: null,
  recompenses: [],
  replie: false,
  ...p,
});
const carte = (html: string, id: string) =>
  new RegExp(`data-challenge-court="${id}"[\\s\\S]*?</a>`).exec(html)?.[0] ?? "";

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-10T10:00:00Z"));
  h.dossier = SIGNE;
  h.declarations = [entreprise(1), entreprise(2), entreprise(3)];
  h.avenant = null;
  h.vigilance = true;
  h.rappel = false;
  h.fin = null;
  h.encart = null;
  h.htCents = 50000;
  h.verseTotal = 50000;
  h.verses = [0, 0, 0, 0, 50000, 0];
  h.pageEnLigne = true;
  h.rdv = false;
  h.carte = null;
  dem.liste = [];
  pp.challenges = [challenge(1), challenge(2)];
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  process.env.APPORTEUR_CARTE_VISITE_ENABLED = "true";
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  delete process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED;
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of [
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_CARTE_VISITE_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_ESPACE_V10_ENABLED",
  ])
    delete process.env[k];
});

describe("Accueil à l'ordinateur : l'ordre et les challenges courts", () => {
  it("tête, à faire, entreprises, challenges, versé et supports, puis le reste", async () => {
    const html = await rendre();
    const rangs = [
      "Déclarer une entreprise",
      "data-a-faire",
      "Mes entreprises en cours",
      "data-vos-challenges",
      "Versé sur 12 mois",
      "Raccourcis",
      "data-etat-page-web",
    ].map((m) => html.indexOf(m, html.indexOf("data-accueil-v10")));
    expect(rangs.every((r) => r >= 0)).toBe(true);
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);
  });

  it("un challenge : titre, « En cours », ses dates, UNE ligne de montant, « Voir le challenge »", async () => {
    const html = await rendre();
    const c = texte(carte(html, "c1"));
    expect(c).toContain("Challenge inventé 1");
    expect(c).toContain("En cours");
    expect(c).toContain("Du 1ᵉʳ janvier au 31 janvier 2027");
    expect(c.match(/€/g)).toHaveLength(1);
    expect(c).toContain("30 €");
    expect(c).toContain("Voir le challenge");
    expect(carte(html, "c1")).toContain(`href="${BASE}/challenge"`);
    expect(texte(html)).not.toContain("Lire le règlement");
    expect(texte(html)).toContain("La participation reste libre. Le règlement fait foi.");
  });

  it("la ligne de montant est celle du premier niveau pas encore atteint", async () => {
    pp.challenges = [
      challenge(1, {
        avancement: {
          challengeId: "c1",
          titre: "x",
          typeLigne: "marches",
          periode: { debutLe: "2027-01-01", finLe: "2027-01-31", libelle: null, close: false },
          releve: { nombre: 1, lignes: [] },
          marches: [{ marche: 1, seuil: 1, montantHtCents: 3000, etat: "atteinte" }],
          prime: { etat: "enregistree" },
          totalEnregistreHtCents: 3000,
          cumulMention: false,
        },
      }),
    ];
    const c = texte(carte(await rendre(), "c1"));
    expect(c).toContain("70 €");
    expect(c).not.toContain("30 €");
    expect(c.match(/€/g)).toHaveLength(1);
  });

  it("les règlements passés quittent l'accueil", async () => {
    const html = await rendre();
    expect(html).not.toContain(`${BASE}/challenge/reglements`);
  });

  it("« Demandes reçues » : seulement s'il y en a", async () => {
    h.rappel = true;
    const lien = async () => /Demandes reçues →/.test(texte(await rendre()));
    expect(await lien()).toBe(false);
    dem.liste = [{ id: "d1" }];
    expect(await lien()).toBe(true);
  });

  it("page web en ligne : une ligne, sans les trois étapes", async () => {
    const html = await rendre();
    const bloc = /data-etat-page-web[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    expect(bloc).toContain("data-page-en-ligne");
    expect(bloc).not.toContain("data-etat-etape");
    expect(texte(bloc)).toContain("Voir ma page");
  });
});

// ── La mesure du vide, dans un vrai navigateur ──────────────────────────────────────────────────────
// Sans Chromium installé (morceaux de couverture de la CI), la mesure est SAUTÉE, jamais réputée verte.
// `CHROMIUM_PATH` : un Chromium déjà installé, quand sa version n'est pas celle de Playwright.
const navigateur: Browser | null = await chromium
  .launch(
    process.env["CHROMIUM_PATH"] ? { executablePath: process.env["CHROMIUM_PATH"] } : undefined,
  )
  .catch(() => null);

/** Le vide le plus haut : hors des blocs (colonne par colonne), puis à l'intérieur de chaque bloc. */
function mesurer(): { page: number; bloc: number; ou: string } {
  const racine = document.querySelector<HTMLElement>("[data-accueil-v10]")!;
  const visible = (r: DOMRect) => r.width > 1 && r.height > 1;
  const boites: DOMRect[] = [];
  const peintes: DOMRect[] = [];
  const marcheur = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  for (let n = marcheur.nextNode(); n; n = marcheur.nextNode()) {
    if (!n.textContent?.trim() || n.parentElement!.closest(".sr-only")) continue;
    const plage = document.createRange();
    plage.selectNodeContents(n);
    peintes.push(...[...plage.getClientRects()].filter(visible));
  }
  for (const e of racine.querySelectorAll<HTMLElement>("*")) {
    const r = e.getBoundingClientRect();
    if (!visible(r)) continue;
    if (e.classList.contains("sb-bloc")) boites.push(r);
    else if (
      e.matches("img, svg, button, input") ||
      getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)" ||
      getComputedStyle(e).borderTopWidth !== "0px"
    )
      peintes.push(r);
  }
  const trou = (haut: number, bas: number, rects: DOMRect[]) => {
    let fin = haut;
    let max = 0;
    for (const r of [...rects].sort((a, b) => a.top - b.top)) {
      max = Math.max(max, Math.min(r.top, bas) - fin);
      fin = Math.max(fin, Math.min(r.bottom, bas));
    }
    return Math.max(max, bas - fin);
  };
  const tout = [...boites, ...peintes];
  const cadre = racine.getBoundingClientRect();
  const basPage = Math.max(...tout.map((r) => r.bottom));
  let page = 0;
  const ou: string[] = [];
  for (let x = cadre.left + 12; x < cadre.right - 12; x += 24) {
    const h = trou(
      cadre.top,
      basPage,
      // Bande de 48 px : la gouttière entre deux cartes n'est pas un trou.
      tout.filter((r) => r.left <= x + 24 && r.right >= x - 24),
    );
    if (h > 120) ou.push(`colonne x=${Math.round(x)} : ${Math.round(h)}`);
    page = Math.max(page, h);
  }
  let bloc = 0;
  for (const b of boites) {
    const h = trou(
      b.top,
      b.bottom,
      peintes.filter(
        (r) =>
          r.left >= b.left - 1 && r.right <= b.right + 1 && r.bottom > b.top && r.top < b.bottom,
      ),
    );
    if (h > 120) ou.push(`bloc y=${Math.round(b.top)} x=${Math.round(b.left)} : ${Math.round(h)}`);
    bloc = Math.max(bloc, h);
  }
  return { page: Math.round(page), bloc: Math.round(bloc), ou: ou.join(" | ") };
}

describe.runIf(navigateur !== null)(
  "Accueil à 1440 px : aucun vide de plus de 120 px de haut",
  () => {
    let css = "";
    async function feuille(): Promise<string> {
      if (css) return css;
      const racine = process.cwd();
      const entrees = ["src/app/globals.css", "src/app/apporteur/espace-apporteur.css"];
      const source = entrees.map((f) => `@import "${join(racine, f)}";`).join("\n");
      css = (await postcss([tailwind()]).process(source, { from: join(racine, "src/app/x.css") }))
        .css;
      expect(readFileSync(join(racine, entrees[1]!), "utf8").length).toBeGreaterThan(0);
      return css;
    }
    async function vide() {
      const html = renderToStaticMarkup(await Page({ params }));
      const page = await navigateur!.newPage({ viewport: { width: 1440, height: 900 } });
      await page.setContent(
        `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${await feuille()}</style></head><body>${html}</body></html>`,
      );
      const m = await page.evaluate(mesurer);
      if (process.env["CAPTURE_VIDE"])
        await page.screenshot({ path: process.env["CAPTURE_VIDE"], fullPage: true });
      await page.close();
      return m;
    }

    const combinaisons = [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3, 4].map((e) => [c, e] as const));
    it.each(combinaisons)(
      "%i challenge(s), %i entreprise(s)",
      async (c, e) => {
        h.declarations = Array.from({ length: e }, (_, i) => entreprise(i + 1));
        pp.challenges = Array.from({ length: c }, (_, i) => challenge(i + 1));
        const m = await vide();
        expect(m.page, m.ou).toBeLessThanOrEqual(120);
        expect(m.bloc, m.ou).toBeLessThanOrEqual(120);
      },
      60_000,
    );

    it("le premier jour : aucune entreprise, contresigné hier", async () => {
      h.declarations = [];
      h.dossier = { ...SIGNE, signeParSocieteAt: new Date("2027-01-09T10:00:00Z") };
      pp.challenges = [];
      h.htCents = null;
      h.verseTotal = 0;
      const m = await vide();
      expect(m.page, m.ou).toBeLessThanOrEqual(120);
      expect(m.bloc, m.ou).toBeLessThanOrEqual(120);
    }, 60_000);
  },
);

// I10 : au petit téléphone, « 500,00 € HT » reste sur une ligne, et la phrase passe dessous.
describe.runIf(navigateur !== null)("le premier montant de l'accueil, au téléphone", () => {
  it.each([
    [320, 50000],
    [390, 50000],
    [320, 1234500],
    [390, 1234500],
  ])(
    "%i px, %i centimes : montant d'un seul tenant, sans déborder",
    async (largeur, cents) => {
      h.htCents = cents;
      const html = renderToStaticMarkup(await Page({ params }));
      const racine = process.cwd();
      const source = ["src/app/globals.css", "src/app/apporteur/espace-apporteur.css"]
        .map((f) => `@import "${join(racine, f)}";`)
        .join("\n");
      const { css } = await postcss([tailwind()]).process(source, {
        from: join(racine, "src/app/x.css"),
      });
      const page = await navigateur!.newPage({ viewport: { width: largeur, height: 800 } });
      await page.setContent(
        `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${css}</style></head><body>${html}</body></html>`,
      );
      const m = await page.evaluate(() => {
        const montant = document.querySelector<HTMLElement>("[data-activite] .sb-montant")!;
        const plage = document.createRange();
        plage.selectNodeContents(montant);
        const lignes = [...plage.getClientRects()].filter((r) => r.width > 1);
        const hauteur =
          Math.max(...lignes.map((r) => r.bottom)) - Math.min(...lignes.map((r) => r.top));
        const phrase = document.querySelector<HTMLElement>("[data-activite] .sb-tete-bas > p");
        const bloc = montant.closest(".sb-bloc")!.getBoundingClientRect();
        return {
          hauteur,
          taille: parseFloat(getComputedStyle(montant).fontSize),
          debord: Math.max(...lignes.map((r) => r.right)) - bloc.right,
          dessous: phrase
            ? phrase.getBoundingClientRect().top >= montant.getBoundingClientRect().bottom - 1
            : null,
        };
      });
      await page.close();
      expect(m.hauteur).toBeLessThan(m.taille * 1.6);
      expect(m.debord).toBeLessThanOrEqual(0);
      expect(m.dessous).toBe(true);
    },
    60_000,
  );
});

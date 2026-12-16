// Lot 4 : « Commissions », « Stats », « Factures » en vue administrateur (LECTURE SEULE).
// Chaque garde est testée des deux côtés : en mode console elle tient, en mode apporteur
// le même motif TROUVE bien un lien : si l'on retire la garde, la vue console rougit.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useParams: () => ({}), notFound: () => {} }));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { StatsEspaceVue } from "@/features/apporteurs-reseau/stats-espace";

import type { ContexteEspace } from "../contexte";
import { VueFactures } from "../VueFactures";
import { VueMesCommissions } from "../VueMesCommissions";
import { VueStats } from "../VueStats";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-secret-de-l-apporteur";
const APPORTEUR: ContexteEspace = {
  mode: "apporteur",
  id: ID,
  jeton: JETON,
  base: `/apporteur/dossier/${ID}/${JETON}`,
};
const CONSOLE: ContexteEspace = {
  mode: "console",
  id: ID,
  base: `/fr/admin-x/apporteurs/${ID}/espace`,
};
const dossier = { id: ID, prenom: "Marie" };

const releves = [
  { numero: "AXI-REL-2026-0003", periode: "2026-10", rang: 0 },
  { numero: "AXI-REL-2026-0004", periode: "2026-11", rang: 1 },
] as never;

const vueCommissions: EspaceCommissionsVue = {
  entreprises: [
    {
      cle: "e0",
      denomination: "MENUISERIE DURAND",
      presenteeLe: new Date("2026-10-03T08:00:00Z"),
      etat: "reservee",
      reserveeJusquAu: new Date("2026-12-01T12:00:00Z"),
      jusquAu: new Date("2026-12-01T12:00:00Z"),
      valideeLe: new Date("2026-10-12T08:00:00Z"),
      commissions: [
        {
          cle: "c0",
          nature: "Formation générale, 1 jour",
          montantCents: 50_000,
          etat: "facturee",
          numeroFacture: "AXI-APP-2026-0014",
          factureLe: new Date("2026-11-18T09:00:00Z"),
          echeanceLe: new Date("2026-12-18T12:00:00Z"),
          verseeLe: null,
          numeroAvoir: null,
        },
      ],
    },
  ],
  horsEntreprise: [],
  virements: [
    {
      numero: "AXI-APP-2026-0014",
      factureLe: new Date("2026-11-18T09:00:00Z"),
      echeanceLe: new Date("2026-12-18T12:00:00Z"),
      regime: "assujetti",
      montants: { htCents: 50_000, tvaCents: 10_000, ttcCents: 60_000 },
    },
  ],
  pieces: [
    { numero: "AXI-APP-2026-0014", genre: "facture", le: new Date("2026-11-18T09:00:00Z") },
    { numero: "AXI-APP-2026-0011", genre: "avoir", le: null },
  ],
  tronque: false,
} as never;

const vueStats: StatsEspaceVue = {
  periode: 6,
  mois: [
    { cle: "2026-10", libelle: "oct.", verseCents: 50_000, declarees: 2 },
    { cle: "2026-11", libelle: "nov.", verseCents: 0, declarees: 1 },
  ],
  entonnoir: { declarees: 3, validees: 2, reglees: 1, versees: 1 },
  parType: [{ libelle: "Formation", cents: 50_000, nombre: 1 }],
  verseCentsPeriode: 50_000,
  maxVerseCents: 50_000,
  maxDeclarees: 2,
  tronque: false,
  vide: false,
} as never;

const rendus = (ctx: ContexteEspace) => ({
  commissions: renderToStaticMarkup(
    <VueMesCommissions
      dossier={dossier}
      contexte={ctx}
      vue={vueCommissions}
      releves={releves}
      sousContrat
    />,
  ),
  commissionsResilie: renderToStaticMarkup(
    <VueMesCommissions
      dossier={dossier}
      contexte={ctx}
      vue={vueCommissions}
      releves={releves}
      sousContrat={false}
    />,
  ),
  stats: renderToStaticMarkup(
    <VueStats dossier={dossier} contexte={ctx} vue={vueStats} periode={6} />,
  ),
  factures: renderToStaticMarkup(
    <VueFactures dossier={dossier} contexte={ctx} vue={vueCommissions} releves={releves} />,
  ),
});
const NOMS = ["commissions", "commissionsResilie", "stats", "factures"] as const;
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const hrefs = (html: string) => [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);
const PDF = /\/(contrat|releves\/|factures\/|charte|livret|guide|fiche-commissions|commissions$)/;

let console_: ReturnType<typeof rendus>;
let apporteur: ReturnType<typeof rendus>;
beforeEach(() => {
  console_ = rendus(CONSOLE);
  apporteur = rendus(APPORTEUR);
});

describe.each(NOMS)("vue %s en mode console", (nom) => {
  it("aucun formulaire, aucun champ, aucun bouton", () => {
    expect(console_[nom]).not.toMatch(/<form|<input|<button|<select|<textarea/);
  });
  it("aucun jeton, aucun chemin de l'espace de l'apporteur", () => {
    expect(console_[nom]).not.toContain(JETON);
    expect(console_[nom]).not.toContain('name="jeton"');
    expect(console_[nom]).not.toContain("/apporteur/dossier/");
  });
  it("aucun lien vers un document ou une page hors menu", () => {
    expect(hrefs(console_[nom]).filter((h) => PDF.test(h))).toEqual([]);
  });
  it("tous les liens restent sous la route console", () => {
    for (const h of hrefs(console_[nom]))
      expect(h.startsWith("#") || h.startsWith(CONSOLE.base)).toBe(true);
  });
  it("aucune déconnexion", () => {
    expect(texte(console_[nom])).not.toContain("Se déconnecter");
  });
});

describe("les gardes discriminent : en mode apporteur, les mêmes motifs trouvent des liens", () => {
  it("commissions : PDF des factures, relevés, grille, jeton", () => {
    const h = hrefs(apporteur.commissions);
    expect(h).toContain(`${APPORTEUR.base}/factures/AXI-APP-2026-0014`);
    expect(h).toContain(`${APPORTEUR.base}/releves/AXI-REL-2026-0003`);
    expect(h).toContain(`${APPORTEUR.base}/commissions`);
    expect(apporteur.commissions).toContain('name="jeton"');
  });
  it("factures : PDF des factures et relevés", () => {
    const h = hrefs(apporteur.factures);
    expect(h).toContain(`${APPORTEUR.base}/factures/AXI-APP-2026-0011`);
    expect(h).toContain(`${APPORTEUR.base}/releves/AXI-REL-2026-0004`);
  });
  it("stats : le sélecteur de période est sous l'espace de l'apporteur", () => {
    expect(hrefs(apporteur.stats)).toContain(`${APPORTEUR.base}/stats?mois=3`);
  });
  it("le motif de document attrape bien ces liens", () => {
    expect(hrefs(apporteur.factures).some((h) => PDF.test(h))).toBe(true);
    expect(hrefs(apporteur.commissions).some((h) => PDF.test(h))).toBe(true);
  });
});

describe("mêmes données qu'en mode apporteur", () => {
  it("les montants, numéros et chiffres sont identiques", () => {
    for (const nom of NOMS) {
      for (const mot of [
        "AXI-APP-2026-0014",
        "AXI-REL-2026-0003",
        "500,00 €",
        "MENUISERIE DURAND",
      ]) {
        if (texte(apporteur[nom]).includes(mot)) expect(texte(console_[nom])).toContain(mot);
      }
    }
    expect(texte(console_.commissions)).toContain("500,00 €");
    expect(texte(console_.stats)).toContain("Versé sur la période");
    expect(texte(console_.stats)).toContain("500,00 €");
  });
  it("les liens de document sont du texte, avec la mention", () => {
    expect(console_.factures).toContain("data-lien-inerte");
    expect(texte(console_.factures)).toContain("Télécharger le PDF (lien actif pour l'apporteur)");
    expect(texte(console_.commissions)).toContain("(lien actif pour l'apporteur)");
  });
  it("le sélecteur de période de la console reste sous la route console", () => {
    expect(hrefs(console_.stats)).toContain(`${CONSOLE.base}/stats?mois=3`);
  });
});

describe("aucun calcul d'argent ni écriture dans les vues", () => {
  const dir = join(__dirname, "..");
  it.each(["VueMesCommissions", "VueStats", "VueFactures", "SectionRelevesVue"])(
    "%s n'importe ni action serveur, ni lecteur de base, ni signature d'URL",
    (f) => {
      const src = readFileSync(join(dir, `${f}.tsx`), "utf8");
      expect(src).not.toMatch(
        /from "[^"]*(\/actions[^"]*|\/prisma|\/donnees|\/espace-commissions|\/stats-espace-lecture|\/r2[^"]*)"/,
      );
      expect(src).not.toMatch(/getSignedUrl|"use server"|"use client"|\.(update|create|delete)\(/);
    },
  );
});

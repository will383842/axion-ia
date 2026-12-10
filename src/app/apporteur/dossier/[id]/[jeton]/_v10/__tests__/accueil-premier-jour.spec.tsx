// DS-4 : l'Accueil V10, états « premier jour », « chargement » et « erreur » (écran E-02). Données FICTIVES.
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
  pageEnLigne: false,
  rdv: true,
  carte: null as string | null,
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
    verseCentsPeriode: 120000,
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
import { VueAccueilV10 } from "../VueAccueilV10";
import { AccueilChargement } from "../accueil/AccueilChargement";
import Chargement from "../../loading";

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
};
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
const principal = (html: string) => /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? "";
const rendre = async () => renderToStaticMarkup(await Page({ params }));

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = SIGNE;
  h.declarations = [];
  h.avenant = null;
  h.vigilance = false;
  h.rappel = false;
  h.fin = null;
  h.encart = null;
  h.htCents = 100000;
  h.verses = [0, 0, 0, 0, 0, 0];
  h.pageEnLigne = false;
  h.rdv = false;
  h.carte = null;
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  process.env.APPORTEUR_CARTE_VISITE_ENABLED = "true";
  process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
  delete process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED;
});
afterEach(() => {
  for (const k of [
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_CARTE_VISITE_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_ESPACE_V10_PILOTES",
    "APPORTEUR_ESPACE_DEMARRAGE_ENABLED",
  ])
    delete process.env[k];
});

describe("Accueil V10 : choix de l'état", () => {
  it("sans déclaration : « Bienvenue <prénom> » et l'état premier jour", async () => {
    const html = await rendre();
    expect(texte(principal(html))).toContain("Bienvenue Camille");
    expect(texte(principal(html))).not.toContain("Bonjour Camille");
    expect(principal(html)).toContain("data-premier-jour-v10");
  });
  it("avec des déclarations : « Bonjour <prénom> », pas d'état premier jour", async () => {
    h.declarations = [
      {
        id: "a",
        denomination: "Garage du Pont",
        recueAt: new Date("2026-11-02T10:00:00Z"),
        etat: "a_l_etude",
        jusquAu: null,
        prestation: null,
        horsGrille: false,
      },
    ];
    const html = await rendre();
    expect(texte(principal(html))).toContain("Bonjour Camille");
    expect(html).not.toContain("data-premier-jour-v10");
  });
});

describe("Accueil V10 : premier jour", () => {
  it("trois raccourcis : fiche Journée IA, ma carte, déclarer ma première entreprise", async () => {
    const html = principal(await rendre());
    const t = texte(html);
    expect(t).toContain("Imprimer la fiche Journée IA");
    expect(html).toContain(`href="${BASE}/supports/fiche/journee-ia/pdf"`);
    expect(t).toContain("Télécharger ma carte");
    expect(html).toContain(`href="${BASE}/supports/carte/pdf?format=complet&amp;dl=1"`);
    expect(t).toContain("Déclarer ma première entreprise");
    expect(html).toContain(`href="${BASE}/entreprises#declarer"`);
  });
  it("fiches et carte éteintes : seul « Déclarer » reste", async () => {
    process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "false";
    process.env.APPORTEUR_CARTE_VISITE_ENABLED = "false";
    const html = principal(await rendre());
    expect(html).not.toContain("/supports/fiche/");
    expect(html).not.toContain("/supports/carte/");
    expect(texte(html)).toContain("Déclarer ma première entreprise");
  });
  it("activité vide : illustration en pointillé (SVG serveur) et une phrase", async () => {
    const html = principal(await rendre());
    const bloc = /data-activite-vide[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    expect(bloc).toContain("<svg");
    expect(bloc).toContain("stroke-dasharray");
    expect(bloc).toContain('aria-hidden="true"');
    expect(texte(bloc)).toContain("Vous n'avez encore déclaré aucune entreprise.");
  });
  it("l'équivalent restylé de « Votre premier jour » : mêmes liens que l'ancien accueil", async () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    const ancien = /data-premier-jour[\s\S]*?<\/section>/.exec(await rendre())?.[0] ?? "";
    const liensAncien = [...ancien.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(liensAncien.length).toBe(3);
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const html = principal(await rendre());
    const bloc = /data-premier-jour-liens[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    const liens = [...bloc.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(liens).toEqual(liensAncien);
    expect(texte(bloc)).toContain("Lisez votre guide de démarrage");
  });
  it("jamais « 0 sur 9 », « sur 9 », anneau ni décompte", async () => {
    const html = principal(await rendre());
    expect(texte(html)).not.toMatch(/sur 9|\d+ sur \d+|encore \d|jours restants|il vous reste/i);
    expect(html).not.toContain("data-anneau");
    expect(texte(html)).not.toContain("!");
  });
  it("la carte « Bien démarrer » est absente (emplacement prévu, DS-16), même interrupteur allumé", async () => {
    expect(principal(await rendre())).not.toContain("data-bien-demarrer");
    process.env.APPORTEUR_ESPACE_DEMARRAGE_ENABLED = "true";
    expect(principal(await rendre())).not.toContain("data-bien-demarrer");
  });
  it("le bloc « Pour démarrer » (DS-26) reste en tête, avant les raccourcis", async () => {
    const html = principal(await rendre());
    expect(html).toContain("data-pour-demarrer");
    expect(html.indexOf("data-pour-demarrer")).toBeLessThan(html.indexOf("data-premier-jour-v10"));
  });
  it("une seule action pleine en brique dans l'état premier jour", async () => {
    const html = principal(await rendre()).replace(
      /<section[^>]*data-pour-demarrer[\s\S]*?<\/section>/,
      "",
    );
    expect((html.match(/bg-terracotta /g) ?? []).length).toBeLessThanOrEqual(1);
  });
  it("aucune trace de challenge", async () => {
    h.encart = { titre: "Prime du mois", regle: "x" };
    const t = texte(principal(await rendre()));
    expect(t).not.toMatch(/Prime du mois|Présenter un contact|challenge|escalier|règlement/i);
  });
  it("vue administrateur : lecture seule, aucun lien d'action, aucun jeton", async () => {
    const base = "/fr/admin/apporteurs/" + ID + "/espace";
    const html = renderToStaticMarkup(
      await VueAccueilV10({
        dossier: SIGNE as never,
        contexte: { mode: "console", id: ID, base },
      }),
    );
    expect(html).toContain("data-premier-jour-v10");
    expect(html).not.toContain("<form");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("jeton");
    expect(html).not.toContain("/apporteur/dossier/");
    expect(html).not.toContain("/pdf");
    expect(html).not.toContain("#declarer");
    expect(texte(html)).toContain("Bienvenue Camille");
  });
});

describe("Accueil : interrupteur éteint = rendu de main inchangé", () => {
  it("l'ancien « Votre premier jour · 3 minutes », aucune marque V10", async () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    const html = await rendre();
    expect(html).toContain("data-premier-jour=");
    expect(texte(html)).toContain("Votre premier jour · 3 minutes");
    expect(texte(html)).toContain("Bonjour Camille");
    expect(html).not.toMatch(/data-premier-jour-v10|data-accueil-v10|data-chargement-v10/);
  });
  it("allumé pour un seul pilote : les autres gardent l'ancien rendu", async () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "autre-id";
    expect(await rendre()).not.toContain("data-premier-jour-v10");
    process.env.APPORTEUR_ESPACE_V10_PILOTES = ID;
    expect(await rendre()).toContain("data-premier-jour-v10");
  });
  it("loading.tsx ne rend rien de visible interrupteur éteint", () => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    expect(Chargement()).toBeNull();
    expect(renderToStaticMarkup(<>{Chargement()}</>)).toBe("");
  });
});

describe("Accueil V10 : chargement (squelette)", () => {
  it("loading.tsx rend le squelette interrupteur allumé", () => {
    expect(renderToStaticMarkup(<>{Chargement()}</>)).toContain("data-chargement-v10");
  });
  it("aucun texte, hauteurs fixes (CLS = 0), annoncé comme chargement", () => {
    const html = renderToStaticMarkup(<AccueilChargement />);
    expect(texte(html).trim()).toBe("");
    expect(html).toContain('aria-busy="true"');
    const blocs = html.match(/data-squelette="[^"]*"/g) ?? [];
    expect(blocs.length).toBeGreaterThanOrEqual(3);
    // chaque bloc du squelette a une hauteur fixe (classe h-* ou min-h-*), jamais « auto »
    for (const m of html.matchAll(/<div[^>]*data-squelette[^>]*>/g))
      expect(m[0]).toMatch(/\b(?:min-)?h-(?:\d|\[)/);
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<a ");
  });
  it("le mouvement est sous prefers-reduced-motion: no-preference seulement", () => {
    const html = renderToStaticMarkup(<AccueilChargement />);
    expect(html).not.toMatch(/(?<![:\w-])animate-pulse/);
    expect(html).toMatch(/motion-safe:animate-pulse/);
  });
});

describe("Accueil V10 : erreur", () => {
  it("« Un problème est survenu. » et « Réessayer » (lien vers la même adresse)", async () => {
    const { EtatErreur } = await import("../blocs/EtatErreur");
    const html = renderToStaticMarkup(<EtatErreur href={BASE} />);
    expect(texte(html)).toContain("Un problème est survenu.");
    expect(texte(html)).toContain("Réessayer");
    expect(html).toContain(`href="${BASE}"`);
    expect(html).toContain('role="alert"');
  });
});

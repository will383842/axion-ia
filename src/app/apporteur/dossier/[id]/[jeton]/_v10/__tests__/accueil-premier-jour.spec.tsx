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
  verseTotal: 120000,
  pageEnLigne: false,
  rdv: true,
  carte: null as string | null,
}));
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

import { existsSync } from "node:fs";
import { join } from "node:path";
import Page from "../../page";
import { VueAccueilV10 } from "../VueAccueilV10";

const RACINE_JETON = join(__dirname, "..", "..");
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
  h.verseTotal = 120000;
  h.verses = [0, 0, 0, 0, 0, 0];
  h.pageEnLigne = false;
  h.rdv = false;
  h.carte = null;
  pp.challenges = null;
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

async function sansVirement(): Promise<void> {
  const { lireEspaceCommissions } = await import("@/features/apporteurs-reseau/espace-commissions");
  vi.mocked(lireEspaceCommissions).mockResolvedValueOnce({
    entreprises: [],
    horsEntreprise: [],
    virements: [],
    pieces: [],
    tronque: false,
  } as never);
}

const MESSAGE =
  "Bonjour, je connais Axion-IA.com, qui aide les entreprises à bien se servir de l'IA. Voulez-vous qu'ils vous écrivent de ma part ? Si cela ne vous parle pas, aucun souci.";
const UNE_DECLARATION = {
  id: "a",
  denomination: "Garage du Pont",
  recueAt: new Date("2026-12-02T10:00:00Z"),
  etat: "a_l_etude",
  jusquAu: null,
  prestation: null,
  horsGrille: false,
};
const desEntites = (x: string) => x.replace(/&#x27;/g, "'").replace(/&amp;/g, "&");

/** Une « Premiers pas » de la personne, telle que la lecture la rend. Montants et dates inventés. */
const premiersPas = (p: Record<string, unknown> = {}, vue: Record<string, unknown> = {}) => ({
  genre: "premiers_pas",
  vue: {
    id: "c-pp",
    titre: "Premiers pas essai",
    produit: "journee-ia",
    seuil: 1,
    primeHtCents: 12300,
    debutLe: "2026-11-01",
    finLe: "2027-12-31",
    paiementJusquAu: null,
    affiche: null,
    ...vue,
  },
  moment: "en_cours",
  arreteLe: null,
  aujourdhui: "2026-12-10",
  paliers: [
    { marche: 1, seuil: 1, montantHtCents: 12300 },
    { marche: 2, seuil: 2, montantHtCents: 45600 },
  ],
  acceptation: { demandee: false },
  aAccepter: false,
  avancement: {
    challengeId: "c-pp",
    titre: "x",
    typeLigne: "marches",
    periode: { debutLe: "2026-12-01", finLe: "2027-03-30", libelle: null, close: false },
    releve: { nombre: 0, lignes: [] },
    marches: [],
    prime: null,
    totalEnregistreHtCents: null,
    cumulMention: false,
  },
  recompenses: [],
  replie: false,
  ...p,
});
const prime = (html: string) => /data-premiere-prime[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";

describe("Accueil V10 : quand est-ce le premier jour", () => {
  afterEach(() => vi.useRealTimers());
  // Contresigné le 1er décembre 2026 à 23 h 30 à Paris : jour civil 1er décembre.
  const SIGNE_LE = new Date("2026-12-01T22:30:00Z");
  async function le(instant: string, signeLe: Date | null = SIGNE_LE) {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(instant));
    h.dossier = { ...SIGNE, signeParSocieteAt: signeLe };
    return principal(await rendre());
  }

  it.each([
    ["jour 0", "2026-12-01T22:45:00Z"],
    ["jour 30, à 23 h 59 de Paris", "2026-12-31T22:59:00Z"],
  ])("%s : « Bienvenue »", async (_n, instant) => {
    const html = await le(instant);
    expect(texte(html)).toContain("Bienvenue Camille");
    expect(html).toContain("data-premier-jour-v10");
  });
  it("jour 31, dès minuit à Paris : l'accueil normal « Bonjour »", async () => {
    const html = await le("2026-12-31T23:01:00Z");
    expect(texte(html)).toContain("Bonjour Camille");
    expect(html).not.toContain("data-premier-jour-v10");
  });
  it("sans contresignature : premier jour", async () => {
    expect(await le("2027-06-01T10:00:00Z", null)).toContain("data-premier-jour-v10");
  });
  it("première déclaration, dès le jour 0 : l'accueil normal", async () => {
    h.declarations = [UNE_DECLARATION];
    const html = await le("2026-12-01T22:45:00Z");
    expect(texte(html)).toContain("Bonjour Camille");
    expect(html).not.toContain("data-premier-jour-v10");
  });

  it("trois mois sans rien : accueil normal sans bloc vide ni « 0 »", async () => {
    await sansVirement();
    h.verseTotal = 0;
    pp.challenges = [];
    const html = await le("2027-03-05T10:00:00Z");
    const t = texte(html);
    expect(t).toContain("Bonjour Camille");
    expect(t).toContain("Mes entreprises en cours");
    expect(t).toContain("Vos entreprises s'afficheront ici.");
    const bloc = /data-entreprises-a-venir[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    expect(bloc).toContain(`href="${BASE}/entreprises#declarer"`);
    expect(bloc).toContain("min-h-[48px]");
    expect(t).not.toMatch(/Aucun virement|Mon activité en bref|Versé sur 12 mois|0 déclarée/);
    expect(t).not.toMatch(/Aucun challenge|Vous n'avez encore déclaré/);
    // Les supports prennent toute la largeur : pas de case vide à côté.
    expect(html).not.toContain("min-[1100px]:col-span-7");
    expect(html).not.toContain("min-[1100px]:col-span-5");
  });
  it("trois mois sans entreprise mais de l'argent : le montant reste montré", async () => {
    const t = texte(await le("2027-03-05T10:00:00Z"));
    expect(t).toContain("Prochain versement");
    expect(t).toContain("Versé sur 12 mois");
    expect(t).not.toMatch(/0 déclarée/);
  });
});

describe("Accueil V10 : premier jour", () => {
  it("tête sombre, tuile safran « Déclarer une entreprise » avec la vitrine", async () => {
    const html = principal(await rendre());
    expect(texte(html)).toContain("Bienvenue Camille");
    expect(texte(html)).toContain("Une seule personne suffit pour commencer.");
    const tuile = /<a[^>]*data-fond="safran"[\s\S]*?<\/a>/.exec(html)?.[0] ?? "";
    expect(tuile).toContain(`href="${BASE}/entreprises#declarer"`);
    expect(texte(tuile)).toContain("Déclarer une entreprise");
    expect(tuile).toContain("<svg");
    expect(html).toContain('data-fond="encre"');
  });
  it("« Comment commencer » : trois étapes, le message mot pour mot, sélectionnable", async () => {
    const html = principal(await rendre());
    const bloc = /data-comment-commencer[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    const etapes = [...bloc.matchAll(/<li[\s\S]*?<\/li>/g)].map((m) => texte(m[0]));
    expect(etapes).toHaveLength(3);
    expect(etapes[0]).toContain("Pensez à un dirigeant. Quelqu'un que vous connaissez déjà.");
    expect(etapes[1]).toContain("Écrivez-lui");
    expect(etapes[2]).toContain(
      "C'est oui ? Déclarez son entreprise avant son premier rendez-vous. Nous prenons le relais.",
    );
    // Le texte est dans la page, en clair : sans JavaScript, il se sélectionne à la main.
    const ecrit = /<p[^>]*data-message[^>]*>([\s\S]*?)<\/p>/.exec(bloc)?.[1] ?? "";
    expect(desEntites(ecrit)).toBe(MESSAGE);
    expect(bloc).toMatch(/<button[^>]*min-h-\[48px\][^>]*>Copier le message<\/button>/);
  });
  it("le bouton « Copier » reçoit exactement le message", async () => {
    const { BoutonCopier } = await import("../../ma-page/BoutonCopier");
    const { AccueilPremierJour } = await import("../accueil/AccueilPremierJour");
    const arbre = AccueilPremierJour({
      contexte: { mode: "apporteur", id: ID, jeton: "j", base: BASE },
    });
    const trouve: string[] = [];
    const parcourir = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(parcourir);
      if (!n || typeof n !== "object") return;
      const e = n as { type?: unknown; props?: Record<string, unknown> };
      if (e.type === BoutonCopier) trouve.push(String(e.props?.["texte"]));
      parcourir(e.props?.["children"]);
    };
    parcourir(arbre);
    expect(trouve).toEqual([MESSAGE]);
  });
  it("retirés : « Pour démarrer », raccourcis, activité vide, liste « Votre premier jour »", async () => {
    await sansVirement();
    const html = principal(await rendre());
    expect(html).not.toContain("data-pour-demarrer");
    expect(html).not.toContain("data-activite-vide");
    expect(html).not.toContain("data-premier-jour-liens");
    expect(texte(html)).not.toMatch(/Pour commencer|Votre premier jour|Mon activité/);
    expect(html).not.toMatch(/\/supports\/(fiche|flyer|carte)|\/guide/);
  });
  it("ce qui attend un geste et l'argent restent au-dessus de « Comment commencer »", async () => {
    h.avenant = { statut: "propose" };
    h.fin = { dernierJourLe: "31 janvier 2027" };
    h.dossier = { ...SIGNE, ibanSaisi: false };
    const html = principal(await rendre());
    const ici = html.indexOf("data-comment-commencer");
    for (const repere of ["data-a-faire", "Prochain versement", "31 janvier 2027"]) {
      expect(html.indexOf(repere)).toBeGreaterThan(-1);
      expect(html.indexOf(repere)).toBeLessThan(ici);
    }
  });

  it("« Votre première prime » : montant lu, dates de la personne, règlement", async () => {
    pp.challenges = [premiersPas()];
    const html = principal(await rendre());
    const bloc = prime(html);
    const t = texte(bloc).replace(/\u00a0/g, " ");
    expect(t).toContain("Votre première prime");
    expect(t).toContain("123 € HT");
    expect(t).toContain("Pour votre 1ʳᵉ Journée IA, en plus de la commission.");
    expect(t).toContain("entre le 1er décembre 2026 et le 30 mars 2027 et payée en entier");
    expect(t).not.toContain("456");
    expect(bloc).toContain(`href="${BASE}/challenge/reglement/c-pp"`);
    expect(bloc).toContain('data-fond="vert"');
    expect(html.indexOf("data-comment-commencer")).toBeLessThan(
      html.indexOf("data-premiere-prime"),
    );
    // La prime n'est pas redite par une seconde carte.
    expect(html).not.toContain('data-challenge="c-pp"');
  });
  it("le montant suit la base (aucun montant en dur)", async () => {
    pp.challenges = [premiersPas({ paliers: [{ marche: 1, seuil: 1, montantHtCents: 77700 }] })];
    expect(texte(prime(principal(await rendre())))).toMatch(/777\s€ HT/);
  });
  it.each([
    ["non publié ou éteint", null],
    ["aucun challenge", []],
    ["suspendu", [premiersPas({ suspenduLe: "2026-12-05" }, { suspendu: true })]],
    ["arrêté", [premiersPas({ arreteLe: "2026-12-05", moment: "fini" })]],
    ["paliers illisibles", [premiersPas({ paliers: null })]],
    ["relevé illisible", [premiersPas({ avancement: "indisponible" })]],
    [
      "premier niveau à plusieurs ventes",
      [premiersPas({ paliers: [{ marche: 1, seuil: 3, montantHtCents: 100 }] })],
    ],
  ])("prime %s : rien", async (_n, challenges) => {
    pp.challenges = challenges as unknown[] | null;
    const html = principal(await rendre());
    expect(html).toContain("data-comment-commencer");
    expect(html).not.toContain("data-premiere-prime");
    expect(texte(html)).not.toContain("Votre première prime");
  });
  it("une prime déjà enregistrée ou un avenant demandé : la carte entière reste", async () => {
    const base = premiersPas().avancement as Record<string, unknown>;
    for (const extra of [
      { prime: { etat: "validee" }, totalEnregistreHtCents: 12300 },
      { avenantRequis: true },
    ]) {
      pp.challenges = [premiersPas({ avancement: { ...base, ...extra } })];
      const html = principal(await rendre());
      expect(html).toContain('data-challenge="c-pp"');
      expect(html).not.toContain("data-premiere-prime");
    }
  });
  it("jamais « 0 sur 9 », anneau ni décompte, aucun point d'exclamation", async () => {
    pp.challenges = [premiersPas()];
    const html = principal(await rendre());
    expect(texte(html)).not.toMatch(/sur 9|\d+ sur \d+|encore \d|jours restants|il vous reste/i);
    expect(html).not.toContain("data-anneau");
    expect(texte(html)).not.toContain("!");
  });
  it("interrupteur des challenges éteint : aucune trace de challenge", async () => {
    h.encart = { titre: "Prime du mois", regle: "x" };
    const t = texte(principal(await rendre()));
    expect(t).not.toMatch(/Prime du mois|Présenter un contact|challenge|escalier|règlement/i);
  });
  it("vue administrateur : lecture seule, aucun lien d'action, aucun jeton", async () => {
    pp.challenges = [premiersPas()];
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
    // Main a remplacé « Votre premier jour » par le parcours en 3 étapes (PR 3566) : on garde le rendu de main.
    expect(html).not.toContain("data-premier-jour=");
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
});

describe("Accueil V10 : chargement (squelette)", () => {
  it("aucun loading.tsx à la racine [jeton] (il rendrait 200 au lieu de 404, interrupteur éteint)", () => {
    expect(existsSync(join(RACINE_JETON, "loading.tsx"))).toBe(false);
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

// Quelqu'un qui a déjà déclaré : son accueil ne change pas d'un caractère (instantané pris AVANT le lot 2b).
describe("Accueil V10 : déjà une déclaration, écran inchangé", () => {
  afterEach(() => vi.useRealTimers());
  it("même rendu qu'avant", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T09:00:00Z"));
    h.dossier = { ...SIGNE, signeParSocieteAt: new Date("2026-12-01T10:00:00Z") };
    h.declarations = [
      {
        id: "a",
        denomination: "Garage du Pont",
        recueAt: new Date("2026-12-02T10:00:00Z"),
        etat: "a_l_etude",
        jusquAu: null,
        prestation: null,
        horsGrille: false,
      },
    ];
    const html = principal(await rendre());
    await expect(html.replace(/></g, ">\n<")).toMatchFileSnapshot(
      "./__instantanes__/accueil-deja-declare.txt",
    );
  });
});

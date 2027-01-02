// DS-3 : l'Accueil V10 (écran E-02, aguerri) : aiguillage, mêmes lignes « À faire maintenant » et même
// prochain versement que l'ancien accueil, aucune trace de challenge, vue administrateur. Données FICTIVES.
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
  annonce: null as Record<string, unknown> | null,
  surLeSite: false,
  provisoire: false,
  adresseMuette: false,
  etatPage: null as string | null,
  eligible: true,
  pageIllisible: false,
  virementsEnPanne: false,
  virementsCoupes: false,
  /** Une vue entière, à la place de celle bâtie plus bas. */
  vueArgent: null as Record<string, unknown> | null,
  htCents: 100000 as number | null,
  factureLe: new Date("2026-12-20T10:00:00Z"),
  prime: false,
  verses: [0, 20000, 0, 50000, 50000, 0] as number[],
  pageEnLigne: false,
  carte: null as string | null,
  affiche: true,
  appel: { attendUnGeste: false, rubrique: false },
  demandesAppel: [] as unknown[],
  avenantAppel: null as "attend" | "accepte" | null,
  email: null as { adresseMasquee: string; enAttente: null } | null,
  lecturesDe: [] as string[],
  verse: { net: 120000, brut: 120000, reprises: 0 },
  gele: false,
}));
vi.mock("@/features/apporteurs-reseau/virement-compte", () => ({
  gelDe: vi.fn(async () => (h.gele ? { id: "d1" } : null)),
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => h.affiche,
}));
vi.mock("../../demandes/lecture-accueil-appel", () => ({
  lireAccueilAppel: vi.fn(async (id: string) => {
    h.lecturesDe.push(id);
    return h.appel;
  }),
}));
vi.mock("../../avenant-appel/EncartAvenantAppel", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../avenant-appel/EncartAvenantAppel")>()),
  lireEtatEncartAvenantAppel: vi.fn(async (id: string) => {
    h.lecturesDe.push(id);
    return h.avenantAppel;
  }),
}));
vi.mock("../../changement-email-lecture", () => ({ lireVueEmail: vi.fn(async () => h.email) }));
vi.mock("../../actions-email", () => ({
  demanderChangementEmailAction: Object.assign(vi.fn(), {
    $$FORM_ACTION: () => ({ action: "/__email" }),
  }),
  annulerChangementEmailAction: Object.assign(vi.fn(), {
    $$FORM_ACTION: () => ({ action: "/__annuler" }),
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurAvenant: { findFirst: vi.fn(async () => h.avenant) } },
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => true,
  lireVuePageEquipeV2: async () => ({
    eligible: true,
    etat: "apercu_pret",
    slug: "camille",
    aUnePhoto: true,
    motifPhoto: null,
    prenom: "Camille",
    brouillon: null,
  }),
  lireVuePageEquipe: async () => {
    if (h.pageIllisible) throw new Error("panne fictive");
    return {
      eligible: h.eligible,
      etat: h.etatPage ?? (h.pageEnLigne ? "en_ligne" : "aucune"),
      slug: "camille",
      aUnePhoto: true,
      motifPhoto: null,
      prenom: "Camille",
    };
  },
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", () => ({
  surLeSiteProposable: vi.fn(async (id: string) => h.surLeSite && id === h.dossier["id"]),
  pageProvisoireEnLigne: vi.fn(async (id: string) => h.provisoire && id === h.dossier["id"]),
  slugPageProvisoireEnLigne: vi.fn(async (id: string) =>
    h.provisoire && !h.adresseMuette && id === h.dossier["id"] ? "camille" : null,
  ),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: vi.fn(async () => false),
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
  lireAnnonceChallenge: vi.fn(async () => h.annonce),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async () => {
    if (h.virementsEnPanne) throw new Error("panne fictive");
    if (h.vueArgent) return h.vueArgent;
    return {
      entreprises: [],
      horsEntreprise: [],
      virementsIndisponibles: h.virementsCoupes,
      ...(h.gele ? { virementsGeles: "confirmee" } : {}),
      virements: h.virementsCoupes
        ? []
        : [
            {
              numero: "V1",
              factureLe: h.factureLe,
              echeanceLe: new Date("2027-01-15T10:00:00Z"),
              ...(h.prime ? { prime: true } : {}),
              montants:
                h.htCents === null
                  ? null
                  : { htCents: h.htCents, tvaCents: null, ttcCents: h.htCents },
            },
          ],
      pieces: [],
      tronque: h.virementsCoupes,
    };
  }),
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
    verseCentsPeriode: h.verse.net,
    verseBrutCentsPeriode: h.verse.brut,
    reprisesCentsPeriode: h.verse.reprises,
    maxVerseCents: 50000,
    maxDeclarees: 2,
    tronque: false,
    vide: false,
  })),
  lireProchainRendezVous: vi.fn(async () => ({
    denomination: "Garage du Pont",
    le: new Date("2026-12-20T09:00:00Z"),
  })),
}));
vi.mock("../../demandes/lecture", () => ({
  lireAccueilDemandes: vi.fn(async () => ({ fenetreOuverte: h.rappel, lien: h.rappel })),
  lireDemandesPourEspace: vi.fn(async (id: string) => {
    h.lecturesDe.push(id);
    return h.demandesAppel;
  }),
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
const vos = vi.hoisted(() => ({ lire: vi.fn() }));
vi.mock("../challenge/lecture", () => ({ lireVosChallenges: vos.lire }));
vi.mock("../../MonCompteBancaire", () => ({
  MonCompteBancaire: (p: { aConfirmer?: { titre: string } }) => (
    <div id="compte-mock">{p.aConfirmer?.titre}</div>
  ),
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async () => ({
    fin4: null,
    demandeId: null,
    etat: { etat: "absente" },
  })),
}));

import {
  pageProvisoireEnLigne,
  surLeSiteProposable,
} from "@/features/apporteurs-reseau/page-provisoire-espace";
import { lireSectionCompte } from "@/features/apporteurs-reseau/changement-iban-espace-lecture";
import { urlDossier } from "@/features/apporteurs-reseau/jeton";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";

import Page from "../../page";
import { VueAccueilV10 } from "../VueAccueilV10";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";

const BASE = `/apporteur/dossier/${ID}/jeton-valide`;
const params = Promise.resolve({ id: ID, jeton: "jeton-valide" });

const decl = (id: string, etat: string, nom: string) => ({
  id,
  denomination: nom,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: etat === "reservee" ? new Date("2027-05-02T10:00:00Z") : null,
  prestation: null,
  horsGrille: false,
});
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
const TROIS = [
  decl("a", "reservee", "Domaine des Coteaux"),
  decl("b", "a_l_etude", "Imprimerie Lumière"),
  decl("c", "reservee", "Garage du Pont"),
  decl("d", "reservee", "Quatrième Entreprise"),
];

/** Un règlement qui attend l'accord de la personne (lecture des challenges, simplifiée). */
const REGLEMENT_A_ACCEPTER = {
  vue: {
    id: "ch-9",
    titre: "Challenge essai",
    produit: "journee-ia",
    seuil: 1,
    primeHtCents: 12300,
    debutLe: "2027-01-01",
    finLe: "2027-01-31",
  },
  moment: "en_cours",
  arreteLe: null,
  aujourdhui: "2027-01-05",
  paliers: null,
  acceptation: { demandee: false },
  aAccepter: true,
  avancement: null,
  recompenses: [],
  replie: false,
};
/** L'argent d'une personne dont une prime attend sa facture. */
const vueAvecPrime = (sur: Record<string, unknown>) => ({
  entreprises: [],
  horsEntreprise: [
    { cle: "h0", nature: "Prime exceptionnelle", prime: true, etat: "facture_a_envoyer", ...sur },
  ],
  virements: [],
  pieces: [],
  tronque: false,
});

/** Contresigné depuis plus de 30 jours : sans entreprise, c'est l'accueil normal, plus le premier jour. */
const ANCIEN = { signeParSocieteAt: new Date("2025-01-01T10:00:00Z") };

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");
const principal = (html: string) => /<main[\s\S]*<\/main>/.exec(html)?.[0] ?? "";
const rendre = async () => renderToStaticMarkup(await Page({ params }));
/** Les lignes de « À faire maintenant » : texte et adresse, dans l'ordre. */
const lignesAFaire = (html: string): string[] => {
  const bloc = /data-a-faire[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
  return [...bloc.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
    const href = /href="([^"]*)"/.exec(m[1]!)?.[1] ?? "";
    return `${texte(m[1]!).trim().replace(/ →$/, "")} @ ${href}`;
  });
};

const JEUX: Array<[string, () => void]> = [
  ["avenant", () => (h.avenant = { statut: "propose" })],
  ["attestations", () => (h.vigilance = true)],
  ["compte bancaire", () => (h.dossier = { ...SIGNE, ibanSaisi: false })],
  ["rappel", () => (h.rappel = true)],
  ["préavis", () => (h.fin = { dernierJourLe: "31 janvier 2027" })],
  ["rien", () => {}],
];

beforeEach(() => {
  vi.clearAllMocks();
  h.dossier = SIGNE;
  h.declarations = TROIS;
  h.avenant = null;
  h.vigilance = false;
  h.rappel = false;
  h.fin = null;
  h.encart = null;
  h.htCents = 100000;
  h.factureLe = new Date("2026-12-20T10:00:00Z");
  h.prime = false;
  h.verses = [0, 20000, 0, 50000, 50000, 0];
  h.pageEnLigne = false;
  h.annonce = null;
  h.surLeSite = false;
  h.provisoire = false;
  h.adresseMuette = false;
  h.etatPage = null;
  h.eligible = true;
  h.pageIllisible = false;
  h.virementsEnPanne = false;
  h.virementsCoupes = false;
  h.vueArgent = null;
  h.carte = null;
  h.affiche = true;
  h.appel = { attendUnGeste: false, rubrique: false };
  h.demandesAppel = [];
  h.avenantAppel = null;
  h.email = null;
  h.lecturesDe = [];
  h.verse = { net: 120000, brut: 120000, reprises: 0 };
  h.gele = false;
  vos.lire.mockResolvedValue(null);
  process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "true";
  process.env.APPORTEUR_CARTE_VISITE_ENABLED = "true";
  delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
  delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
});
afterEach(() => {
  vi.useRealTimers();
  for (const k of [
    "APPORTEUR_SUPPORTS_FICHES_ENABLED",
    "APPORTEUR_CARTE_VISITE_ENABLED",
    "APPORTEUR_CHALLENGES_ESPACE_ENABLED",
    "APPORTEUR_ESPACE_V10_ENABLED",
    "APPORTEUR_ESPACE_V10_PILOTES",
  ])
    delete process.env[k];
});

describe("aiguillage de l'Accueil V10", () => {
  it("éteint : l'ancien rendu, sans marque V10", async () => {
    expect(await rendre()).not.toContain("data-accueil-v10");
  });
  it("allumé pour tous, ou identifiant pilote : l'Accueil V10", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    expect(await rendre()).toContain("data-accueil-v10");
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    process.env.APPORTEUR_ESPACE_V10_PILOTES = `autre, ${ID}`;
    expect(await rendre()).toContain("data-accueil-v10");
  });
  it("restreint, à vérifier, dossier en cours : l'ancienne vue, même allumé", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    for (const d of [
      { ...SIGNE, restreint: true },
      { ...SIGNE, statut: "a_verifier" },
      { ...SIGNE, statut: "dossier_en_cours" },
    ]) {
      h.dossier = d;
      expect(await rendre()).not.toContain("data-accueil-v10");
    }
  });
});

describe("résilié à qui l'on doit de l'argent : son contrat", () => {
  const lien = `href="${BASE}/contrat?dl=1"`;
  it.each([
    ["contrat signé en fichier", { statut: "resilie" }, "true", true],
    [
      "contrat signé sans fichier : pas de lien mort",
      { statut: "resilie", aContratSigne: false },
      "true",
      false,
    ],
    ["retiré du réseau", { statut: "signe" }, "true", false],
    ["nouvel espace éteint", { statut: "resilie" }, "", false],
  ])("%s", async (_n, plus, allume, attendu) => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = allume;
    h.dossier = { ...SIGNE, restreint: true, ...plus };
    expect((await rendre()).includes(lien)).toBe(attendu);
  });
});

describe("Accueil V10 : mêmes lignes « À faire maintenant » que l'ancien accueil", () => {
  for (const [nom, pose] of JEUX) {
    it(`jeu « ${nom} »`, async () => {
      pose();
      const ancien = lignesAFaire(await rendre());
      process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
      const nouveau = lignesAFaire(await rendre());
      // Le dépôt et le compte bancaire ont quitté le bas de l'Accueil : les lignes mènent à « Mes documents ».
      expect(nouveau).toEqual(
        ancien.map((l) =>
          l
            .replace("@ #depot", `@ ${BASE}/documents#depot`)
            .replace("@ #pieces-refusees", `@ ${BASE}/documents#depot`)
            .replace("@ #compte", `@ ${BASE}/documents#compte`),
        ),
      );
    });
  }
  it("trois lignes au plus, avenant d'abord", async () => {
    h.avenant = { statut: "propose" };
    h.vigilance = true;
    h.rappel = true;
    h.fin = { dernierJourLe: "31 janvier 2027" };
    h.dossier = { ...SIGNE, ibanSaisi: false };
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const l = lignesAFaire(await rendre());
    expect(l).toHaveLength(3);
    expect(l[0]).toContain("avenant");
  });
  it("règlement et facture : dits en premier, et ne font disparaître aucun geste qui bloque", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.appel = { attendUnGeste: true, rubrique: true };
    h.avenant = { statut: "propose" };
    h.vigilance = true;
    h.rappel = true;
    h.dossier = { ...SIGNE, ibanSaisi: false };
    vos.lire.mockResolvedValue([REGLEMENT_A_ACCEPTER]);
    h.vueArgent = vueAvecPrime({});
    const l = lignesAFaire(await rendre());
    expect(l.slice(1, 3)).toEqual([
      `Un règlement de challenge attend votre accord @ ${BASE}/challenge`,
      `Envoyez votre facture pour votre prime @ ${BASE}/mes-commissions`,
    ]);
    expect(l).toHaveLength(6);
    expect(l[3]).toContain("avenant");
    expect(l[4]).toContain("#depot");
    expect(l[5]).toContain("#compte");
  });
  it("facture refusée : « Refaites », jamais « Envoyez »", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.vueArgent = vueAvecPrime({ factureRefusee: { motif: "tva" } });
    expect(lignesAFaire(await rendre())).toEqual([
      `Refaites votre facture pour votre prime @ ${BASE}/mes-commissions`,
    ]);
  });
  it("règlement déjà accepté, facture déjà reçue : aucune ligne", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    vos.lire.mockResolvedValue([{ ...REGLEMENT_A_ACCEPTER, aAccepter: false }]);
    h.vueArgent = vueAvecPrime({ etat: "facture_a_controler" });
    expect(await rendre()).not.toContain("data-a-faire");
  });
  it("rien à faire : pas de bloc", async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    expect(await rendre()).not.toContain("data-a-faire");
  });
});

describe("Accueil V10 : l'argent dit comme sur « Mes commissions »", () => {
  const VUE = {
    entreprises: [],
    horsEntreprise: [],
    pieces: [],
    tronque: false,
    versementMensuel: {
      auDix: true,
      resume: [],
      prochain: { htCents: 123_400, quand: "Au plus tard le 10 janvier 2027." },
    },
    virements: [
      {
        numero: "AXI-APP-2026-0001",
        factureLe: new Date("2026-12-20T10:00:00Z"),
        echeanceLe: new Date("2027-01-10T10:00:00Z"),
        regime: "franchise_293b",
        duProchain: true,
        montants: { htCents: 100_000, tvaCents: null, ttcCents: 100_000 },
      },
    ],
  };
  const mesCommissions = () =>
    texte(
      renderToStaticMarkup(
        <VueMesCommissionsV10
          dossier={{ id: ID, prenom: "Camille" }}
          contexte={{ mode: "apporteur", id: ID, jeton: "jeton-valide", base: BASE }}
          vue={h.vueArgent as never}
          releves={[]}
          sousContrat
        />,
      ),
    );
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  });

  it("même montant et même date sur les deux écrans", async () => {
    h.vueArgent = VUE;
    for (const t of [texte(principal(await rendre())), mesCommissions()]) {
      expect(t).toMatch(/Prochain versement 1\s234,00 €/);
      expect(t).toContain("Au plus tard le 10 janvier 2027.");
    }
  });

  it.each([
    ["a_confirmer", "Confirmez votre nouveau compte bancaire", "en attente de notre réponse"],
    ["confirmee", "en attente de notre réponse", "Confirmez votre nouveau compte bancaire"],
  ])(
    "gel « %s » : la même phrase sur les deux écrans, ni montant ni date",
    async (gel, dit, tu) => {
      h.vueArgent = { ...VUE, virementsGeles: gel };
      for (const t of [texte(principal(await rendre())), mesCommissions()]) {
        expect(t).toContain(dit);
        expect(t).not.toContain(tu);
        expect(t).not.toContain("Prochain versement");
        expect(t).not.toMatch(/1\s234,00|10 janvier 2027/);
      }
    },
  );

  it("premier jour avec un versement : montré sous la tête, sans « l'activité apparaîtra »", async () => {
    h.vueArgent = VUE;
    h.declarations = [];
    const html = principal(await rendre());
    expect(texte(html)).toMatch(/Prochain versement 1\s234,00 €/);
    expect(texte(html)).toContain("Au plus tard le 10 janvier 2027.");
    expect(html).toContain("data-activite=");
    expect(html).not.toContain("data-activite-vide");
  });

  it("premier jour, virements gelés : la phrase d'attente, ni montant ni date", async () => {
    h.vueArgent = { ...VUE, virementsGeles: "confirmee" };
    h.declarations = [];
    const t = texte(principal(await rendre()));
    expect(t).toContain("en attente de notre réponse");
    expect(t).not.toContain("Prochain versement");
    expect(t).not.toMatch(/1\s234,00|10 janvier 2027/);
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

describe("Accueil V10 : le contenu", () => {
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  });

  it("héros : Bonjour + prénom, une phrase, Déclarer une entreprise (1 geste)", async () => {
    const html = await rendre();
    expect(texte(principal(html))).toContain("Bonjour Camille");
    expect(texte(principal(html))).toContain(
      "Voici ce qui compte aujourd'hui pour vos entreprises.",
    );
    expect(principal(html)).toContain(`href="${BASE}/entreprises#declarer"`);
  });

  it("prochain versement : la même valeur que l'ancien accueil, jamais recalculée", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-26T09:00:00Z"));
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    const ancien = texte(await rendre());
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const montant = /Prochain virement : (.+? HT), le (\d{1,2} \S+ \d{4})/.exec(ancien);
    expect(montant).not.toBeNull();
    const html = await rendre();
    const t = texte(principal(html));
    expect(t).toContain("Mon activité en bref");
    expect(t).toContain(montant![1]!.replace(/ HT$/, ""));
    // Jamais un jour ferme : « au plus tard », comme « Mes commissions ».
    expect(t).toContain(`au plus tard le ${montant![2]!}`);
    // « HT » en petit : le montant géant tient sur une ligne au téléphone.
    expect(principal(html)).toMatch(/data-taille="geant">[^<]+€<small> HT<\/small>/);
    expect(principal(html)).toContain(`href="${BASE}/stats"`);
    expect(t).toContain("Voir mon activité");
  });

  it("échéance au-delà de la limite : aucune date, le libellé neutre", async () => {
    h.factureLe = new Date("2026-10-01T10:00:00Z");
    const t = texte(principal(await rendre()));
    expect(t).not.toContain("15 janvier 2027");
    expect(t).toContain("au plus tard 30 jours après l'encaissement");
  });

  it("prime : sa date vient du règlement, aucun jour écrit", async () => {
    h.prime = true;
    const t = texte(principal(await rendre()));
    expect(t).not.toContain("15 janvier 2027");
    expect(t).toContain("sa date est fixée par le règlement du challenge");
  });

  it("échéance : montrée le jour même, plus jamais le lendemain (jour de Paris)", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-01-15T22:30:00Z"));
    expect(texte(principal(await rendre()))).toContain("au plus tard le 15 janvier 2027");
    vi.setSystemTime(new Date("2027-01-15T23:30:00Z"));
    const t = texte(principal(await rendre()));
    expect(t).not.toContain("15 janvier 2027");
    expect(t).toContain("Aucune date de versement pour le moment.");
  });

  it("virement en vérification : le mot, aucun montant", async () => {
    h.htCents = null;
    const t = texte(principal(await rendre()));
    expect(t).toContain("En vérification");
  });

  it("aucun virement : la phrase de l'ancien accueil", async () => {
    const { lireEspaceCommissions } =
      await import("@/features/apporteurs-reseau/espace-commissions");
    vi.mocked(lireEspaceCommissions).mockResolvedValueOnce({
      entreprises: [],
      horsEntreprise: [],
      virements: [],
      pieces: [],
      tronque: false,
    } as never);
    expect(texte(principal(await rendre()))).toContain("Aucun virement prévu pour le moment.");
  });

  it("sparkline seulement s'il y a du versé", async () => {
    expect(principal(await rendre())).toContain("<svg");
    h.verses = [0, 0, 0, 0, 0, 0];
    const html = principal(await rendre());
    const activite = /Mon activité en bref[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    expect(activite).not.toContain("<svg");
  });

  it("trois entreprises en cours, « Réservée jusqu'au … », jamais de décompte", async () => {
    const t = texte(principal(await rendre()));
    expect(t).toContain("Mes entreprises en cours");
    expect(t).toContain("Domaine des Coteaux");
    expect(t).toContain("Garage du Pont");
    expect(t).not.toContain("Quatrième Entreprise");
    expect(t).toContain("Réservée jusqu'au 2 mai 2027");
    expect(t).not.toMatch(/encore \d|jours restants|il vous reste/i);
    expect(t).toContain("Voir toutes mes entreprises");
    expect(principal(await rendre())).toContain(`href="${BASE}/entreprises"`);
  });

  it("aucune entreprise, passé le premier jour : « Vos entreprises s'afficheront ici. »", async () => {
    h.dossier = { ...SIGNE, ...ANCIEN };
    h.declarations = [];
    await sansVirement();
    expect(texte(principal(await rendre()))).toContain("Vos entreprises s'afficheront ici.");
  });

  it("Pour mes clients : « Imprimer » mène au PDF de la fiche Journée IA (0 geste)", async () => {
    const html = principal(await rendre());
    expect(texte(html)).toContain("Mes supports");
    expect(html).toContain(`href="${BASE}/supports/fiche/journee-ia/pdf"`);
    expect(texte(html)).toContain("Imprimer");
  });

  it("flyer 2027 à la place de l'affiche : son PDF et sa vignette ; sans téléphone, l'affiche", async () => {
    vi.stubEnv("APPORTEUR_FLYERS_PRIX_ENABLED", "true");
    h.dossier = { ...SIGNE, telephone: "06 00 00 00 00" };
    let html = principal(await rendre());
    expect(html).toContain(`href="${BASE}/supports/flyer/journee-ia/pdf"`);
    expect(html).not.toContain("/supports/fiche/journee-ia/pdf");
    expect(html).toContain('src="data:image/webp;base64,');
    expect(texte(html)).toContain("Flyer La Journée IA");
    h.dossier = { ...SIGNE, telephone: null };
    html = principal(await rendre());
    expect(html).toContain(`href="${BASE}/supports/fiche/journee-ia/pdf"`);
    expect(html).not.toContain("/supports/flyer/");
    vi.unstubAllEnvs();
  });

  it("fiches éteintes : ni fiche, ni « Imprimer »", async () => {
    process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "false";
    const html = principal(await rendre());
    expect(html).not.toContain("/supports/fiche/");
  });

  it("« Télécharger ma carte », à côté de « Commander mes cartes et fiches »", async () => {
    const html = principal(await rendre());
    expect(texte(html)).toContain("Télécharger ma carte");
    expect(html).toContain(`href="${BASE}/supports/carte/pdf?format=complet&amp;dl=1"`);
    expect(html).toContain(`href="${BASE}/supports#bien-imprimer"`);
    expect(texte(html)).toContain("Commander mes cartes et fiches");
    process.env.APPORTEUR_CARTE_VISITE_ENABLED = "false";
    expect(texte(principal(await rendre()))).not.toContain("Télécharger ma carte");
  });

  it("Raccourcis : déclarer, imprimer une fiche, partager ma page seulement si elle est en ligne", async () => {
    let html = principal(await rendre());
    expect(texte(html)).toContain("Raccourcis");
    expect(texte(html)).toContain("Imprimer une fiche");
    expect(texte(html)).not.toContain("Partager ma page");
    h.pageEnLigne = true;
    html = principal(await rendre());
    expect(texte(html)).toContain("Partager ma page");
    expect(html).toContain(`href="${BASE}/ma-page"`);
  });

  it("« Écrire à l'équipe » mène à l'aide ; Nouveautés absente sans source", async () => {
    const html = principal(await rendre());
    expect(texte(html)).toContain("Écrire à l'équipe");
    expect(html).toContain(`href="${BASE}/aide"`);
    expect(texte(html)).not.toContain("Nouveautés");
  });

  it("ni dépôt ni compte bancaire sur l'Accueil : ils sont dans « Mes documents »", async () => {
    h.vigilance = true;
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const html = principal(await rendre());
    // Les ancres des e-mails : deux liens masqués (`:target`) vers « Mes documents », rien d'autre.
    for (const ancre of ["depot", "compte"]) {
      expect(html.match(new RegExp(`id="${ancre}"`, "g"))).toHaveLength(1);
      expect(html).toMatch(new RegExp(`<a id="${ancre}" href="${BASE}/documents#${ancre}"`));
    }
    expect(html).not.toContain('id="depot-mock"');
    expect(lignesAFaire(html).join()).toContain(`${BASE}/documents#depot`);
  });

  it("changement de compte en attente : le bloc partagé reçoit les textes du nouvel espace", async () => {
    vi.mocked(lireSectionCompte).mockResolvedValueOnce({
      fin4: "1234",
      demandeId: "d",
      etat: { etat: "a-confirmer" },
      demandeeAt: null,
      confirmeeAt: null,
    } as never);
    vi.stubEnv("APPORTEUR_CHANGEMENT_IBAN_ENABLED", "true");
    const html = await rendre();
    vi.unstubAllEnvs();
    expect(html).toContain("Confirmez votre nouveau compte bancaire");
  });

  it("deux boutons pleins au plus, aucun point d'exclamation", async () => {
    // Le bloc « Pour démarrer » (DS-26) porte ses propres gros boutons : il est compté à part.
    const html = principal(await rendre()).replace(
      /<section[^>]*data-pour-demarrer[\s\S]*?<\/section>/,
      "",
    );
    expect((html.match(/bg-terracotta /g) ?? []).length).toBeLessThanOrEqual(2);
    expect(texte(html)).not.toContain("!");
  });

  it("aucune trace de challenge, même avec un challenge publié", async () => {
    h.encart = { titre: "Prime du mois", regle: "x" };
    const html = await rendre();
    const t = texte(principal(html));
    expect(t).not.toMatch(
      /Prime du mois|Présenter un contact|challenge|escalier|règlement|origine des ventes/i,
    );
    expect(html).not.toMatch(/\/challenge/);
  });

  it("le menu garde les cinq entrées actuelles", async () => {
    const html = await rendre();
    for (const e of [
      "Accueil",
      "Mes entreprises",
      "Mes supports",
      "Mes commissions",
      "Mes documents",
    ])
      expect(texte(html)).toContain(e);
  });
});

describe("Accueil V10 : parité avec l'ancien accueil (PARITE-V10, lot DS-3)", () => {
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  });

  // La lecture rendrait un rendez-vous (mock) : l'accueil ne l'affiche plus, comme l'accueil actuel (PR 3495).
  // En base, `rendez_vous_at` n'est écrit qu'avec `validee_at`, que la lecture exclut : la ligne ne disait rien.
  it("aucune ligne « Prochain rendez-vous », ni sur l'ancien accueil ni sur le nouveau", async () => {
    expect(texte(principal(await rendre()))).not.toContain("Prochain rendez-vous");
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    expect(texte(principal(await rendre()))).not.toContain("Prochain rendez-vous");
  });

  it("encart « Demandes reçues » et lien : seulement si la fenêtre de rappel est ouverte", async () => {
    let html = principal(await rendre());
    expect(texte(html)).not.toContain("Une entreprise a écrit depuis votre page.");
    expect(texte(html)).not.toContain("Demandes reçues");
    h.rappel = true;
    h.demandesAppel = [{ id: "d1" }] as never;
    html = principal(await rendre());
    expect(texte(html)).toContain("Une entreprise a écrit depuis votre page.");
    expect(texte(html)).toContain("Voir la demande");
    expect(texte(html)).toContain("Demandes reçues");
    expect(html).toContain(`href="${BASE}/demandes"`);
  });

  it("phrase d'état datée des entreprises : « Terminée le … », « Validée, à vous jusqu'au … »", async () => {
    h.declarations = [
      { ...decl("v", "validee", "Entreprise Validée"), jusquAu: new Date("2027-03-01T10:00:00Z") },
    ];
    expect(texte(principal(await rendre()))).toContain("Protégée, à vous jusqu'au 1ᵉʳ mars 2027");
  });

  it("les terminées, expirées et non disponibles sortent des « en cours »", async () => {
    h.declarations = [
      {
        ...decl("t", "terminee", "Entreprise Terminée"),
        jusquAu: new Date("2027-01-02T10:00:00Z"),
      },
      decl("e", "expiree", "Entreprise Expirée"),
      decl("n", "non_disponible", "Entreprise Indisponible"),
      decl("r", "reservee", "Entreprise Réservée"),
    ];
    const t = texte(principal(await rendre()));
    expect(t).toContain("Entreprise Réservée");
    expect(t).not.toContain("Entreprise Terminée");
    expect(t).not.toContain("Entreprise Expirée");
    expect(t).not.toContain("Entreprise Indisponible");
    expect(t).not.toMatch(/Expirée jusqu'au/);
  });

  it("« Pour démarrer » après la tête (l'argent d'abord), trois étapes ; coche de la page en ligne", async () => {
    h.pageEnLigne = true;
    h.dossier = { ...SIGNE, ...ANCIEN };
    h.declarations = [];
    const html = principal(await rendre());
    expect(html).toContain("data-pour-demarrer");
    expect(html.indexOf("Voici ce qui compte")).toBeLessThan(html.indexOf("data-pour-demarrer"));
    expect((html.match(/data-etape=/g) ?? []).length).toBe(3);
    expect(/data-etape="page"[^>]*data-fait="oui"/.test(html)).toBe(true);
  });

  it("M-07 : page en ligne ET une entreprise déclarée : le bloc est replié", async () => {
    h.pageEnLigne = true;
    expect(principal(await rendre())).not.toContain("data-pour-demarrer");
  });

  it("le préavis « Votre contrat prend fin le … » reste une phrase sans lien", async () => {
    h.fin = { dernierJourLe: "31 janvier 2027" };
    expect(texte(principal(await rendre()))).toContain(
      "Votre contrat prend fin le 31 janvier 2027",
    );
  });
});

describe("Accueil V10 : vue administrateur (lecture seule)", () => {
  it("aucun formulaire, aucun bouton, aucun jeton, liens sous la base de la console", async () => {
    h.avenant = { statut: "propose" };
    h.vigilance = true;
    h.dossier = { ...SIGNE, ibanSaisi: false };
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    const base = "/fr/admin/apporteurs/" + ID + "/espace";
    const html = renderToStaticMarkup(
      await VueAccueilV10({
        dossier: SIGNE as never,
        contexte: { mode: "console", id: ID, base },
      }),
    );
    expect(html).not.toContain("<form");
    expect(html).not.toContain("jeton");
    expect(html).not.toContain("<button");
    expect(html).not.toContain("/apporteur/dossier/");
    expect(html).toContain(`href="${base}/entreprises"`);
    expect(texte(html)).toContain("Bonjour Camille");
    expect(html).not.toContain("data-pour-demarrer");
    expect(html).not.toContain("Une entreprise a écrit");
  });
});

// IMP-11 : « Prime du mois » sur l'Accueil aguerri. Le montant vient de la règle publiée ; sans l'interrupteur
// `APPORTEUR_CHALLENGES_ESPACE_ENABLED`, aucun montant de challenge ni de cooptation n'apparaît.
describe("Accueil V10 : « Prime du mois » derrière son interrupteur (IMP-11)", () => {
  const CHALLENGE = {
    id: "ch-1",
    titre: "Prime du mois",
    produit: "journee-ia",
    seuil: 2,
    primeHtCents: 12300,
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: null,
    affiche: null,
  };
  /** Un montant « en euros » écrit en chiffres ou en lettres dans le texte rendu. */
  const MONTANT = /\d[\d\s\u202f\u00a0]*(?:€|euros?)/i;
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    h.encart = CHALLENGE;
  });

  it("interrupteur absent : aucune trace de la prime, aucun montant de challenge", async () => {
    const html = principal(await rendre());
    expect(html).toContain("data-accueil-v10");
    expect(html).not.toContain("data-prime-du-mois");
    expect(texte(html)).not.toMatch(/Prime du mois|prime de|règlement/i);
    expect(html).not.toMatch(/\/challenge/);
  });

  it("interrupteur différent de « true » exactement : éteint", async () => {
    for (const v of ["TRUE", "1", " true ", "false", ""]) {
      process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = v;
      expect(await rendre()).not.toContain("data-prime-du-mois");
    }
  });

  it("allumé : le challenge en bref et le lien vers son règlement, sous la base de l'apporteur", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    const html = principal(await rendre());
    expect(html).toContain("data-prime-du-mois");
    const t = texte(html);
    expect(t).toContain("Prime du mois");
    expect(t).toMatch(/2 Journées IA/);
    expect(t).toMatch(/123 € HT|123,00 € HT/);
    expect(t).toContain("Le règlement fait foi.");
    expect(html).toContain(`href="${BASE}/challenge"`);
  });

  it("allumé : le montant affiché suit la source (aucun montant en dur)", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    const avant = texte(principal(await rendre()));
    h.encart = { ...CHALLENGE, primeHtCents: 45600 };
    const apres = texte(principal(await rendre()));
    expect(avant).not.toEqual(apres);
  });

  it("allumé sans challenge publié : rien", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    h.encart = null;
    expect(await rendre()).not.toContain("data-prime-du-mois");
  });

  it("premier jour : la prime et son règlement restent visibles (P4)", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    h.declarations = [];
    const html = await rendre();
    expect(html).toContain("data-prime-du-mois");
    expect(html).toContain(`href="${BASE}/challenge"`);
  });

  it("toutes les entreprises terminées : « Aucune entreprise en cours », jamais « aucune déclarée »", async () => {
    h.declarations = [{ id: "t", denomination: "Scierie Fictive", etat: "terminee" }];
    const t = texte(principal(await rendre()));
    expect(t).toContain("Aucune entreprise en cours.");
    expect(t).not.toContain("Vous n'avez encore déclaré aucune entreprise");
  });

  it("premier jour sans versement, interrupteur éteint : aucun montant", async () => {
    await sansVirement();
    h.declarations = [];
    const html = await rendre();
    expect(html).not.toContain("data-prime-du-mois");
    expect(texte(principal(html))).not.toMatch(MONTANT);
  });

  it("jamais de cooptation : ni carte « Présenter un contact », ni montant, même tout allumé", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
    process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED = "true";
    try {
      const t = texte(principal(await rendre()));
      expect(t).not.toMatch(
        /Présenter un contact|présentée|pour la personne|cooptation|1er février|1ᵉʳ février/i,
      );
      expect(t).not.toMatch(/Annonc|À venir/i);
    } finally {
      delete process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED;
      delete process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED;
    }
  });

  it("vue administrateur, allumé : même texte, lien du règlement inerte, aucun jeton", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    const base = "/fr/admin/apporteurs/" + ID + "/espace";
    const html = renderToStaticMarkup(
      await VueAccueilV10({
        dossier: SIGNE as never,
        contexte: { mode: "console", id: ID, base },
      }),
    );
    expect(html).toContain("data-prime-du-mois");
    expect(html).not.toContain("/challenge/reglement");
    expect(html).not.toContain("jeton");
    expect(texte(html)).toContain("Voir le challenge");
  });
});

describe("Accueil V10 : « Vos challenges » (lots 5-E5 et 5-E6)", () => {
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    h.encart = {
      id: "c-encart",
      titre: "Challenge essai",
      produit: "journee-ia",
      seuil: 1,
      primeHtCents: 11100,
      debutLe: "2027-01-01",
      finLe: "2027-01-31",
      paiementJusquAu: null,
      affiche: null,
    };
  });

  it("niveaux allumés : la section remplace « Prime du mois », lue pour le dossier ouvert", async () => {
    vos.lire.mockResolvedValue([]);
    const html = principal(await rendre());
    expect(html).toContain("data-vos-challenges");
    expect(html).not.toContain("Challenge essai");
    expect(vos.lire.mock.calls.map((c) => c[0])).toEqual([ID]);
  });

  it("niveaux éteints : « Prime du mois », aucune section", async () => {
    const html = principal(await rendre());
    expect(html).not.toContain("data-vos-challenges");
    expect(html).toContain("Challenge essai");
  });

  it("premier jour, paliers allumés : la carte de la prime reste", async () => {
    h.declarations = [];
    vos.lire.mockResolvedValue([]);
    const html = principal(await rendre());
    expect(html).toContain("data-prime-du-mois");
    expect(html).toContain("Challenge essai");
    expect(html).not.toContain("data-vos-challenges");
  });

  it("le challenge à venir déjà en carte n'est pas annoncé une seconde fois", async () => {
    h.annonce = {
      ...(h.encart as object),
      id: "c-suivant",
      titre: "Mois suivant essai",
    } as never;
    vos.lire.mockResolvedValue([]);
    expect(texte(principal(await rendre()))).toContain("À venir : Mois suivant essai");
    vos.lire.mockResolvedValue([
      {
        vue: { ...(h.annonce as object), id: "c-suivant" },
        moment: "a_venir",
        arreteLe: null,
        aujourdhui: "2026-12-26",
        paliers: null,
        acceptation: { demandee: false },
        accordAttendu: false,
        avancement: "indisponible",
        recompenses: [],
      },
    ] as never);
    const t = texte(principal(await rendre()));
    expect(t).not.toContain("À venir : Mois suivant essai");
  });
});

describe("Accueil V10 : page web, retrait, annonces et états exacts (lot 2-C)", () => {
  const ANNONCE = {
    id: "ch-2",
    titre: "Prime de janvier",
    produit: "journee-ia",
    seuil: 1,
    primeHtCents: 12300,
    debutLe: "2027-01-01",
    finLe: "2027-01-31",
    paiementJusquAu: null,
    affiche: null,
  };
  const AUTRE = "11111111-2222-4333-8444-555555555555";
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  });

  it("« Votre page sur le site » et « Retirer ma page » : les liens de l'accueil actuel", async () => {
    h.surLeSite = true;
    h.provisoire = true;
    const html = principal(await rendre());
    expect(html).toContain(`href="${BASE}/ma-page/sur-le-site"`);
    expect(html).toContain(`href="${BASE}/ma-page/retirer"`);
    expect(texte(html)).toContain("Retirer ma page du site");
  });

  it("rien à proposer : aucun des deux", async () => {
    const html = principal(await rendre());
    expect(html).not.toContain("/ma-page/sur-le-site");
    expect(html).not.toContain("/ma-page/retirer");
  });

  it("deux apporteurs : chaque lecture porte l'identifiant du dossier affiché, jamais l'autre", async () => {
    h.surLeSite = true;
    await rendre();
    h.dossier = { ...SIGNE, id: AUTRE, prenom: "Sacha" };
    const html = renderToStaticMarkup(
      await VueAccueilV10({
        dossier: h.dossier as never,
        contexte: {
          mode: "apporteur",
          id: AUTRE,
          jeton: "j2",
          base: `/apporteur/dossier/${AUTRE}/j2`,
        },
      }),
    );
    expect(html).toContain(`href="/apporteur/dossier/${AUTRE}/j2/ma-page/sur-le-site"`);
    expect(html).not.toContain(ID);
    for (const lecture of [surLeSiteProposable, pageProvisoireEnLigne, lireDeclarationsDe])
      expect(vi.mocked(lecture).mock.calls.map((c) => c[0])).toEqual([ID, AUTRE]);
  });

  it.each([
    ["photo_a_refaire", "preparation", "attend une photo"],
    ["retiree", "aucune", "est retirée"],
    ["en_relecture", "a_valider", "la relit avant de la publier"],
    ["en_ligne", "en_ligne", "est publiée"],
  ])("page web, état réel %s", async (etat, etape, phrase) => {
    h.etatPage = etat;
    const html = principal(await rendre());
    expect(html).toContain(`data-etat-page-web="${etape}" data-etat-page="${etat}"`);
    expect(texte(html)).toContain(phrase);
  });

  it("« Ma page » v2 allumée : l'aperçu à relire n'est pas dit « En préparation »", async () => {
    vi.mocked(maPageV2Active).mockResolvedValueOnce(true);
    const html = principal(await rendre());
    expect(html).toContain('data-etat-page="apercu_pret"');
    expect(texte(html)).toContain("Voir mon aperçu");
  });

  it("page non proposée à ce dossier : aucun bloc d'état, comme l'accueil actuel", async () => {
    h.eligible = false;
    expect(principal(await rendre())).not.toContain("data-etat-page-web");
  });

  it("page illisible : l'accueil s'affiche et le dit", async () => {
    h.pageIllisible = true;
    expect(texte(principal(await rendre()))).toContain(
      "L'état de votre page : information indisponible",
    );
  });

  it.each([
    ["liste coupée", () => (h.virementsCoupes = true)],
    ["lecture impossible", () => (h.virementsEnPanne = true)],
  ])("%s : « information indisponible », jamais « aucun virement »", async (_nom, poser) => {
    poser();
    const t = texte(principal(await rendre()));
    expect(t).toContain("information indisponible");
    expect(t).not.toMatch(/aucun virement/i);
  });

  it.each([
    ["aguerri", TROIS],
    ["premier jour", []],
  ])("%s : annonce du mois suivant et règlements passés", async (_nom, declarations) => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    h.declarations = declarations;
    h.annonce = ANNONCE;
    const html = principal(await rendre());
    expect(texte(html)).toContain("À venir : Prime de janvier");
    expect(html).toContain(`href="${BASE}/challenge/reglement/ch-2"`);
    // Lot D (G2) : les règlements passés quittent l'accueil (ils sont sur la page « Challenge »).
    expect(html).not.toContain(`href="${BASE}/challenge/reglements"`);
  });

  it("challenges éteints : ni annonce, ni règlements passés", async () => {
    h.annonce = ANNONCE;
    const html = principal(await rendre());
    expect(html).not.toMatch(/\/challenge/);
  });

  it("vue administrateur : ni accord, ni retrait, ni lien de règlement", async () => {
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    h.surLeSite = true;
    h.provisoire = true;
    h.annonce = ANNONCE;
    const html = renderToStaticMarkup(
      await VueAccueilV10({
        dossier: SIGNE as never,
        contexte: { mode: "console", id: ID, base: "/console/voir" } as never,
      }),
    );
    expect(html).not.toContain("/ma-page/sur-le-site");
    expect(html).not.toContain("/ma-page/retirer");
    expect(html).not.toContain("/challenge/reglement");
    expect(surLeSiteProposable).not.toHaveBeenCalled();
    expect(pageProvisoireEnLigne).not.toHaveBeenCalled();
  });

  it.each([
    ["photo_a_refaire", "Ajoutez votre photo pour la compléter."],
    ["aucune", "Complétez-la à votre rythme."],
    ["en_relecture", "Votre page complète est envoyée"],
  ])("page provisoire en ligne + %s : jamais dite absente ou en attente", async (etat, suite) => {
    h.provisoire = true;
    h.etatPage = etat;
    const t = texte(principal(await rendre()));
    expect(t).toContain("Une première page à votre prénom est en ligne.");
    expect(t).toContain(suite);
    expect(t).not.toMatch(/attend une photo|pas encore prête|avant de la publier/);
  });

  it("adresse muette : retrait proposé, jamais « est en ligne »", async () => {
    h.provisoire = true;
    h.adresseMuette = true;
    h.etatPage = "aucune";
    const html = principal(await rendre());
    expect(texte(html)).not.toContain("Une première page à votre prénom est en ligne.");
    expect(html).toContain(`href="${BASE}/ma-page/retirer"`);
  });

  // V-38 : le lien que portent les e-mails de déclaration (`urlDossier`) arrive sur le nouvel accueil.
  it("e-mail de déclaration : son lien ouvre le nouvel accueil, l'entreprise y est", async () => {
    vi.stubEnv("AUTH_SECRET", "secret-fictif-de-test-de-32-caracteres-au-moins");
    const lien = new URL(urlDossier(ID, 1)!);
    const [, , , id, jeton] = lien.pathname.split("/");
    const html = renderToStaticMarkup(
      await Page({ params: Promise.resolve({ id: id!, jeton: jeton! }) }),
    );
    expect(lireDossierParLien).toHaveBeenCalledWith(ID, jeton);
    expect(html).toContain("data-accueil-v10");
    expect(texte(html)).toContain("Domaine des Coteaux");
    vi.unstubAllEnvs();
  });
});

describe("Accueil V10 : demandes et informations reliées (lot 2-B)", () => {
  const DEMANDE = "11111111-2222-4333-8444-555555555555";
  const carteActive = {
    id: DEMANDE,
    appel: {
      etat: "offre",
      test: false,
      rappelSouhaite: false,
      fin: new Date(Date.now() + 3_600_000),
      finInitiale: null,
      prolongations: 0,
      faits: { secteur: null, effectif: null, departement: null, besoin: null },
      coordonnees: null,
      messageClientAt: null,
      rendezVousAt: null,
      contact: null,
    },
  };
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  });

  it("demande d'appel : la ligne de l'accueil actuel, avec l'ancre de la demande", async () => {
    h.appel = { attendUnGeste: true, rubrique: true };
    h.demandesAppel = [carteActive];
    const html = await rendre();
    expect(lignesAFaire(html)[0]).toBe(
      `Une demande d'appel vous attend @ ${BASE}/demandes#demande-${DEMANDE}`,
    );
    expect(texte(html)).toContain("Demandes reçues");
    expect(new Set(h.lecturesDe)).toEqual(new Set([ID]));
  });

  it("deux demandes d'appel : le lien vise celle qui finit la première", async () => {
    const URGENTE = "22222222-2222-4333-8444-555555555555";
    h.appel = { attendUnGeste: true, rubrique: true };
    // La liste arrive de la plus récente à la plus ancienne : la plus récente finit ici le plus tard.
    h.demandesAppel = [
      {
        ...carteActive,
        appel: { ...carteActive.appel, fin: new Date(Date.now() + 8 * 3_600_000) },
      },
      { ...carteActive, id: URGENTE },
    ];
    expect(lignesAFaire(await rendre())[0]).toBe(
      `Une demande d'appel vous attend @ ${BASE}/demandes#demande-${URGENTE}`,
    );
  });

  it.each(["attend", "accepte"] as const)(
    "encart de l'avenant (%s) : 18 px au minimum ; l'espace actuel ne change pas",
    async (etat) => {
      h.avenantAppel = etat;
      const encart = (html: string) =>
        /<(section|p)[^>]*data-encart-avenant-appel[\s\S]*?<\/\1>/.exec(html)?.[0] ?? "";
      const nouveau = encart(await rendre());
      expect(nouveau).toContain("text-[18px]");
      expect(nouveau).not.toContain("text-[16px]");
      delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
      const ancien = encart(await rendre());
      expect(ancien).toContain("text-[16px]");
      expect(ancien).not.toContain("text-[18px]");
    },
  );

  it("demande introuvable à la relecture : le lien mène à la page, sans ancre", async () => {
    h.appel = { attendUnGeste: true, rubrique: true };
    expect(lignesAFaire(await rendre())[0]).toBe(
      `Une demande d'appel vous attend @ ${BASE}/demandes`,
    );
  });

  it("avenant « option d'appel » : proposé puis accepté, lien vers l'écran", async () => {
    h.avenantAppel = "attend";
    expect(await rendre()).toContain(`href="${BASE}/avenant-appel"`);
    h.avenantAppel = "accepte";
    expect(texte(await rendre())).toContain("Relire mon accord");
    h.avenantAppel = null;
    expect(await rendre()).not.toContain("/avenant-appel");
  });

  it("jours restants : la même phrase que l'accueil actuel", async () => {
    h.declarations = [{ ...decl("a", "reservee", "Domaine des Coteaux"), joursRestants: 4 }];
    const nouveau = texte(await rendre());
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    const ancien = texte(await rendre());
    const phrase = /Il reste 4 jours pour un rendez-vous \(jusqu'au [^)]+\)/.exec(ancien)?.[0];
    expect(phrase).toBeDefined();
    expect(nouveau).toContain(phrase!);
  });

  it("affiche éteinte : aucun lien vers son PDF, les fiches restent proposées", async () => {
    h.affiche = false;
    h.dossier = { ...SIGNE, ...ANCIEN };
    for (const declarations of [TROIS, []]) {
      h.declarations = declarations;
      const html = await rendre();
      expect(html).not.toContain("/supports/fiche/journee-ia/pdf");
      expect(html).toContain(`href="${BASE}/supports#fiches"`);
    }
  });

  it("fiches éteintes : préavis complet et les deux vignettes, comme l'accueil actuel", async () => {
    process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "false";
    h.fin = {
      dernierJourLe: "31 janvier 2027",
      ...{ dernierJourCourt: "31/01/2027", preavis: true },
    };
    const nouveau = texte(await rendre());
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    const ancien = texte(await rendre());
    const preavis = /Fin du contrat[^.]*\.[\s\S]*?présenter des entreprises\./.exec(ancien)?.[0];
    expect(preavis).toBeDefined();
    expect(nouveau).toContain(preavis!);
    expect(nouveau).not.toContain("Votre contrat prend fin le");
    expect(nouveau).toMatch(/Entreprises suivies 4/);
    expect(nouveau).toContain("Versé sur 12 mois");
    expect(nouveau).not.toContain("Commander");
  });

  it.each([
    [5_000, 8_000, "moins 30,00 €"],
    [8_000, 8_000, "0,00 €"],
    [10_000, 3_000, "70,00 €"],
  ])(
    "fiches éteintes, versé %i, déduit %i : « Versé sur 12 mois » comme l'accueil actuel",
    async (brut, reprises, attendu) => {
      process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = "false";
      h.verse = { net: brut - reprises, brut, reprises };
      const chiffre = (t: string) =>
        /Versé sur 12 mois (.*? avant déductions, .*? déduits)/.exec(t)?.[1];
      const nouveau = chiffre(texte(await rendre()));
      delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
      const ancien = chiffre(texte(await rendre()));
      expect(ancien).toMatch(new RegExp(`^${attendu}`.replace(/\s/g, "\\s")));
      // Même total ; le nouvel espace écrit « HT », comme « Mon activité » et « Mes commissions ».
      expect(nouveau).toContain(" HT ");
      expect(nouveau?.replace(" HT ", " ")).toBe(ancien);
    },
  );

  it("fiches allumées : ni vignettes, ni préavis complet", async () => {
    const t = texte(await rendre());
    expect(t).not.toContain("Entreprises suivies");
    // Fiches allumées : le total « Versé sur 12 mois » est montré dans le bloc vert (lecture existante).
    expect(t).toContain("Versé sur 12 mois");
  });

  it("?email= : le résultat du changement d'adresse est affiché, et seulement alors", async () => {
    h.email = { adresseMasquee: "c***@exemple.test", enAttente: null };
    expect(await rendre()).not.toContain("c***@exemple.test");
    const html = renderToStaticMarkup(
      await Page({ params, searchParams: Promise.resolve({ email: "confirmee" }) }),
    );
    expect(html).toContain("data-accueil-v10");
    expect(html).toContain("c***@exemple.test");
  });

  it("vue administrateur : ni ligne d'appel, ni encart d'avenant, aucune de ces lectures", async () => {
    h.appel = { attendUnGeste: true, rubrique: true };
    h.avenantAppel = "attend";
    const html = renderToStaticMarkup(
      await VueAccueilV10({
        dossier: SIGNE as never,
        contexte: { mode: "console", id: ID, base: "/fr/console/x/espace" },
      }),
    );
    expect(html).not.toContain("Une demande d'appel vous attend");
    expect(html).not.toContain("avenant-appel");
    expect(h.lecturesDe).toEqual([]);
  });
});

describe("Accueil V10 : virement gelé et pièce refusée", () => {
  const refusee = (type: string) => ({
    type,
    statut: "a_retransmettre",
    motif: "illisible",
    nomFichier: "p.pdf",
  });
  const rendreV10 = async () => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    return principal(await rendre());
  };

  it("gel : ni montant ni date de virement, la phrase d'attente", async () => {
    expect(texte(await rendreV10())).toContain("au plus tard le");
    h.gele = true;
    const t = texte(await rendreV10());
    expect(t).toContain("vos versements sont en attente de notre réponse.");
    expect(t).not.toContain("Prochain versement");
    expect(t).not.toContain("au plus tard le");
    expect(t).not.toMatch(/1\s000,00 €/);
  });

  it("attestations déjà déposées : l'accueil ne les redemande pas", async () => {
    h.vigilance = true;
    const avec = (statut: string) => ({
      ...SIGNE,
      pieces: ["vigilance", "immatriculation"].map((type) => ({
        type,
        statut,
        motif: null,
        nomFichier: "p.pdf",
      })),
    });
    h.dossier = avec("a_retransmettre");
    expect(texte(await rendreV10())).toContain("Déposez vos attestations de vigilance");
    h.dossier = avec("deposee");
    expect(texte(await rendreV10())).not.toContain("Déposez vos attestations de vigilance");
  });

  it("identité refusée : dite dans « À faire maintenant », avec son dépôt", async () => {
    h.dossier = { ...SIGNE, pieces: [refusee("identite")] };
    const html = await rendreV10();
    expect(lignesAFaire(html)).toContain(
      `Une pièce de votre dossier est à remplacer @ ${BASE}/documents#depot`,
    );
    expect(html).not.toContain('id="depot-mock"');
  });

  it("RIB refusé : une ligne « À faire » vers « Mon compte bancaire », jamais un dépôt", async () => {
    h.dossier = { ...SIGNE, pieces: [refusee("rib")] };
    const html = await rendreV10();
    expect(lignesAFaire(html).join()).toContain(`${BASE}/documents#compte`);
    expect(html).not.toContain('id="depot-mock"');
  });

  it("rien de refusé : aucun bloc", async () => {
    expect(await rendreV10()).not.toContain('id="pieces-refusees"');
  });
});

describe("recette finale : une seule consigne par prime, et une carte à sa hauteur", () => {
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
    process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
    vos.lire.mockResolvedValue(null);
  });

  it("accord possible : la ligne « Envoyez votre facture » ne s'affiche pas", async () => {
    h.vueArgent = vueAvecPrime({ accordPossible: true });
    expect(lignesAFaire(await rendre()).join("|")).not.toContain("Envoyez votre facture");
  });

  it("sans accord possible : la ligne reste", async () => {
    h.vueArgent = vueAvecPrime({});
    expect(lignesAFaire(await rendre()).join("|")).toContain("Envoyez votre facture");
  });

  // Lot D (G2) : plus de colonnes voisines de hauteurs différentes. Les entreprises prennent la largeur,
  // les challenges suivent, deux par rangée (le vide est mesuré par `accueil-sans-trou.spec.tsx`).
  const autre = {
    ...REGLEMENT_A_ACCEPTER,
    vue: { ...REGLEMENT_A_ACCEPTER.vue, id: "ch-10" },
  };

  it.each([
    ["deux challenges", [REGLEMENT_A_ACCEPTER, autre]],
    ["un seul challenge", [REGLEMENT_A_ACCEPTER]],
  ])("%s : sous « Mes entreprises en cours », jamais à côté", async (_n, challenges) => {
    h.declarations = TROIS;
    vos.lire.mockResolvedValue(challenges);
    const html = await rendre();
    expect(html.indexOf("data-vos-challenges")).toBeGreaterThan(
      html.indexOf("Voir toutes mes entreprises"),
    );
    expect(html).toContain("min-[1100px]:grid-cols-2");
    expect(html).not.toContain("min-[1100px]:col-span-8");
  });
});

describe("recette N6 : la commission est née, la facture pas encore faite", () => {
  beforeEach(() => {
    process.env.APPORTEUR_ESPACE_V10_ENABLED = "true";
  });
  afterEach(() => {
    h.vueArgent = null;
  });

  it("le montant dû et « facture en préparation », sans date ni « aucun virement »", async () => {
    h.vueArgent = {
      entreprises: [{ commissions: [{ etat: "due", montantCents: 50_000 }] }],
      horsEntreprise: [{ etat: "versee", montantCents: 70_000 }],
      virements: [],
      pieces: [],
      tronque: false,
    } as never;
    const t = texte(principal(await rendre()));
    expect(t).toMatch(/500,00\s€ HT/);
    expect(t).toContain("Montant dû : facture en préparation.");
    expect(t).not.toContain("Aucun virement prévu");
  });
});

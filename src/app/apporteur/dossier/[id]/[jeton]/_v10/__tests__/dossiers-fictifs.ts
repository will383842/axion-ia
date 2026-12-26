// JEU FICTIF commun aux tests du nouvel espace apporteur (lot 0-E, réemployable par les étapes 5 et 7).
// Cinq situations : candidat, signé, suspendu (retiré du réseau, argent en jeu : mode restreint), résilié,
// sans SIREN ; plus une variante « signé en préavis » (les listes « À faire maintenant » sont coupées à trois
// lignes : le préavis n'est visible que sans avenant ni attestation en attente). Aucune donnée réelle : noms inventés, adresses en `.test`, numéros réservés à la fiction,
// montants inventés. Données seules, aucun mock ici.

import type { DeclarationVue } from "@/features/apporteurs-reseau/declaration-entreprise";
import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";
import type { StatsEspaceVue } from "@/features/apporteurs-reseau/stats-espace";

import type { DemandeEspace } from "../../demandes/types";

/** L'instant figé des tests (les dates du jeu sont écrites autour de lui). */
export const MAINTENANT = new Date("2026-12-26T09:00:00Z");

export const JETON_FICTIF = "jeton-fictif";

export const CLES_DOSSIERS = [
  "candidat",
  "signe",
  "suspendu",
  "resilie",
  "sansSiren",
  "preavis",
] as const;
export type CleDossier = (typeof CLES_DOSSIERS)[number];

export interface AvenantFictif {
  id: string;
  numero: number;
  versionDepart: string;
  versionCible: string;
  preuve: null;
  texteContratSha256: string;
  statut: "propose" | "accepte" | "enregistre";
  accepteAt: Date | null;
  enregistreAt: Date | null;
  pdfCle: string | null;
  creeAt: Date;
}

export interface SituationFictive {
  dossier: DossierVue;
  declarations: DeclarationVue[];
  commissions: EspaceCommissionsVue;
  demandes: DemandeEspace[];
  releves: ReleveDeLEspace[];
  stats: StatsEspaceVue;
  /** Lien de réservation déjà créé, par identifiant de déclaration. */
  codesReservation: Record<string, string>;
  avenants: AvenantFictif[];
  /** Fenêtre de rappel (`equipe.fenetre_rappel`) allumée pour cette situation. */
  fenetreRappel: boolean;
  vigilance: boolean;
  resiliation: { dernierJourLe: string; dernierJourCourt: string } | null;
  page: "aucune" | "en_relecture" | "en_ligne" | "photo_a_refaire" | "retiree";
  /** Page « sur le site » en ligne (le retrait est proposé). */
  pageSurLeSite: boolean;
  /** Accord « page sur le site » proposable depuis l'espace. */
  surLeSiteProposable: boolean;
}

const jour = (iso: string) => new Date(`${iso}T09:00:00Z`);

const DOSSIER_DE_BASE = {
  versionLien: 1,
  prenom: "Camille",
  nom: "Exemple",
  email: "camille@exemple.test",
  telephone: "01 99 00 00 01",
  siren: "000000000",
  denomination: "Atelier Fictif",
  adresse: "1 rue Inventée, 00000 Villefictive",
  codeNaf: "7022Z",
  statutJuridique: "Entreprise individuelle",
  regimeTva: "franchise_293b",
  numeroTva: null,
  ibanMasque: "FR76 •••• •••• 0000",
  ibanSaisi: true,
  declarations: {},
  dernierMessage: null,
  signeParApporteurAt: jour("2026-10-01"),
  signeParSocieteAt: jour("2026-10-02"),
  contratSigneSha256: "a".repeat(64),
  aContratSigne: true,
  pieces: [],
} satisfies Omit<DossierVue, "id" | "statut">;

const AUCUNE_COMMISSION: EspaceCommissionsVue = {
  entreprises: [],
  horsEntreprise: [],
  virements: [],
  pieces: [],
  tronque: false,
};

const STATS_VIDES: StatsEspaceVue = {
  periode: 12,
  mois: [],
  entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
  parType: [],
  verseCentsPeriode: 0,
  verseBrutCentsPeriode: 0,
  reprisesCentsPeriode: 0,
  maxVerseCents: 0,
  maxDeclarees: 0,
  tronque: false,
  vide: true,
};

const RIEN = {
  declarations: [],
  commissions: AUCUNE_COMMISSION,
  demandes: [],
  releves: [],
  stats: STATS_VIDES,
  codesReservation: {},
  avenants: [],
  fenetreRappel: false,
  vigilance: false,
  resiliation: null,
  page: "aucune",
  pageSurLeSite: false,
  surLeSiteProposable: false,
} satisfies Omit<SituationFictive, "dossier">;

const declaration = (
  id: string,
  denomination: string,
  etat: DeclarationVue["etat"],
  plus: Partial<DeclarationVue> = {},
): DeclarationVue => ({
  id,
  denomination,
  recueAt: jour("2026-11-03"),
  etat,
  jusquAu: null,
  joursRestants: null,
  prestation: null,
  horsGrille: false,
  ...plus,
});

const DECLARATIONS: DeclarationVue[] = [
  declaration("d-reservee", "Boulangerie Inventée", "reservee", {
    jusquAu: jour("2026-12-29"),
    joursRestants: 3,
  }),
  declaration("d-dernier-jour", "Menuiserie Imaginaire", "reservee", {
    jusquAu: jour("2026-12-26"),
    joursRestants: 0,
    recueAt: jour("2026-11-02"),
  }),
  declaration("d-etude", "Garage Supposé", "a_l_etude", { recueAt: jour("2026-12-20") }),
  declaration("d-expiree", "Fleuriste Fictive", "expiree", { jusquAu: jour("2026-11-30") }),
  declaration("d-prise", "Imprimerie Chimère", "non_disponible"),
];

const COMMISSIONS: EspaceCommissionsVue = {
  entreprises: [
    {
      cle: "0",
      denomination: "Boulangerie Inventée",
      presenteeLe: jour("2026-11-03"),
      etat: "reservee",
      reserveeJusquAu: jour("2026-12-29"),
      jusquAu: jour("2026-12-29"),
      joursRestants: 3,
      valideeLe: jour("2026-11-10"),
      commissions: [
        {
          cle: "c1",
          nature: "Audit",
          montantCents: 11100,
          etat: "versee",
          numeroFacture: "AXI-APP-2026-0001",
          factureLe: jour("2026-11-15"),
          echeanceLe: jour("2026-12-15"),
          verseeLe: jour("2026-12-14"),
          numeroAvoir: null,
        },
      ],
    },
  ],
  horsEntreprise: [],
  virements: [
    {
      numero: "AXI-APP-2026-0002",
      factureLe: jour("2026-12-16"),
      echeanceLe: jour("2027-01-15"),
      montants: { htCents: 22200, tvaCents: null, ttcCents: 22200 },
      regime: "franchise_293b",
    },
  ],
  pieces: [
    { numero: "AXI-APP-2026-0001", genre: "facture", le: jour("2026-11-15") },
    { numero: "AXI-APP-2026-0002", genre: "facture", le: jour("2026-12-16") },
    { numero: "AXI-APP-2026-0003", genre: "avoir", le: jour("2026-12-18") },
  ],
  tronque: false,
};

const demandeAppel: DemandeEspace = {
  id: "11111111-1111-4111-8111-111111111111",
  creeAt: jour("2026-12-26"),
  avecCoordonnees: true,
  ligne: {
    informe: "avec_coordonnees",
    creeAt: jour("2026-12-26"),
    transmiseAt: jour("2026-12-26"),
    fenetreRappelFinAt: new Date("2026-12-26T13:00:00Z"),
    rappelPersonneAt: null,
    repriseAt: null,
    repriseMotif: null,
    rappelAxionAt: null,
    rappelAxionIssue: null,
    relance1At: null,
    relance2At: null,
    relancesMotif: null,
    calendlyEventId: null,
    issue: "en_cours",
  },
  emailNonRemis: false,
  entreprise: "Cabinet Irréel",
  contactNom: "Paul Inventé",
  telephone: "01 99 00 00 02",
  email: "paul@irreel.test",
  ville: "Villefictive",
  message: "Pouvez-vous me rappeler au sujet d'une formation ?",
  rappelSouhaite: true,
  appel: {
    etat: "offre",
    test: false,
    finInitiale: new Date("2026-12-26T13:00:00Z"),
    fin: new Date("2026-12-26T13:00:00Z"),
    prolongations: 0,
    faits: { secteur: "Services", effectif: "10 à 19", departement: "00", besoin: "Formation" },
    coordonnees: {
      entreprise: "Cabinet Irréel",
      contact: "Paul Inventé",
      telephone: "01 99 00 00 02",
      email: "paul@irreel.test",
      ville: "Villefictive",
      message: "Pouvez-vous me rappeler au sujet d'une formation ?",
    },
    messageClientAt: null,
    rendezVousAt: null,
    contact: null,
    rappelSouhaite: true,
  },
};

const demandeReprise: DemandeEspace = {
  ...demandeAppel,
  id: "22222222-2222-4222-8222-222222222222",
  creeAt: jour("2026-12-20"),
  entreprise: "Librairie Songe",
  appel: undefined,
  message: "Bonjour, je souhaite un renseignement.",
  ligne: {
    ...demandeAppel.ligne,
    creeAt: jour("2026-12-20"),
    transmiseAt: jour("2026-12-20"),
    fenetreRappelFinAt: new Date("2026-12-20T13:00:00Z"),
    repriseAt: jour("2026-12-21"),
    repriseMotif: "echeance",
  },
};

/** Une demande ordinaire dont la fenêtre de rappel est encore ouverte (boutons, heure limite, téléphone). */
const demandeEnFenetre: DemandeEspace = {
  ...demandeReprise,
  id: "33333333-3333-4333-8333-333333333333",
  creeAt: jour("2026-12-26"),
  entreprise: "Papeterie Illusoire",
  contactNom: "Lou Factice",
  telephone: "01 99 00 00 03",
  email: "lou@illusoire.test",
  message: "Merci de me rappeler ce matin.",
  ligne: demandeAppel.ligne,
};

/** La même demande d'appel, une fois PRISE : la carte montre les coordonnées (masquées tant qu'offerte). */
const demandeAppelPrise: DemandeEspace = {
  ...demandeAppel,
  id: "44444444-4444-4444-8444-444444444444",
  appel: { ...demandeAppel.appel!, etat: "pris" },
};

const piece = (
  type: "identite" | "rib" | "vigilance" | "immatriculation" | "rc_pro",
  statut: "deposee" | "conforme" | "a_retransmettre",
  motif: string | null = null,
) => ({
  id: `p-${type}`,
  type,
  statut,
  motif,
  nomFichier: `${type}-fictif.pdf`,
  deposeeAt: jour("2026-12-01"),
});

export const SITUATIONS: Record<CleDossier, SituationFictive> = {
  candidat: {
    ...RIEN,
    dossier: {
      ...DOSSIER_DE_BASE,
      id: "00000000-0000-4000-8000-000000000001",
      statut: "a_completer",
      signeParApporteurAt: null,
      signeParSocieteAt: null,
      contratSigneSha256: null,
      aContratSigne: false,
      dernierMessage: "Il manque une pièce lisible pour avancer.",
      pieces: [piece("identite", "a_retransmettre", "illisible")],
    },
  },
  signe: {
    dossier: {
      ...DOSSIER_DE_BASE,
      id: "00000000-0000-4000-8000-000000000002",
      statut: "signe",
      regleAttribution: "rendez_vous",
      contratDepuis2_8: true,
      contratSigne2_11: true,
      pieces: [piece("vigilance", "a_retransmettre", "illisible"), piece("rc_pro", "conforme")],
    },
    declarations: DECLARATIONS,
    commissions: COMMISSIONS,
    demandes: [demandeAppel, demandeAppelPrise, demandeReprise],
    releves: [
      { numero: "REL-2026-11-0001", periode: "2026-11", rang: 0, envoyeAt: jour("2026-12-02") },
      { numero: "REL-2026-11-0001-R1", periode: "2026-11", rang: 1, envoyeAt: jour("2026-12-09") },
    ],
    stats: {
      periode: 12,
      mois: [
        { cle: "2026-11", libelle: "nov.", verseCents: 0, declarees: 4 },
        { cle: "2026-12", libelle: "déc.", verseCents: 11100, declarees: 1 },
      ],
      entonnoir: { declarees: 5, validees: 2, reglees: 1, versees: 1 },
      parType: [{ libelle: "Audit", cents: 11100, nombre: 1 }],
      verseCentsPeriode: 11100,
      verseBrutCentsPeriode: 11100,
      reprisesCentsPeriode: 0,
      maxVerseCents: 11100,
      maxDeclarees: 4,
      tronque: false,
      vide: false,
    },
    codesReservation: { "d-reservee": "codefictif1", "d-dernier-jour": "codefictif2" },
    avenants: [
      {
        id: "a1",
        numero: 1,
        versionDepart: "2.6",
        versionCible: "2.8",
        preuve: null,
        texteContratSha256: "b".repeat(64),
        statut: "enregistre",
        accepteAt: jour("2026-10-20"),
        enregistreAt: jour("2026-10-21"),
        pdfCle: "fictif/a1.pdf",
        creeAt: jour("2026-10-19"),
      },
      {
        id: "a2",
        numero: 2,
        versionDepart: "2.8",
        versionCible: "2.11",
        preuve: null,
        texteContratSha256: "b".repeat(64),
        statut: "enregistre",
        accepteAt: jour("2026-11-20"),
        enregistreAt: jour("2026-11-21"),
        pdfCle: "fictif/a2.pdf",
        creeAt: jour("2026-11-19"),
      },
      {
        id: "a3",
        numero: 3,
        versionDepart: "2.11",
        versionCible: "2.12",
        preuve: null,
        texteContratSha256: "b".repeat(64),
        statut: "propose",
        accepteAt: null,
        enregistreAt: null,
        pdfCle: null,
        creeAt: jour("2026-12-22"),
      },
    ],
    fenetreRappel: false,
    vigilance: true,
    resiliation: null,
    page: "en_ligne",
    pageSurLeSite: true,
    surLeSiteProposable: false,
  },
  suspendu: {
    ...RIEN,
    dossier: {
      ...DOSSIER_DE_BASE,
      id: "00000000-0000-4000-8000-000000000003",
      statut: "signe",
      restreint: true,
      pieces: [piece("vigilance", "a_retransmettre", "illisible")],
    },
    declarations: DECLARATIONS,
    commissions: COMMISSIONS,
    vigilance: true,
  },
  resilie: {
    ...RIEN,
    dossier: {
      ...DOSSIER_DE_BASE,
      id: "00000000-0000-4000-8000-000000000004",
      statut: "resilie",
      restreint: true,
    },
    declarations: DECLARATIONS,
    commissions: COMMISSIONS,
    releves: [
      { numero: "REL-2026-11-0001", periode: "2026-11", rang: 0, envoyeAt: jour("2026-12-02") },
    ],
    vigilance: true,
  },
  sansSiren: {
    ...RIEN,
    dossier: {
      ...DOSSIER_DE_BASE,
      id: "00000000-0000-4000-8000-000000000005",
      statut: "signe",
      siren: null,
      denomination: null,
      codeNaf: null,
      statutJuridique: null,
      regimeTva: null,
      regleAttribution: null,
    },
    fenetreRappel: true,
    demandes: [demandeEnFenetre],
    page: "aucune",
    surLeSiteProposable: true,
  },
  preavis: {
    ...RIEN,
    dossier: {
      ...DOSSIER_DE_BASE,
      id: "00000000-0000-4000-8000-000000000006",
      statut: "signe",
      regleAttribution: "rendez_vous",
      ibanSaisi: false,
      ibanMasque: null,
    },
    declarations: DECLARATIONS,
    commissions: COMMISSIONS,
    resiliation: { dernierJourLe: "28 février 2027", dernierJourCourt: "28/02/2027" },
  },
};

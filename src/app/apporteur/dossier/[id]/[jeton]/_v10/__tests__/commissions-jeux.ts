// Jeux d'essai de « Mes commissions » (lot DS-7) : les six jeux D-APP-03 à D-APP-08 du cahier, bâtis
// avec le VRAI assembleur (`assemblerEspaceCommissions`) pour que les vues aient la forme réelle.
// Aucun montant n'est calculé ici : chaque `montantCents` est écrit tel qu'une ligne figée le porte.
import {
  assemblerEspaceCommissions,
  type CommissionLue,
  type EspaceCommissionsVue,
  type PresentationLue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";

export const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
export const JETON = "jeton-valide";
export const MAINTENANT = new Date("2026-12-10T09:00:00Z");

const pres = (n: number, nom: string, jour: string): PresentationLue => ({
  id: `p${n}`,
  denomination: nom,
  recueAt: new Date(`${jour}T08:00:00Z`),
  statut: "confirmee",
  contactEnvoyeAt: new Date(`${jour}T10:00:00Z`),
  protegeeJusquAt: new Date("2027-04-01T00:00:00Z"),
});

const com = (o: Partial<CommissionLue> & { id: string }): CommissionLue => ({
  presentationId: null,
  presentationApporteurId: null,
  parrainage: false,
  activite: "formation",
  palier: null,
  montantCents: 50_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: null,
  autofactureEmiseAt: null,
  avoirNumero: null,
  autofactureAttenteMotif: null,
  litigeDepuis: null,
  verseeAt: null,
  majAt: new Date("2026-11-18T09:00:00Z"),
  ...o,
});

function vue(
  presentations: PresentationLue[],
  commissions: CommissionLue[],
  regimeTva: "assujetti" | "franchise_293b" | null = "assujetti",
): EspaceCommissionsVue {
  return assemblerEspaceCommissions({
    apporteurId: ID,
    regimeTva,
    maintenant: MAINTENANT,
    presentations,
    reservations: [],
    commissions,
    tronque: false,
  });
}

const facturee = (n: number, numero: string, o: Partial<CommissionLue> = {}) =>
  com({
    id: `c${n}`,
    presentationId: `p${n}`,
    presentationApporteurId: ID,
    autofactureNumero: numero,
    autofactureEmiseAt: new Date("2026-11-18T09:00:00Z"),
    ...o,
  });

/** D-APP-03 : actif, chiffre d'affaires soldé exactement 1,00 € (frontière). */
export const D_APP_03 = vue(
  [pres(1, "MENUISERIE DURAND", "2026-10-03")],
  [
    facturee(1, "AXI-APP-2026-0014", {
      montantCents: 100,
      statut: "versee",
      verseeAt: new Date("2026-12-05T09:00:00Z"),
    }),
  ],
);
/** D-APP-04 : non actif, 0,99 €. */
export const D_APP_04 = vue(
  [pres(2, "CABINET LEROY", "2026-10-05")],
  [facturee(2, "AXI-APP-2026-0015", { montantCents: 99 })],
);
/** D-APP-05 : une prime de challenge seule, aucune vente. */
export const D_APP_05 = vue(
  [],
  [
    com({
      id: "prime",
      activite: "prime_challenge",
      montantCents: 30_000,
      statut: "versee",
      autofactureNumero: "AXI-APP-2026-0020",
      autofactureEmiseAt: new Date("2026-11-20T09:00:00Z"),
      verseeAt: new Date("2026-12-01T09:00:00Z"),
    }),
  ],
);
/** D-APP-06 : un parrainage seul. */
export const D_APP_06 = vue(
  [],
  [
    com({
      id: "par",
      parrainage: true,
      presentationId: "filleul",
      presentationApporteurId: "autre",
      montantCents: 12_500,
      statut: "versee",
      autofactureNumero: "AXI-APP-2026-0030",
      autofactureEmiseAt: new Date("2026-11-21T09:00:00Z"),
      verseeAt: new Date("2026-12-02T09:00:00Z"),
    }),
  ],
);
/** D-APP-07 : une commission reprise (avoir). */
export const D_APP_07 = vue(
  [pres(3, "ATELIER DUVAL", "2026-09-10")],
  [
    facturee(3, "AXI-APP-2026-0007", {
      montantCents: 50_000,
      statut: "versee",
      verseeAt: new Date("2026-10-20T09:00:00Z"),
    }),
    com({
      id: "reprise",
      presentationId: "p3",
      presentationApporteurId: ID,
      statut: "reprise",
      montantCents: -20_000,
      avoirNumero: "AXI-AV-2026-0002",
      autofactureNumero: "AXI-APP-2026-0007",
    }),
  ],
);
/** D-APP-08 : résilié, puis payé : une commission facturée, à venir. */
export const D_APP_08 = vue(
  [pres(4, "BOULANGERIE DES TILLEULS", "2026-08-01")],
  [facturee(4, "AXI-APP-2026-0040", { montantCents: 50_000 })],
);

/** Un jeu mixte : à venir, versé, plusieurs entreprises (pour les captures et le tiroir). */
export const JEU_MIXTE = vue(
  [
    pres(5, "CABINET LEROY EXPERTISE", "2026-10-03"),
    pres(6, "CAVE DU GONE", "2026-09-01"),
    pres(7, "PRESSING BEAUMONT", "2026-11-08"),
  ],
  [
    facturee(5, "AXI-APP-2026-0050", {
      montantCents: 50_000,
      activite: "audit",
      regleAppliquee: "taux_ht",
      paiementIntegralLe: new Date("2026-11-17T09:00:00Z"),
    }),
    facturee(6, "AXI-APP-2026-0007", {
      regleAppliquee: "forfait_sessions",
      paiementIntegralLe: new Date("2026-11-17T09:00:00Z"),
      montantCents: 50_000,
      statut: "versee",
      verseeAt: new Date("2026-12-05T09:00:00Z"),
    }),
  ],
);

export const VIDE: EspaceCommissionsVue = {
  entreprises: [],
  horsEntreprise: [],
  virements: [],
  pieces: [],
  tronque: false,
};

export const JEUX = {
  "D-APP-03": D_APP_03,
  "D-APP-04": D_APP_04,
  "D-APP-05": D_APP_05,
  "D-APP-06": D_APP_06,
  "D-APP-07": D_APP_07,
  "D-APP-08": D_APP_08,
  mixte: JEU_MIXTE,
} as const;

// ── Lot 0-F : lignes BRUTES (forme des tables), lues par les vraies fonctions des trois écrans ────────
// Montants INVENTÉS. Chaque cas est un petit monde : l'apporteur `ID`, plus un second apporteur
// (`AUTRE_ID`) dont le montant ne doit jamais paraître chez le premier.

export const AUTRE_ID = "0b0b0b0b-1111-4222-8333-444444444444";
/** Montant HT du second apporteur : reconnaissable, et retiré des lectures de la console. */
export const AUTRE_HT = 77_777;
export const AUTRE_TTC = 93_332;
/** Prix client posé sur chaque ligne (la console le montre) : retiré des lectures de la console. */
export const PRIX_CLIENT = 999_999;

export type LigneBrute = Record<string, unknown> & { id: string };

export interface MondeArgent {
  presentations: LigneBrute[];
  commissions: LigneBrute[];
  pieces: LigneBrute[];
  releves: LigneBrute[];
  demandes: LigneBrute[];
  appels: LigneBrute[];
}

export interface Montants {
  ht: number;
  tva: number;
  ttc: number;
}

/**
 * Ce que les trois écrans DOIVENT montrer (et non ce qu'ils montrent) : écrit à la main, en centimes.
 * Une différence entre ceci et un écran est soit un écart daté de `ecarts-argent-attendus.ts`, soit un
 * échec.
 */
export interface CasArgent {
  regime: "assujetti" | "franchise_293b";
  statutDossier: "signe" | "resilie";
  challenges: boolean;
  monde: MondeArgent;
  /** Virement à venir montré à l'apporteur ; `null` : aucun. */
  virement: Montants | null;
  /** Virement à faire en console, TTC ; `null` : aucun. Par défaut : le TTC ci-dessus. */
  virementConsole?: number | null;
  /** Montants HT des lignes de commission de l'apporteur ; `null` : liste coupée, non comparée. */
  lignes: number[] | null;
  /** « Versé » sur douze mois, reprises déduites (décision 2). */
  verse: number;
  /** Total HT attendu de chaque facture qui en a un (net de ses avoirs). */
  factures: Record<string, number>;
  /** Toutes les pièces (autofactures, avoirs, relevés) que l'apporteur doit pouvoir ouvrir. */
  piecesLisibles: string[];
}

const F = "AXI-APP-2026-0101";
const F2 = "AXI-APP-2026-0102";
const AV = "AXI-APP-2026-0103";
const F_AUTRE = "AXI-APP-2026-9999";
const jourA = (j: string) => new Date(`${j}T09:00:00Z`);

const presentation = (
  id: string,
  apporteurId: string,
  nom: string,
  o: object = {},
): LigneBrute => ({
  id,
  apporteurId,
  denomination: nom,
  siren: "000000000",
  recueAt: jourA("2026-09-01"),
  statut: "confirmee",
  contactEnvoyeAt: jourA("2026-09-02"),
  confirmeeAt: jourA("2026-09-10"),
  protegeeJusquAt: jourA("2027-03-01"),
  prolongeeAt: null,
  ...o,
});

const ligne = (id: string, o: Record<string, unknown> = {}): LigneBrute => ({
  id,
  apporteurId: ID,
  factureId: `facture-${id}`,
  presentationId: "p1",
  presentation: { apporteurId: ID, denomination: "ENTREPRISE FICTIVE" },
  apporteur: { prenom: "Marie", nom: "Essai", regimeTva: "assujetti", siren: "000000000" },
  parrainage: false,
  activite: "formation",
  palier: null,
  factureHtCents: PRIX_CLIENT,
  montantCents: 50_000,
  statut: "due",
  releveMois: null,
  autofactureNumero: F,
  autofactureEmiseAt: jourA("2026-11-18"),
  avoirNumero: null,
  autofactureAttenteMotif: null,
  autofactureAttenteDepuis: null,
  litigeDepuis: null,
  litigeMotif: null,
  verseeAt: null,
  majAt: jourA("2026-11-18"),
  creeAt: jourA("2026-11-18"),
  prestationRealiseeAt: jourA("2026-11-01"),
  prestationRealiseePar: null,
  ...o,
});

const versee = (id: string, le: string, o: Record<string, unknown> = {}) =>
  ligne(id, { statut: "versee", verseeAt: jourA(le), releveMois: le.slice(0, 7), ...o });

const reprise = (id: string, o: Record<string, unknown> = {}) =>
  ligne(id, { statut: "reprise", montantCents: -20_000, avoirNumero: AV, ...o });

const piece = (numero: string, genre: "facture" | "avoir", ht: number): LigneBrute => ({
  id: numero,
  numero,
  apporteurId: ID,
  genre,
  regimeTva: "assujetti",
  numeroTva: null,
  totalHtCents: ht,
  totalTvaCents: ht / 5,
  totalTtcCents: ht + ht / 5,
  factureRectifiee: genre === "avoir" ? F : null,
});

/** Le second apporteur : une facture due, présente dans TOUS les mondes. */
const AUTRE_PRESENTATION = presentation("p-autre", AUTRE_ID, "AUTRE ENTREPRISE");
const AUTRE_PRIME = ligne("autre-prime", {
  apporteurId: AUTRE_ID,
  activite: "prime_challenge",
  presentationId: null,
  presentation: null,
  apporteur: { prenom: "Paul", nom: "Autre", regimeTva: "assujetti", siren: "111111111" },
  montantCents: AUTRE_HT,
  statut: "versee",
  verseeAt: jourA("2026-12-02"),
  releveMois: "2026-12",
  autofactureNumero: F_AUTRE,
});
const AUTRE_LIGNE = ligne("autre", {
  apporteurId: AUTRE_ID,
  presentationId: "p-autre",
  presentation: { apporteurId: AUTRE_ID, denomination: "AUTRE ENTREPRISE" },
  apporteur: { prenom: "Paul", nom: "Autre", regimeTva: "assujetti", siren: "111111111" },
  montantCents: AUTRE_HT,
  autofactureNumero: F_AUTRE,
});

function monde(commissions: LigneBrute[], o: Partial<MondeArgent> = {}): MondeArgent {
  return {
    presentations: [presentation("p1", ID, "ENTREPRISE FICTIVE"), AUTRE_PRESENTATION],
    // La prime sans présentation : seul le filtre par apporteur l'écarte.
    commissions: [...commissions, AUTRE_LIGNE, AUTRE_PRIME],
    pieces: [],
    releves: [],
    demandes: [],
    appels: [],
    ...o,
  };
}

const M = (ht: number): Montants => ({ ht, tva: ht / 5, ttc: ht + ht / 5 });
const cas = (c: Partial<CasArgent> & Pick<CasArgent, "monde">): CasArgent => ({
  regime: "assujetti",
  statutDossier: "signe",
  challenges: true,
  virement: null,
  lignes: [],
  verse: 0,
  factures: {},
  piecesLisibles: [],
  ...c,
});

const PRIME = ligne("prime", {
  activite: "prime_challenge",
  presentationId: null,
  presentation: null,
  montantCents: 30_000,
});
const RELEVE: LigneBrute = {
  id: "releve",
  apporteurId: ID,
  numero: "REL-2026-11-0001",
  periode: "2026-11",
  rang: 0,
  statut: "envoye",
  pdfR2Key: "cle",
  envoyeAt: jourA("2026-12-05"),
};

export const CAS_ARGENT = {
  simple: cas({
    monde: monde([ligne("c1")], { pieces: [piece(F, "facture", 50_000)] }),
    virement: M(50_000),
    lignes: [50_000],
    factures: { [F]: 50_000 },
    piecesLisibles: [F],
  }),
  sans_tva: cas({
    regime: "franchise_293b",
    monde: monde([
      ligne("c1", {
        apporteur: {
          prenom: "Marie",
          nom: "Essai",
          regimeTva: "franchise_293b",
          siren: "000000000",
        },
      }),
    ]),
    virement: { ht: 50_000, tva: 0, ttc: 50_000 },
    lignes: [50_000],
    factures: { [F]: 50_000 },
    piecesLisibles: [F],
  }),
  avoir: cas({
    monde: monde([ligne("c1"), reprise("r1")], {
      pieces: [piece(F, "facture", 50_000), piece(AV, "avoir", 20_000)],
    }),
    virement: M(30_000),
    lignes: [50_000, 20_000],
    factures: { [F]: 30_000 },
    piecesLisibles: [F, AV],
  }),
  reprise_apres_versement: cas({
    monde: monde(
      [
        versee("c1", "2026-10-20"),
        // L'avoir corrige F, déjà payée : il est déduit de la facture suivante (F2).
        reprise("r1", {
          autofactureNumero: F2,
          verseeAt: jourA("2026-12-05"),
          releveMois: "2026-12",
        }),
        versee("c2", "2026-12-05", { montantCents: 40_000, autofactureNumero: F2 }),
      ],
      {
        pieces: [
          piece(F, "facture", 50_000),
          piece(AV, "avoir", 20_000),
          piece(F2, "facture", 40_000),
        ],
      },
    ),
    lignes: [50_000, 20_000, 40_000],
    verse: 70_000,
    factures: { [F]: 50_000, [F2]: 20_000 },
    piecesLisibles: [F, F2, AV],
  }),
  // Facture de 500, avoir de 200 sur elle, le tout versé ensemble.
  avoir_verse: cas({
    monde: monde(
      [
        versee("c1", "2026-12-05"),
        reprise("r1", { verseeAt: jourA("2026-12-05"), releveMois: "2026-12" }),
      ],
      { pieces: [piece(F, "facture", 50_000), piece(AV, "avoir", 20_000)] },
    ),
    lignes: [50_000, 20_000],
    verse: 30_000,
    factures: { [F]: 30_000 },
    piecesLisibles: [F, AV],
  }),
  facture_en_partie_contestee: cas({
    monde: monde(
      [ligne("c1"), ligne("c2", { montantCents: 30_000, litigeDepuis: jourA("2026-12-01") })],
      { pieces: [piece(F, "facture", 80_000)] },
    ),
    virement: M(50_000),
    lignes: [50_000, 30_000],
    factures: { [F]: 80_000 },
    piecesLisibles: [F],
  }),
  litige: cas({
    monde: monde([ligne("c1", { montantCents: 45_000, litigeDepuis: jourA("2026-12-01") })]),
    lignes: [45_000],
    factures: { [F]: 45_000 },
    piecesLisibles: [F],
  }),
  examen: cas({
    monde: monde([ligne("c1", { montantCents: 45_000 })], {
      demandes: [
        {
          id: "d1",
          regime: "appel_v4",
          presentationId: "p1",
          appelContactId: "a1",
          memberId: "m1",
        },
      ],
      appels: [
        {
          id: "a1",
          demandeId: "d1",
          declareAt: jourA("2026-09-01"),
          controle: "doute",
          controleAt: jourA("2026-12-01"),
        },
      ],
    }),
    lignes: [45_000],
    factures: { [F]: 45_000 },
    piecesLisibles: [F],
  }),
  prime: cas({
    monde: monde([PRIME]),
    virement: M(30_000),
    lignes: [30_000],
    factures: { [F]: 30_000 },
    piecesLisibles: [F],
  }),
  prime_challenges_eteints: cas({
    challenges: false,
    monde: monde([PRIME]),
    virement: M(30_000),
    lignes: [30_000],
    factures: { [F]: 30_000 },
    piecesLisibles: [F],
  }),
  parrainage: cas({
    monde: monde([
      versee("par", "2026-12-02", {
        parrainage: true,
        montantCents: 12_500,
        presentationId: "p-filleul",
        presentation: { apporteurId: AUTRE_ID, denomination: "ENTREPRISE DU FILLEUL" },
      }),
    ]),
    lignes: [12_500],
    verse: 12_500,
    factures: { [F]: 12_500 },
    piecesLisibles: [F],
  }),
  resilie: cas({
    statutDossier: "resilie",
    monde: monde([ligne("c1"), reprise("r1")], {
      pieces: [piece(F, "facture", 50_000), piece(AV, "avoir", 20_000)],
      releves: [RELEVE],
    }),
    virement: M(30_000),
    lignes: [50_000, 20_000],
    factures: {},
    piecesLisibles: [F, AV, "REL-2026-11-0001"],
  }),
  annulee: cas({
    monde: monde([ligne("c1", { statut: "annulee", autofactureNumero: null })]),
    lignes: [],
  }),
  // Retenue : une ligne DÉJÀ facturée (avec une autre, restée due), annulée par un avoir soldé d'office.
  retenue: cas({
    monde: monde(
      [
        ligne("c1"),
        ligne("c2", { montantCents: 30_000, statut: "retenue" }),
        reprise("r1", {
          montantCents: -30_000,
          activite: "neutralisation",
          presentationId: null,
          presentation: null,
          releveMois: "2026-12",
          verseeAt: jourA("2026-12-01"),
        }),
      ],
      { pieces: [piece(F, "facture", 80_000), piece(AV, "avoir", 30_000)] },
    ),
    virement: M(50_000),
    lignes: [50_000],
    verse: 0,
    factures: { [F]: 50_000 },
    piecesLisibles: [F, AV],
  }),
  sans_commission: cas({
    monde: monde([versee("c1", "2026-12-02", { montantCents: 0, autofactureNumero: null })]),
    lignes: [],
  }),
  liste_coupee: cas({
    monde: monde([
      ...Array.from({ length: 300 }, (_, i) =>
        versee(`v${i}`, "2026-12-02", { montantCents: 100, autofactureNumero: F2 }),
      ),
      ligne("c1"),
    ]),
    virementConsole: 60_000,
    lignes: null,
    verse: 30_000,
    piecesLisibles: [],
  }),
} satisfies Record<string, CasArgent>;

export type NomCasArgent = keyof typeof CAS_ARGENT;

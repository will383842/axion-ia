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

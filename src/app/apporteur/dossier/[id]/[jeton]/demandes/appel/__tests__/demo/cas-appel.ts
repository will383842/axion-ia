// Cas fictifs de la carte « appel réel » : une fixture par état. Tout est inventé (aucun client réel).
// Les coordonnées sont fournies même pour les états où elles doivent rester MASQUÉES : c'est le test du masque.
import type { AppelEspace, EtatAppel } from "../../contrat-appel";

/** 19/12/2026, 10 h 00 à Paris (UTC+1). */
export const MAINTENANT = new Date("2026-12-19T09:00:00Z");
export const CREE_AT = new Date("2026-12-19T09:05:00Z"); // 10 h 05 à Paris

export const MARQUEURS = {
  entreprise: "Société Exemple-Alpha",
  contact: "Camille Exemple",
  telephone: "0600000000",
  email: "camille.exemple@exemple.invalid",
  ville: "Villeexemple",
  message: "Texte-confidentiel-du-client",
} as const;

const heures = (h: number, m = 0) => new Date(MAINTENANT.getTime() + (h * 60 + m) * 60_000);

const base: AppelEspace = {
  etat: "offre",
  test: false,
  finInitiale: heures(8),
  fin: heures(8),
  prolongations: 0,
  faits: {
    secteur: "Bâtiment",
    effectif: "10 à 49",
    departement: "Département 38",
    besoin: "Formation IA",
  },
  coordonnees: { ...MARQUEURS },
  messageClientAt: null,
  rendezVousAt: null,
  contact: null,
  rappelSouhaite: true,
};

export const CAS_APPEL = {
  offre: { ...base, fin: heures(8, 10), finInitiale: heures(8, 10) },
  offre_sans_faits: {
    ...base,
    faits: { secteur: null, effectif: null, departement: null, besoin: null },
  },
  pris: { ...base, etat: "pris", fin: heures(8), finInitiale: heures(8) },
  essai_1_avant: {
    ...base,
    etat: "essai",
    prolongations: 1,
    finInitiale: heures(4),
    fin: heures(24),
  },
  essai_1_apres: {
    ...base,
    etat: "essai",
    prolongations: 1,
    finInitiale: heures(-1),
    fin: heures(5),
  },
  essai_2: { ...base, etat: "essai", prolongations: 2, finInitiale: heures(-5), fin: heures(5) },
  contact_reservee: {
    ...base,
    etat: "contact",
    contact: {
      faitAt: heures(-2),
      reserveeJusqua: new Date("2027-02-17T22:59:00Z"),
      suite: "reservee",
    },
  },
  contact_fiche: {
    ...base,
    etat: "contact",
    contact: { faitAt: heures(-2), reserveeJusqua: null, suite: "fiche_a_completer" },
  },
  contact_a_trancher: {
    ...base,
    etat: "contact",
    contact: { faitAt: heures(-2), reserveeJusqua: null, suite: "a_trancher" },
  },
  trop_tard: { ...base, etat: "trop_tard", fin: heures(-1) },
  reprise_equipe: { ...base, etat: "reprise_equipe" },
  deja_prise: { ...base, etat: "deja_prise" },
  pause: { ...base, etat: "pause" },
  inconnu: { ...base, etat: "inconnu" },
  non_prenable: { ...base, etat: "non_prenable" },
  plus_disponible: { ...base, etat: "plus_disponible" },
  test: { ...base, test: true, fin: heures(8) },
} satisfies Record<string, AppelEspace>;

export type CleCas = keyof typeof CAS_APPEL;
export const CLES_CAS = Object.keys(CAS_APPEL) as CleCas[];

export const ETAT_DE_CAS: Record<CleCas, EtatAppel> = {
  offre: "offre",
  offre_sans_faits: "offre",
  pris: "pris",
  essai_1_avant: "essai",
  essai_1_apres: "essai",
  essai_2: "essai",
  contact_reservee: "contact",
  contact_fiche: "contact",
  contact_a_trancher: "contact",
  trop_tard: "trop_tard",
  reprise_equipe: "reprise_equipe",
  deja_prise: "deja_prise",
  pause: "pause",
  inconnu: "inconnu",
  non_prenable: "non_prenable",
  plus_disponible: "plus_disponible",
  test: "offre",
};

// Machine d'états de l'historique des photos d'un apporteur (A0-01, PLAN § 2). Module PUR : aucun accès
// base ni disque, utilisable partout (pas de `server-only`).

export const CHANGEMENTS_PAR_JOUR = 3;
export const EXAMENS_PAR_JOUR = 10;
/** Une ligne « en examen » plus ancienne est une requête morte : elle passe en « non publiée / abandon ». */
export const EXAMEN_ABANDON_MS = 600_000;

export const ETATS_PHOTO = [
  "en_examen",
  "refusee",
  "non_publiee",
  "publiee",
  "precedente",
  "retiree",
] as const;
export type EtatPhoto = (typeof ETATS_PHOTO)[number];

export type OriginePhoto = "espace" | "ma_page" | "reprise";
export type RaisonNonPublication =
  "vision_eteinte" | "delai" | "erreur" | "budget" | "limite" | "abandon";
export type MotifRefusAuto = "plusieurs_visages" | "aucun_visage" | "texte" | "contenu" | "floue";
export type MotifRetraitConsole =
  "contenu_inapproprie" | "pas_la_personne" | "demande_de_la_personne" | "autre";
export type VerdictExamen = "ok" | "refus" | "indisponible" | "humain";

/** Les 9 états rendus à l'espace (E-20, pour DS-18). Aucun ne parle de validation par une personne. */
export const ETATS_PHOTO_ESPACE = [
  "sans_photo",
  "photo_en_place",
  "verification_en_cours",
  "mise_a_jour_partout",
  "a_refaire",
  "limite_du_jour",
  "verification_indisponible",
  "retiree_par_moi",
  "retiree_par_axion",
] as const;
export type EtatPhotoEspace = (typeof ETATS_PHOTO_ESPACE)[number];

const TRANSITIONS: Readonly<Record<EtatPhoto, readonly EtatPhoto[]>> = {
  en_examen: ["refusee", "non_publiee", "publiee"],
  refusee: [],
  non_publiee: [],
  publiee: ["precedente", "retiree"],
  precedente: ["publiee", "retiree"],
  retiree: ["publiee"],
};

export function transitionPermise(de: EtatPhoto, vers: EtatPhoto): boolean {
  return TRANSITIONS[de].includes(vers);
}

export interface LignePhoto {
  id: string;
  etat: EtatPhoto;
  retraitOrigine: "personne" | "console" | null;
  examenVerdict: VerdictExamen | null;
  remplaceeAt: Date | null;
  retireeAt: Date | null;
}

/**
 * Éligible au retour : précédente, ou retirée par la personne elle-même ; verdict acquis (ok ou humain).
 * Le contrôle des fichiers (original lisible OU variantes à l'écart) se fait dans le circuit, qui touche le disque.
 */
export function estEligibleAuRetour(
  l: Pick<LignePhoto, "etat" | "retraitOrigine" | "examenVerdict">,
): boolean {
  if (l.examenVerdict !== "ok" && l.examenVerdict !== "humain") return false;
  if (l.etat === "precedente") return true;
  return l.etat === "retiree" && l.retraitOrigine === "personne";
}

const quand = (l: LignePhoto): number => (l.retireeAt ?? l.remplaceeAt)?.getTime() ?? 0;

/** « La photo précédente » : la plus récente éligible, par `coalesce(retireeAt, remplaceeAt)`. */
export function photoPrecedente<T extends LignePhoto>(lignes: readonly T[]): T | null {
  let meilleure: T | null = null;
  for (const l of lignes) {
    if (!estEligibleAuRetour(l)) continue;
    if (meilleure === null || quand(l) > quand(meilleure)) meilleure = l;
  }
  return meilleure;
}

export interface DerniereLigne {
  etat: EtatPhoto;
  retraitOrigine: "personne" | "console" | null;
  raisonNonPublication: RaisonNonPublication | null;
}

/**
 * État rendu à l'espace. `enCours` : l'appel est en route (état client). `derniere` : la ligne la plus récente de
 * l'historique ; `recente` dit que son résultat est celui qu'on vient d'obtenir (sinon la photo est « en place »).
 */
export function etatPhotoEspace(e: {
  aPhoto: boolean;
  derniere: DerniereLigne | null;
  enCours: boolean;
  recente: boolean;
}): EtatPhotoEspace {
  if (e.enCours) return "verification_en_cours";
  const d = e.derniere;
  if (d && e.recente) {
    if (d.etat === "publiee") return "mise_a_jour_partout";
    if (d.etat === "refusee") return "a_refaire";
    if (d.etat === "non_publiee") {
      return d.raisonNonPublication === "limite" ? "limite_du_jour" : "verification_indisponible";
    }
  }
  if (!e.aPhoto) {
    if (d?.etat === "retiree")
      return d.retraitOrigine === "console" ? "retiree_par_axion" : "retiree_par_moi";
    return "sans_photo";
  }
  return "photo_en_place";
}

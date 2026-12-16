/**
 * Affectation d'une demande venue d'une page, et son suivi — règles PURES (aucun écran, aucun appel, aucun
 * changement de comportement tant qu'un lot suivant ne les importe pas).
 *
 * Décisions de Will (D11 à D19 acceptées, D13 RÉVISÉE) :
 *  · date de la réservation (textes validés le 16/12/2026) : la RÉCEPTION si le SIRET est identifié en 5 jours ouvrés
 *    au plus, sinon la date d'IDENTIFICATION ; une déclaration d'un autre apporteur faite entre la réception et
 *    l'identification prime. Elle cède devant une réservation ANTÉRIEURE et tombe si l'entreprise était déjà cliente ;
 *  · la priorité de la personne dure 4 HEURES OUVRÉES (`lib/heures-ouvrees`), JAMAIS une obligation : ne rien noter
 *    dans ce délai NE FAIT JAMAIS perdre la réservation, la Société rappelle, c'est tout ;
 *  · un premier geste (joint OU pas joint) dans la priorité la marque « gardée » ; sans geste, la réservation reste (« provisoire ») ;
 *  · alerte console si aucune suite 5 jours ouvrés après la date de rappel annoncée ;
 *  · note facultative de 280 caractères ; SIRET saisi par la personne, sinon complété en console ;
 *  · sans avenant v2 accepté : la règle actuelle s'applique (aucune affectation).
 */
import { ajouterMinutesOuvrees } from "@/lib/heures-ouvrees";
import { ajouterJoursOuvres } from "@/lib/jours-ouvres";
import { checkSiretFormat, normalizeSiret } from "@/lib/siret";

/** Priorité offerte à la personne : 4 heures ouvrées, jamais une obligation. */
export const PRIORITE_MINUTES_OUVREES = 240;
/** Alerte console : aucune suite 5 jours ouvrés après la date de rappel annoncée. */
export const DELAI_ALERTE_SUITE_JOURS_OUVRES = 5;
/** Marque, dans la `note` de la présentation, qu'elle vient d'une demande écrite depuis une page. */
export const NOTE_ORIGINE_DEMANDE_PAGE = "Demande reçue par la page (réservation automatique)";
/** Longueur maximale de la note (caractères, pas octets). */
export const NOTE_SUIVI_MAX = 280;

export const AFFECTATIONS = ["provisoire", "gardee", "perdue", "a_trancher", "aucune"] as const;
export type Affectation = (typeof AFFECTATIONS)[number];

export const GESTES_SUIVI = ["joint", "pas_joint", "prevu"] as const;
export type GesteSuivi = (typeof GESTES_SUIVI)[number];

/** Fin de la priorité : 4 heures ouvrées après la réception (hors plage, le compteur attend l'ouverture). */
export function finPriorite(recueAt: Date): Date {
  return ajouterMinutesOuvrees(recueAt, PRIORITE_MINUTES_OUVREES);
}

/** Délai d'identification du SIRET au-delà duquel la réservation prend la date d'identification. */
export const DELAI_IDENTIFICATION_JOURS_OUVRES = 5;

const jourParis = (d: Date): string =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" }).format(d);

/**
 * Horodatage de la réservation : la RÉCEPTION de la demande si le SIRET est identifié dans les 5 jours ouvrés qui la
 * suivent (la fin du 5e jour, heure de Paris, compte), sinon la date d'IDENTIFICATION. `identifieAt` nul : le SIRET
 * figurait à la réception (ou n'est pas encore identifié) : la réception.
 */
export function horodatageReservation(recueAt: Date, identifieAt: Date | null = null): Date {
  if (!identifieAt || identifieAt.getTime() <= recueAt.getTime()) return recueAt;
  const limite = ajouterJoursOuvres(recueAt, DELAI_IDENTIFICATION_JOURS_OUVRES);
  return jourParis(identifieAt) <= jourParis(limite) ? recueAt : identifieAt;
}

/** Un geste compte-t-il comme « premier geste » qui garde l'entreprise ? Joint OU pas joint, jamais « prévu ». */
export function gardeLEntreprise(geste: GesteSuivi): boolean {
  return geste === "joint" || geste === "pas_joint";
}

export interface GesteDate {
  geste: GesteSuivi;
  gesteAt: Date;
}

/** Date du premier geste qui garde l'entreprise, à partir de la réception ; `null` s'il n'y en a pas. */
export function premierGesteGardeAt(gestes: readonly GesteDate[], recueAt: Date): Date | null {
  let premier: Date | null = null;
  for (const g of gestes) {
    if (!gardeLEntreprise(g.geste)) continue;
    // Un geste daté d'avant la réception ne peut pas répondre à la demande.
    if (g.gesteAt.getTime() < recueAt.getTime()) continue;
    if (premier === null || g.gesteAt.getTime() < premier.getTime()) premier = g.gesteAt;
  }
  return premier;
}

export type MotifAffectation =
  | "avenant_non_accepte"
  | "siret_a_confirmer"
  | "arbitrage_console"
  | "deja_cliente"
  | "controle_impossible"
  | "reservation_anterieure"
  | "horodatage_egal"
  | "geste_dans_la_priorite"
  | "priorite_en_cours"
  | "priorite_depassee_sans_geste"
  | "deja_perdue";

export interface ContexteAffectation {
  /** Avenant `demandes-page-v2` accepté par la personne (D12). */
  avenantV2Accepte: boolean;
  /** Réception de la demande. */
  recueAt: Date;
  /** Date à laquelle le SIRET a été identifié (console) ; `null` : présent à la réception ou pas encore identifié. */
  identifieAt?: Date | null;
  maintenant: Date;
  /**
   * L'entreprise était-elle déjà cliente **À LA DATE DE RÉCEPTION** de la demande (art. 3.3 : facture de moins de 24
   * mois, devis de moins de 6 mois, devis signé non facturé, comptés AVANT la réception) ? Jamais au moment de
   * l'évaluation : le devis ou la facture qu'Axion-IA.com émet grâce à la personne ne retire pas l'entreprise qu'elle
   * a gardée. `null` : contrôle impossible, la décision est renvoyée à un humain (sauf pour une entreprise déjà
   * `gardee`, qui le reste). Sans SIRET, l'appelant contrôle par le nom et la ville ; `false` veut dire « aucune
   * correspondance connue ».
   */
  entrepriseDejaClienteALaReception: boolean | null;
  /**
   * Réservation d'UNE AUTRE personne sur la même entreprise (jamais son nom ici) : son horodatage seulement.
   * Contrat : s'il y en a plusieurs, l'appelant passe la PLUS ANCIENNE (la fonction ne compare qu'une date).
   */
  reservationAutreAt: Date | null;
  /** Gestes déjà notés par la personne. */
  gestes: readonly GesteDate[];
  /** Affectation déjà posée (null : première évaluation). */
  actuelle: Affectation | null;
  /**
   * Le contrôle « déjà cliente » a-t-il DÉJÀ été passé une fois (une réservation est liée) ? Une demande `gardee`
   * sans SIRET l'est devenue par un simple geste, sans aucun contrôle : face à un contrôle impossible, elle part en
   * `a_trancher` tant que ce contrôle n'a jamais abouti. Absent : faux.
   */
  controleDejaFait?: boolean;
}

export interface ResultatAffectation {
  affectation: Affectation;
  motif: MotifAffectation;
}

/**
 * Évalue l'affectation. Fonction pure et rejouable : à la réception, à l'identification du SIRET, à chaque geste, à
 * l'échéance de la priorité.
 *
 * Ordre : avenant → déjà cliente → contrôle impossible → autre réservation antérieure → priorité et geste.
 * `perdue` est TERMINALE. Une entreprise `gardee` reste gardée face à un avenant lu faux ou à un contrôle devenu
 * impossible APRÈS COUP, c'est-à-dire une fois une réservation posée (`controleDejaFait`) (seuls comptent la réception, une réservation antérieure et une entreprise déjà cliente à la
 * réception). Une entreprise jamais affectée qui se révèle indisponible reste `aucune` ; une entreprise
 * déjà affectée (provisoire ou gardée) qui se révèle indisponible devient `perdue` (« elle cède », « elle tombe »).
 */
export function evaluerAffectation(c: ContexteAffectation): ResultatAffectation {
  if (c.actuelle === "perdue") return { affectation: "perdue", motif: "deja_perdue" };
  const dejaAffectee = c.actuelle === "provisoire" || c.actuelle === "gardee";
  const indisponible = (motif: MotifAffectation): ResultatAffectation => ({
    affectation: dejaAffectee ? "perdue" : "aucune",
    motif,
  });

  const gardee = c.actuelle === "gardee";
  if (!c.avenantV2Accepte && !gardee)
    return { affectation: "aucune", motif: "avenant_non_accepte" };
  if (c.entrepriseDejaClienteALaReception === true) return indisponible("deja_cliente");
  if (c.entrepriseDejaClienteALaReception === null && !(gardee && c.controleDejaFait === true))
    return { affectation: "a_trancher", motif: "controle_impossible" };

  if (c.reservationAutreAt) {
    const autre = c.reservationAutreAt.getTime();
    const moi = horodatageReservation(c.recueAt, c.identifieAt ?? null).getTime();
    if (autre < moi) return indisponible("reservation_anterieure");
    // Déclaration d'un autre apporteur faite entre la réception et l'identification : elle prime.
    if (c.identifieAt && autre > c.recueAt.getTime() && autre < c.identifieAt.getTime())
      return indisponible("reservation_anterieure");
    if (autre === moi) return { affectation: "a_trancher", motif: "horodatage_egal" };
  }

  const fin = finPriorite(c.recueAt);
  const geste = premierGesteGardeAt(c.gestes, c.recueAt);
  if (geste && geste.getTime() <= fin.getTime()) {
    return { affectation: "gardee", motif: "geste_dans_la_priorite" };
  }
  // Priorité échue sans geste : la réservation reste, la Société rappelle. Jamais « perdue » pour ce motif.
  if (c.maintenant.getTime() > fin.getTime()) {
    return { affectation: "provisoire", motif: "priorite_depassee_sans_geste" };
  }
  return { affectation: "provisoire", motif: "priorite_en_cours" };
}

/* ───────────────────────── Suivi ───────────────────────── */

/** Date d'alerte : 5 jours ouvrés après la date de rappel annoncée. */
export function echeanceAlerteSuite(rappelPrevuAt: Date): Date {
  return ajouterJoursOuvres(rappelPrevuAt, DELAI_ALERTE_SUITE_JOURS_OUVRES);
}

export interface GesteSuiviComplet extends GesteDate {
  rappelPrevuAt?: Date | null;
}

/**
 * Alerte console : le dernier rappel « prévu » date de plus de 5 jours ouvrés et aucun geste « joint » ou « pas joint »
 * n'a été noté depuis l'annonce. Un nouveau « prévu » remplace le précédent (la date annoncée change).
 */
export function alerteSuiviSansSuite(
  gestes: readonly GesteSuiviComplet[],
  maintenant: Date,
): { alerte: boolean; echeance: Date | null } {
  let dernier: GesteSuiviComplet | null = null;
  for (const g of gestes) {
    if (g.geste !== "prevu" || !g.rappelPrevuAt) continue;
    if (!dernier || g.gesteAt.getTime() > dernier.gesteAt.getTime()) dernier = g;
  }
  if (!dernier || !dernier.rappelPrevuAt) return { alerte: false, echeance: null };
  const echeance = echeanceAlerteSuite(dernier.rappelPrevuAt);
  const annonceAt = dernier.gesteAt.getTime();
  const suite = gestes.some((g) => gardeLEntreprise(g.geste) && g.gesteAt.getTime() >= annonceAt);
  return { alerte: !suite && maintenant.getTime() > echeance.getTime(), echeance };
}

/** Note facultative : rognée, vide = `null`, jamais plus de 280 caractères (refus, pas de coupure silencieuse). */
export function validerNoteSuivi(
  brut: string | null | undefined,
): { ok: true; note: string | null } | { ok: false; motif: "trop_longue" } {
  // Un formulaire envoie ses retours à la ligne en CRLF, que le navigateur comptait pour UN caractère (`maxLength`) :
  // même compte des deux côtés.
  const note = (brut ?? "").replace(/\r\n?/g, "\n").trim();
  if (!note) return { ok: true, note: null };
  if ([...note].length > NOTE_SUIVI_MAX) return { ok: false, motif: "trop_longue" };
  return { ok: true, note };
}

/** Code court du choix : lettres minuscules et tiret bas, 40 caractères au plus (la liste est tenue par l'écran). */
export function choixSuiviValide(choix: string | null | undefined): boolean {
  return typeof choix === "string" && /^[a-z][a-z_]{0,39}$/.test(choix);
}

export type MotifGesteRefuse =
  | "geste_inconnu"
  | "rappel_manquant"
  | "rappel_dans_le_passe"
  | "choix_invalide"
  | "note_trop_longue";

export interface SaisieSuivi {
  geste: string;
  gesteAt: Date;
  choix?: string | null;
  note?: string | null;
  rappelPrevuAt?: Date | null;
}

export interface SuiviValide {
  geste: GesteSuivi;
  gesteAt: Date;
  choix: string | null;
  note: string | null;
  /** Posée seulement pour un geste « prévu » ; vidée sinon. */
  rappelPrevuAt: Date | null;
}

/** Contrôle d'une saisie de suivi. Un geste « prévu » exige une date de rappel postérieure au geste. */
export function validerSuivi(
  s: SaisieSuivi,
): { ok: true; suivi: SuiviValide } | { ok: false; motif: MotifGesteRefuse } {
  if (!(GESTES_SUIVI as readonly string[]).includes(s.geste))
    return { ok: false, motif: "geste_inconnu" };
  const geste = s.geste as GesteSuivi;
  const note = validerNoteSuivi(s.note);
  if (!note.ok) return { ok: false, motif: "note_trop_longue" };
  const choix = s.choix ?? null;
  if (choix !== null && !choixSuiviValide(choix)) return { ok: false, motif: "choix_invalide" };
  let rappelPrevuAt: Date | null = null;
  if (geste === "prevu") {
    if (!s.rappelPrevuAt) return { ok: false, motif: "rappel_manquant" };
    if (s.rappelPrevuAt.getTime() <= s.gesteAt.getTime())
      return { ok: false, motif: "rappel_dans_le_passe" };
    rappelPrevuAt = s.rappelPrevuAt;
  }
  return { ok: true, suivi: { geste, gesteAt: s.gesteAt, choix, note: note.note, rappelPrevuAt } };
}

/**
 * SIRET retenu : celui que la personne a saisi s'il est valable, sinon celui que la console a complété.
 * Un SIRET invalide n'est jamais retenu (le champ est facultatif : `null`).
 */
export function siretRetenu(
  saisiParLaPersonne: string | null | undefined,
  completeEnConsole: string | null | undefined,
): { siret: string; source: "personne" | "console" } | null {
  for (const [brut, source] of [
    [saisiParLaPersonne, "personne"],
    [completeEnConsole, "console"],
  ] as const) {
    if (!brut || !normalizeSiret(brut)) continue;
    const c = checkSiretFormat(brut);
    if (c.ok) return { siret: c.value, source };
  }
  return null;
}

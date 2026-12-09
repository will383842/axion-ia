/**
 * Déduction du prix de la Journée IA sur un devis de projet (CGV art. 47.7) : la RÈGLE, pure.
 *
 * Aucun accès base, aucune horloge : le jour de Paris (`aujourdhuiParis`) et les journées
 * candidates (`sources.ts`, PR D2) sont passés en argument. Aucun montant écrit ici : le seuil,
 * le délai et le prix de la journée viennent de `journee-ia-commun.ts` et de `pricing.ts`, ou
 * de l'appelant.
 *
 * Plan : `refonte-2027/11-deduction-devis/PLAN-DEDUCTION.md` §§ 1 à 3. Montants en CENTIMES HT,
 * dates en jours civils `AAAA-MM-JJ`.
 */

import { INTERVENTION_TIERS, JOURNEE_IA_TIER, UN_A_UN_TIERS } from "@/content/pricing";
import { htLignesRecurrentesCents } from "@/features/apporteurs-reseau/regles";
import type { OffreDevisV1 } from "@/server/qualiopi/devis/offre-devis";

/** Type de la ligne négative de déduction (schémas serveur et écran : PR D3). */
export const TYPE_LIGNE_DEDUCTION = "deduction_journee_ia";

export type ActiviteDevis = "formation" | "un_a_un" | "audit" | "implementation" | "site_web";

/** Ligne de devis, telle que la règle la lit (sous-ensemble de `ligneSchema`). */
export interface LigneRegle {
  designation: string;
  quantite: number;
  prixUnitaireHtCents: number;
  type?: string | undefined;
  offreTierId?: string | undefined;
  offreCode?: string | undefined;
}

export type OrigineDate = "garantie" | "mission" | "session" | "saisie";

/** Une journée du client, rendue par `sources.ts`. */
export interface JourneeCandidate {
  journeeDevisId: string;
  numero: string;
  /** Jour de Paris, `AAAA-MM-JJ` ; `null` si aucune source ne la donne. */
  dateJournee: string | null;
  origineDate: OrigineDate | null;
  /** La journée a eu lieu (mission ou session `realisee`, ou date validée à la main). */
  realisee: boolean;
  /** Prix HT réellement facturé sur le devis de la journée ; `null` si illisible. */
  prixHtCents: number | null;
  /** Remboursée au titre de la garantie (art. 47.10), décision ou demande réputée acceptée. */
  remboursee: boolean;
  /** Déjà acquise par un autre devis de projet. */
  dejaDeduite: { devisId: string; numero: string } | null;
  /** Demande de remboursement reçue, sans décision : proposée, avec avertissement (plan § 3.5). */
  garantieEnCours?: boolean;
  /** Décision « avoir » (geste commercial) : question 2 à Williams ; par défaut proposée, avec avertissement. */
  decisionAvoir?: boolean;
}

export type RaisonRefus =
  | "devis_journee_ia"
  | "formation"
  | "aucune_journee"
  | "journee_non_realisee"
  | "delai_depasse"
  | "sous_le_seuil"
  | "journee_remboursee"
  | "deja_deduite"
  | "date_inconnue";

/** Texte clair de chaque raison (affiché tel quel dans l'écran, PR D5). */
export const TEXTE_RAISON: Readonly<Record<RaisonRefus, string>> = {
  devis_journee_ia: "Ce devis est celui d'une Journée IA : aucune déduction.",
  formation: "Une formation n'ouvre jamais droit à la déduction.",
  aucune_journee: "Aucune Journée IA signée pour ce client.",
  journee_non_realisee: "La Journée IA n'a pas encore eu lieu.",
  delai_depasse: "Le délai pour signer après la journée est dépassé.",
  sous_le_seuil: "Le prix de mise en place est sous le seuil de déduction.",
  journee_remboursee: "La Journée IA a été remboursée au titre de la garantie.",
  deja_deduite: "La déduction de cette journée a déjà été utilisée sur un autre devis.",
  date_inconnue: "La date de la Journée IA est inconnue : à saisir à la main, avec un motif.",
};

export interface EntreeDeduction {
  devis: {
    journeeIa: boolean;
    activite: ActiviteDevis | null;
    lignes: readonly LigneRegle[];
    offre: OffreDevisV1 | null;
    /** Devis remplacé par cette révision : sa déduction est reprise, pas comptée deux fois. */
    replacesDevisId: string | null;
    /** Une session de formation est liée au devis. */
    sessionFormationLiee?: boolean;
  };
  journees: readonly JourneeCandidate[];
  /** Jour de Paris, `AAAA-MM-JJ` (création ou signature). */
  aujourdhuiParis: string;
  seuilCents: number;
  delaiJours: number;
}

export type Proposition =
  | {
      applicable: true;
      journee: JourneeCandidate;
      montantCents: number;
      dateLimite: string;
      baseMiseEnPlaceCents: number;
      /** Devis à formules : la base dépend du choix, la déduction se confirme à la signature. */
      conditionnelle: boolean;
      /** L'activité du devis n'est pas renseignée : la base décide seule. */
      activiteNonRenseignee: boolean;
    }
  | { applicable: false; raison: RaisonRefus; detail: string };

// ─────────────────────────────────────────────────────────────────────────────
// Dates civiles

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `AAAA-MM-JJ` + n jours, en arithmétique de dates civiles (aucun décalage d'heure d'été). */
export function ajouterJours(iso: string, jours: number): string {
  const m = ISO.exec(iso);
  if (!m) throw new RangeError(`Date civile invalide : ${iso}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + jours));
  return d.toISOString().slice(0, 10);
}

// ─────────────────────────────────────────────────────────────────────────────
// Base « prix de mise en place »

const LIGNE_DEPLACEMENT = /(?<![a-z0-9])(?:deplacement|frais\s+de\s+route|debours|peage|hotel)/;

function sansAccents(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function ligneDeplacement(l: LigneRegle): boolean {
  return LIGNE_DEPLACEMENT.test(sansAccents(l.designation));
}

/**
 * Lignes qui se facturent dans la durée (abonnement d'utilisation, forfaits IA, jetons, accès à
 * l'outil) : jamais dans la base de la déduction (CGV art. 47.7 : ni l'abonnement, ni
 * « l'utilisation de l'IA »). Détection PROPRE à la déduction : `MOTS_RECURRENTS` des commissions
 * ne bouge pas. Volontairement large : se tromper vers « récurrent » déduit MOINS, jamais plus.
 * Une nature explicite par ligne (plan § 12) la remplacera plus tard.
 */
const LIGNE_RECURRENTE_DEDUCTION = new RegExp(
  "(?<![a-z0-9])(?:" +
    [
      "mois",
      "mensuel\\w*",
      "mensualite\\w*",
      "annuel\\w*",
      "par\\s+an",
      "redevance\\w*",
      "location",
      "forfaits?\\s+ia",
      "credits?\\s+ia",
      "jetons?",
      "tokens?",
      "consommation",
      "utilisation",
      "acces",
      "saas",
    ].join("|") +
    ")",
);

export function ligneRecurrenteDeduction(l: LigneRegle): boolean {
  return (
    htLignesRecurrentesCents([l]) > 0 || LIGNE_RECURRENTE_DEDUCTION.test(sansAccents(l.designation))
  );
}

function montantLigne(l: LigneRegle): number {
  return Math.round(l.quantite * l.prixUnitaireHtCents);
}

/**
 * Prix de mise en place HT AVANT déduction : les lignes positives, moins les lignes récurrentes
 * (abonnement, maintenance, hébergement… via `htLignesRecurrentesCents`, plus mensuel, forfait IA,
 * jetons, accès… via `ligneRecurrenteDeduction`), les
 * déplacements et débours, et la ligne de déduction elle-même.
 */
export function baseMiseEnPlaceCents(lignes: readonly LigneRegle[]): number {
  let total = 0;
  for (const l of lignes) {
    if (l.type === TYPE_LIGNE_DEDUCTION) continue;
    const m = montantLigne(l);
    if (m <= 0) continue;
    if (ligneRecurrenteDeduction(l)) continue;
    if (ligneDeplacement(l)) continue;
    total += m;
  }
  return total;
}

/**
 * Base d'un devis à formules pour une formule et des automatisations retenues : achat = lignes
 * d'achat (hors maintenance, qui est un bloc à part) ; abonnement = mise en service, jamais la
 * mensualité.
 */
export function baseMiseEnPlaceFormuleCents(
  offre: OffreDevisV1,
  formule: "achat" | "abonnement",
  automatisationsRetenues: readonly string[],
): number {
  const lignes =
    formule === "achat"
      ? (offre.achat?.lignes ?? [])
      : (offre.abonnement?.miseEnServiceLignes ?? []);
  const base = lignes.reduce((s, l) => s + Math.round(l.quantite * l.prixHtCents), 0);
  const autos = offre.automatisations
    .filter((a) => automatisationsRetenues.includes(a.code))
    .reduce((s, a) => s + a.prixHtCents, 0);
  return base + autos;
}

/** Base la plus haute des formules proposées, toutes automatisations retenues (proposition à l'émission). */
function baseMaxOffre(offre: OffreDevisV1): number {
  const codes = offre.automatisations.map((a) => a.code);
  const bases = offre.formulesProposees.map((f) => baseMiseEnPlaceFormuleCents(offre, f, codes));
  return bases.length > 0 ? Math.max(...bases) : 0;
}

// ─────────────────────────────────────────────────────────────────────────────
// Formation

const TIERS_FORMATION: ReadonlySet<string> = new Set(
  [...INTERVENTION_TIERS, ...UN_A_UN_TIERS].map((t) => t.id.toLowerCase()),
);

function estUneFormation(e: EntreeDeduction["devis"]): boolean {
  if (e.activite === "formation" || e.activite === "un_a_un") return true;
  if (e.sessionFormationLiee) return true;
  return e.lignes.some((l) =>
    [l.offreTierId, l.offreCode].some(
      (v) => typeof v === "string" && TIERS_FORMATION.has(v.trim().toLowerCase()),
    ),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Règle

/** Avancement d'un refus de candidate : le plus avancé donne la raison rendue à l'admin. */
const RANG_REFUS: Readonly<Record<RaisonRefus, number>> = {
  devis_journee_ia: 0,
  formation: 0,
  aucune_journee: 0,
  sous_le_seuil: 0,
  journee_non_realisee: 1,
  journee_remboursee: 2,
  deja_deduite: 3,
  date_inconnue: 4,
  delai_depasse: 5,
};

function refusCandidate(
  j: JourneeCandidate,
  e: EntreeDeduction,
): { raison: RaisonRefus; detail: string } | { dateLimite: string } {
  if (!j.realisee)
    return { raison: "journee_non_realisee", detail: `${j.numero} : journée non tenue.` };
  // Une date postérieure au jour de Paris n'est pas une journée tenue (garantie préremplie
  // depuis une mission encore planifiée).
  if (j.dateJournee && ISO.test(j.dateJournee) && j.dateJournee > e.aujourdhuiParis)
    return {
      raison: "journee_non_realisee",
      detail: `${j.numero} : journée prévue le ${j.dateJournee}, pas encore tenue.`,
    };
  if (j.remboursee)
    return { raison: "journee_remboursee", detail: `${j.numero} : journée remboursée (garantie).` };
  if (j.dejaDeduite && j.dejaDeduite.devisId !== e.devis.replacesDevisId)
    return {
      raison: "deja_deduite",
      detail: `${j.numero} : déduction déjà utilisée par ${j.dejaDeduite.numero}.`,
    };
  if (!j.dateJournee || !ISO.test(j.dateJournee))
    return { raison: "date_inconnue", detail: `${j.numero} : date de la journée inconnue.` };
  const dateLimite = ajouterJours(j.dateJournee, e.delaiJours);
  if (e.aujourdhuiParis > dateLimite)
    return {
      raison: "delai_depasse",
      detail: `${j.numero} : dernier jour pour signer le ${dateLimite}.`,
    };
  return { dateLimite };
}

const refus = (raison: RaisonRefus, detail?: string): Proposition => ({
  applicable: false,
  raison,
  detail: detail ?? TEXTE_RAISON[raison],
});

export function proposerDeduction(entree: EntreeDeduction): Proposition {
  const { devis } = entree;
  if (devis.journeeIa) return refus("devis_journee_ia");
  if (estUneFormation(devis)) return refus("formation");
  if (entree.journees.length === 0) return refus("aucune_journee");

  // Candidates utilisables, la plus récente d'abord (à date égale : numéro, pour un ordre stable).
  const utilisables: Array<{ j: JourneeCandidate; dateLimite: string }> = [];
  const refusees: Array<{ j: JourneeCandidate; raison: RaisonRefus; detail: string }> = [];
  for (const j of entree.journees) {
    const r = refusCandidate(j, entree);
    if ("dateLimite" in r) utilisables.push({ j, dateLimite: r.dateLimite });
    else refusees.push({ j, ...r });
  }
  if (utilisables.length === 0) {
    refusees.sort(
      (a, b) =>
        RANG_REFUS[b.raison] - RANG_REFUS[a.raison] ||
        (b.j.dateJournee ?? "").localeCompare(a.j.dateJournee ?? "") ||
        a.j.numero.localeCompare(b.j.numero),
    );
    const premier = refusees[0];
    if (!premier) return refus("aucune_journee");
    return refus(premier.raison, premier.detail);
  }
  utilisables.sort(
    (a, b) =>
      (b.j.dateJournee ?? "").localeCompare(a.j.dateJournee ?? "") ||
      a.j.numero.localeCompare(b.j.numero),
  );
  const retenue = utilisables[0];
  if (!retenue) return refus("aucune_journee");
  const { j: journee, dateLimite } = retenue;

  const conditionnelle = devis.offre !== null;
  const base = devis.offre ? baseMaxOffre(devis.offre) : baseMiseEnPlaceCents(devis.lignes);
  if (base < entree.seuilCents) {
    return refus(
      "sous_le_seuil",
      `Prix de mise en place avant déduction : ${base} centimes HT, seuil : ${entree.seuilCents} centimes HT.`,
    );
  }

  // Défaut : prix HT réellement facturé sur le devis de la journée, à défaut le prix du catalogue.
  const prixCatalogue =
    JOURNEE_IA_TIER.priceFlat == null ? null : Math.round(JOURNEE_IA_TIER.priceFlat * 100);
  const prixJournee =
    journee.prixHtCents != null && journee.prixHtCents > 0 ? journee.prixHtCents : prixCatalogue;
  if (prixJournee == null || prixJournee <= 0) {
    throw new Error(
      "JOURNEE_IA_TIER.priceFlat est absent : le montant de la déduction est incalculable.",
    );
  }

  return {
    applicable: true,
    journee,
    montantCents: Math.min(prixJournee, base),
    dateLimite,
    baseMiseEnPlaceCents: base,
    conditionnelle,
    activiteNonRenseignee: devis.activite === null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Forçage (motif d'admin) : UNE seule implémentation, partagée par le serveur (`application.ts`) et
// l'écran (`vue.ts`), pour que ce que l'écran propose soit exactement ce que le serveur accepte.

/** Raisons qu'un motif d'admin peut forcer : le seuil, le délai, la date relèvent de son jugement. */
export const RAISONS_FORCABLES: ReadonlySet<RaisonRefus> = new Set([
  "sous_le_seuil",
  "delai_depasse",
  "date_inconnue",
]);

const DELAI_LEVE_JOURS = 36_500;

export type ResultatForcage =
  | {
      ok: true;
      proposition: Extract<Proposition, { applicable: true }>;
      /** Au moins une condition a été forcée. */
      forcee: boolean;
      /** Le DÉLAI a été forcé : plus de date limite. Forcer le seuil ou la date la garde. */
      delaiLeve: boolean;
    }
  | {
      ok: false;
      raison: RaisonRefus;
      detail: string;
      /** Journée sans date : l'admin doit la saisir, elle n'est jamais remplacée par celle du jour. */
      dateRequise: boolean;
    };

/**
 * Évalue la règle en levant, une à une, les seules conditions forçables (seuil, délai, date) ; toute
 * autre raison (journée remboursée, déjà déduite, non tenue, formation…) reste un refus. La date
 * manquante n'est levée QUE par `dateSaisie` (`AAAA-MM-JJ`, origine « saisie »). Le seuil forcé garde
 * le délai de 60 jours (art. 47.7) ; seul le délai forcé le lève.
 */
export function proposerAvecForcage(
  entree: EntreeDeduction,
  dateSaisie: string | null = null,
): ResultatForcage {
  let seuilCents = entree.seuilCents;
  let delaiJours = entree.delaiJours;
  let journees = entree.journees;
  let forcee = false;
  let delaiLeve = false;
  for (let tour = 0; tour < 4; tour++) {
    const r = proposerDeduction({ ...entree, seuilCents, delaiJours, journees });
    if (r.applicable) return { ok: true, proposition: r, forcee, delaiLeve };
    if (!RAISONS_FORCABLES.has(r.raison)) {
      return { ok: false, raison: r.raison, detail: r.detail, dateRequise: false };
    }
    forcee = true;
    if (r.raison === "sous_le_seuil") seuilCents = 0;
    else if (r.raison === "delai_depasse") {
      delaiJours = DELAI_LEVE_JOURS;
      delaiLeve = true;
    } else {
      if (!dateSaisie || !ISO.test(dateSaisie)) {
        return { ok: false, raison: r.raison, detail: r.detail, dateRequise: true };
      }
      journees = journees.map((j) =>
        j.dateJournee ? j : { ...j, dateJournee: dateSaisie, origineDate: "saisie" },
      );
    }
  }
  return {
    ok: false,
    raison: "aucune_journee",
    detail: "La déduction n'a pas pu être évaluée.",
    dateRequise: false,
  };
}

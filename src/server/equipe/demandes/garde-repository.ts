/**
 * Dépôt minimal de l'OFFRE DE PRIORITÉ des demandes de clients (régime « garde_v3 ») : lire une demande et son état,
 * changer d'état.
 *
 * Décision du 17/12/2026 : ce qui s'appelait « garde » est une OFFRE que l'apporteur accepte ou laisse passer.
 *  · GARDEE   = offre en cours (jusqu'à l'heure limite) ;
 *  · RESERVEE = offre acceptée (« Je prends cette demande » : l'acceptation vaut déclaration, art. 3.2) ;
 *  · REPRISE  = offre caduque, demande prise en charge par la Société (art. 3.5, règle commune : l'entreprise n'est pas
 *               déclarable pendant cette prise en charge ; pas une pénalité, les autres entreprises ne sont pas touchées).
 * Les noms d'états restent ceux du code déjà en place ; seuls les libellés changent.
 *
 * L'état n'est PAS une colonne : il se calcule à partir des dates (`etatGardeDepuisLigne`). Une transition n'est écrite
 * que si elle figure dans `TRANSITIONS_GARDE`, que ses champs sont complets et que la ligne n'a pas bougé entre la
 * lecture et l'écriture (verrou optimiste sur `majAt`). Toute valeur fermée est du TEXTE (jamais d'énumération
 * Postgres : deux conteneurs, app et worker, ne servent pas la même version pendant une heure). Colonne absente
 * (P2021/P2022) : lecture vide, écriture refusée, jamais d'exception. Aucune migration : les colonnes du second essai,
 * du témoin client, de la vérification et de la dérogation, ainsi que les tables de blocage et d'absence, ne sont plus
 * lues ni écrites.
 */
import { HORS_REGIME_APPEL, REGIME_APPEL_V4 } from "@/features/apporteurs-reseau/option-appel";
import { prisma } from "@/lib/prisma";

export const REGIME_GARDE = "garde_v3";

export const ETATS_GARDE = ["RECUE", "GARDEE", "RESERVEE", "REPRISE"] as const;
export type EtatGarde = (typeof ETATS_GARDE)[number];

/** Transitions permises : `de → [vers…]`. Tout le reste est refusé ; RESERVEE et REPRISE sont terminales. */
export const TRANSITIONS_GARDE: Readonly<Record<EtatGarde, readonly EtatGarde[]>> = {
  RECUE: ["GARDEE", "REPRISE"],
  GARDEE: ["RESERVEE", "REPRISE"],
  RESERVEE: [],
  REPRISE: [],
};

export function transitionGardeAutorisee(de: EtatGarde, vers: EtatGarde): boolean {
  return TRANSITIONS_GARDE[de].includes(vers);
}

/** Valeur écrite dans `rappel_personne_issue` quand l'apporteur prend la demande. */
export const ISSUE_ACCEPTEE = "acceptee";
/** Motif de reprise : l'offre est devenue caduque (aucune acceptation à l'heure limite). */
export const MOTIF_OFFRE_CADUQUE = "garde_echue";
/** Motif de fermeture d'un DOUBLON à l'échéance de l'offre d'origine : aucune prise en charge, aucune alerte. */
export const MOTIF_DOUBLON_CLOS = "garde_doublon_clos";
/**
 * Motif de reprise d'une demande du régime « appel_v4 » rendue à l'équipe À LA RÉCEPTION : l'entreprise était déjà
 * occupée (offre, option ou prise en charge d'un autre) ou c'est celle de l'apporteur. Aucune offre n'a existé :
 * ce n'est pas une offre caduque. Texte libre en base, aucune migration ; 20 caractères au plus (colonne `reprise_motif`).
 */
export const MOTIF_OCCUPEE_A_LA_RECEPTION = "occupee_a_reception";
export const MOTIFS_REPRISE_GARDE = [MOTIF_OFFRE_CADUQUE, MOTIF_DOUBLON_CLOS] as const;

const dans = <T extends string>(liste: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (liste as readonly string[]).includes(v);

/** Colonnes que l'état dépend de. */
export interface LigneGarde {
  id: string;
  majAt: Date;
  regime: string | null;
  gardeJusquAt: Date | null;
  promesseClientAt: Date | null;
  rappelPersonneAt: Date | null;
  rappelPersonneIssue: string | null;
  repriseAt: Date | null;
  repriseMotif: string | null;
  /** Présentation née de l'acceptation ; `null` après acceptation = SIRET à trouver, pas encore de réservation. */
  presentationId?: string | null;
  /** SIREN de l'entreprise ; `null` = SIRET à trouver (sert à « SIRET à trouver », jamais l'absence de présentation). */
  siren?: string | null;
}

const SELECTION_GARDE = {
  id: true,
  majAt: true,
  regime: true,
  gardeJusquAt: true,
  promesseClientAt: true,
  rappelPersonneAt: true,
  rappelPersonneIssue: true,
  repriseAt: true,
  repriseMotif: true,
  presentationId: true,
  siren: true,
} as const;

/** L'état d'une demande, calculé. Une demande hors régime est « RECUE ». */
export function etatGardeDepuisLigne(l: LigneGarde): EtatGarde {
  if (l.regime !== REGIME_GARDE) return "RECUE";
  if (l.rappelPersonneAt) return "RESERVEE";
  if (l.repriseAt && dans(MOTIFS_REPRISE_GARDE, l.repriseMotif)) return "REPRISE";
  if (l.gardeJusquAt) return "GARDEE";
  return "RECUE";
}

export interface VueGarde extends LigneGarde {
  etat: EtatGarde;
}

type Db = Pick<typeof prisma, "teamMemberDemande">;

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Lit la demande et son état. Introuvable ou colonnes absentes : `null`. Autre erreur : relancée. */
export async function lireGarde(demandeId: string, db: Db = prisma): Promise<VueGarde | null> {
  try {
    const l = await db.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: SELECTION_GARDE,
    });
    return l ? { ...l, etat: etatGardeDepuisLigne(l) } : null;
  } catch (e) {
    if (codeAbsent(e)) return null;
    throw e;
  }
}

/** Écritures permises par arrivée dans un état : seules ces clés partent en base. */
export interface EcritureGarde {
  gardeJusquAt?: Date;
  promesseClientAt?: Date;
  rappelPersonneAt?: Date;
  rappelPersonneIssue?: string;
  repriseAt?: Date;
  repriseMotif?: string;
  reprisePar?: string;
}

export type RefusGarde =
  "introuvable" | "transition_interdite" | "champs_invalides" | "concurrence" | "indisponible";
export type ResultatGarde = { ok: true; etat: EtatGarde } | { ok: false; motif: RefusGarde };

/** Vérifie les champs exigés pour ARRIVER dans `vers`. Rend les données à écrire, ou `null`. */
function donneesPour(vers: EtatGarde, e: EcritureGarde): Record<string, unknown> | null {
  switch (vers) {
    case "GARDEE":
      if (!e.gardeJusquAt || !e.promesseClientAt) return null;
      return {
        regime: REGIME_GARDE,
        gardeJusquAt: e.gardeJusquAt,
        promesseClientAt: e.promesseClientAt,
      };
    case "REPRISE":
      if (!e.repriseAt || !dans(MOTIFS_REPRISE_GARDE, e.repriseMotif) || !e.reprisePar) return null;
      return {
        regime: REGIME_GARDE,
        repriseAt: e.repriseAt,
        repriseMotif: e.repriseMotif,
        reprisePar: e.reprisePar,
      };
    case "RESERVEE":
      if (!e.rappelPersonneAt || e.rappelPersonneIssue !== ISSUE_ACCEPTEE) return null;
      return { rappelPersonneAt: e.rappelPersonneAt, rappelPersonneIssue: ISSUE_ACCEPTEE };
    default:
      return null;
  }
}

/**
 * Change l'état d'une demande. Lit, refuse toute transition hors table, puis écrit avec un verrou optimiste
 * (`majAt` inchangé) : deux appels en parallèle, un seul passe, l'autre rend `concurrence`. Rejouer la même
 * transition rend `transition_interdite` (l'état a déjà changé) : aucune double écriture.
 */
export async function changerEtatGarde(
  demandeId: string,
  vers: EtatGarde,
  ecriture: EcritureGarde,
  db: Db = prisma,
): Promise<ResultatGarde> {
  try {
    const l = await db.teamMemberDemande.findUnique({
      where: { id: demandeId },
      select: SELECTION_GARDE,
    });
    if (!l) return { ok: false, motif: "introuvable" };
    // Une ligne appel_v4 ne change jamais d'état par ici (le filtre d'écriture la refuserait, et `concurrence`
    // laisserait croire qu'un nouvel essai peut réussir).
    if (l.regime === REGIME_APPEL_V4) return { ok: false, motif: "transition_interdite" };
    const de = etatGardeDepuisLigne(l);
    if (!transitionGardeAutorisee(de, vers)) return { ok: false, motif: "transition_interdite" };
    const data = donneesPour(vers, ecriture);
    if (!data) return { ok: false, motif: "champs_invalides" };
    const r = await db.teamMemberDemande.updateMany({
      where: { id: demandeId, majAt: l.majAt, ...HORS_REGIME_APPEL },
      data,
    });
    return r.count === 1 ? { ok: true, etat: vers } : { ok: false, motif: "concurrence" };
  } catch (e) {
    if (codeAbsent(e)) return { ok: false, motif: "indisponible" };
    throw e;
  }
}

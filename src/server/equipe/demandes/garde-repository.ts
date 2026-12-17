/**
 * Dépôt minimal du régime « garde » des demandes de clients (lot L2) : créer, lire, changer d'état.
 * AUCUN moteur, aucun e-mail, aucun écran : ce fichier n'est appelé par personne tant que les lots suivants ne le
 * branchent pas, derrière `equipe.garde_demandes` (éteint par défaut).
 *
 * L'état n'est PAS une colonne : il se calcule à partir des dates (`etatGardeDepuisLigne`), comme `etat-rappel.ts`.
 * Une transition n'est écrite que si (a) elle figure dans `TRANSITIONS_GARDE`, (b) ses champs sont complets et
 * dans les listes fermées, (c) la ligne n'a pas bougé entre la lecture et l'écriture (verrou optimiste sur `majAt`).
 * Toute valeur fermée est du TEXTE dont la liste est tenue ici (jamais d'énumération Postgres : deux conteneurs,
 * app et worker, ne servent pas la même version pendant une heure). Table ou colonne absente (P2021/P2022, migration
 * pas encore passée) : lecture vide, écriture refusée, jamais d'exception.
 */
import { prisma } from "@/lib/prisma";

export const REGIME_GARDE = "garde_v3";

export const ETATS_GARDE = [
  "RECUE",
  "GARDEE",
  "RESERVEE",
  "RESERVEE_MESSAGE",
  "NOUS_ESSAYONS_AUSSI",
  "REPRISE",
  "A_VERIFIER",
  "ANNULEE",
] as const;
export type EtatGarde = (typeof ETATS_GARDE)[number];

/** Transitions permises : `de → [vers…]`. Tout le reste est refusé. ANNULEE est terminale. */
export const TRANSITIONS_GARDE: Readonly<Record<EtatGarde, readonly EtatGarde[]>> = {
  RECUE: ["GARDEE", "REPRISE"],
  GARDEE: ["RESERVEE", "RESERVEE_MESSAGE", "REPRISE"],
  RESERVEE: ["A_VERIFIER"],
  RESERVEE_MESSAGE: ["RESERVEE", "NOUS_ESSAYONS_AUSSI", "A_VERIFIER"],
  NOUS_ESSAYONS_AUSSI: ["RESERVEE", "A_VERIFIER"],
  REPRISE: ["RESERVEE"],
  A_VERIFIER: ["RESERVEE", "RESERVEE_MESSAGE", "NOUS_ESSAYONS_AUSSI", "ANNULEE"],
  ANNULEE: [],
};

export function transitionGardeAutorisee(de: EtatGarde, vers: EtatGarde): boolean {
  return TRANSITIONS_GARDE[de].includes(vers);
}

export const ISSUES_RAPPEL_PERSONNE = ["joint", "message_laisse"] as const;
export const ISSUES_SECOND_ESSAI = ["joint", "pas_joint"] as const;
export const VERIFICATIONS = ["a_verifier", "rien_a_signaler", "fausse_declaration"] as const;
export const MOTIFS_REPRISE_GARDE = ["garde_echue", "indisponible", "fausse_declaration"] as const;
export const MOTIFS_BLOCAGE = ["sans_clic", "indisponible", "fausse_declaration"] as const;
export const MOTIF_LIBRE_MIN = 15;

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
  secondEssaiAvantAt: Date | null;
  secondEssaiAt: Date | null;
  secondEssaiIssue: string | null;
  repriseAt: Date | null;
  repriseMotif: string | null;
  verification: string | null;
  derogationAt: Date | null;
}

const SELECTION_GARDE = {
  id: true,
  majAt: true,
  regime: true,
  gardeJusquAt: true,
  promesseClientAt: true,
  rappelPersonneAt: true,
  rappelPersonneIssue: true,
  secondEssaiAvantAt: true,
  secondEssaiAt: true,
  secondEssaiIssue: true,
  repriseAt: true,
  repriseMotif: true,
  verification: true,
  derogationAt: true,
} as const;

/** L'état d'une demande, calculé. Une demande hors régime garde est « RECUE ». */
export function etatGardeDepuisLigne(l: LigneGarde): EtatGarde {
  if (l.regime !== REGIME_GARDE) return "RECUE";
  if (l.verification === "fausse_declaration") return "ANNULEE";
  if (l.verification === "a_verifier") return "A_VERIFIER";
  if (l.derogationAt) return "RESERVEE";
  if (l.rappelPersonneAt) {
    if (l.rappelPersonneIssue === "joint") return "RESERVEE";
    if (l.secondEssaiIssue === "joint") return "RESERVEE";
    if (l.secondEssaiIssue === "pas_joint") return "NOUS_ESSAYONS_AUSSI";
    return "RESERVEE_MESSAGE";
  }
  if (l.repriseAt && dans(MOTIFS_REPRISE_GARDE, l.repriseMotif)) return "REPRISE";
  if (l.gardeJusquAt) return "GARDEE";
  return "RECUE";
}

export interface VueGarde extends LigneGarde {
  etat: EtatGarde;
}

type Db = Pick<
  typeof prisma,
  "teamMemberDemande" | "apporteurBlocageDeclaration" | "apporteurIndisponibilite"
>;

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
  secondEssaiAvantAt?: Date;
  secondEssaiAt?: Date;
  secondEssaiIssue?: string;
  repriseAt?: Date;
  repriseMotif?: string;
  reprisePar?: string;
  verification?: string;
  verificationAt?: Date;
  verificationPar?: string;
  derogationAt?: Date;
  derogationPar?: string;
  derogationMotif?: string;
}

export type RefusGarde =
  "introuvable" | "transition_interdite" | "champs_invalides" | "concurrence" | "indisponible";
export type ResultatGarde = { ok: true; etat: EtatGarde } | { ok: false; motif: RefusGarde };

/** Vérifie les champs exigés pour ARRIVER dans `vers`. Rend les données à écrire, ou `null`. */
function donneesPour(
  de: EtatGarde,
  vers: EtatGarde,
  e: EcritureGarde,
): Record<string, unknown> | null {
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
      // Une demande reçue pendant une absence passe de RECUE à REPRISE sans garde : le régime est posé ici.
      return {
        regime: REGIME_GARDE,
        repriseAt: e.repriseAt,
        repriseMotif: e.repriseMotif,
        reprisePar: e.reprisePar,
      };
    case "RESERVEE":
      if (de === "REPRISE") {
        // Dérogation d'un super administrateur.
        if (!e.derogationAt || !e.derogationPar) return null;
        if ((e.derogationMotif ?? "").trim().length < MOTIF_LIBRE_MIN) return null;
        return {
          derogationAt: e.derogationAt,
          derogationPar: e.derogationPar,
          derogationMotif: e.derogationMotif!.trim(),
        };
      }
      if (de === "GARDEE") {
        if (!e.rappelPersonneAt || e.rappelPersonneIssue !== "joint") return null;
        return { rappelPersonneAt: e.rappelPersonneAt, rappelPersonneIssue: "joint" };
      }
      if (de === "RESERVEE_MESSAGE" || de === "NOUS_ESSAYONS_AUSSI") {
        if (!e.secondEssaiAt || e.secondEssaiIssue !== "joint") return null;
        return { secondEssaiAt: e.secondEssaiAt, secondEssaiIssue: "joint" };
      }
      // A_VERIFIER → RESERVEE : « rien à signaler ».
      if (e.verification !== "rien_a_signaler" || !e.verificationAt || !e.verificationPar)
        return null;
      return {
        verification: "rien_a_signaler",
        verificationAt: e.verificationAt,
        verificationPar: e.verificationPar,
      };
    case "RESERVEE_MESSAGE":
      if (de === "A_VERIFIER") {
        if (e.verification !== "rien_a_signaler" || !e.verificationAt || !e.verificationPar)
          return null;
        return {
          verification: "rien_a_signaler",
          verificationAt: e.verificationAt,
          verificationPar: e.verificationPar,
        };
      }
      if (
        !e.rappelPersonneAt ||
        e.rappelPersonneIssue !== "message_laisse" ||
        !e.secondEssaiAvantAt
      )
        return null;
      return {
        rappelPersonneAt: e.rappelPersonneAt,
        rappelPersonneIssue: "message_laisse",
        secondEssaiAvantAt: e.secondEssaiAvantAt,
      };
    case "NOUS_ESSAYONS_AUSSI":
      if (de === "A_VERIFIER") {
        if (e.verification !== "rien_a_signaler" || !e.verificationAt || !e.verificationPar)
          return null;
        return {
          verification: "rien_a_signaler",
          verificationAt: e.verificationAt,
          verificationPar: e.verificationPar,
        };
      }
      if (!e.secondEssaiAt || e.secondEssaiIssue !== "pas_joint") return null;
      return { secondEssaiAt: e.secondEssaiAt, secondEssaiIssue: "pas_joint" };
    case "A_VERIFIER":
      if (!e.verificationAt) return null;
      return { verification: "a_verifier", verificationAt: e.verificationAt };
    case "ANNULEE":
      if (e.verification !== "fausse_declaration" || !e.verificationAt || !e.verificationPar)
        return null;
      return {
        verification: "fausse_declaration",
        verificationAt: e.verificationAt,
        verificationPar: e.verificationPar,
      };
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
    const de = etatGardeDepuisLigne(l);
    if (!transitionGardeAutorisee(de, vers)) return { ok: false, motif: "transition_interdite" };
    // « Rien à signaler » ramène à l'état d'avant, et à lui seul.
    if (de === "A_VERIFIER" && vers !== "ANNULEE") {
      if (vers !== etatGardeDepuisLigne({ ...l, verification: null }))
        return { ok: false, motif: "transition_interdite" };
    }
    const data = donneesPour(de, vers, ecriture);
    if (!data) return { ok: false, motif: "champs_invalides" };
    const r = await db.teamMemberDemande.updateMany({
      where: { id: demandeId, majAt: l.majAt },
      data,
    });
    return r.count === 1 ? { ok: true, etat: vers } : { ok: false, motif: "concurrence" };
  } catch (e) {
    if (codeAbsent(e)) return { ok: false, motif: "indisponible" };
    throw e;
  }
}

// ── Blocages de déclaration ─────────────────────────────────────────────────────────────────────────────────────

export interface NouveauBlocage {
  apporteurId: string;
  siren?: string | null;
  empreinteEmail?: string | null;
  demandeId: string;
  motif: string;
  debutAt: Date;
  finAt: Date;
  sixMoisAt?: Date | null;
}

/** Crée le blocage d'une demande. Une demande n'en porte qu'un : rejouer rend `{ cree: false }`. */
export async function creerBlocage(
  b: NouveauBlocage,
  db: Db = prisma,
): Promise<{ ok: true; cree: boolean } | { ok: false; motif: RefusGarde }> {
  const siren = b.siren?.trim() || null;
  const empreinte = b.empreinteEmail?.trim() || null;
  if (
    !dans(MOTIFS_BLOCAGE, b.motif) ||
    (siren === null && empreinte === null) ||
    (siren !== null && !/^\d{9}$/.test(siren)) ||
    b.finAt.getTime() <= b.debutAt.getTime()
  ) {
    return { ok: false, motif: "champs_invalides" };
  }
  try {
    await db.apporteurBlocageDeclaration.create({
      data: {
        apporteurId: b.apporteurId,
        siren,
        empreinteEmail: empreinte,
        demandeId: b.demandeId,
        motif: b.motif,
        debutAt: b.debutAt,
        finAt: b.finAt,
        sixMoisAt: b.sixMoisAt ?? null,
      },
    });
    return { ok: true, cree: true };
  } catch (e) {
    const code = (e as { code?: unknown } | null)?.code;
    if (code === "P2002") return { ok: true, cree: false };
    if (codeAbsent(e)) return { ok: false, motif: "indisponible" };
    throw e;
  }
}

/** Blocages en vigueur pour une entreprise (SIREN ou, à défaut, empreinte d'e-mail). Table absente : aucun. */
export async function lireBlocagesActifs(
  apporteurId: string,
  entreprise: { siren?: string | null; empreinteEmail?: string | null },
  maintenant: Date,
  db: Db = prisma,
) {
  const ou: Array<Record<string, string>> = [];
  if (entreprise.siren) ou.push({ siren: entreprise.siren });
  if (entreprise.empreinteEmail) ou.push({ empreinteEmail: entreprise.empreinteEmail });
  if (ou.length === 0) return [];
  try {
    return await db.apporteurBlocageDeclaration.findMany({
      where: {
        apporteurId,
        leveAt: null,
        OR: ou,
        // « Fin effective » = `fin_at`, seule (plan § 6 d : le passage à 6 mois PORTE `fin_at` à 6 mois ; `six_mois_at`
        // n'est que l'instant de cette décision). La commission (`blocage-declaration.ts`) lit la même colonne.
        finAt: { gt: maintenant },
      },
      orderBy: { finAt: "desc" },
    });
  } catch (e) {
    if (codeAbsent(e)) return [];
    throw e;
  }
}

/** Lève le blocage d'une demande (dérogation). Motif d'au moins 15 caractères. Rend `true` si une ligne a changé. */
export async function leverBlocage(
  demandeId: string,
  par: string,
  motif: string,
  maintenant: Date,
  db: Db = prisma,
): Promise<boolean> {
  if (!par || motif.trim().length < MOTIF_LIBRE_MIN) return false;
  try {
    const r = await db.apporteurBlocageDeclaration.updateMany({
      where: { demandeId, leveAt: null },
      data: { leveAt: maintenant, levePar: par, leveMotif: motif.trim() },
    });
    return r.count === 1;
  } catch (e) {
    if (codeAbsent(e)) return false;
    throw e;
  }
}

// ── Indisponibilités ────────────────────────────────────────────────────────────────────────────────────────────

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const enJour = (j: string) => new Date(`${j}T00:00:00.000Z`);
const jourValide = (j: string) => JOUR.test(j) && enJour(j).toISOString().slice(0, 10) === j;

/** Déclare une absence (jours de Paris, bornes comprises, « AAAA-MM-JJ »). */
export async function creerIndisponibilite(
  apporteurId: string,
  debutJour: string,
  finJour: string,
  db: Db = prisma,
): Promise<{ ok: true; id: string } | { ok: false; motif: RefusGarde }> {
  if (!jourValide(debutJour) || !jourValide(finJour) || finJour < debutJour) {
    return { ok: false, motif: "champs_invalides" };
  }
  try {
    const l = await db.apporteurIndisponibilite.create({
      data: { apporteurId, debutJour: enJour(debutJour), finJour: enJour(finJour) },
      select: { id: true },
    });
    return { ok: true, id: l.id };
  } catch (e) {
    if (codeAbsent(e)) return { ok: false, motif: "indisponible" };
    throw e;
  }
}

/** L'apporteur est-il absent ce jour de Paris ? Table absente : non. */
export async function apporteurIndisponibleLe(
  apporteurId: string,
  jour: string,
  db: Db = prisma,
): Promise<boolean> {
  if (!jourValide(jour)) return false;
  try {
    const n = await db.apporteurIndisponibilite.count({
      where: {
        apporteurId,
        annuleeAt: null,
        debutJour: { lte: enJour(jour) },
        finJour: { gte: enJour(jour) },
      },
    });
    return n > 0;
  } catch (e) {
    if (codeAbsent(e)) return false;
    throw e;
  }
}

/** Annule une absence de cet apporteur (jamais supprimée). */
export async function annulerIndisponibilite(
  apporteurId: string,
  id: string,
  maintenant: Date,
  db: Db = prisma,
): Promise<boolean> {
  try {
    const r = await db.apporteurIndisponibilite.updateMany({
      where: { id, apporteurId, annuleeAt: null },
      data: { annuleeAt: maintenant },
    });
    return r.count === 1;
  } catch (e) {
    if (codeAbsent(e)) return false;
    throw e;
  }
}

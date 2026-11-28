/**
 * Porte qualité : accès base du COUPE-CIRCUIT et du relèvement du plafond (Q13).
 * Le module `porte-qualite/coupe-circuit.ts` reste pur ; tout `prisma` et tout
 * envoi de notification sont ici.
 *
 * Interrupteur commun de la porte : `CONTENT_PORTE_QUALITE === "true"`. Éteint,
 * ce fichier ne lit rien, n'écrit rien et n'alerte personne.
 */

import { prisma } from "@/lib/prisma";
import { notify } from "@/server/notifications";
import {
  persistContentGenConfig,
  readContentGenConfigDirect,
} from "@/server/content-gen/config-store";
import { DRAPEAU_POINT_FINAL } from "@/server/content-gen/porte-qualite/point-final";
import { CLE_PLAFOND_SECURITE, reglagePlafondDepuisConfig } from "@/server/content-gen/porte-qualite";
import {
  ANTI_REPETITION_ALERTE_SEC,
  CLE_ACTIONS_MANUELLES,
  CLE_COUPE_CIRCUIT,
  CLE_FAUTE_DOCTRINE_PUBLIEE,
  LIBELLES_MOTIFS,
  configPlafondReleve,
  configRearmement,
  construireVueCoupeCircuit,
  executerVerificationCoupeCircuit,
  indicateursDepuisCohortes,
  lireActionManuelle,
  lireEtatCoupeCircuit,
  lireFauteDoctrinePubliee,
  evaluerRelevementPlafond,
  actionManuelleFraiche,
  type CohortePorte,
  type CodeMotifCoupe,
  type EtatCoupeCircuit,
  type IndicateursPilotage,
  type ResultatVerificationCoupeCircuit,
  type VueCoupeCircuit,
} from "@/server/content-gen/porte-qualite/coupe-circuit";
import type { Source } from "@/server/content-gen/porte-qualite";

const ACTEUR_SYSTEME = "content-monitoring-worker";

function porteAllumee(): boolean {
  return process.env[DRAPEAU_POINT_FINAL] === "true";
}

const journal = (message: string, detail?: Record<string, unknown>): void =>
  console.warn(JSON.stringify({ event: message, ...detail }));

/** Lecture tolérante : une clé absente ou illisible reste `null`, jamais un défaut permissif. */
async function lireConfig(cle: string): Promise<unknown> {
  return readContentGenConfigDirect<unknown>(cle, null);
}

async function lireCohortes(): Promise<ReadonlyArray<CohortePorte>> {
  try {
    return await prisma.porteCohorte.findMany({
      orderBy: { semaine: "desc" },
      take: 12,
      select: {
        semaine: true,
        publies: true,
        indexes28j: true,
        impressions: true,
        derogations: true,
      },
    });
  } catch (e) {
    // Table absente (Q12 pas encore livrée) ou panne : « indisponible », pas 0.
    if ((e as { code?: string } | null)?.code !== "P2021") throw e;
    return [];
  }
}

/**
 * UNE seule alerte, tous motifs confondus. L'anti-rafale durable vit dans la
 * config (`alertes` par motif, 30 jours) ; la clé de dédup Redis est une seconde
 * ceinture contre deux passages concurrents.
 */
async function notifierCoupeCircuit(
  motifs: ReadonlyArray<CodeMotifCoupe>,
): Promise<boolean> {
  if (motifs.length === 0) return false;
  const lignes = motifs.map((m) => `• ${LIBELLES_MOTIFS[m]}`).join("\n");
  const texte =
    `Coupe-circuit de la porte qualité déclenché.\n${lignes}\n\n` +
    "Publications en pause. À faire : ouvrir la console « Porte qualité », vérifier les indicateurs, " +
    "puis réarmer le coupe-circuit si la cause est traitée.";
  const res = await notify({
    category: "MONITORING_ALERT",
    severity: "warn",
    payload: { kind: "PORTE_COUPE_CIRCUIT", details: { legacyBody: texte } },
    dedupKey: `porte-coupe-circuit:${[...motifs].sort().join("+")}`,
    dedupTtlSec: ANTI_REPETITION_ALERTE_SEC,
    sync: true,
  });
  return res.ok;
}

/** Évaluation automatique (cron hebdomadaire de `content-monitoring-worker`). */
export async function verifierCoupeCircuitPorte(): Promise<ResultatVerificationCoupeCircuit> {
  return executerVerificationCoupeCircuit({
    actif: porteAllumee(),
    lireConfig,
    ecrireConfig: (cle, valeur, description) =>
      persistContentGenConfig(cle, valeur, ACTEUR_SYSTEME, description),
    lireCohortes,
    notifier: notifierCoupeCircuit,
    maintenant: () => new Date(),
    journal,
  });
}

async function chargerLecture(): Promise<{
  readonly etat: Source<EtatCoupeCircuit>;
  readonly actionManuelle: ReturnType<typeof lireActionManuelle>;
  readonly indicateurs: IndicateursPilotage;
  readonly plafondActuel: number | null;
  /** Config brute du plafond, lue une seule fois (évite de valider sur une seconde lecture). */
  readonly plafondConfig: unknown;
}> {
  const [coupeBrut, actionsBrut, fauteBrut, plafondBrut] = await Promise.all([
    lireConfig(CLE_COUPE_CIRCUIT).catch(() => null),
    lireConfig(CLE_ACTIONS_MANUELLES).catch(() => null),
    lireConfig(CLE_FAUTE_DOCTRINE_PUBLIEE).catch(() => null),
    lireConfig(CLE_PLAFOND_SECURITE).catch(() => undefined),
  ]);
  const cohortes = await lireCohortes().catch(() => []);
  const actionManuelle = lireActionManuelle(actionsBrut);
  const plafondActuel =
    plafondBrut === undefined
      ? null
      : reglagePlafondDepuisConfig(plafondBrut).plafondJour;
  return {
    etat: lireEtatCoupeCircuit(coupeBrut),
    actionManuelle,
    indicateurs: {
      ...indicateursDepuisCohortes(cohortes),
      fauteDoctrinePubliee: lireFauteDoctrinePubliee(fauteBrut),
    },
    plafondActuel,
    plafondConfig: plafondBrut ?? null,
  };
}

/** Lecture seule pour l'onglet « Vue d'ensemble » (§ 12.2). */
export async function lireVueCoupeCircuitIo(): Promise<VueCoupeCircuit> {
  const lecture = await chargerLecture();
  return construireVueCoupeCircuit({
    interrupteurActif: porteAllumee(),
    etat: lecture.etat,
    actionManuelle: lecture.actionManuelle,
    indicateurs: lecture.indicateurs,
    plafondActuel: lecture.plafondActuel,
    maintenant: new Date(),
  });
}

export type IssueActionCoupeCircuit =
  | { readonly ok: true; readonly plafond?: number }
  | { readonly ok: false; readonly raison: string };

/**
 * Bouton de Will : relever le plafond d'un pas. Refuse si la porte est éteinte,
 * si le coupe-circuit est actif ou si UN indicateur manque / est sous son seuil.
 * Recalcule tout à la lecture : l'écran ne peut pas valider une proposition périmée.
 */
export async function releverPlafondSecurite(
  acteur: string,
): Promise<IssueActionCoupeCircuit> {
  if (!porteAllumee()) {
    return { ok: false, raison: "La porte qualité est éteinte (CONTENT_PORTE_QUALITE)." };
  }
  const lecture = await chargerLecture();
  if (lecture.etat.etat !== "ok") {
    return { ok: false, raison: "État du coupe-circuit indisponible." };
  }
  if (lecture.etat.valeur.actif) {
    return { ok: false, raison: "Le coupe-circuit est déclenché : réarmez-le d’abord." };
  }
  if (lecture.plafondActuel === null) {
    return { ok: false, raison: "Plafond de sécurité indisponible." };
  }
  const actionManuelle = lecture.actionManuelle;
  const signalee = actionManuelle.etat === "ok" ? actionManuelle.valeur.signalee : null;
  const fraiche =
    actionManuelle.etat === "ok" &&
    actionManuelleFraiche(actionManuelle.valeur.verifieLe, new Date())
      ? actionManuelle.valeur.signalee
      : null;
  const indicateurs: IndicateursPilotage = {
    ...lecture.indicateurs,
    actionManuelleSignalee: signalee,
    actionManuelleOuMessageQualite: fraiche,
  };
  const resultat = evaluerRelevementPlafond({
    indicateurs,
    plafondActuel: lecture.plafondActuel,
    coupeCircuitActif: false,
  });
  const config = configPlafondReleve(lecture.plafondConfig, resultat);
  if (!resultat.propose || config === null) {
    const bloquants = resultat.regles
      .filter((r) => r.statut !== "ok")
      .map((r) => r.libelle)
      .slice(0, 3)
      .join(" ; ");
    return {
      ok: false,
      raison: `Conditions non réunies${bloquants ? ` : ${bloquants}` : ""}.`,
    };
  }
  await persistContentGenConfig(
    CLE_PLAFOND_SECURITE,
    config,
    acteur,
    "Porte qualité — relèvement du plafond de sécurité validé par Will",
  );
  return { ok: true, plafond: resultat.plafondPropose };
}

/** Réarmement humain : lève la pause, sans effacer l'historique des alertes. */
export async function rearmerCoupeCircuit(acteur: string): Promise<IssueActionCoupeCircuit> {
  if (!porteAllumee()) {
    return { ok: false, raison: "La porte qualité est éteinte (CONTENT_PORTE_QUALITE)." };
  }
  const brut = await lireConfig(CLE_COUPE_CIRCUIT);
  const etat = lireEtatCoupeCircuit(brut);
  if (etat.etat !== "ok") {
    return { ok: false, raison: "État du coupe-circuit indisponible." };
  }
  await persistContentGenConfig(
    CLE_COUPE_CIRCUIT,
    configRearmement(etat.valeur, new Date(), acteur),
    acteur,
    "Porte qualité — coupe-circuit réarmé",
  );
  return { ok: true };
}

/** D6 : Will confirme chaque semaine l'absence (ou la présence) d'action manuelle. */
export async function enregistrerActionManuelle(entree: {
  readonly acteur: string;
  readonly signalee: boolean;
  readonly note: string | null;
}): Promise<IssueActionCoupeCircuit> {
  if (!porteAllumee()) {
    return { ok: false, raison: "La porte qualité est éteinte (CONTENT_PORTE_QUALITE)." };
  }
  await persistContentGenConfig(
    CLE_ACTIONS_MANUELLES,
    {
      actionSignalee: entree.signalee,
      verifieLe: new Date().toISOString(),
      verifiePar: entree.acteur,
      note: entree.note,
    },
    entree.acteur,
    entree.signalee
      ? "Porte qualité — action manuelle Google signalée"
      : "Porte qualité — aucune action manuelle Google",
  );
  if (entree.signalee) {
    // Application immédiate : le coupe-circuit ne doit pas attendre le cron suivant.
    await verifierCoupeCircuitPorte();
  }
  return { ok: true };
}

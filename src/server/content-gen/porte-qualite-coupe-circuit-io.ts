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
import {
  BORNES_PLAFOND_DEPART,
  CLE_PLAFOND_SECURITE,
  configPlafondDepart,
  plafondDepartValide,
  pasRelevementDepuisConfig,
  reglagePlafondDepuisConfig,
} from "@/server/content-gen/porte-qualite";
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
  rearmementRefuse,
  verifierPlafondAttendu,
  type ActionManuelle,
  type CohortePorte,
  type CodeMotifCoupe,
  type EtatCoupeCircuit,
  type IndicateursPilotage,
  type ResultatVerificationCoupeCircuit,
  type SourceBloquante,
  type VueCoupeCircuit,
} from "@/server/content-gen/porte-qualite/coupe-circuit";
import type { Source } from "@/server/content-gen/porte-qualite";

/** Acteur humain d'une action de la console (session admin). */
export interface ActeurPorte {
  readonly userId: string;
  readonly email?: string;
}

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
  rearmeLe: string | null,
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
    // La date de réarmement distingue deux épisodes : sans elle, l'anti-doublon
    // Redis de 30 jours tairait une alerte légitime après réarmement.
    dedupKey: `porte-coupe-circuit:${rearmeLe ?? "initial"}:${[...motifs].sort().join("+")}`,
    dedupTtlSec: ANTI_REPETITION_ALERTE_SEC,
    sync: true,
  });
  return res.ok;
}

/** Alerte « vérification impossible » : une par jour (clé de dédup datée). */
async function notifierVerificationIndisponible(
  sources: ReadonlyArray<SourceBloquante>,
  jour: string,
): Promise<boolean> {
  const res = await notify({
    category: "MONITORING_ALERT",
    severity: "warn",
    payload: {
      kind: "PORTE_COUPE_CIRCUIT",
      details: {
        legacyBody:
          "Coupe-circuit de la porte qualité : vérification impossible " +
          `(lecture en erreur : ${sources.join(", ")}). Aucun déclenchement évalué sur ces sources ; ` +
          "à contrôler dans la console « Porte qualité ».",
      },
    },
    dedupKey: `porte-coupe-circuit-indisponible:${jour}`,
    dedupTtlSec: 24 * 60 * 60,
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
    notifierIndisponible: notifierVerificationIndisponible,
    maintenant: () => new Date(),
    journal,
  });
}

type LectureCoupe = { readonly lue: true; readonly valeur: unknown } | { readonly lue: false };

/**
 * Une lecture en échec n'est PAS « clé absente » : elle rend l'état
 * « indisponible », jamais « inactif ». Sinon une panne DB éteindrait
 * silencieusement le coupe-circuit et autoriserait un relèvement.
 */
async function lireCoupeCircuitTolerant(): Promise<LectureCoupe> {
  try {
    return { lue: true, valeur: await lireConfig(CLE_COUPE_CIRCUIT) };
  } catch {
    return { lue: false };
  }
}

async function chargerLecture(): Promise<{
  readonly etat: Source<EtatCoupeCircuit>;
  readonly actionManuelle: ReturnType<typeof lireActionManuelle>;
  readonly indicateurs: IndicateursPilotage;
  readonly plafondActuel: number | null;
  /** Config brute du plafond, lue une seule fois (évite de valider sur une seconde lecture). */
  readonly plafondConfig: unknown;
}> {
  const [coupeLu, actionsBrut, fauteBrut, plafondBrut] = await Promise.all([
    lireCoupeCircuitTolerant(),
    // Lecture d'AFFICHAGE : en erreur → `null` = indicateur inconnu (« indisponible » à
    // l'écran, et le relèvement du plafond refuse tout indicateur inconnu). Le cron,
    // lui, distingue erreur et absence (voir `executerVerificationCoupeCircuit`).
    lireConfig(CLE_ACTIONS_MANUELLES).catch(() => null),
    lireConfig(CLE_FAUTE_DOCTRINE_PUBLIEE).catch(() => null),
    lireConfig(CLE_PLAFOND_SECURITE).catch(() => undefined),
  ]);
  const cohortes = await lireCohortes().catch(() => []);
  const actionManuelle = lireActionManuelle(actionsBrut);
  const plafondActuel =
    plafondBrut === undefined ? null : reglagePlafondDepuisConfig(plafondBrut).plafondJour;
  return {
    etat: coupeLu.lue
      ? lireEtatCoupeCircuit(coupeLu.valeur)
      : { etat: "indisponible", raison: "lecture de l’état du coupe-circuit impossible" },
    actionManuelle,
    indicateurs: {
      ...indicateursDepuisCohortes(cohortes, new Date()),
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
    pasRelevement: pasRelevementDepuisConfig(lecture.plafondConfig),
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
  acteur: ActeurPorte,
  /** Plafond affiché par le formulaire : refuse si la base a changé depuis. */
  plafondAttendu: number | null,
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
  const refusPlafond = verifierPlafondAttendu(plafondAttendu, lecture.plafondActuel);
  if (refusPlafond !== null) {
    return { ok: false, raison: refusPlafond };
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
    pas: pasRelevementDepuisConfig(lecture.plafondConfig),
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
    acteur.userId,
    "Porte qualité — relèvement du plafond de sécurité validé par Will",
    acteur,
  );
  return { ok: true, plafond: resultat.plafondPropose };
}

/**
 * Plafond de DÉPART choisi par le propriétaire (1 à 20 mises en ligne par jour). Au démarrage, aucun
 * résultat Google n'existe : le relèvement par paliers est impossible. Rien n'est écrit tant qu'il
 * n'enregistre pas. Coupe-circuit déclenché ou illisible : on peut baisser, jamais augmenter.
 */
export async function choisirPlafondDepart(
  acteur: ActeurPorte,
  choisi: number | null,
): Promise<IssueActionCoupeCircuit> {
  if (!plafondDepartValide(choisi)) {
    const { min, max } = BORNES_PLAFOND_DEPART;
    return {
      ok: false,
      raison: `Choisissez un nombre entier de ${min} à ${max}. Rien n’a changé.`,
    };
  }
  const lecture = await chargerLecture();
  if (lecture.plafondActuel === null) {
    return { ok: false, raison: "Le réglage actuel est illisible. Rien n’a changé." };
  }
  if (choisi === lecture.plafondActuel) return { ok: true, plafond: choisi };
  if (choisi > lecture.plafondActuel && (lecture.etat.etat !== "ok" || lecture.etat.valeur.actif)) {
    return {
      ok: false,
      raison:
        "Les mises en ligne sont en pause (coupe-circuit) ou leur état est inconnu : vous pouvez baisser ce nombre, pas l’augmenter.",
    };
  }
  await persistContentGenConfig(
    CLE_PLAFOND_SECURITE,
    configPlafondDepart(lecture.plafondConfig, lecture.plafondActuel, choisi),
    acteur.userId,
    `Porte qualité — plafond de départ choisi dans la console : ${choisi} par jour`,
    acteur,
  );
  return { ok: true, plafond: choisi };
}

/**
 * Réarmement humain : lève la pause et remet l'anti-rafale à zéro. Une action
 * manuelle encore signalée bloque le réarmement, sauf confirmation explicite
 * (« aucune action manuelle » cochée), qui est alors enregistrée.
 */
export async function rearmerCoupeCircuit(entree: {
  readonly acteur: ActeurPorte;
  readonly aucuneActionManuelle: boolean;
}): Promise<IssueActionCoupeCircuit> {
  if (!porteAllumee()) {
    return { ok: false, raison: "La porte qualité est éteinte (CONTENT_PORTE_QUALITE)." };
  }
  let brut: unknown;
  try {
    brut = await lireConfig(CLE_COUPE_CIRCUIT);
  } catch {
    return { ok: false, raison: "État du coupe-circuit indisponible." };
  }
  const etat = lireEtatCoupeCircuit(brut);
  if (etat.etat !== "ok") {
    return { ok: false, raison: "État du coupe-circuit indisponible." };
  }

  let action: Source<ActionManuelle>;
  try {
    action = lireActionManuelle(await lireConfig(CLE_ACTIONS_MANUELLES));
  } catch {
    action = {
      etat: "indisponible",
      raison: "lecture de l’état de l’action manuelle impossible",
    };
  }
  const refus = rearmementRefuse(action, entree.aucuneActionManuelle);
  if (refus !== null) {
    return { ok: false, raison: refus };
  }

  const maintenant = new Date();
  const par = entree.acteur.email ?? entree.acteur.userId;
  if (entree.aucuneActionManuelle) {
    // La case vaut confirmation : on enregistre l'absence d'action manuelle,
    // sinon le motif `action_manuelle` redéclencherait au prochain passage.
    await persistContentGenConfig(
      CLE_ACTIONS_MANUELLES,
      {
        actionSignalee: false,
        verifieLe: maintenant.toISOString(),
        verifiePar: par,
        note: null,
      },
      entree.acteur.userId,
      "Porte qualité — aucune action manuelle Google (confirmation au réarmement)",
      entree.acteur,
    );
  }
  await persistContentGenConfig(
    CLE_COUPE_CIRCUIT,
    configRearmement(etat.valeur, maintenant, par),
    entree.acteur.userId,
    "Porte qualité — coupe-circuit réarmé",
    entree.acteur,
  );
  return { ok: true };
}

/** D6 : Will confirme chaque semaine l'absence (ou la présence) d'action manuelle. */
export async function enregistrerActionManuelle(entree: {
  readonly acteur: ActeurPorte;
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
      verifiePar: entree.acteur.email ?? entree.acteur.userId,
      note: entree.note,
    },
    entree.acteur.userId,
    entree.signalee
      ? "Porte qualité — action manuelle Google signalée"
      : "Porte qualité — aucune action manuelle Google",
    entree.acteur,
  );
  if (entree.signalee) {
    // Application immédiate : le coupe-circuit ne doit pas attendre le cron suivant.
    await verifierCoupeCircuitPorte();
  }
  return { ok: true };
}

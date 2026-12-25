// Réseau d'apporteurs — suites d'un appel NON RETENU sur la commission de la présentation qui en est née.
//
// La règle de lien est celle de `examen-commission.ts` (rien n'est écrit sur la commission pour la déduire) :
// ce module ne touche une ligne que si la présentation est DÉDUITE « non retenue » au moment même où il écrit.
// Dans le doute (état illisible, tables absentes, ligne qui a bougé), il n'écrit rien.
//
// Fonction idempotente, rejouable à volonté (clôture, puis passage quotidien) ; chaque ligne selon son état :
//   · pas encore facturée          → « annulee », par écriture conditionnelle ;
//   · facturée, pas encore versée  → `retenir()` (manquement.ts), avoir numéroté, libellé neutre ;
//   · déjà versée                  → intacte, UNE alerte interne ;
//   · tout autre état              → rien.
// La part du parrain suit la même règle : elle porte la même présentation.
// Trace sans motif : identifiants et codes fermés seulement. Aucune suppression.

import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { dejaEnvoye } from "./commissions";
import { etatExamenPresentations, examenDisponible } from "./examen-commission";
import { libelleAvoirNeutre, retenir, type LigneAffaire } from "./manquement";
import { ACTION_RETENUE_APPEL_NON_RETENU } from "./trace-appel-non-retenu";
import { signalerErreurReseau } from "./signaler";

/** États d'une commission pas encore facturée (ou facturée mais encore modifiable) : la ligne peut être annulée. */
const NON_FACTUREES = ["a_qualifier", "due", "en_attente_vigilance"] as const;
/** États où une commission est « vivante » : le passage quotidien rejoue la fonction tant qu'il en reste une. */
const ETATS_VIVANTS = NON_FACTUREES;

const ACTION_ANNULEE = "commission_apporteur.annulee_appel_non_retenu";
const ACTION_RETENUE = ACTION_RETENUE_APPEL_NON_RETENU;
const CODE_ALERTE_DEJA_VERSEE = "apporteur_appel_non_retenu_deja_verse";
const CODE_ALERTE_VERSEE_EN_EXAMEN = "apporteur_appel_examen_deja_verse";

/**
 * Une seule alerte par présentation, quelle que soit la porte d'entrée (ouverture d'un examen, ou suites d'un
 * appel non retenu) : les deux partagent la même clé.
 * @internal Lu par les essais.
 */
export const jobIdDejaVerse = (presentationId: string): string =>
  `appel-deja-verse-${presentationId}`;

interface BilanNonRetenu {
  /** Faux : la présentation n'est pas déduite « non retenue » à cet instant, rien n'a été lu ni écrit sur les lignes. */
  applique: boolean;
  annulees: number;
  retenues: number;
  dejaVersees: number;
  /** Vrai seulement si l'équipe est réellement prévenue : alerte partie maintenant, ou déjà partie pour cette présentation. */
  alerte: boolean;
}

/** Issue d'une alerte « déjà versée » : `envoyee` (partie, ou déjà partie plus tôt), `erreur` (rien n'est parti). */
export type EtatAlerte = "envoyee" | "erreur";

/**
 * `alerteInterne` rend faux pour « déjà envoyée » comme pour « mise en file en panne » : on les sépare en relisant la
 * clé. Une alerte déjà envoyée pour la même présentation compte comme équipe prévenue. Ne lève jamais.
 */
async function alerterEtat(a: Parameters<typeof alerteInterne>[0]): Promise<EtatAlerte> {
  try {
    if (await alerteInterne(a)) return "envoyee";
    return (await dejaEnvoye(a.jobId)) ? "envoyee" : "erreur";
  } catch {
    return "erreur";
  }
}

async function tracer(action: string, commissionId: string, changes: Record<string, unknown>) {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action,
        targetType: "commission_apporteur",
        targetId: commissionId,
        changes: changes as object,
      },
    });
  } catch (err) {
    // La trace ne fait jamais échouer le geste.
    signalerErreurReseau("appel non retenu : trace non écrite", err);
  }
}

/**
 * Applique à la commission d'une présentation les suites d'un appel non retenu. Hors transaction : chaque écriture
 * est conditionnelle à l'état lu, une ligne qui a bougé entre-temps est laissée au passage suivant.
 */
export async function appliquerAppelNonRetenu(
  presentationId: string,
  maintenant: Date = new Date(),
  /** Point d'injection des essais : appelé entre la lecture des lignes et leur écriture (une course simulée). */
  apresLecture?: () => Promise<void>,
): Promise<BilanNonRetenu> {
  const bilan: BilanNonRetenu = {
    applique: false,
    annulees: 0,
    retenues: 0,
    dejaVersees: 0,
    alerte: false,
  };
  // Aucune écriture d'argent sans la preuve, relue ICI, que l'appel est non retenu (tables absentes = non).
  if (!(await examenDisponible())) return bilan;
  const etat = await etatExamenPresentations(prisma, [presentationId]);
  if (!etat.nonRetenues.has(presentationId)) return bilan;
  bilan.applique = true;

  const lignes = await prisma.commissionApporteur.findMany({
    where: { presentationId },
    orderBy: [{ creeAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      apporteurId: true,
      statut: true,
      montantCents: true,
      autofactureNumero: true,
      autofactureEmiseAt: true,
      parrainage: true,
      regleAppliquee: true,
      versionContrat: true,
      verseeAt: true,
    },
  });

  if (apresLecture) await apresLecture();

  for (const l of lignes) {
    if ((NON_FACTUREES as readonly string[]).includes(l.statut) && !l.autofactureNumero) {
      const r = await prisma.commissionApporteur.updateMany({
        where: { id: l.id, autofactureNumero: null, statut: { in: [...NON_FACTUREES] } },
        data: { statut: "annulee" },
      });
      if (r.count === 1) {
        bilan.annulees += 1;
        await tracer(ACTION_ANNULEE, l.id, { presentationId, statutAvant: l.statut });
      }
    } else if (l.statut === "due" && l.autofactureNumero && !l.verseeAt) {
      const affaire: LigneAffaire = {
        id: l.id,
        apporteurId: l.apporteurId,
        statut: l.statut,
        montantCents: l.montantCents,
        autofactureNumero: l.autofactureNumero,
        autofactureEmiseAt: l.autofactureEmiseAt,
        parrainage: l.parrainage,
        regleAppliquee: l.regleAppliquee,
        versionContrat: l.versionContrat,
      };
      const r = await retenir(affaire, "", maintenant, libelleAvoirNeutre(maintenant), true);
      if (r.ok) {
        bilan.retenues += 1;
        await tracer(ACTION_RETENUE, l.id, { presentationId, autofacture: l.autofactureNumero });
      }
    } else if (l.statut === "versee") {
      bilan.dejaVersees += 1;
    }
  }

  if (bilan.dejaVersees > 0) {
    bilan.alerte =
      (await alerterEtat({
        jobId: jobIdDejaVerse(presentationId),
        code: CODE_ALERTE_DEJA_VERSEE,
        titre: "Commission déjà versée sur une présentation à régulariser",
        message:
          "Une commission déjà versée est liée à une présentation dont la décision a changé. Elle n'a pas été touchée : à examiner dans la console (Apporteurs › Commissions).",
        cibleType: "PresentationEntreprise",
        cibleId: presentationId,
        niveau: "important",
        chemin: "apporteurs/commissions",
        maintenant,
      })) === "envoyee";
  }
  return bilan;
}

/**
 * Après l'OUVERTURE d'un examen : si une commission liée est déjà versée, UNE alerte interne (clé stable). Lecture faite
 * HORS de la transaction d'ouverture. Ne lève jamais ; rend l'état : `rien` (rien de versé), `envoyee` (équipe
 * prévenue, maintenant ou déjà), `erreur` (lecture ou alerte en panne : l'appelant le traite comme un échec).
 */
export async function alerterSiDejaVerse(
  presentationId: string,
  maintenant: Date = new Date(),
): Promise<"envoyee" | "rien" | "erreur"> {
  try {
    const n = await prisma.commissionApporteur.count({
      where: { presentationId, statut: "versee" },
    });
    if (n === 0) return "rien";
    return await alerterEtat({
      jobId: jobIdDejaVerse(presentationId),
      code: CODE_ALERTE_VERSEE_EN_EXAMEN,
      titre: "Commission déjà versée sur une présentation en examen",
      message:
        "Une commission déjà versée est liée à une présentation dont un examen vient de s'ouvrir. Rien n'a été modifié : à examiner dans la console (Apporteurs › Commissions).",
      cibleType: "PresentationEntreprise",
      cibleId: presentationId,
      niveau: "important",
      chemin: "apporteurs/commissions",
      maintenant,
    });
  } catch (err) {
    signalerErreurReseau("examen d'appel : alerte « déjà versée » (lecture)", err);
    return "erreur";
  }
}

/**
 * Passage quotidien : rejoue la fonction pour chaque présentation non retenue qui porte encore une commission vivante.
 * Une erreur sur une présentation est signalée et n'arrête pas les autres.
 */
export async function rejouerAppelsNonRetenus(maintenant: Date): Promise<number> {
  if (!(await examenDisponible())) return 0;
  const etat = await etatExamenPresentations(prisma);
  if (etat.nonRetenues.size === 0) return 0;
  const vivantes = await prisma.commissionApporteur.findMany({
    where: {
      presentationId: { in: [...etat.nonRetenues] },
      statut: { in: [...ETATS_VIVANTS] },
    },
    select: { presentationId: true },
    distinct: ["presentationId"],
  });
  let n = 0;
  for (const v of vivantes) {
    if (!v.presentationId) continue;
    try {
      const b = await appliquerAppelNonRetenu(v.presentationId, maintenant);
      if (b.applique) n += 1;
    } catch (err) {
      signalerErreurReseau("appel non retenu : rejeu d'une présentation", err);
    }
  }
  return n;
}

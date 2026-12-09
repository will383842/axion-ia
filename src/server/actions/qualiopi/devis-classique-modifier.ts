"use server";

/**
 * Devis CLASSIQUE (lignes libres) — modification d'un BROUILLON (chantier assistant, fiche S09).
 *
 * Mêmes calculs que `createDevisAction` (module `champs-classiques`) : à entrée égale, mêmes
 * champs en création et en modification, estimation OPCO et mention TVA comprises.
 *
 * Garde-fous :
 *   - `requireAdminWrite` d'abord ;
 *   - total à 0 € refusé ;
 *   - refus si le devis porte une offre à formules (`offreSha256` non nul), s'il n'est plus
 *     `brouillon`, si le client change, ou si `updatedAt` n'est plus celui que l'onglet a lu ;
 *   - l'écriture est un `updateMany` CONDITIONNEL sur ces trois critères (course entre onglets) ;
 *   - n'écrit JAMAIS `statut` (cliquet des écrivains) ; aucun delete ; aucun e-mail ;
 *   - le lien au projet (`projetId`) n'est posé qu'à la création : il est ignoré ici.
 *
 * Montants en centimes. Activité et référence retirées de la saisie sont remises à null ; le financement
 * (et son estimation) et les conditions particulières ne sont écrits que si la clé est présente.
 */

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  DeductionRefusee,
  demandeDepuisLignes,
  actionAuditDeduction,
  enregistrerDeductionDuDevis,
  ligneEstDeduction,
  type GesteDeduction,
} from "@/server/qualiopi/devis/deduction-journee-ia/application";
import {
  deductionActivePourClient,
  jourDeParis,
} from "@/server/qualiopi/devis/deduction-journee-ia/branchement";
import { isQualiopiCertificationObtenue } from "@/server/qualiopi/config/flag";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { refusFraisJourneeIa } from "@/server/qualiopi/devis/journee-ia-sans-deplacement";
import {
  conditionsAvecJourneeIa,
  entreeDevisClassiqueSchema,
  estimationOpcoDevis,
  mentionTvaDevisClassique,
  totalHtClassiqueCents,
} from "@/server/qualiopi/devis/champs-classiques";

import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import {
  computeTotauxFacture,
  regimeTvaDepuisConfig,
  TAUX_TVA_STANDARD,
} from "@/server/qualiopi/legal/tva";
import {
  recalculerEcheancier,
  TITRE_ECHEANCIER,
} from "@/server/qualiopi/devis/assistant/conditions-prix-unique";
import { finDeJourneeParis, JOUR_MS, minuitParisUtc } from "@/server/qualiopi/devis/date-validite";
import {
  emailDevisEnAttente,
  MSG_EMAIL_EN_ATTENTE_MODIF,
} from "@/server/qualiopi/devis/email-devis-en-attente";

type ActionResult<T> = { data: T } | { error: string };

const MSG_PERIME = "Ce brouillon a été modifié ailleurs (autre onglet) : rechargez la page.";

const modifierSchema = z.object({
  id: z.string().uuid(),
  /** Valeur `updatedAt` (ISO) lue au chargement : la version que l'on croit modifier. */
  attenduMajLe: z.string().datetime(),
  input: entreeDevisClassiqueSchema,
});

export async function modifierDevisClassiqueBrouillonAction(
  i: z.input<typeof modifierSchema>,
): Promise<ActionResult<{ id: string; majLe: string }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const session = await requireAdminWrite();
  const p = modifierSchema.safeParse(i);
  if (!p.success) return { error: "Données invalides" };
  const { id, input: v } = p.data;
  const attendu = new Date(p.data.attenduMajLe);

  const montantTotalHtCents = totalHtClassiqueCents(v.lignes);
  if (montantTotalHtCents <= 0) {
    return { error: "Le total du devis ne peut pas être de 0 €." };
  }

  const actuel = await prisma.devis.findUnique({
    where: { id },
    select: {
      id: true,
      clientId: true,
      statut: true,
      offreSha256: true,
      updatedAt: true,
      dateValidite: true,
      conditionsParticulieres: true,
      journeeIa: true,
      lignes: true,
    },
  });
  if (!actuel) return { error: "Devis introuvable" };
  if (actuel.offreSha256 !== null) {
    return { error: "Ce devis est à formules : il se modifie depuis l'éditeur de formules." };
  }
  if (actuel.statut !== "brouillon") {
    return { error: "Un devis envoyé ne se modifie pas : créez une révision (nouvelle version)." };
  }
  if (actuel.clientId !== v.clientId) {
    return { error: "Le client d'un devis ne se change pas : créez un nouveau devis." };
  }
  if (await emailDevisEnAttente(prisma, id)) return { error: MSG_EMAIL_EN_ATTENTE_MODIF };
  if (actuel.updatedAt.getTime() !== attendu.getTime()) return { error: MSG_PERIME };

  const opco = await estimationOpcoDevis(v, montantTotalHtCents, actuel.dateValidite);
  const mentionTva = await mentionTvaDevisClassique();

  // Échéancier écrit par l'assistant : il suit le nouveau total (même calcul que le PDF), sinon refus.
  let conditions = v.conditionsParticulieres;
  if (typeof conditions === "string" && conditions.startsWith(TITRE_ECHEANCIER)) {
    const regime = regimeTvaDepuisConfig(await getQualiopiConfig("regime_tva"));
    const taux = Number(await getQualiopiConfig("taux_tva_standard_percent")) || TAUX_TVA_STANDARD;
    const totaux = computeTotauxFacture(
      v.lignes.map((l) => ({ quantite: l.quantite, prixUnitaireHtCents: l.prixUnitaireHtCents })),
      regime,
      taux,
    );
    const r = recalculerEcheancier(conditions, totaux.totalTtcCents, regime);
    if ("erreur" in r) return { error: r.erreur };
    conditions = r.texte;
  }
  // Journée IA : clé présente = la colonne et le paragraphe imprimé suivent la case (clé absente
  // de `conditions` : on part du texte enregistré, sans l'effacer). Clé `journeeIa` absente = rien.
  if (v.journeeIa === true) {
    // Le prix de la Journée IA comprend le déplacement (CGV art. 47.5) : aucune ligne de frais.
    const refus = refusFraisJourneeIa(v.lignes);
    if (refus !== null) return { error: refus };
  }
  if (v.journeeIa !== undefined) {
    const base = conditions !== undefined ? conditions : actuel.conditionsParticulieres;
    const r = conditionsAvecJourneeIa(base, v.journeeIa);
    if ("error" in r) return { error: r.error };
    conditions = r.texte;
  }

  const donnees = {
    lignes: v.lignes as never,
    montantTotalHtCents,
    mentionTva,
    activite: v.activite ?? null,
    refClient: v.refClient ?? null,
    // Financement : clé ABSENTE = champs intacts (le formulaire d'édition et l'assistant
    // n'envoient pas la clé : un `?? null` effacerait en silence un règlement existant).
    // Clé PRÉSENTE = comportement historique (valeur + estimation recalculée).
    ...(v.financementSuggere !== undefined
      ? {
          financementSuggere: v.financementSuggere,
          montantOpcoEstimeCents: opco.montantOpcoEstimeCents ?? null,
          opcoEstimationOrigine: opco.opcoEstimationOrigine ?? null,
          opcoEstimationAvertissement: opco.opcoEstimationAvertissement ?? null,
          resteAChargeCents: opco.resteAChargeCents ?? null,
        }
      : {}),
    // Conditions particulières : même règle. `null` (ou texte vide, normalisé en `null`) efface.
    ...(conditions !== undefined ? { conditionsParticulieres: conditions } : {}),
    ...(v.journeeIa !== undefined ? { journeeIa: v.journeeIa } : {}),
  };
  const ecrire = (db: Pick<typeof prisma, "devis">) =>
    db.devis.updateMany({
      where: { id, statut: "brouillon", offreSha256: null, updatedAt: attendu },
      data: donnees,
    });

  // Déduction de la Journée IA : la règle est rejouée ici (l'écran propose, il ne décide pas). Les
  // écritures du brouillon et de la déduction partent dans UNE transaction. Interrupteur éteint et
  // aucune ligne de déduction : chemin historique, inchangé.
  const demandeDeduction = demandeDepuisLignes(
    v.lignes,
    v.motifDeduction ?? null,
    v.dateJourneeDeduction ?? null,
  );
  const deductionActive = await deductionActivePourClient(v.clientId);
  // Ligne ôtée d'un brouillon : la trace en table se clôt aussi quand l'interrupteur est éteint
  // (elle serait sinon « proposée » à vie, sans motif). On ne lit la table que si le devis portait
  // une ligne de déduction : interrupteur éteint et jamais de déduction = aucun accès.
  const portaitUneLigne = Array.isArray(actuel.lignes) && actuel.lignes.some(ligneEstDeduction);
  const deductionExistante =
    demandeDeduction !== null
      ? false
      : deductionActive
        ? (await prisma.deductionJourneeIa.count({
            where: { devisId: id, archiveLe: null, statut: { in: ["proposee", "modifiee"] } },
          })) > 0
        : portaitUneLigne;
  let count: number;
  let gesteDeduction: GesteDeduction | null = null;
  if (demandeDeduction === null && !deductionExistante) {
    count = (await ecrire(prisma)).count;
  } else {
    try {
      count = await prisma.$transaction(async (tx) => {
        const r = await ecrire(tx);
        if (r.count === 0) return 0;
        gesteDeduction = await enregistrerDeductionDuDevis(tx, {
          devisId: id,
          clientId: v.clientId,
          activite: v.activite ?? null,
          journeeIa: v.journeeIa ?? actuel.journeeIa ?? false,
          lignes: v.lignes,
          offre: null,
          replacesDevisId: null,
          demande: demandeDeduction,
          motifRetrait: v.motifDeduction ?? null,
          aujourdhuiParis: jourDeParis(),
          interrupteurActif: deductionActive,
          creePar: session.userId,
        });
        return r.count;
      });
    } catch (err) {
      if (err instanceof DeductionRefusee) return { error: err.message };
      throw err;
    }
  }
  if (count === 0) return { error: MSG_PERIME };

  const apres = await prisma.devis.findUnique({ where: { id }, select: { updatedAt: true } });

  await logQualiopiActivity({
    action: "qualiopi.devis.modifier_brouillon_classique",
    targetType: "Devis",
    targetId: id,
    changes: { montantTotalHtCents, financementSuggere: v.financementSuggere },
    session,
  });
  const geste_gesteDeduction = gesteDeduction as GesteDeduction | null;
  if (geste_gesteDeduction) {
    await logQualiopiActivity({
      action: actionAuditDeduction(geste_gesteDeduction),
      targetType: "Devis",
      targetId: id,
      changes: { ...geste_gesteDeduction },
      session,
    });
  }

  return { data: { id, majLe: (apres?.updatedAt ?? new Date()).toISOString() } };
}

// ─────────────────────────────────────────────────────────────────────────────
// S10 — validité modifiable (bornes D8 : J+7 à J+90 ; le défaut de 30 jours est posé à la création)
// ─────────────────────────────────────────────────────────────────────────────

const VALIDITE_MIN_JOURS = 7;
const VALIDITE_MAX_JOURS = 90;

const validiteSchema = z.object({
  id: z.string().uuid(),
  attenduMajLe: z.string().datetime(),
  dateValidite: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /**
   * Saisie d'estimation OPCO (non conservée sur le devis) : si elle est fournie, l'estimation
   * est recalculée avec la nouvelle date ; sinon l'estimation existante est signalée à refaire.
   */
  estimation: entreeDevisClassiqueSchema
    .pick({
      nbParticipants: true,
      dureeHeures: true,
      modaliteOpco: true,
      opcoEnveloppeRestanteCents: true,
      dateDebutSessionPrevue: true,
    })
    .optional(),
});

/**
 * Fixe la date de validité d'un BROUILLON (classique OU à formules : la date n'est pas dans le
 * sceau de l'offre). Dernier jour inclus : la date est enregistrée à 23 h 59 min 59 s, heure de Paris.
 * Écriture conditionnelle sur `updatedAt` ; n'écrit jamais `statut`.
 */
export async function fixerValiditeDevisBrouillonAction(
  i: z.input<typeof validiteSchema>,
): Promise<ActionResult<{ majLe: string }>> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible pendant le build" };
  }
  const session = await requireAdminWrite();
  const p = validiteSchema.safeParse(i);
  if (!p.success) return { error: "Données invalides" };
  const { id } = p.data;
  const attendu = new Date(p.data.attenduMajLe);

  const [y, mo, d] = p.data.dateValidite.split("-").map(Number) as [number, number, number];
  const jourUtc = Date.UTC(y, mo - 1, d);
  const verif = new Date(jourUtc);
  if (verif.getUTCFullYear() !== y || verif.getUTCMonth() !== mo - 1 || verif.getUTCDate() !== d) {
    return { error: "Date de validité invalide." };
  }
  const jours = Math.round((jourUtc - minuitParisUtc(new Date())) / JOUR_MS);
  if (jours < VALIDITE_MIN_JOURS || jours > VALIDITE_MAX_JOURS) {
    return {
      error: `La validité du devis va de ${VALIDITE_MIN_JOURS} à ${VALIDITE_MAX_JOURS} jours à partir d'aujourd'hui.`,
    };
  }

  const actuel = await prisma.devis.findUnique({
    where: { id },
    select: {
      id: true,
      statut: true,
      updatedAt: true,
      clientId: true,
      offreSha256: true,
      financementSuggere: true,
      montantTotalHtCents: true,
      montantOpcoEstimeCents: true,
    },
  });
  if (!actuel) return { error: "Devis introuvable" };
  if (actuel.statut !== "brouillon") {
    return { error: "Un devis envoyé ne se modifie pas : créez une révision (nouvelle version)." };
  }
  if (await emailDevisEnAttente(prisma, id)) return { error: MSG_EMAIL_EN_ATTENTE_MODIF };
  if (actuel.updatedAt.getTime() !== attendu.getTime()) return { error: MSG_PERIME };

  const nouvelleDate = finDeJourneeParis(y, mo, d);

  // L'estimation OPCO dépend de la date de référence (début de session, sinon validité) :
  // pour un devis CLASSIQUE financé par OPCO, elle suit la date. Un devis à formules garde la sienne.
  let estimationData: Record<string, unknown> = {};
  if (actuel.offreSha256 === null && actuel.financementSuggere === "opco") {
    const saisie = p.data.estimation;
    if (saisie) {
      const opco = await estimationOpcoDevis(
        { clientId: actuel.clientId, financementSuggere: "opco", ...saisie },
        actuel.montantTotalHtCents,
        nouvelleDate,
      );
      estimationData = {
        montantOpcoEstimeCents: opco.montantOpcoEstimeCents ?? null,
        opcoEstimationOrigine: opco.opcoEstimationOrigine ?? null,
        opcoEstimationAvertissement: opco.opcoEstimationAvertissement ?? null,
        resteAChargeCents: opco.resteAChargeCents ?? null,
      };
    } else if (actuel.montantOpcoEstimeCents != null) {
      return {
        error: isQualiopiCertificationObtenue()
          ? "La date change l'estimation OPCO : fournissez les paramètres pour la recalculer (saisie « estimation »)."
          : "La date change l'estimation du règlement par un tiers : fournissez les paramètres pour la recalculer (saisie « estimation »).",
      };
    }
  }

  const { count } = await prisma.devis.updateMany({
    where: { id, statut: "brouillon", updatedAt: attendu },
    data: { dateValidite: nouvelleDate, ...estimationData },
  });
  if (count === 0) return { error: MSG_PERIME };

  const apres = await prisma.devis.findUnique({ where: { id }, select: { updatedAt: true } });

  await logQualiopiActivity({
    action: "qualiopi.devis.fixer_validite_brouillon",
    targetType: "Devis",
    targetId: id,
    changes: {
      dateValidite: p.data.dateValidite,
      estimationRecalculee: "montantOpcoEstimeCents" in estimationData,
    },
    session,
  });
  return { data: { majLe: (apres?.updatedAt ?? new Date()).toISOString() } };
}

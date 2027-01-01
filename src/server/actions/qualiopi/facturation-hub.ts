/**
 * Hub facturation — Server Actions des factures LIBRES multi-activités.
 *
 * Wrappers Zod + RBAC + audit autour de `financements/facture-libre.ts` :
 *   - émission d'une facture libre (5 activités, lignes libres, TVA/ligne) ;
 *   - conversion devis accepté → facture ;
 *   - avoir (total ou partiel) ;
 *   - encaissement manuel (virement, carte, espèces — partiel accepté).
 *     ⚠️ Le CHÈQUE n'est plus proposé en saisie (décision Will, 2026-07-30). Les
 *     encaissements historiques enregistrés en chèque restent lisibles : on cesse
 *     de proposer un moyen, on n'efface pas ce qui a été encaissé.
 *
 * Le retour d'émission expose `chorusProRequis` : client secteur public →
 * dépôt Chorus Pro OBLIGATOIRE (obligation en vigueur, hors réforme 2026).
 */

"use server";

import { dateFrPiece, debutAnneePiece } from "@/lib/dates-pieces";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import { z } from "zod";
import type { Prisma } from "../../../../prisma/generated/client";
import { prisma } from "@/lib/prisma";
import { dayKeyInParis } from "@/lib/calendar-grid";
import {
  requireAdminWrite,
  requireHabilitation,
  logQualiopiActivity,
} from "@/server/actions/qualiopi/_guards";
import {
  genererFactureLibre,
  genererAvoirFacture,
  enregistrerPaiementFacture,
  totauxFactureAEmettre,
  TropPercuNonConfirme,
} from "@/server/qualiopi/financements/facture-libre";
import { eurosFr } from "@/server/qualiopi/financements/euros-fr";
import type { TropPercu } from "@/server/qualiopi/financements/trop-percu";
import {
  AVERTISSEMENT_PARTS_NON_RECALCULEES,
  transitionnerDossier,
  creerDossierDepuisSession,
  enregistrerAccordEcrit,
  enregistrerDepotDossier,
  enregistrerMontantAccorde,
} from "@/server/qualiopi/financements/dossier-financement";
import {
  dateDepartDansLePasse,
  planifierFacturationDevis,
} from "@/server/qualiopi/financements/facture-libre-pur";
import {
  factureCommissionneeParApporteur,
  MESSAGE_AVOIR_COMMISSION,
} from "@/server/qualiopi/financements/avoir-commission-apporteur";
import { lirePalierSuivant, motifEcheancierRompu } from "@/server/qualiopi/devis/palier-suivant";
import { exigerIdccConfirme } from "@/server/qualiopi/financements/blocage-idcc";
// SSOT du plafond légal (art. L6353-6) : la même constante que `calculerAcompte`
// applique. Ne pas la recopier en dur ici — c'est ainsi que deux règles divergent.
import {
  PLAFOND_ACOMPTE_PARTICULIER_PCT,
  DELAI_RETRACTATION_PARTICULIER_JOURS,
  dateEncaissablePartir,
  encaissementAutorise,
  dateEngagementParticulier,
} from "@/server/qualiopi/financements/acompte";
import { calculerEcheanceFacture } from "@/server/qualiopi/financements/conditions-client";
import { calculerPenalitesRetard } from "@/server/qualiopi/financements/penalites";
import { libellePalier, tonPalier } from "@/server/qualiopi/financements/relance-paliers";
import { resoudreDestinataireRelance } from "@/server/qualiopi/financements/relance-destinataire";
import { resteDuNetCents } from "@/server/qualiopi/crm/clients";
import { enqueueEmail } from "@/server/queue/queues";
import { cleSalutation } from "@/server/qualiopi/crm/salutation-payload";
import {
  factureEteinteParAvoir,
  factureEteinteSansPaiement,
  htCompteSurDevisCents,
  factureVivante,
  htFactureNetCents,
  SELECT_FACTURE_LIEE_DEVIS,
  ttcCents,
} from "@/server/qualiopi/financements/facture-vivante";
import { reserverFacturationSession } from "@/server/qualiopi/financements/verrou-facture-session";
import {
  REFUS_EMISSION_EN_COURS,
  refusDevisPlacesFacturees,
  facturesDesSessions,
  refusDevisSessionsFacturees,
  sessionsDuDevis,
} from "@/server/qualiopi/sessions/reaffectation";
import {
  PERIODE_ACOMPTE_SANS_SESSION,
  periodePrestationDevis,
} from "@/server/qualiopi/financements/periode-prestation-devis";
import { estNomDeFactureProvisoire } from "@/server/qualiopi/financements/destinataire-facture";
import type { LigneFacture } from "@/server/qualiopi/documents/templates/facture";
import { htLigneCents, isRegimeTva, type RegimeTva } from "@/server/qualiopi/legal/tva";

/** Formatage monétaire des centimes (relance : montants lus par le client). */
const eur = (cents: number): string =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);

const ActiviteSchema = z.enum(["formation", "un_a_un", "audit", "implementation", "site_web"]);

const LigneSchema = z.object({
  designation: z.string().min(1).max(500),
  quantite: z.number().positive(),
  prixUnitaireHtCents: z.number().int(),
  tauxTvaPercent: z.number().min(0).max(30).optional(),
});

const GenererFactureLibreSchema = z.object({
  clientId: z.string().uuid(),
  activite: ActiviteSchema,
  lignes: z.array(LigneSchema).min(1).max(50),
  refClient: z.string().max(120).optional(),
  auditMissionId: z.string().uuid().optional(),
  periodePrestation: z.string().max(200).optional(),
});

export async function genererFactureLibreAction(
  rawInput: unknown,
): Promise<
  { data: { factureId: string; numero: string; chorusProRequis: boolean } } | { error: string }
> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : emettre une facture engage l'organisme comptablement.
  const session = await requireHabilitation("facturer");
  const parsed = GenererFactureLibreSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };
  const input = parsed.data;

  // Garde d'appartenance : la mission d'audit facturée doit être celle du
  // client facturé (pas de rattachement croisé).
  if (input.auditMissionId !== undefined) {
    const mission = await prisma.auditMission.findUnique({
      where: { id: input.auditMissionId },
      select: { clientId: true },
    });
    if (!mission) return { error: "Mission d'audit introuvable." };
    if (mission.clientId !== null && mission.clientId !== input.clientId) {
      return { error: "Cette mission d'audit appartient à un autre client." };
    }
  }

  try {
    const result = await genererFactureLibre({
      clientId: input.clientId,
      activite: input.activite,
      lignes: input.lignes as LigneFacture[],
      ...(input.refClient !== undefined ? { refClient: input.refClient } : {}),
      ...(input.auditMissionId !== undefined ? { auditMissionId: input.auditMissionId } : {}),
      ...(input.periodePrestation !== undefined
        ? { periodePrestation: input.periodePrestation }
        : {}),
    });
    await logQualiopiActivity({
      action: "facturation.facture_libre.emettre",
      targetType: "FactureFormation",
      targetId: result.factureId,
      changes: { numero: result.numero, activite: input.activite, clientId: input.clientId },
      session,
    });
    return {
      data: {
        factureId: result.factureId,
        numero: result.numero,
        chorusProRequis: result.chorusProRequis,
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Émission impossible." };
  }
}

const REFUS_SANS_CONFIRMATION =
  "Rechargez la page avant de facturer : le montant doit être confirmé à l'écran. Aucune facture n'a été émise.";

const MONTANT_CHANGE =
  "Le montant à facturer a changé depuis la confirmation : rechargez la page. Aucune facture n'a été émise.";

const FACTURES_CHANGEES =
  "Les factures de ce devis ont changé depuis la confirmation : rechargez la page. Aucune facture n'a été émise.";

const REFUS_ACOMPTE =
  "Indiquez un acompte en nombre entier, entre 1 et 90 %. Aucune facture n'a été émise.";

const DepuisDevisSchema = z.object({
  devisId: z.string().uuid(),
  /**
   * Facture d'ACOMPTE de X % (document séparé, obligatoire fiscalement quand
   * un acompte est demandé à la commande). Absent = solde/totalité : lignes du
   * devis MOINS les acomptes déjà facturés (déduits au taux facturé).
   */
  acomptePercent: z.number().int().min(1).max(90).optional(),
  /** Ce que la personne a demandé : un « acompte » sans pourcentage n'émet jamais la totalité. */
  nature: z.enum(["acompte", "solde"]).optional(),
  /**
   * HT et TTC annoncés dans la confirmation : s'ils ont changé depuis, rien n'est émis.
   * Avec `nature`, obligatoires à l'émission ; absents seulement pour l'aperçu.
   */
  montantHtConfirmeCents: z.number().int().optional(),
  montantTtcConfirmeCents: z.number().int().optional(),
  /**
   * HT déjà facturé sur le devis au moment de la confirmation : il change à chaque facture, donc
   * un acompte confirmé ne sert qu'une fois, même si son montant reste identique.
   */
  dejaFactureConfirmeCents: z.number().int().optional(),
  /** Rang du palier affiché à l'écran (devis à formules). Absent = ancien onglet. */
  palierRang: z.number().int().positive().optional(),
});

/**
 * Signatures du/des CONTRAT(S) de formation rattaché(s) à ce devis.
 *
 * ## Le chemin de rattachement, et pourquoi il est étroit
 *
 * `DocumentGenere` ne porte pas de `devisId`. Le seul lien fiable est
 * `Devis → TrainingSession.devisId → DocumentGenere(type: "contrat")` : le
 * contrat individuel est généré depuis une inscription, avec
 * `refs: { sessionId, traineeId }` (cf. `genererContratFormationAction`).
 *
 * 🔴 On NE remonte PAS par `clientId`. Ce serait plus large — et donc plus
 * PERMISSIF : un contrat ancien du même client, signé il y a six mois, ferait
 * expirer le délai d'un tout autre engagement. Un rattachement approximatif sur
 * une règle légale vaut moins que pas de rattachement du tout : sans lien de
 * session, on retombe sur le repli `acceptedAt`, c'est-à-dire le comportement
 * d'avant ce correctif.
 *
 * ⚠️ Les lignes RÉVOQUÉES sont volontairement RAMENÉES, pas filtrées en SQL :
 * la règle « une révocation ne fait courir aucun délai » vit dans
 * `dateEngagementParticulier`, et elle doit y vivre SEULE. La dupliquer dans un
 * `where` laisserait les deux diverger sans que rien ne le signale.
 *
 * Plusieurs stagiaires ⇒ plusieurs contrats : la fonction pure retient la
 * signature valable la plus tardive, donc le délai de tous est écoulé.
 */
async function lireSignaturesContratDuDevis(
  devisId: string,
): Promise<Array<{ signeAt: Date; revokedAt: Date | null }>> {
  return prisma.documentSignature.findMany({
    where: {
      documentGenere: { type: "contrat", session: { devisId } },
    },
    select: { signeAt: true, revokedAt: true },
  });
}

/**
 * Facture un devis ACCEPTÉ : acompte de X %, ou solde/totalité (les acomptes
 * déjà facturés sont déduits). Le devis doit porter une activité — c'est elle
 * qui pilote le régime TVA. La décision des lignes est un planificateur PUR
 * (`planifierFacturationDevis`, testé isolément).
 */
export async function genererFactureDepuisDevisAction(
  rawInput: unknown,
): Promise<
  { data: { factureId: string; numero: string; chorusProRequis: boolean } } | { error: string }
> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : facture issue d'un devis accepte.
  const session = await requireHabilitation("facturer");
  const prete = await preparerFactureDevis(rawInput, { emission: true });
  if (prete.error !== undefined) return { error: prete.error };
  return emettreFactureDevis(prete, session);
}

/** Ce que la confirmation annonce avant l'émission. Mêmes refus que l'émission, rien d'écrit. */
export async function apercuFactureDepuisDevisAction(rawInput: unknown): Promise<
  | {
      data: {
        pourcentage: number;
        /** Vrai si la facture porte tout le devis (rien n'a été facturé avant). */
        totalite: boolean;
        htCents: number;
        ttcCents: number;
        /** HT déjà facturé sur le devis, à renvoyer avec la confirmation. */
        dejaFactureHtCents: number;
        clientNom: string;
      };
    }
  | { error: string }
> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  await requireHabilitation("facturer");
  const prete = await preparerFactureDevis(rawInput);
  if (prete.error !== undefined) return { error: prete.error };
  const { devis, parsed, totalLignesHtCents, dejaSurDevisHtCents, avant } = prete;
  try {
    const lignes = await prisma.$transaction(avant);
    const totaux = await totauxFactureAEmettre(lignes, devis.activite);
    return {
      data: {
        pourcentage:
          parsed.acomptePercent ??
          Math.round((totaux.totalHtCents / Math.max(1, totalLignesHtCents)) * 100),
        totalite: parsed.acomptePercent === undefined && totaux.totalHtCents >= totalLignesHtCents,
        htCents: totaux.totalHtCents,
        ttcCents: totaux.totalTtcCents,
        dejaFactureHtCents: dejaSurDevisHtCents,
        clientNom: devis.client.raisonSociale,
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Facturation impossible." };
  }
}

async function preparerFactureDevis(rawInput: unknown, opts: { emission?: boolean } = {}) {
  const parsed = DepuisDevisSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      error: parsed.error.issues.some((i) => i.path[0] === "acomptePercent")
        ? REFUS_ACOMPTE
        : "Entrée invalide.",
    };
  }
  if (parsed.data.nature === "acompte" && parsed.data.acomptePercent === undefined) {
    return { error: REFUS_ACOMPTE };
  }
  if (parsed.data.nature === "solde" && parsed.data.acomptePercent !== undefined) {
    return { error: "Entrée invalide." };
  }
  if (
    opts.emission === true &&
    (parsed.data.nature === undefined ||
      parsed.data.montantHtConfirmeCents === undefined ||
      parsed.data.montantTtcConfirmeCents === undefined ||
      parsed.data.dejaFactureConfirmeCents === undefined)
  ) {
    return { error: REFUS_SANS_CONFIRMATION };
  }

  const devis = await prisma.devis.findUnique({
    where: { id: parsed.data.devisId },
    select: {
      id: true,
      numero: true,
      statut: true,
      activite: true,
      refClient: true,
      clientId: true,
      lignes: true,
      // Devis à formules (lot 5) : garde « formule retenue » et palier d'échéancier.
      offre: true,
      formuleRetenue: true,
      // Date d'engagement du particulier : fait courir le délai de rétractation
      // de 10 jours (art. L6353-5). Sans elle dans le select, le garde-fou
      // ci-dessous lirait `undefined` et laisserait passer TOUTES les factures —
      // un garde-fou qui n'en est pas un.
      acceptedAt: true,
      // Nature du client : le plafond d'acompte de 30 % (art. L6353-6) est une
      // règle de droit, pas un réglage commercial. Elle doit vivre au serveur —
      // le template du contrat la « rattrape » par un Math.min(…, 30), ce qui
      // corrige l'affichage du PDF mais n'empêche nullement d'ÉMETTRE la facture.
      client: { select: { type: true, raisonSociale: true } },
      facturesFormation: {
        where: { statut: { not: "annulee" }, avoirDeId: null },
        select: SELECT_FACTURE_LIEE_DEVIS,
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!devis) return { error: "Devis introuvable." };
  if (devis.statut !== "accepte" && devis.statut !== "transforme_convention") {
    return { error: "Seul un devis accepté se facture." };
  }
  if (devis.activite === null) {
    return { error: "Renseigner l'activité du devis avant facturation (pilote le régime TVA)." };
  }

  // Devis à formules (lot 5) — GARDE : une offre non NULL sans formule retenue n'a pas de
  // montant convenu (deux formules = lignes vides tant que le client n'a pas choisi). On
  // refuse AVANT toute lecture des lignes. Ne dépend PAS de l'interrupteur : l'argent suit l'offre figée, pas un réglage.
  const devisAFormules = devis.offre != null;
  if (devisAFormules && devis.formuleRetenue === null) {
    return {
      error:
        "Devis à formules : aucune formule retenue par le client — facturation refusée (aucun montant convenu).",
    };
  }

  const lignesParsed = z.array(LigneSchema).safeParse(devis.lignes);
  if (!lignesParsed.success || lignesParsed.data.length === 0) {
    return { error: "Lignes du devis illisibles — corriger le devis." };
  }

  // Une facture non payée et entièrement annulée par avoir ne compte plus : ni dans le palier,
  // ni dans les acomptes déduits, ni dans le plafond légal.
  const comptees = devis.facturesFormation.filter((f) => !factureEteinteSansPaiement(f));
  const totalLignesHtCents = lignesParsed.data.reduce((acc, l) => acc + htLigneCents(l), 0);
  const echeancierRompu = (factures: typeof devis.facturesFormation): string | null =>
    devisAFormules
      ? motifEcheancierRompu({
          offre: devis.offre,
          formuleRetenue: devis.formuleRetenue,
          totalHtCents: totalLignesHtCents,
          factures,
        })
      : null;
  const rompu = echeancierRompu(devis.facturesFormation);
  if (rompu !== null) return { error: rompu };

  // Devis à formules — l'acompte suit l'échéancier du devis, au centime près : même palier,
  // même montant que celui imprimé (`echeancierPhases`), jamais un % libre.
  let montantAcompteHtCents: number | undefined;
  if (devisAFormules) {
    const lecture = lirePalierSuivant({
      offre: devis.offre,
      formuleRetenue: devis.formuleRetenue,
      totalHtCents: totalLignesHtCents,
      nbFacturesEmises: comptees.length,
    });
    if (!lecture.ok) return { error: lecture.motif };
    // Écran périmé : deux paliers peuvent porter le même pourcentage, seul le rang les distingue.
    // Lu sur les mêmes factures que l'empreinte relue sous verrou dans `avant`.
    const rangAffiche = parsed.data.palierRang;
    if (rangAffiche !== undefined && lecture.palier !== null) {
      const p = lecture.palier;
      if (p.rang !== rangAffiche) {
        return {
          error: `Facturation refusée : le palier affiché (${rangAffiche}) n'est plus le palier suivant de l'échéancier (${p.rang}/${p.nbPaliers} — ${p.libelle}) : rechargez la page avant de facturer.`,
        };
      }
    }
    // Le « solde » ne saute pas les paliers intermédiaires : tant que le palier suivant n'est
    // pas le dernier, il faut facturer l'acompte correspondant.
    if (
      parsed.data.acomptePercent === undefined &&
      lecture.palier !== null &&
      !lecture.palier.estSolde
    ) {
      const p = lecture.palier;
      return {
        error: `Solde refusé : le palier suivant de l'échéancier (${p.rang}/${p.nbPaliers} — ${p.libelle}) n'est pas le solde ; facturer d'abord cet acompte de ${p.pourcentage} %.`,
      };
    }
    if (parsed.data.acomptePercent !== undefined) {
      const p = lecture.palier;
      if (p === null) return { error: "Tous les paliers de l'échéancier sont déjà facturés." };
      if (p.estSolde) {
        return {
          error: `Le palier suivant (${p.rang}/${p.nbPaliers} — ${p.libelle}) est le solde : facturer le solde, pas un acompte.`,
        };
      }
      if (parsed.data.acomptePercent !== p.pourcentage) {
        return {
          error: `Acompte de ${parsed.data.acomptePercent} % refusé : le palier suivant de l'échéancier (${p.rang}/${p.nbPaliers} — ${p.libelle}) est de ${p.pourcentage} %.`,
        };
      }
      montantAcompteHtCents = p.montantHtCents;
    }
  }

  // Taux effectivement facturé sur chaque facture liée (le régime a pu évoluer).
  const tauxFacture = (f: { montantHtCents: number; montantTvaCents: number }): number =>
    f.montantHtCents > 0 ? Math.round((f.montantTvaCents / f.montantHtCents) * 100) : 0;
  const facturesLiees = comptees.map((f) => {
    const montantHtCents = htCompteSurDevisCents(f);
    return {
      numero: f.numero,
      montantHtCents,
      tauxEffectifPercent: tauxFacture(f),
      ...(montantHtCents !== f.montantHtCents
        ? { libelle: `Déjà facturé, net d'avoir, facture ${f.numero}` }
        : {}),
    };
  });

  // ── Art. L6353-6 — plafond de l'acompte demandé à un PARTICULIER ──
  //
  // Le plafond porte sur la SOMME déjà appelée, pas sur le taux d'un appel :
  // « il ne peut être payé une somme supérieure à 30 % du prix convenu ».
  // Tester `acomptePercent > 30` ne suffit donc pas — `planifierFacturationDevis`
  // ne refuse un acompte que s'il dépasse le RESTANT à facturer, si bien que
  // trois factures d'acompte de 30 % passaient l'une après l'autre et portaient
  // le total à 90 %. Le schéma Zod, lui, autorise jusqu'à 90 % en un seul appel
  // (borne commerciale, valable entre professionnels).
  //
  // Assiette = le TOTAL HT du devis, c'est-à-dire le « prix convenu » de
  // l'article — pas `resteAChargeCents`, que le PDF déclare lui-même
  // « estimation indicative, non contractuelle », et qu'un particulier n'a de
  // toute façon pas (pas d'OPCO).
  // ── Art. L6353-6 (1) — délai de rétractation NON EXPIRÉ ──
  //
  // 🔴 Le trou : « aucune somme ne peut être exigée NI VERSÉE avant l'expiration
  // du délai de rétractation » (10 j, L6353-5). Le calcul existait
  // (`encaissableAPartirDu`) mais n'était **lu nulle part** dans `src/` — un
  // contrôle en trompe-l'œil : le contrat annonçait une date que rien
  // n'appliquait. Rien n'empêchait donc de facturer un particulier le jour même.
  //
  // Le refus est AU SERVEUR, pas dans l'UI : une Server Action est appelable
  // directement, et un garde-fou d'UI ne protège que celui qui passe par l'UI.
  //
  // ✅ 2026-07-29 — le délai court désormais depuis la SIGNATURE DU CONTRAT.
  //
  // Le dépôt le faisait courir depuis `Devis.acceptedAt`, faute de mieux : c'était
  // l'intrant le plus fiable disponible, et il était documenté comme provisoire.
  // Il ne l'est plus. L6353-5 fait courir les dix jours à compter de la conclusion
  // du CONTRAT de formation (L6353-3) ; l'acceptation d'un devis n'existe nulle
  // part dans le code du travail. Le registre `DocumentSignature` rend cette date
  // lisible : la règle s'applique enfin à l'intrant que la loi désigne.
  //
  // `acceptedAt` reste le REPLI quand aucun contrat n'est signé — ce qui est le
  // cas de tout l'historique antérieur au registre. Sans lui, ce correctif
  // bloquerait d'un coup toute facturation de particulier ; avec lui, le
  // comportement des dossiers sans contrat signé est INCHANGÉ.
  //
  // ⚠️ Cas d'inversion (contrat signé AVANT l'acceptation du devis) : la signature
  // l'emporte quand même, et c'est assumé. C'est la seule date que L6353-5
  // mentionne ; `acceptedAt` n'a jamais eu de portée légale, ce n'était qu'une
  // approximation. Retenir la plus tardive des deux ferait attendre l'organisme
  // au-delà de ce que la loi exige, sur la foi d'une donnée sans valeur juridique.
  if (devis.client.type === "particulier") {
    const engagement = dateEngagementParticulier({
      signaturesContrat: await lireSignaturesContratDuDevis(devis.id),
      devisAcceptedAt: devis.acceptedAt,
    });
    if (!encaissementAutorise(engagement.date, new Date())) {
      const prefixe = `Facturation refusée : l'article L6353-6 interdit d'exiger ou de percevoir une somme d'un particulier avant l'expiration du délai de rétractation de ${DELAI_RETRACTATION_PARTICULIER_JOURS} jours (art. L6353-5).`;
      // Le message NOMME la source de la date : un admin doit pouvoir recouper le
      // refus avec une pièce du dossier. Annoncer « accepté le … » alors qu'on a
      // lu une signature de contrat rendrait le garde-fou inauditable.
      if (engagement.date !== null) {
        const encaissableLe = dateEncaissablePartir(engagement.date);
        const origine =
          engagement.source === "signature_contrat"
            ? `Le contrat de formation a été signé le ${engagement.date.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`
            : `Aucun contrat de formation signé n'est rattaché à ce devis : le délai court, à titre de repli, depuis l'acceptation du devis le ${engagement.date.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}`;
        return {
          error: `${prefixe} ${origine} — facturation possible à partir du ${encaissableLe.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}.`,
        };
      }
      return {
        error: `${prefixe} Ni signature du contrat de formation, ni date d'acceptation du devis : le délai est incalculable, et une date manquante ne vaut pas autorisation. Faites signer le contrat (ou renseignez l'acceptation du devis) avant de facturer un particulier.`,
      };
    }
  }

  /** Refus L6353-6 si l'acompte demandé, ajouté à ce qui est déjà appelé, dépasse le plafond. */
  const refusPlafondParticulier = (dejaFactureHtCents: number): string | null => {
    if (parsed.data.acomptePercent === undefined || devis.client.type !== "particulier")
      return null;
    const plafondHtCents = Math.floor((totalLignesHtCents * PLAFOND_ACOMPTE_PARTICULIER_PCT) / 100);
    const demandeHtCents =
      montantAcompteHtCents ?? Math.round((totalLignesHtCents * parsed.data.acomptePercent) / 100);
    if (dejaFactureHtCents + demandeHtCents <= plafondHtCents) return null;
    return `Acompte refusé : l'article L6353-6 plafonne à ${PLAFOND_ACOMPTE_PARTICULIER_PCT} % du prix convenu la somme appelée à un particulier (déjà facturé ${eurosFr(dejaFactureHtCents)} HT + ${eurosFr(demandeHtCents)} HT demandés > plafond ${eurosFr(plafondHtCents)} HT). Le solde s'échelonne au fur et à mesure du déroulement de l'action.`;
  };
  // Refus rapide, sur les seules factures du devis ; le contrôle complet est rejoué dans `avant`.
  const dejaSurDevisHtCents = comptees.reduce((acc, f) => acc + htCompteSurDevisCents(f), 0);
  const plafondDepasse = refusPlafondParticulier(dejaSurDevisHtCents);
  if (plafondDepasse !== null) return { error: plafondDepasse };

  /** `parts` : ce qui est déjà facturé depuis les sessions du devis (solde seulement). */
  const planifier = (parts: typeof facturesLiees) =>
    planifierFacturationDevis({
      lignesDevis: lignesParsed.data as LigneFacture[],
      facturesLiees: [...facturesLiees, ...parts],
      devisNumero: devis.numero,
      ...(parsed.data.acomptePercent !== undefined
        ? { acomptePercent: parsed.data.acomptePercent }
        : {}),
      ...(montantAcompteHtCents !== undefined ? { montantAcompteHtCents } : {}),
    });
  const plan = planifier([]);
  if (!plan.ok) return { error: plan.erreur };

  // Le calcul ci-dessus a lu les factures hors transaction : on les reverrouille et on les relit
  // juste avant de créer, pour que deux demandes simultanées ne facturent pas deux fois.
  // Au montant compté : un avoir partiel ou un encaissement survenu entre-temps se voit aussi.
  const empreinte = (factures: typeof devis.facturesFormation): string =>
    factures
      .map((f) => `${f.id}:${htCompteSurDevisCents(f)}`)
      .sort()
      .join("|");
  const vues = empreinte(comptees);
  const avant = async (tx: Prisma.TransactionClient): Promise<LigneFacture[]> => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`facturation-devis:${devis.id}`}))`;
    await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE devis_id = ${devis.id}::uuid ORDER BY id FOR UPDATE`;
    const relues = await tx.factureFormation.findMany({
      where: { devisId: devis.id, statut: { not: "annulee" }, avoirDeId: null },
      select: SELECT_FACTURE_LIEE_DEVIS,
      orderBy: { createdAt: "asc" },
    });
    if (empreinte(relues.filter((f) => !factureEteinteSansPaiement(f))) !== vues) {
      throw new Error(
        "Les factures de ce devis viennent de changer : rechargez la page avant de facturer.",
      );
    }
    const rompuDepuis = echeancierRompu(relues);
    if (rompuDepuis !== null) throw new Error(rompuDepuis);
    // Places déjà facturées une par une. Le verrou exclusif écarte l'émission d'une place (qui tient
    // le même, partagé) ; il n'attend jamais, donc aucun interblocage avec les verrous ci-dessus.
    const sessions = await sessionsDuDevis(tx, devis.id);
    for (const id of sessions) {
      if (!(await reserverFacturationSession(tx, id))) throw new Error(REFUS_EMISSION_EN_COURS);
    }
    const places = await refusDevisPlacesFacturees(tx, sessions, devis.clientId);
    if (places !== null) throw new Error(places);
    // Lu ici, sous les verrous ci-dessus : aucune part ne peut s'y ajouter avant la création.
    const deSession = await facturesDesSessions(tx, sessions);
    // Le solde déduit ce qui est déjà facturé depuis les sessions, pour son montant net d'avoirs.
    const parts = plan.estAcompte
      ? []
      : deSession.filter(factureVivante).map((f) => ({
          numero: f.numero,
          montantHtCents: htFactureNetCents(f),
          tauxEffectifPercent: tauxFacture(f),
          libelle: `Part déjà facturée, facture ${f.numero}`,
        }));
    const aEmettreHtCents =
      plan.lignes.reduce((acc, l) => acc + htLigneCents(l), 0) -
      parts.reduce((acc, p) => acc + p.montantHtCents, 0);
    const globales = await refusDevisSessionsFacturees(tx, sessions, {
      totalHtCents: totalLignesHtCents,
      dejaSurDevisHtCents,
      // Au moins un centime : un solde nul est refusé comme « il ne reste rien ».
      aEmettreHtCents: Math.max(1, aEmettreHtCents),
    });
    if (globales !== null) throw new Error(globales);
    // Le plafond vise ce que paie la personne : la part d'un financeur n'y compte pas. Une part
    // encaissée y compte au brut, même remboursée depuis.
    const dejaDepuisSessionHtCents = deSession
      .filter((f) => f.destinataire !== "opco" && f.destinataire !== "france_travail")
      .reduce((acc, f) => acc + htCompteSurDevisCents(f), 0);
    const plafondSousVerrou = refusPlafondParticulier(
      dejaSurDevisHtCents + dejaDepuisSessionHtCents,
    );
    if (plafondSousVerrou !== null) throw new Error(plafondSousVerrou);
    const definitif = planifier(parts);
    if (!definitif.ok) throw new Error(definitif.erreur);
    // `dejaSurDevisHtCents` vaut toujours : l'empreinte des factures vient d'être relue sous verrou.
    const dejaConfirme = parsed.data.dejaFactureConfirmeCents;
    if (dejaConfirme !== undefined && dejaConfirme !== dejaSurDevisHtCents) {
      throw new Error(FACTURES_CHANGEES);
    }
    const confirme = parsed.data.montantHtConfirmeCents;
    if (
      confirme !== undefined &&
      definitif.lignes.reduce((acc, l) => acc + htLigneCents(l), 0) !== confirme
    ) {
      throw new Error(MONTANT_CHANGE);
    }
    return definitif.lignes;
  };

  return {
    devis: { ...devis, activite: devis.activite },
    parsed: parsed.data,
    totalLignesHtCents,
    dejaSurDevisHtCents,
    plan,
    avant,
  };
}

async function emettreFactureDevis(
  {
    devis,
    parsed,
    plan,
    avant,
  }: Exclude<Awaited<ReturnType<typeof preparerFactureDevis>>, { error: string }>,
  session: Awaited<ReturnType<typeof requireHabilitation>>,
): Promise<
  { data: { factureId: string; numero: string; chorusProRequis: boolean } } | { error: string }
> {
  try {
    const facture: Parameters<typeof genererFactureLibre>[0] = {
      clientId: devis.clientId,
      activite: devis.activite,
      lignes: plan.lignes,
      devisId: devis.id,
      ...(devis.refClient !== null ? { refClient: devis.refClient } : {}),
    };
    const result = await genererFactureLibre(facture, {
      // Période lue DANS la transaction, après les verrous de `avant` (simples lectures, aucun
      // verrou de plus) : une erreur annule tout, et `genererFactureLibre` la lit ensuite.
      avant: async (tx) => {
        const lignes = await avant(tx);
        // Transaction rejouée (conflit de numéro) : rien ne reste de la première lecture.
        delete facture.periodePrestation;
        const periode =
          (await periodePrestationDevis(tx, devis.id)) ??
          (plan.estAcompte ? PERIODE_ACOMPTE_SANS_SESSION : undefined);
        if (periode !== undefined) facture.periodePrestation = periode;
        return lignes;
      },
      ...(parsed.montantTtcConfirmeCents !== undefined
        ? {
            ttcConfirme: {
              cents: parsed.montantTtcConfirmeCents,
              refus: MONTANT_CHANGE,
            },
          }
        : {}),
    });
    await logQualiopiActivity({
      action: plan.estAcompte ? "facturation.devis.facturer_acompte" : "facturation.devis.facturer",
      targetType: "Devis",
      targetId: devis.id,
      changes: {
        devisNumero: devis.numero,
        factureNumero: result.numero,
        acomptePercent: parsed.acomptePercent ?? null,
      },
      session,
    });
    return {
      data: {
        factureId: result.factureId,
        numero: result.numero,
        chorusProRequis: result.chorusProRequis,
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Facturation impossible." };
  }
}

const GenererAvoirSchema = z.object({
  factureId: z.string().uuid(),
  /** Absent = avoir TOTAL. Sinon montant HT partiel en centimes. */
  montantPartielHtCents: z.number().int().positive().optional(),
  motif: z.string().min(5).max(500),
  /** Case cochée : vrai remboursement sur une facture commissionnée (la commission sera reprise). */
  confirmerReprise: z.boolean().optional(),
  /**
   * Geste commercial : bon d'achat offert à titre exceptionnel, hors délai. Marqueur posé sur la pièce
   * d'avoir ; la commission de l'apporteur est GARDÉE (aucune reprise). Exclusif de `confirmerReprise`.
   */
  gesteCommercial: z.boolean().optional(),
});

export async function genererAvoirAction(
  rawInput: unknown,
): Promise<
  | { data: { avoirId: string; numero: string; avertissement?: string } }
  | { error: string; confirmationRequise?: true }
> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : avoir : piece fiscale a numerotation legale AXI-AVO.
  const session = await requireHabilitation("facturer");
  const parsed = GenererAvoirSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide (motif : 5 caractères minimum)." };

  try {
    if (parsed.data.gesteCommercial === true && parsed.data.confirmerReprise === true) {
      return {
        error: "Un geste commercial ne reprend pas la commission : ne cochez pas les deux.",
      };
    }
    if (
      parsed.data.gesteCommercial !== true &&
      parsed.data.confirmerReprise !== true &&
      (await factureCommissionneeParApporteur(parsed.data.factureId))
    ) {
      return { error: MESSAGE_AVOIR_COMMISSION, confirmationRequise: true };
    }
    const result = await genererAvoirFacture({
      factureId: parsed.data.factureId,
      motif: parsed.data.motif,
      ...(parsed.data.montantPartielHtCents !== undefined
        ? { montantPartielHtCents: parsed.data.montantPartielHtCents }
        : {}),
      ...(parsed.data.gesteCommercial === true ? { gesteCommercial: true } : {}),
    });
    await logQualiopiActivity({
      action: "facturation.avoir.emettre",
      targetType: "FactureFormation",
      targetId: parsed.data.factureId,
      changes: {
        avoirNumero: result.numero,
        motif: parsed.data.motif,
        montantPartielHtCents: parsed.data.montantPartielHtCents ?? null,
        confirmerReprise: parsed.data.confirmerReprise === true,
        gesteCommercial: parsed.data.gesteCommercial === true,
        soldeeParAvoir: result.soldeeParAvoir,
        partsAJour: result.partsAJour,
      },
      session,
    });
    return {
      data: {
        avoirId: result.avoirId,
        numero: result.numero,
        ...(result.partsAJour ? {} : { avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES }),
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Avoir impossible." };
  }
}

const EnregistrerPaiementSchema = z.object({
  factureId: z.string().uuid(),
  montantCents: z.number().int().positive(),
  // `z.coerce` change `null` en 1970 : le plancher le refuse, comme une date vide. Le plafond
  // écarte les années à 5 chiffres, que la comparaison de jours (des chaînes) laisserait passer.
  paidAt: z.coerce.date().min(new Date("2020-01-01")).max(new Date("9999-12-31T00:00:00Z")),
  mode: z.enum(["manual_wire", "manual_check", "manual_cash"]),
  reference: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
  /** Reste dû et total déjà encaissé affichés dans la confirmation d'un trop-perçu. */
  tropPercuConfirmeResteCents: z.number().int().nonnegative().optional(),
  tropPercuConfirmeEncaisseCents: z.number().int().nonnegative().optional(),
});

export async function enregistrerPaiementFactureAction(
  rawInput: unknown,
): Promise<
  | { data: { paymentId: string; statut: "partiellement_payee" | "payee"; resteACents: number } }
  | { error: string; tropPercu?: TropPercu }
> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : le SSOT définit `facturer` comme « émettre une facture, un
  // avoir, OU ENCAISSER ». Encaisser solde une créance, fait basculer la facture
  // en `payee` et la retire de la balance âgée comme du circuit de relance.
  // C'était le seul des cinq actes de facturation du hub resté sur
  // `requireAdminWrite` (qui autorise `editor`) — une exception silencieuse dans
  // un ensemble par ailleurs durci. Garde : `facturation-hub-encaissement.spec.ts`.
  const session = await requireHabilitation("facturer");
  const parsed = EnregistrerPaiementSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };
  const input = parsed.data;
  // Comparaison en JOURS de Paris : un paiement d'aujourd'hui reste accepté quelle que soit
  // l'heure portée par la saisie (et le jour UTC peut encore être la veille).
  if (dayKeyInParis(input.paidAt) > dayKeyInParis(new Date())) {
    return { error: "La date de paiement ne peut pas être dans le futur." };
  }

  try {
    const result = await enregistrerPaiementFacture({
      factureId: input.factureId,
      montantCents: input.montantCents,
      paidAt: input.paidAt,
      mode: input.mode,
      ...(input.reference !== undefined ? { reference: input.reference } : {}),
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
      recordedByAdminId: session.userId,
      gardeTropPercu:
        input.tropPercuConfirmeResteCents !== undefined &&
        input.tropPercuConfirmeEncaisseCents !== undefined
          ? {
              confirme: {
                resteCents: input.tropPercuConfirmeResteCents,
                encaisseCents: input.tropPercuConfirmeEncaisseCents,
              },
            }
          : {},
    });
    const { tropPercuAccepte, ...donnees } = result;
    await logQualiopiActivity({
      action: "facturation.paiement.enregistrer",
      targetType: "FactureFormation",
      targetId: input.factureId,
      changes: {
        montantCents: input.montantCents,
        mode: input.mode,
        statut: result.statut,
        resteACents: result.resteACents,
        ...(tropPercuAccepte !== undefined
          ? { tropPercuConfirme: true, resteDuAfficheCents: tropPercuAccepte.resteDuCents }
          : {}),
      },
      session,
    });
    return { data: donnees };
  } catch (err) {
    if (err instanceof TropPercuNonConfirme) {
      return { error: err.message, tropPercu: err.tropPercu };
    }
    return { error: err instanceof Error ? err.message : "Encaissement impossible." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — dossiers de financement + reprise d'historique
// ─────────────────────────────────────────────────────────────────────────────

const CreerDossierSchema = z.object({
  /// Depuis une session (reprend les champs OPCO existants)…
  trainingSessionId: z.string().uuid().optional(),
  /// …ou dossier libre rattaché à un client.
  clientId: z.string().uuid().optional(),
  type: z.enum(["opco", "france_travail", "cpf", "mixte"]).optional(),
  financeurNom: z.string().max(120).optional(),
  /**
   * 🔴 Contact SIGNATAIRE du financeur, au grain du DOSSIER — pas de l'OPCO : la
   * personne qui signe une convention tripartite est celle qui instruit CE
   * dossier. Sans `financeurContactEmail`, aucun lien de signature n'est
   * émissible pour la tripartite.
   */
  financeurContactNom: z.string().max(200).optional(),
  financeurContactEmail: z.string().email().optional(),
  financeurContactFonction: z.string().max(200).optional(),
  montantDemandeCents: z.number().int().positive().optional(),
  subrogation: z.boolean().optional(),
});

export async function creerDossierFinancementAction(
  rawInput: unknown,
): Promise<{ data: { dossierId: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : ouverture d'une demande de prise en charge.
  const session = await requireHabilitation("deposer_demande_financeur");
  const parsed = CreerDossierSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };
  const input = parsed.data;

  try {
    let dossierId: string;
    if (input.trainingSessionId !== undefined) {
      const result = await creerDossierDepuisSession(input.trainingSessionId);
      dossierId = result.id;
    } else {
      if (input.clientId === undefined || input.type === undefined) {
        return { error: "Dossier libre : clientId et type sont requis." };
      }
      const client = await prisma.client.findUnique({
        where: { id: input.clientId },
        select: { raisonSociale: true },
      });
      if (!client) return { error: "Client introuvable." };
      // 🔴 INT-T67-A — même règle que la génération depuis une session : un
      // dossier OPCO ou mixte exige l'IDCC CONFIRMÉ de son entreprise.
      await exigerIdccConfirme(prisma, {
        typeDossier: input.type,
        employeurs: [input.clientId],
        dateDebut: null,
      });
      const dossier = await prisma.dossierFinancement.create({
        data: {
          type: input.type,
          clientId: input.clientId,
          ...(input.financeurNom !== undefined ? { financeurNom: input.financeurNom } : {}),
          ...(input.financeurContactNom !== undefined
            ? { financeurContactNom: input.financeurContactNom }
            : {}),
          ...(input.financeurContactEmail !== undefined
            ? { financeurContactEmail: input.financeurContactEmail }
            : {}),
          ...(input.financeurContactFonction !== undefined
            ? { financeurContactFonction: input.financeurContactFonction }
            : {}),
          ...(input.montantDemandeCents !== undefined
            ? { montantDemandeCents: input.montantDemandeCents }
            : {}),
          ...(input.subrogation !== undefined ? { subrogation: input.subrogation } : {}),
        },
        select: { id: true },
      });
      dossierId = dossier.id;
    }
    await logQualiopiActivity({
      action: "facturation.dossier.creer",
      targetType: "DossierFinancement",
      targetId: dossierId,
      changes: { source: input.trainingSessionId !== undefined ? "session" : "libre" },
      session,
    });
    return { data: { dossierId } };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Création du dossier impossible." };
  }
}

/** Une colonne de montant est un entier 32 bits : au-delà, l'écriture échouerait en base. */
const MONTANT_MAX_CENTS = 2_147_483_647;

const TransitionDossierSchema = z.object({
  dossierId: z.string().uuid(),
  vers: z.enum(["a_monter", "envoye", "accord_recu", "refuse", "facture", "paiement_recu", "clos"]),
  montantAccordeCents: z.number().int().positive().max(MONTANT_MAX_CENTS).optional(),
  echeanceFinanceurAt: z.coerce.date().optional(),
  /** Date écrite sur l'accord, AAAA-MM-JJ (colonne `@db.Date`). */
  accordEcritLe: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

/**
 * « AAAA-MM-JJ » → minuit UTC, la forme d'une colonne `@db.Date` ; `null` si le
 * jour n'existe pas. ⚠️ `new Date("2026-02-31T…")` ne lève pas : il glisse au
 * 3 mars. On exige donc l'aller-retour exact, pas seulement `isNaN`.
 */
function jourSaisiVersDate(jour: string): Date | null {
  const d = new Date(`${jour}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10) === jour ? d : null;
}

export async function transitionnerDossierAction(
  rawInput: unknown,
): Promise<{ data: { statut: string; avertissement?: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : transition d'un dossier de financement.
  const session = await requireHabilitation("deposer_demande_financeur");
  const parsed = TransitionDossierSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };
  const input = parsed.data;
  const accordEcritLe =
    input.accordEcritLe !== undefined ? jourSaisiVersDate(input.accordEcritLe) : undefined;
  if (accordEcritLe === null) return { error: "Date de l'accord écrit invalide." };

  try {
    const result = await transitionnerDossier({
      dossierId: input.dossierId,
      vers: input.vers,
      ...(input.montantAccordeCents !== undefined
        ? { montantAccordeCents: input.montantAccordeCents }
        : {}),
      ...(input.echeanceFinanceurAt !== undefined
        ? { echeanceFinanceurAt: input.echeanceFinanceurAt }
        : {}),
      ...(accordEcritLe !== undefined ? { accordEcritLe } : {}),
    });
    await logQualiopiActivity({
      action: "facturation.dossier.transition",
      targetType: "DossierFinancement",
      targetId: input.dossierId,
      changes: {
        vers: input.vers,
        montantAccordeCents: input.montantAccordeCents ?? null,
        accordEcritLe: input.accordEcritLe ?? null,
        partsAJour: result.partsAJour,
      },
      session,
    });
    return {
      data: {
        statut: result.statut,
        ...(result.partsAJour ? {} : { avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES }),
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Transition impossible." };
  }
}

const DepotDossierSchema = z.object({
  dossierId: z.string().uuid(),
  /** AAAA-MM-JJ (colonne `@db.Date`). */
  depotFaitLe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  numeroDossierExterne: z.string().trim().min(1).max(80).optional(),
});

/**
 * Chantier OPCO A6 — saisit « Dépôt fait le » (+ n° de dossier OPCO) : c'est
 * l'entreprise qui dépose, l'organisme constate. Referme l'alerte
 * `depot_opco_a_faire`. Journal sans donnée personnelle : une date et un
 * numéro de dossier.
 */
export async function enregistrerDepotDossierAction(
  rawInput: unknown,
): Promise<{ data: { dossierId: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Même droit que les transitions du dossier : c'est le même suivi du dépôt.
  const session = await requireHabilitation("deposer_demande_financeur");
  const parsed = DepotDossierSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide (date attendue AAAA-MM-JJ)." };
  const input = parsed.data;
  const depotFaitLe = jourSaisiVersDate(input.depotFaitLe);
  if (depotFaitLe === null) return { error: "Date de dépôt invalide." };
  // L'organisme CONSTATE un dépôt déjà fait : une date à venir refermerait
  // l'alerte `depot_opco_a_faire` sur une promesse. Jour civil de Paris.
  if (input.depotFaitLe > dayKeyInParis(new Date())) {
    return { error: "La date de dépôt ne peut pas être dans le futur." };
  }

  try {
    const { trainingSessionId } = await enregistrerDepotDossier({
      dossierId: input.dossierId,
      depotFaitLe,
      ...(input.numeroDossierExterne !== undefined
        ? { numeroDossierExterne: input.numeroDossierExterne }
        : {}),
    });
    await logQualiopiActivity({
      action: "facturation.dossier.depot_saisi",
      targetType: "DossierFinancement",
      targetId: input.dossierId,
      changes: {
        depotFaitLe: input.depotFaitLe,
        numeroDossierExterne: input.numeroDossierExterne ?? null,
        trainingSessionId,
      },
      session,
    });
    return { data: { dossierId: input.dossierId } };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Saisie du dépôt impossible." };
  }
}

const AccordEcritSchema = z.object({
  dossierId: z.string().uuid(),
  /** AAAA-MM-JJ (colonne `@db.Date`). */
  accordEcritLe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/**
 * Lot OPCO A7b — saisit la date de l'accord écrit depuis la page Financement,
 * à côté du dépôt. Même habilitation que les transitions du dossier ; acte
 * l'accord s'il ne l'était pas (`planAccordEcrit`). Journal : une date, un
 * dossier, les transitions faites.
 */
export async function enregistrerAccordEcritAction(
  rawInput: unknown,
): Promise<{ data: { dossierId: string; avertissement?: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  const session = await requireHabilitation("deposer_demande_financeur");
  const parsed = AccordEcritSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide (date attendue AAAA-MM-JJ)." };
  const input = parsed.data;
  const accordEcritLe = jourSaisiVersDate(input.accordEcritLe);
  if (accordEcritLe === null) return { error: "Date de l'accord écrit invalide." };
  // On constate un accord REÇU : une date à venir serait une promesse.
  if (input.accordEcritLe > dayKeyInParis(new Date())) {
    return { error: "La date de l'accord ne peut pas être dans le futur." };
  }

  try {
    const { trainingSessionId, transitions, partsAJour } = await enregistrerAccordEcrit({
      dossierId: input.dossierId,
      accordEcritLe,
    });
    await logQualiopiActivity({
      action: "facturation.dossier.accord_ecrit_saisi",
      targetType: "DossierFinancement",
      targetId: input.dossierId,
      changes: { accordEcritLe: input.accordEcritLe, transitions, trainingSessionId, partsAJour },
      session,
    });
    return {
      data: {
        dossierId: input.dossierId,
        ...(partsAJour ? {} : { avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES }),
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Saisie de l'accord impossible." };
  }
}

const MontantAccordeSchema = z.object({
  dossierId: z.string().uuid(),
  montantAccordeCents: z.number().int().positive().max(MONTANT_MAX_CENTS),
});

/**
 * Saisit le montant accordé d'un dossier dont l'accord a été enregistré sans lui. Même habilitation
 * que les transitions du dossier. Un montant déjà saisi n'est jamais remplacé ; le même montant relance
 * le recalcul des parts.
 */
export async function enregistrerMontantAccordeAction(
  rawInput: unknown,
): Promise<{ data: { dossierId: string; avertissement?: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  const session = await requireHabilitation("deposer_demande_financeur");
  const parsed = MontantAccordeSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Montant accordé invalide." };
  const input = parsed.data;

  try {
    const { partsAJour } = await enregistrerMontantAccorde(input);
    await logQualiopiActivity({
      action: "facturation.dossier.montant_accorde_saisi",
      targetType: "DossierFinancement",
      targetId: input.dossierId,
      changes: { montantAccordeCents: input.montantAccordeCents, partsAJour },
      session,
    });
    return {
      data: {
        dossierId: input.dossierId,
        ...(partsAJour ? {} : { avertissement: AVERTISSEMENT_PARTS_NON_RECALCULEES }),
      },
    };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Saisie du montant impossible." };
  }
}

const ImportHistoriqueSchema = z.object({
  factures: z
    .array(
      z.object({
        numero: z.string().min(3).max(40),
        dateEmission: z.coerce.date(),
        clientNom: z.string().min(1).max(250),
        montantHtCents: z.number().int(),
        montantTtcCents: z.number().int().optional(),
        statut: z.enum(["emise", "payee"]),
        activite: ActiviteSchema.optional(),
        regimeTva: z.custom<RegimeTva>(isRegimeTva).optional(),
      }),
    )
    .min(1)
    .max(500),
});

/**
 * Reprise d'historique (C9) : importe des factures émises HORS système pour
 * que dashboards et balance âgée soient exhaustifs dès le jour 1. Les numéros
 * `AXI-FACT-*`/`AXI-AVO-*` sont REFUSÉS (protection de la séquence légale) ;
 * les doublons de numéro sont ignorés (idempotent, re-import sans effet).
 */
export async function importerFacturesHistoriqueAction(
  rawInput: unknown,
): Promise<{ data: { importees: number; ignorees: number } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // `requireAdminWrite` ASSUMÉ, et pas `requireHabilitation("facturer")` : rien
  // n'est ÉMIS ici. Ces lignes reprennent des factures déjà émises hors système
  // (`estImportee: true`), les préfixes de la série légale AXI-FACT/AXI-AVO sont
  // refusés plus bas, et aucune pièce ni aucun numéro n'est produit. C'est du
  // CLASSEMENT — la colonne « n'engage rien » du SSOT.
  const session = await requireAdminWrite();
  const parsed = ImportHistoriqueSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide (max 500 lignes par import)." };

  const collision = parsed.data.factures.find(
    (f) => f.numero.startsWith("AXI-FACT-") || f.numero.startsWith("AXI-AVO-"),
  );
  if (collision !== undefined) {
    return {
      error: `Numéro « ${collision.numero} » refusé : les préfixes AXI-FACT/AXI-AVO sont réservés à la séquence du système.`,
    };
  }
  // Cohérence des montants (le FEC exige Σ débits = Σ crédits) : hors avoirs
  // (tout négatif), la TVA ne peut pas être négative → TTC ≥ HT.
  const incoherente = parsed.data.factures.find((f) => {
    const ttc = f.montantTtcCents ?? f.montantHtCents;
    return f.montantHtCents >= 0 ? ttc < f.montantHtCents : ttc > f.montantHtCents;
  });
  if (incoherente !== undefined) {
    return {
      error: `Facture « ${incoherente.numero} » : TTC < HT (TVA négative) — corriger le fichier d'import.`,
    };
  }

  // Un régime sans TVA contredit une pièce qui en porte une (avoirs compris).
  const contradictoire = parsed.data.factures.find(
    (f) =>
      f.regimeTva !== undefined &&
      f.regimeTva !== "assujetti" &&
      (f.montantTtcCents ?? f.montantHtCents) !== f.montantHtCents,
  );
  if (contradictoire !== undefined) {
    return {
      error: `Facture « ${contradictoire.numero} » : le régime de TVA indiqué est sans TVA, mais le TTC diffère du HT — corriger le fichier d'import.`,
    };
  }

  let importees = 0;
  let ignorees = 0;
  for (const f of parsed.data.factures) {
    try {
      await prisma.factureFormation.create({
        data: {
          numero: f.numero,
          estImportee: true,
          ...(f.activite !== undefined ? { activite: f.activite } : {}),
          // Constat d'une pièce passée, pas une émission : enregistré tel quel, sans `regimeTvaApplique`.
          ...(f.regimeTva !== undefined ? { regimeTva: f.regimeTva } : {}),
          destinataire: "entreprise",
          destinataireNom: f.clientNom,
          montantHtCents: f.montantHtCents,
          montantTtcCents: f.montantTtcCents ?? f.montantHtCents,
          montantTvaCents: (f.montantTtcCents ?? f.montantHtCents) - f.montantHtCents,
          tvaExoneree: (f.montantTtcCents ?? f.montantHtCents) === f.montantHtCents,
          lignes: [] as never,
          statut: f.statut,
          emiseAt: f.dateEmission,
          // Échéance posée dès l'import quand la facture est ENCORE DUE. Sans
          // elle, une créance reprise d'historique n'a de mois de rattachement
          // nulle part : elle disparaît des « encaissements attendus » et des
          // « impayés » du prévisionnel, et la balance âgée la range en « à
          // échoir » à vie. Le format d'import ne porte pas de délai par ligne →
          // défaut 30 j (le repli de `calculerEcheanceFacture`).
          //
          // ⚠️ Ces lignes restent HORS du circuit de relance : le cron filtre sur
          // `estImportee: false`, volontairement (on ne relance pas au nom d'un
          // système tiers sur des données reprises). L'échéance sert ici au
          // PILOTAGE, pas au recouvrement automatique.
          ...(f.statut === "payee"
            ? { paidAt: f.dateEmission }
            : { echeanceAt: calculerEcheanceFacture(f.dateEmission, null) }),
        },
      });
      importees++;
    } catch (err) {
      const isP2002 =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002";
      if (isP2002) {
        ignorees++;
        continue;
      }
      throw err;
    }
  }

  await logQualiopiActivity({
    action: "facturation.historique.importer",
    targetType: "FactureFormation",
    changes: { importees, ignorees },
    session,
  });
  return { data: { importees, ignorees } };
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 4 — traitement des relances proposées (envoi = TOUJOURS un clic admin)
// ─────────────────────────────────────────────────────────────────────────────

const TraiterRelanceSchema = z.object({
  relanceId: z.string().uuid(),
  action: z.enum(["ignorer", "reporter"]),
  /// Report : nombre de jours (défaut 7).
  reportJours: z.number().int().min(1).max(90).optional(),
});

export async function traiterRelanceAction(
  rawInput: unknown,
): Promise<{ data: { statut: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // `requireAdminWrite` ASSUMÉ : ignorer ou reporter une relance ne produit
  // aucune pièce et n'engage l'organisme envers personne. « Relancer » figure
  // nommément dans la colonne « n'engage rien » du SSOT.
  const session = await requireAdminWrite();
  const parsed = TraiterRelanceSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };
  const input = parsed.data;

  const statut = input.action === "ignorer" ? "ignoree" : "reportee";
  const reporteeJusqua =
    input.action === "reporter"
      ? new Date(Date.now() + (input.reportJours ?? 7) * 86_400_000)
      : null;

  // Une relance `reportee` reste traitable (revue M2 : elle revient à l'échéance
  // du report — re-reporter ou ignorer doit rester possible).
  const { count } = await prisma.relanceProposee.updateMany({
    where: { id: input.relanceId, statut: { in: ["a_traiter", "reportee"] } },
    data: {
      statut,
      traiteeAt: new Date(),
      traiteeParAdminId: session.userId,
      ...(reporteeJusqua !== null ? { reporteeJusqua } : {}),
    },
  });
  if (count === 0) return { error: "Relance introuvable ou déjà traitée." };

  await logQualiopiActivity({
    action: `facturation.relance.${input.action}`,
    targetType: "RelanceProposee",
    targetId: input.relanceId,
    changes: { reportJours: input.reportJours ?? null },
    session,
  });
  return { data: { statut } };
}

const EnvoyerRelanceSchema = z.object({
  relanceId: z.string().uuid(),
  to: z.string().email().optional(),
  messagePersonnalise: z.string().max(4000).optional(),
  /**
   * 🔴 SECONDE VALIDATION, exigée côté SERVEUR et pas seulement à l'écran.
   *
   * L'admin atteste avoir pointé son relevé bancaire avant de relancer. Une case
   * à cocher qui ne vivrait que dans le composant serait contournable par un
   * appel direct à la Server Action — et la garde qui protège de la relance la
   * plus coûteuse (celle adressée à un client qui a DÉJÀ payé) doit tenir là où
   * la décision est exécutée, pas là où elle est affichée.
   */
  confirmationReleveBancaire: z.literal(true),
});

/**
 * Envoie la relance d'une facture CRM au client, puis marque la proposition
 * `envoyee`. Les relances de factures BOOKING et de devis booking se traitent
 * depuis leurs écrans dédiés (ignorer/reporter ici).
 *
 * ## Envoi DIRECT après double validation
 *
 * L'e-mail part maintenant droit au client, sans passer par la corbeille de
 * validation. Ce n'est pas un relâchement : la validation a lieu EN AMONT, dans
 * la boîte de dialogue du hub (reste dû net, échéance, palier, fraîcheur du
 * pointage bancaire, case à cocher obligatoire). Le double garage précédent
 * produisait le pire des deux mondes — l'e-mail restait en corbeille, et la
 * relance était quand même marquée « envoyée ».
 *
 * ⚠️ Un réglage d'automatisation PAR CLIENT peut toujours forcer la relecture en
 * corbeille (`resoudreModeEnvoi`). Ce cas reste géré, et la relance reste alors
 * `a_traiter` : voir plus bas. On ne court-circuite donc PAS la politique —
 * on change seulement son défaut.
 *
 * ## Ce qui n'est envoyé sous AUCUN prétexte
 *
 *  - une relance sur une créance éteinte (reste dû net ≤ 0) : c'est exactement
 *    la relance injustifiée que la double validation existe pour éviter, et un
 *    contrôle humain seul ne suffit pas à la garantir ;
 *  - la note interne du hub comme corps de message (« Facture X — solde de N €
 *    TTC échu le … — relance J30. ») : c'est du jargon, il partait tel quel.
 *
 * AUCUN cron n'appelle cette action : l'envoi reste déclenché par un humain
 * (`relances-manuelles-garde-fou.spec.ts` le verrouille côté workers).
 */
export async function envoyerRelanceAction(
  rawInput: unknown,
): Promise<
  { data: { to: string; garePourValidation: boolean; palier: string } } | { error: string }
> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // `requireAdminWrite` ASSUMÉ : la relance TRANSMET une créance déjà émise,
  // elle n'en crée aucune. « Relancer » est explicitement rangé côté « n'engage
  // rien » par le SSOT. Le garde-fou propre à cet envoi n'est pas un rôle mais
  // la double validation serveur (`confirmationReleveBancaire`) + le refus sur
  // reste dû net ≤ 0.
  const session = await requireAdminWrite();
  const parsed = EnvoyerRelanceSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      error:
        "Entrée invalide : confirmez avoir vérifié votre relevé bancaire avant d'envoyer la relance.",
    };
  }
  const input = parsed.data;

  const relance = await prisma.relanceProposee.findUnique({
    where: { id: input.relanceId },
    select: { id: true, statut: true, palier: true, factureFormationId: true },
  });
  if (!relance) return { error: "Relance introuvable." };
  if (relance.statut !== "a_traiter" && relance.statut !== "reportee") {
    return { error: "Relance déjà traitée." };
  }
  if (relance.factureFormationId === null) {
    return {
      error:
        "Cette relance ne porte pas sur une facture formation (devis ou document booking) — la traiter depuis son écran dédié (ou l'ignorer ici).",
    };
  }

  const facture = await prisma.factureFormation.findUnique({
    where: { id: relance.factureFormationId },
    select: {
      id: true,
      numero: true,
      statut: true,
      avoirDeId: true,
      montantHtCents: true,
      montantTvaCents: true,
      montantTtcCents: true,
      echeanceAt: true,
      emiseAt: true,
      destinataire: true,
      destinataireNom: true,
      clientId: true,
      // Sous-lot 8E : sur une facture subrogée, le débiteur est le financeur, et
      // son gestionnaire vit ici — pas sur le client.
      dossierFinancement: {
        select: {
          financeurNom: true,
          financeurContactNom: true,
          financeurContactEmail: true,
          numeroDossierExterne: true,
          subrogation: true,
        },
      },
      client: {
        select: {
          raisonSociale: true,
          contactEmail: true,
          contactNom: true,
          contactCivilite: true,
          contactPrenom: true,
          contactNomFamille: true,
          opco: true,
          opcoIdentifie: true,
          penalitesRetardActives: true,
        },
      },
      payments: { select: { amountCents: true, status: true } },
      avoirs: {
        select: {
          montantHtCents: true,
          montantTvaCents: true,
          montantTtcCents: true,
          statut: true,
        },
      },
    },
  });
  if (facture === null) return { error: "Facture introuvable." };

  // ── 🔴 SOUS-LOT 8E — À QUI on réclame ─────────────────────────────────────
  //
  // Cette ligne valait `input.to ?? facture.client?.contactEmail`. Sur une
  // facture libellée à l'OPCO (subrogation), elle envoyait donc au CLIENT une
  // relance — au palier haut, une **mise en demeure** chiffrant des pénalités
  // L.441-10 — pour une somme qu'il ne doit pas. L'audit OPCO du 15/08 (T4) l'a
  // relevé ; ce module en fait désormais une dérivation unique, partagée avec
  // l'écran qui l'annonce (`relance-contexte.ts`).
  //
  // L'empêchement est un REFUS, pas un avertissement : sans contact financeur
  // connu, on n'envoie rien. Se rabattre sur le client serait exactement la
  // faute qu'on corrige.
  const debiteur = resoudreDestinataireRelance(
    {
      destinataire: facture.destinataire,
      destinataireNom: facture.destinataireNom,
      dossier: facture.dossierFinancement,
      client: facture.client,
    },
    input.to,
  );
  if (debiteur.empechement !== null) {
    return { error: debiteur.empechement };
  }
  const to = debiteur.email;
  if (to === null) {
    return { error: "Aucun destinataire : renseigner un email (ou l'email de contact du client)." };
  }

  // ── Créance éteinte : on ne relance pas, on le DIT ────────────────────────
  // Le garde-fou le plus important de cette action. Un encaissement saisi entre
  // la proposition et le clic (ou un avoir) éteint la créance ; relancer alors
  // est précisément la faute que le propriétaire craint le plus.
  const resteDuCents = resteDuNetCents({
    statut: facture.statut,
    avoirDeId: facture.avoirDeId,
    montantHtCents: facture.montantHtCents,
    montantTvaCents: facture.montantTvaCents,
    montantTtcCents: facture.montantTtcCents,
    payments: facture.payments,
    avoirs: facture.avoirs,
  });
  if (resteDuCents <= 0 || factureEteinteParAvoir(facture)) {
    return {
      error: `La facture ${facture.numero} est soldée (reste dû nul) : aucune relance à envoyer. Marquez cette proposition « ignorée ».`,
    };
  }

  const now = new Date();
  const joursRetard =
    facture.echeanceAt !== null
      ? Math.max(0, Math.floor((now.getTime() - facture.echeanceAt.getTime()) / 86_400_000))
      : 0;
  const aDejaVerse = facture.payments.some((p) => p.status === "succeeded" && p.amountCents > 0);

  // ── Pénalités : chiffrées UNIQUEMENT si le client est explicitement coché ──
  // Décision produit du propriétaire : jamais par défaut. Les MENTIONS légales
  // restent imprimées sur toute facture dans tous les cas — elles n'ont rien à
  // voir avec ce drapeau (cf. `penalites.ts`).
  let penalitesLabel: string | undefined;
  if (facture.client?.penalitesRetardActives === true) {
    const p = calculerPenalitesRetard({
      resteDuCents,
      echeanceAt: facture.echeanceAt,
      now,
    });
    if (p.totalCents > 0) {
      penalitesLabel =
        "Conformément aux conditions figurant sur la facture (articles L.441-10 et D.441-5 du code de commerce), ce retard fait courir des pénalités : " +
        `${eur(p.interetsCents)} d'intérêts à ce jour, auxquels s'ajoute l'indemnité forfaitaire de recouvrement de ${eur(p.indemniteForfaitaireCents)}, ` +
        `soit ${eur(p.totalCents)} au total.`;
    }
  }

  // Lot S6 — on ne salue le contact de la fiche que si le débiteur est le client
  // ET que l'e-mail lui est adressé : jamais un financeur, un bénéficiaire ni
  // une autre adresse saisie à la main.
  const contactFiche = facture.client?.contactEmail?.trim().toLowerCase();
  const salueContact =
    debiteur.qualite === "entreprise" && !!contactFiche && to.toLowerCase() === contactFiche;
  // Un repli (« À compléter »…) n'est pas un nom : la relance ne le redit pas.
  const nomImprime = facture.destinataireNom?.trim();
  const nomSurFacture =
    nomImprime && !estNomDeFactureProvisoire(nomImprime) ? nomImprime : undefined;

  const { enqueued, garePourValidation = false } = await enqueueEmail(
    "qualiopi-relance-impayee",
    to,
    "fr",
    {
      // 🔴 8E — le nom d'appel suit le DÉBITEUR, pas le client. Écrire
      // « Madame Dupont » (le contact du client) en tête d'une relance adressée
      // au gestionnaire d'un OPCO nommerait la mauvaise personne dans un
      // courrier qui peut être une mise en demeure.
      destinataireNom: debiteur.nom,
      // Le nom IMPRIMÉ sur la facture, pour nommer le débiteur dans le message
      // (jamais `debiteur.nom`, qui peut être le contact).
      ...(nomSurFacture ? { nomSurFacture } : {}),
      ...(salueContact && facture.client !== null
        ? cleSalutation({
            ...facture.client,
            clientNom: facture.client.raisonSociale ?? "",
          })
        : {}),
      numeroFacture: facture.numero,
      // RESTE DÛ NET — jamais le TTC total : un client ayant versé son acompte
      // recevait sinon une relance au montant plein.
      montantDu: `${eur(resteDuCents)} TTC`,
      dateEcheance:
        facture.echeanceAt !== null
          ? dateFrPiece(facture.echeanceAt, facture.emiseAt ?? facture.echeanceAt)
          : "non renseignée",
      joursRetard,
      ton: tonPalier(relance.palier),
      soldePartiel: aDejaVerse,
      ...(penalitesLabel !== undefined ? { penalitesLabel } : {}),
      ...(input.messagePersonnalise !== undefined
        ? { messagePersonnalise: input.messagePersonnalise }
        : {}),
    },
    {
      ...(facture.clientId !== null ? { clientId: facture.clientId } : {}),
      sujet: `Relance ${libellePalier(relance.palier)} — facture ${facture.numero}`,
      // QNC L02 — rattache l'envoi à la facture : la liste blanche des essais s'applique.
      entityType: "FactureFormation",
      entityId: facture.id,
    },
  );

  if (!enqueued && !garePourValidation) {
    return { error: "File d'envoi indisponible — la relance reste à traiter, réessayer." };
  }

  // ── « Envoyée » ne se dit que d'un e-mail RÉELLEMENT parti ────────────────
  //
  // 🔴 Ce bloc ne testait que l'absence d'erreur. Or celle-ci couvre DEUX issues
  // distinctes : l'e-mail est entré dans la file, ou il a été GARÉ en corbeille
  // et n'ira nulle part sans approbation. Dans le second cas la relance basculait
  // quand même en `envoyee` : la proposition disparaissait de l'écran, le
  // compteur affichait un travail fait, et le client n'avait rien reçu.
  //
  // DÉCISION : `envoyee` seulement si l'envoi est effectif. Sur un e-mail garé
  // — cas résiduel d'un réglage d'automatisation par client —, la relance RESTE
  // `a_traiter` et l'interface dit où l'e-mail attend. C'est le seul état
  // honnête : elle n'est pas traitée, elle est suspendue à une validation.
  if (garePourValidation) {
    await logQualiopiActivity({
      action: "facturation.relance.gare_validation",
      targetType: "RelanceProposee",
      targetId: relance.id,
      changes: { to, numero: facture.numero, palier: relance.palier, envoyee: false },
      session,
    });
    return { data: { to, garePourValidation: true, palier: relance.palier } };
  }

  await prisma.relanceProposee.updateMany({
    where: { id: relance.id, statut: { in: ["a_traiter", "reportee"] } },
    data: { statut: "envoyee", traiteeAt: new Date(), traiteeParAdminId: session.userId },
  });
  await logQualiopiActivity({
    action: "facturation.relance.envoyer",
    targetType: "RelanceProposee",
    targetId: relance.id,
    changes: {
      to,
      numero: facture.numero,
      palier: relance.palier,
      resteDuCents,
      penalitesAppliquees: penalitesLabel !== undefined,
    },
    session,
  });
  return { data: { to, garePourValidation: false, palier: relance.palier } };
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 5 — plans récurrents (brouillons proposés, émission manuelle)
// ─────────────────────────────────────────────────────────────────────────────

const CreerPlanSchema = z.object({
  clientId: z.string().uuid(),
  activite: ActiviteSchema,
  lignes: z.array(LigneSchema).min(1).max(50),
  refClient: z.string().max(120).optional(),
  periodiciteMois: z.number().int().min(1).max(12).optional(),
  premiereGenerationAt: z.coerce.date(),
  finAt: z.coerce.date().optional(),
  nbMaxFactures: z.number().int().min(1).max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function creerPlanRecurrentAction(
  rawInput: unknown,
): Promise<{ data: { planId: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // `requireAdminWrite` ASSUMÉ : un plan récurrent ne produit que des
  // BROUILLONS. C'est `emettreFactureBrouillonAction` — gardée par
  // `requireHabilitation("facturer")` — qui rend chaque facture définitive.
  // Produire un brouillon est la colonne « n'engage rien » du SSOT.
  const session = await requireAdminWrite();
  const parsed = CreerPlanSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };
  const input = parsed.data;
  if (dateDepartDansLePasse(input.premiereGenerationAt)) {
    return {
      error: "La date de départ est dans le passé : choisissez aujourd'hui ou une date future.",
    };
  }

  try {
    const plan = await prisma.planRecurrent.create({
      data: {
        clientId: input.clientId,
        activite: input.activite,
        lignes: input.lignes as never,
        ...(input.refClient !== undefined ? { refClient: input.refClient } : {}),
        periodiciteMois: input.periodiciteMois ?? 1,
        prochaineGenerationAt: input.premiereGenerationAt,
        jourAncre: input.premiereGenerationAt.getUTCDate(),
        ...(input.finAt !== undefined ? { finAt: input.finAt } : {}),
        ...(input.nbMaxFactures !== undefined ? { nbMaxFactures: input.nbMaxFactures } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      select: { id: true },
    });
    await logQualiopiActivity({
      action: "facturation.plan_recurrent.creer",
      targetType: "PlanRecurrent",
      targetId: plan.id,
      changes: { clientId: input.clientId, activite: input.activite },
      session,
    });
    return { data: { planId: plan.id } };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Création du plan impossible." };
  }
}

const ChangerStatutPlanSchema = z.object({
  planId: z.string().uuid(),
  statut: z.enum(["actif", "pause", "clos"]),
});

export async function changerStatutPlanAction(
  rawInput: unknown,
): Promise<{ data: { statut: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // `requireAdminWrite` ASSUMÉ : activer, mettre en pause ou clore un plan ne
  // fait qu'ouvrir ou fermer un robinet à brouillons — aucune pièce émise.
  let session = await requireAdminWrite();
  const parsed = ChangerStatutPlanSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };

  // Plan PROPOSÉ par un devis à formules (lot 5) : le passer `actif` ouvre la facturation
  // d'un abonnement ou d'une maintenance pour des mois — c'est la VALIDATION de Will, donc
  // un acte ENGAGEANT (même niveau que facturer), tracé (`valideAt` + qui). Un plan sans devis
  // garde le comportement historique (`requireAdminWrite`).
  const plan = await prisma.planRecurrent.findUnique({
    where: { id: parsed.data.planId },
    select: { devisId: true, valideAt: true },
  });
  const valide = plan?.devisId != null && parsed.data.statut === "actif";
  if (valide) session = await requireHabilitation("facturer");

  // Un plan clos ne se rouvre pas (historique figé — recréer un plan).
  const { count } = await prisma.planRecurrent.updateMany({
    where: { id: parsed.data.planId, statut: { not: "clos" } },
    data: {
      statut: parsed.data.statut,
      // Première validation seulement : une remise en `actif` après une pause garde la date d'origine.
      ...(valide && plan.valideAt === null
        ? { valideAt: new Date(), valideParAdminId: session.userId }
        : {}),
    },
  });
  if (count === 0) return { error: "Plan introuvable ou déjà clos (recréer un plan)." };

  await logQualiopiActivity({
    action: "facturation.plan_recurrent.statut",
    targetType: "PlanRecurrent",
    targetId: parsed.data.planId,
    changes: { statut: parsed.data.statut, ...(valide ? { validationDevis: true } : {}) },
    session,
  });
  return { data: { statut: parsed.data.statut } };
}

const EmettreBrouillonSchema = z.object({ factureId: z.string().uuid() });

/**
 * Émet une facture en BROUILLON (récurrente ou libre) : régime TVA re-snapshoté
 * à l'émission, échéance posée, PDF généré. C'est LE clic qui rend la facture
 * définitive — jusqu'ici, rien n'était figé ni envoyé.
 */
export async function emettreFactureBrouillonAction(
  rawInput: unknown,
): Promise<{ data: { numero: string } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // Acte ENGAGEANT : LE clic qui rend la facture definitive.
  const session = await requireHabilitation("facturer");
  const parsed = EmettreBrouillonSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Entrée invalide." };

  try {
    const { emettreFactureBrouillon } =
      await import("@/server/qualiopi/financements/plan-recurrent");
    const result = await emettreFactureBrouillon(parsed.data.factureId);
    await logQualiopiActivity({
      action: "facturation.brouillon.emettre",
      targetType: "FactureFormation",
      targetId: parsed.data.factureId,
      changes: { numero: result.numero },
      session,
    });
    return { data: { numero: result.numero } };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Émission impossible." };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 7 — export FEC (contrôle fiscal / expert-comptable)
// ─────────────────────────────────────────────────────────────────────────────

const ExporterFecSchema = z.object({ annee: z.number().int().min(2020).max(2100) });

/**
 * Exporte le FEC de l'exercice (factures CRM émises + encaissements).
 * Retourne le contenu texte (TAB-séparé) — le client télécharge en
 * `AXIONIA_FEC_{annee}.txt`.
 *
 * 🔴 Audit certification 2026-07-26 (F46). C'était `requireAdminRead`, qui ne
 * filtre RIEN : n'importe quelle session admin passait, y compris un rôle
 * `reader` — et `_guards.ts` retombe précisément sur `reader` quand le jeton ne
 * porte pas de claim de rôle, or c'est la valeur par défaut de `AdminUser.role`.
 * Le FEC est le grand livre comptable intégral. `exportComptaCsvAction` et
 * `exportPilotageCsvAction`, dans le même fichier, exigeaient déjà
 * `requireAdminWrite` : il n'y avait pas de doctrine, juste une omission.
 * (rôle comptable).
 */
export async function exporterFecAction(
  rawInput: unknown,
): Promise<{ data: { contenu: string; nbFactures: number } } | { error: string }> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { error: "Indisponible au build." };
  }
  // 🔴 `requireAdminWrite` ASSUMÉ, et il ne faut PAS le remonter à
  // `requireHabilitation("facturer")` : c'est une LECTURE, durcie exprès (voir
  // le bloc ci-dessus). `facturer` garde des actes d'ÉMISSION ; l'appliquer ici
  // ferait dire à la matrice qu'exporter le grand livre engage l'organisme, et
  // fermerait l'export au rôle comptable qui en est le destinataire.
  const session = await requireAdminWrite();
  const parsed = ExporterFecSchema.safeParse(rawInput);
  if (!parsed.success) return { error: "Année invalide." };
  const annee = parsed.data.annee;
  const debut = debutAnneePiece(annee);
  const fin = debutAnneePiece(annee + 1);

  const [factures, paiements] = await Promise.all([
    prisma.factureFormation.findMany({
      where: {
        // QNC L02 — une facture d'ESSAI n'est pas une écriture comptable : son
        // numéro est hors suite légale, elle n'entre pas au FEC.
        ...FACTURE_HORS_ESSAI,
        statut: { in: ["emise", "partiellement_payee", "en_retard", "payee"] },
        emiseAt: { gte: debut, lt: fin },
      },
      orderBy: { emiseAt: "asc" },
      select: {
        numero: true,
        emiseAt: true,
        destinataireNom: true,
        montantHtCents: true,
        montantTvaCents: true,
        montantTtcCents: true,
      },
    }),
    prisma.payment.findMany({
      where: {
        factureFormationId: { not: null },
        factureFormation: { is: FACTURE_HORS_ESSAI },
        status: "succeeded",
        paidAt: { gte: debut, lt: fin },
      },
      orderBy: { paidAt: "asc" },
      select: {
        amountCents: true,
        paidAt: true,
        receivedReference: true,
        factureFormation: { select: { numero: true, destinataireNom: true } },
      },
    }),
  ]);

  const { genererFec } = await import("@/server/qualiopi/financements/fec");
  const contenu = genererFec(
    factures.map((f) => ({
      numero: f.numero,
      dateEmission: f.emiseAt ?? debut,
      clientNom: f.destinataireNom,
      montantHtCents: f.montantHtCents,
      montantTvaCents: f.montantTvaCents,
      montantTtcCents: ttcCents(f),
    })),
    paiements
      .filter((p) => p.factureFormation !== null && p.paidAt !== null)
      .map((p) => ({
        factureNumero: p.factureFormation?.numero ?? "",
        clientNom: p.factureFormation?.destinataireNom ?? "",
        date: p.paidAt ?? debut,
        montantCents: p.amountCents,
        ...(p.receivedReference !== null ? { reference: p.receivedReference } : {}),
      })),
  );

  await logQualiopiActivity({
    action: "facturation.fec.exporter",
    targetType: "FactureFormation",
    changes: { annee, nbFactures: factures.length },
    session,
  });
  return { data: { contenu, nbFactures: factures.length } };
}

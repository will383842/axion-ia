/**
 * Hub facturation — factures LIBRES multi-activités, avoirs et encaissements.
 *
 * Une facture « libre » est une FactureFormation rattachée à un Client CRM
 * (et optionnellement à un Devis ou une AuditMission), SANS TrainingSession ni
 * CoachingContract : c'est le chemin de facturation des audits, implémentations
 * et sites web augmentés — et de toute prestation hors session.
 *
 * Règle TVA centrale (cf. legal/tva.ts) : l'exonération 261-4-4° CGI ne couvre
 * QUE la formation professionnelle continue. En régime `exoneration_261`, les
 * lignes d'une activité hors champ (audit/implementation/site_web) sont donc
 * taxées au taux standard, sauf taux explicite par ligne. `franchise_293b` et
 * `assujetti` s'appliquent au niveau de l'entité (aucun forçage par activité).
 *
 * Avoirs : facture rectificative à montants NÉGATIFS (numéro AXI-AVO-YYYY-NNN),
 * liée à l'origine via `avoirDeId` — on ne modifie JAMAIS une facture émise.
 * Encaissements : `Payment` (provider manual_*) rattaché à la facture — SSOT
 * partagé avec le booking. Statut recalculé : payee / partiellement_payee.
 *
 * Stub-aware : early-return si DATABASE_URL contient "stub.invalid".
 */

import { ajouterJoursPiece, anneePiece, dateFrPiece } from "@/lib/dates-pieces";
import { phraseTropPercu, type TropPercu } from "@/server/qualiopi/financements/trop-percu";
import { eurosFr } from "@/server/qualiopi/financements/euros-fr";
import { estNumeroEssai, numeroEssai } from "@/server/qualiopi/essai/numerotation";
import React from "react";
import { prisma } from "@/lib/prisma";
import type {
  ActiviteFacturation,
  FactureFormationDestinataire,
  Prisma,
} from "../../../../prisma/generated/client";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { generateDocument } from "@/server/qualiopi/documents/documents-service";
import { assertOrganismeComplet } from "@/server/qualiopi/documents/conformite";
import { getQualiopiConfig } from "@/server/qualiopi/config/site-settings";
import {
  computeTotauxFacture,
  isRegimeTva,
  regimeTvaDepuisConfig,
  REGIME_TVA_DEFAUT,
  TAUX_TVA_STANDARD,
  type RegimeTva,
} from "@/server/qualiopi/legal/tva";
import { nextNumero } from "@/server/qualiopi/numbering/allocate";
import { FacturePdf } from "@/server/qualiopi/documents/templates/facture";
import type { FactureData, LigneFacture } from "@/server/qualiopi/documents/templates/facture";
import { resolveRibFacture } from "@/lib/legal-identity";
import { destinataireEstPersonnePhysique } from "./destinataire-facture";
import { resoudreConditions } from "./conditions-client";
import { factureEteinteParAvoir, ttcCents } from "./facture-vivante";
import {
  marquerPaiementRecuSiSoldee,
  reventilerApresAvoir,
} from "@/server/qualiopi/financements/dossier-financement";
import { preparerTransmissionRemboursementOpco } from "./transmission-remboursement-opco";
import {
  emettreFaitFacture,
  emettreFaitPaiement,
  transactionFaitFacturation,
} from "@/server/partners-sync/producteurs/facturation";
import {
  normaliserLignesPourActivite,
  construireLignesAvoir,
  calculerStatutEncaissement,
  dateDeSolde,
  htPourTtcAvoir,
  tauxDeFactureSansLignes,
} from "@/server/qualiopi/financements/facture-libre-pur";

// Ré-export de la logique pure (SSOT : facture-libre-pur.ts, testée isolément).
export {
  ACTIVITES_EXONERABLES,
  ACTIVITE_LABELS,
  normaliserLignesPourActivite,
  construireLignesAvoir,
  calculerStatutEncaissement,
} from "@/server/qualiopi/financements/facture-libre-pur";

const MAX_ATTEMPTS = 5;

/** Ce qu'il faut à l'émission d'un avoir : un `$transaction(travail)` (vrai ou prêté). */
type ExecuteurTransaction = {
  $transaction: <R>(travail: (tx: Prisma.TransactionClient) => Promise<R>) => Promise<R>;
};

// ─────────────────────────────────────────────────────────────────────────────
// Facture libre
// ─────────────────────────────────────────────────────────────────────────────

export interface GenererFactureLibreInput {
  clientId: string;
  activite: ActiviteFacturation;
  /** Lignes libres (designation, quantite, PU HT centimes, taux TVA/ligne optionnel). */
  lignes: LigneFacture[];
  refClient?: string;
  devisId?: string;
  auditMissionId?: string;
  destinataire?: FactureFormationDestinataire;
  /** Période/date de réalisation affichée sur le PDF (art. 242 nonies A CGI). */
  periodePrestation?: string;
}

export interface GenererFactureLibreResult {
  factureId: string;
  numero: string;
  documentId: string | null;
  /** Client secteur public → dépôt Chorus Pro OBLIGATOIRE (alerte UI). */
  chorusProRequis: boolean;
}

/** Assemble l'adresse d'affichage : structurée si présente, sinon champ libre. */
function adresseClient(client: {
  adresse: string | null;
  adresseRue: string | null;
  adresseCodePostal: string | null;
  adresseVille: string | null;
}): string | undefined {
  if (client.adresseRue && client.adresseVille) {
    return [
      client.adresseRue,
      [client.adresseCodePostal, client.adresseVille].filter(Boolean).join(" "),
    ]
      .filter(Boolean)
      .join(", ");
  }
  return client.adresse ?? undefined;
}

/** Totaux que porterait la facture, avec le régime et les taux de l'émission. N'écrit rien. */
export async function totauxFactureAEmettre(
  lignes: LigneFacture[],
  activite: GenererFactureLibreInput["activite"],
): Promise<{ totalHtCents: number; totalTtcCents: number }> {
  const regimeTva = regimeTvaDepuisConfig(await getQualiopiConfig("regime_tva"));
  const tauxStandard = (await getQualiopiConfig("taux_tva_standard_percent")) || TAUX_TVA_STANDARD;
  const { totalHtCents, totalTtcCents } = computeTotauxFacture(
    normaliserLignesPourActivite(lignes, activite, regimeTva, tauxStandard),
    regimeTva,
    tauxStandard,
  );
  return { totalHtCents, totalTtcCents };
}

/**
 * Émet une facture libre (statut `emise`) + PDF. Miroir de
 * `genererFactureFormation` (facturation-service.ts) pour une prestation sans
 * session : mêmes garanties (identité OF complète bloquante, numéro séquentiel
 * AXI-FACT avec retry P2002, snapshot du régime de TVA, RIB depuis
 * legal_overrides, échéance configurable).
 */
export async function genererFactureLibre(
  input: GenererFactureLibreInput,
  options: {
    /** Dans la transaction de création, juste avant l'écriture. Des lignes rendues REMPLACENT celles de `input`. */
    avant?: (tx: Prisma.TransactionClient) => Promise<LigneFacture[] | void>;
    /** TTC annoncé à la personne : si celui de la facture diffère, rien n'est créé. */
    ttcConfirme?: { cents: number; refus: string };
  } = {},
): Promise<GenererFactureLibreResult> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return {
      factureId: "stub",
      numero: "AXI-FACT-0000-000",
      documentId: null,
      chorusProRequis: false,
    };
  }
  if (input.lignes.length === 0) {
    throw new Error("Une facture doit comporter au moins une ligne.");
  }

  const client = await prisma.client.findUniqueOrThrow({
    where: { id: input.clientId },
    select: {
      id: true,
      raisonSociale: true,
      siret: true,
      tvaIntracom: true,
      adresse: true,
      adresseRue: true,
      adresseCodePostal: true,
      adresseVille: true,
      contactEmail: true,
      estPublic: true,
      delaiPaiementJours: true,
    },
  });

  const identite = await getOrganismeIdentite();
  assertOrganismeComplet(identite, "facture");

  // Régime + taux (snapshot) et normalisation TVA par activité.
  const regimeTvaConfig = await getQualiopiConfig("regime_tva");
  const regimeTva: RegimeTva = regimeTvaDepuisConfig(regimeTvaConfig);
  const tauxStandard = (await getQualiopiConfig("taux_tva_standard_percent")) || TAUX_TVA_STANDARD;
  let lignes = normaliserLignesPourActivite(input.lignes, input.activite, regimeTva, tauxStandard);
  let totaux = computeTotauxFacture(lignes, regimeTva, tauxStandard);

  // Échéance (délai client — une facture libre n'est pas subrogée) + RIB.
  //
  // 🔴 Vérification E2E 2026-07-26 — le délai propre au client n'était pas lu :
  // F61 posait la colonne et le résolveur, mais aucun émetteur ne les branchait.
  const [delaiGlobal, rib] = await Promise.all([
    getQualiopiConfig("delai_paiement_jours"),
    resolveRibFacture(),
  ]);
  const delaiClient = resoudreConditions(
    {
      delaiPaiementJours: client.delaiPaiementJours ?? null,
      tauxAcomptePct: null,
      modeFacturation: null,
    },
    { delaiPaiementJours: delaiGlobal, tauxAcomptePct: 0, modeFacturation: "acompte_solde" },
  ).delaiPaiementJours;
  const now = new Date();
  const echeance = ajouterJoursPiece(
    now,
    Number.isFinite(delaiClient) && delaiClient > 0 ? delaiClient : 30,
  );
  const formatDate = (d: Date) => dateFrPiece(d, now);

  const destinataireAdresse = adresseClient(client);
  const annee = anneePiece(now);

  let factureCreee: { id: string; numero: string } | null = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // 🔴 V20 — borne haute. Boucle de reprise conservée, désormais convergente.
    const numero = await nextNumero("facture", annee, (prefixe) =>
      prisma.factureFormation.findMany({
        where: { numero: { startsWith: prefixe } },
        select: { numero: true },
      }),
    );

    try {
      // INT-T05 : l'émission et `facture.emise` vivent et meurent ensemble. Une collision de
      // numéro (P2002) annule la transaction entière, et la reprise en ouvre une neuve.
      // Crochet fourni → vraie transaction, même canal partners fermé : la relecture faite par
      // `avant` et la création vivent et meurent ensemble (même patron que l'avoir).
      const executeur: ExecuteurTransaction = options.avant
        ? prisma
        : { $transaction: (f) => transactionFaitFacturation(prisma, f) };
      const facture = await executeur.$transaction(async (tx) => {
        const relues = await options.avant?.(tx);
        if (relues) {
          lignes = normaliserLignesPourActivite(relues, input.activite, regimeTva, tauxStandard);
          totaux = computeTotauxFacture(lignes, regimeTva, tauxStandard);
        }
        const ttcConfirme = options.ttcConfirme;
        if (ttcConfirme !== undefined && totaux.totalTtcCents !== ttcConfirme.cents) {
          throw new Error(ttcConfirme.refus);
        }
        const creee = await tx.factureFormation.create({
          data: {
            numero,
            activite: input.activite,
            clientId: client.id,
            ...(input.devisId !== undefined ? { devisId: input.devisId } : {}),
            ...(input.auditMissionId !== undefined ? { auditMissionId: input.auditMissionId } : {}),
            ...(input.refClient !== undefined ? { refClient: input.refClient } : {}),
            destinataire: input.destinataire ?? "entreprise",
            destinataireNom: client.raisonSociale,
            ...(client.siret !== null ? { destinataireSiret: client.siret } : {}),
            ...(client.tvaIntracom !== null ? { destinataireTvaIntracom: client.tvaIntracom } : {}),
            ...(destinataireAdresse !== undefined ? { destinataireAdresse } : {}),
            montantHtCents: totaux.totalHtCents,
            tvaExoneree: totaux.totalTvaCents === 0,
            regimeTva,
            montantTvaCents: totaux.totalTvaCents,
            montantTtcCents: totaux.totalTtcCents,
            lignes: lignes as never,
            statut: "emise",
            emiseAt: now,
            echeanceAt: echeance,
          },
          select: { id: true, numero: true },
        });
        await emettreFaitFacture(tx, creee.id);
        return creee;
      });
      factureCreee = facture;
      break;
    } catch (err: unknown) {
      const isP2002 =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002";
      if (isP2002 && attempt < MAX_ATTEMPTS) continue;
      // P2028 : délai de transaction dépassé (attente du verrou, base occupée), rien n'est écrit.
      if ((err as { code?: unknown } | null)?.code === "P2028") {
        throw new Error(
          "La facture n'a pas été créée : une autre opération de facturation est sans doute en cours. Vérifiez la liste des factures puis réessayez dans quelques instants.",
        );
      }
      throw err;
    }
  }

  if (!factureCreee) {
    throw new Error(
      `[genererFactureLibre] Impossible d'allouer un numéro unique après ${MAX_ATTEMPTS} tentatives.`,
    );
  }

  // PDF APRÈS le create réussi (revue adversariale C2) : élément PRÉ-CONSTRUIT
  // portant le numéro DB de la facture — le numéro du registre DocumentGenere
  // reste interne (jamais affiché). Fail-soft : facture émise sans PDF si le
  // renderer échoue, et aucun DocumentGenere orphelin en cas de retry P2002.
  const factureData: FactureData = {
    numero: factureCreee.numero,
    dateEmission: formatDate(now),
    dateEcheance: formatDate(echeance),
    ...(input.periodePrestation !== undefined
      ? { periodePrestation: input.periodePrestation }
      : {}),
    ...(input.refClient !== undefined ? { refClient: input.refClient } : {}),
    identite,
    regimeTva,
    tauxTvaStandardPercent: tauxStandard,
    client: {
      raisonSociale: client.raisonSociale,
      ...(client.siret !== null ? { siret: client.siret } : {}),
      ...(client.tvaIntracom !== null ? { numeroTvaIntracom: client.tvaIntracom } : {}),
      ...(destinataireAdresse !== undefined ? { adresse: destinataireAdresse } : {}),
      ...(client.contactEmail !== null ? { email: client.contactEmail } : {}),
    },
    lignes,
    ...(rib !== null ? { rib } : {}),
  };
  let documentId: string | null = null;
  try {
    const docResult = await generateDocument({
      type: "facture",
      identite,
      element: React.createElement(FacturePdf, { data: factureData }),
      refs: { clientId: client.id },
    });
    documentId = docResult.id;
    await prisma.factureFormation.update({
      where: { id: factureCreee.id },
      data: { documentId },
    });
  } catch {
    // Fail-soft : la facture reste émise sans PDF si le renderer échoue.
  }

  return {
    factureId: factureCreee.id,
    numero: factureCreee.numero,
    documentId,
    chorusProRequis: client.estPublic,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Avoir
// ─────────────────────────────────────────────────────────────────────────────

export interface GenererAvoirInput {
  factureId: string;
  /** Absent = avoir TOTAL (négation de toutes les lignes). Sinon montant HT partiel. */
  montantPartielHtCents?: number;
  /**
   * TTC à rendre (exclusif de `montantPartielHtCents`). Égal au reste TTC rectifiable → avoir du
   * reste (négation intégrale des lignes s'il n'y a aucun avoir antérieur). Sinon le HT est déduit
   * par `htPourTtcAvoir` (jamais un TTC arrondi en silence : refus si inatteignable).
   */
  montantTtcCents?: number;
  motif: string;
  /**
   * Geste commercial (bon d'achat offert à titre exceptionnel, hors délai) : marqueur POSÉ SUR LA PIÈCE
   * d'avoir ; la commission de l'apporteur est gardée (#2464 pt 18). Absent = avoir normal (reprise).
   */
  gesteCommercial?: boolean;
}

export interface GenererAvoirResult {
  avoirId: string;
  numero: string;
  documentId: string | null;
  montantHtCents: number;
  /** TTC de l'avoir, valeur ABSOLUE (positive). */
  montantTtcCents: number;
  /** Vrai quand cet avoir a fait passer la facture d'origine `payee`. */
  soldeeParAvoir: boolean;
  /**
   * `false` : l'avoir est émis, mais les parts du dossier de financement n'ont pas pu être
   * recalculées. À dire à l'écran (`AVERTISSEMENT_PARTS_NON_RECALCULEES`).
   */
  partsAJour: boolean;
  /**
   * Présent seulement avec `options.tx` : recalcule les parts du dossier de financement une fois la
   * transaction validée. Même sens que `partsAJour`, qui vaut `true` en attendant.
   */
  recalculerParts?: () => Promise<boolean>;
  /** Présent seulement avec `options.tx` : produit le PDF (fail-soft) une fois la transaction validée. */
  produirePdf?: () => Promise<string | null>;
}

export interface AvoirCree {
  id: string;
  numero: string;
  montantHtCents: number;
  montantTtcCents: number;
}

/**
 * Crochets exécutés DANS la même transaction que la création de l'avoir (verrou consultatif par
 * facture d'origine posé avant). Une exception dans l'un ou l'autre annule TOUT : ni avoir, ni
 * numéro consommé. Fournir un crochet force une vraie transaction (même canal partners fermé).
 */
export interface OptionsAvoir {
  /**
   * Transaction OUVERTE par l'appelant (remboursement de garantie sur plusieurs factures : un avoir par
   * facture, tous ou aucun). L'avoir y est créé sans transaction propre ; le numéro est lu dans cette
   * transaction (les avoirs non validés y sont visibles) ; pas de nouvel essai sur conflit de numéro
   * (la transaction est déjà abandonnée par la base : l'erreur remonte, tout est annulé) ; le PDF n'est
   * PAS produit ici (rien n'est validé) : l'appelant appelle `produirePdf()` et `recalculerParts()` du
   * résultat APRÈS commit.
   */
  tx?: Prisma.TransactionClient;
  avant?: (tx: Prisma.TransactionClient) => Promise<void>;
  apres?: (tx: Prisma.TransactionClient, avoir: AvoirCree) => Promise<void>;
}

/** Statuts d'une facture qui attend encore de l'argent. */
const STATUTS_OUVERTS: ReadonlySet<string> = new Set(["emise", "partiellement_payee", "en_retard"]);

/**
 * AU32 — après un avoir : une facture déjà en partie encaissée dont l'avoir éteint le reste dû
 * passe `payee`. Rien si elle n'a jamais été encaissée, si tout est rendu (dû net nul), s'il
 * reste dû, ou si un geste commercial (cet avoir ou un précédent) est posé sur elle.
 * Rien non plus si un remboursement de garantie la concerne (l'un de ses avoirs, elle-même, ou
 * une facture du même devis ou de la même mission) : de l'argent a été rendu, ce n'est pas un
 * solde. Le dossier ne retient que son premier avoir ; sans devis, seule la mission relie les autres.
 * `paidAt` = la plus TARDIVE de la date de solde calculée et de la date de l'avoir.
 * À appeler dans la transaction de l'avoir, facture d'origine verrouillée. Aucune reprise du passé.
 */
async function solderParAvoir(
  tx: Prisma.TransactionClient,
  factureId: string,
  dateAvoir: Date,
): Promise<boolean> {
  const facture = await tx.factureFormation.findUniqueOrThrow({
    where: { id: factureId },
    select: {
      statut: true,
      montantTtcCents: true,
      montantHtCents: true,
      montantTvaCents: true,
      devisId: true,
      auditMissionId: true,
    },
  });
  if (!STATUTS_OUVERTS.has(facture.statut)) return false;

  const avoirs = await tx.factureFormation.findMany({
    where: { avoirDeId: factureId, statut: { not: "annulee" } },
    select: {
      id: true,
      montantTtcCents: true,
      montantHtCents: true,
      montantTvaCents: true,
      gesteCommercial: true,
    },
  });
  if (avoirs.some((a) => a.gesteCommercial)) return false;

  const remboursement = await tx.garantieJourneeIa.findFirst({
    where: {
      decision: "remboursement",
      avoirId: { not: null },
      OR: [
        { avoirId: { in: avoirs.map((a) => a.id) } },
        { factureId },
        ...(facture.devisId ? [{ facture: { devisId: facture.devisId } }] : []),
        ...(facture.auditMissionId ? [{ auditMissionId: facture.auditMissionId }] : []),
      ],
    },
    select: { id: true },
  });
  if (remboursement) return false;

  const paiements = await tx.payment.findMany({
    where: { factureFormationId: factureId, status: "succeeded" },
    select: { amountCents: true, paidAt: true },
  });
  const encaisse = paiements.reduce((somme, p) => somme + p.amountCents, 0);
  // Même dû net que l'encaissement : TTC (repli HT + TVA) moins les avoirs (montants négatifs).
  const duNet = avoirs.reduce((somme, a) => somme + ttcCents(a), ttcCents(facture));
  // HT net nul : tout est annulé, même si l'arrondi de la TVA laisse 1 centime de TTC.
  const htNet = avoirs.reduce((somme, a) => somme + a.montantHtCents, facture.montantHtCents);
  if (encaisse <= 0 || duNet <= 0 || htNet <= 0 || encaisse < duNet) return false;

  const solde = dateDeSolde(paiements, duNet);
  await tx.factureFormation.update({
    where: { id: factureId },
    // En littéral : le cliquet des écrivains (INT-T05) lit l'état posé.
    data: { statut: "payee", paidAt: solde !== null && solde > dateAvoir ? solde : dateAvoir },
  });
  return true;
}

/**
 * Émet un avoir (facture rectificative à montants négatifs) lié à la facture
 * d'origine. Une facture émise ne se modifie jamais : l'avoir est LE mécanisme
 * légal de correction. Le régime de TVA de l'ORIGINE est conservé (on rectifie
 * la TVA facturée à l'époque, pas celle d'aujourd'hui).
 *
 * Si l'avoir éteint le reste dû d'une facture déjà en partie encaissée, elle passe `payee`
 * (`solderParAvoir`). Jamais avec `options.tx` : l'appelant rembourse de l'argent (garantie).
 * Le pont vers le dossier de financement ne joue qu'après notre commit et le recalcul des parts,
 * et aucune transmission OPCO n'est lancée ici.
 */
export async function genererAvoirFacture(
  input: GenererAvoirInput,
  options: OptionsAvoir = {},
): Promise<GenererAvoirResult> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return {
      avoirId: "stub",
      numero: "AXI-AVO-0000-000",
      documentId: null,
      montantHtCents: 0,
      montantTtcCents: 0,
      soldeeParAvoir: false,
      partsAJour: true,
    };
  }
  if (input.montantTtcCents !== undefined && input.montantPartielHtCents !== undefined) {
    throw new Error("Montant d'avoir ambigu : HT et TTC ensemble.");
  }

  const origine = await prisma.factureFormation.findUniqueOrThrow({
    where: { id: input.factureId },
    // Type du client de la session éventuelle : même lecture que l'émission d'une facture.
    include: { session: { select: { client: { select: { type: true } } } } },
  });

  if (origine.avoirDeId !== null) {
    throw new Error("Impossible d'émettre un avoir sur un avoir.");
  }
  if (origine.statut === "brouillon" || origine.statut === "annulee") {
    throw new Error(
      "Un avoir ne s'émet que sur une facture émise (brouillon → modifier ; annulée → rien à rectifier).",
    );
  }

  // Plafond : Σ avoirs (valeur absolue) ≤ montant HT d'origine.
  const avoirsExistants = await prisma.factureFormation.aggregate({
    where: { avoirDeId: origine.id, statut: { not: "annulee" } },
    _sum: { montantHtCents: true, montantTvaCents: true, montantTtcCents: true },
  });
  const dejaAvoirHtCents = Math.abs(avoirsExistants._sum.montantHtCents ?? 0);
  const restantHtCents = origine.montantHtCents - dejaAvoirHtCents;
  const origineTtcCents =
    origine.montantTtcCents ?? origine.montantHtCents + origine.montantTvaCents;
  // HT + TVA (toujours renseignés) : un TTC nul sur UNE ligne ne fausse pas la somme.
  const dejaAvoirTtcCents = Math.abs(
    (avoirsExistants._sum.montantHtCents ?? 0) + (avoirsExistants._sum.montantTvaCents ?? 0),
  );
  const restantTtcCents = origineTtcCents - dejaAvoirTtcCents;
  if (
    input.montantTtcCents !== undefined &&
    (input.montantTtcCents <= 0 || input.montantTtcCents > restantTtcCents)
  ) {
    throw new Error(
      `Montant d'avoir invalide : ${eurosFr(input.montantTtcCents)} TTC (restant rectifiable : ${eurosFr(restantTtcCents)} TTC).`,
    );
  }
  const demandeHtCents = input.montantPartielHtCents ?? restantHtCents;
  if (demandeHtCents <= 0 || demandeHtCents > restantHtCents) {
    throw new Error(
      `Montant d'avoir invalide : ${eurosFr(demandeHtCents)} HT (restant rectifiable : ${eurosFr(restantHtCents)} HT).`,
    );
  }

  // ⛔ PAS `regimeTvaDepuisConfig` ICI, et c'est délibéré (ADR 0050 §7).
  //
  // Un avoir ANNULE une facture : il doit porter le régime de CETTE facture,
  // pas le régime courant. Verrouiller ici émettrait un avoir à 20 % contre une
  // facture exonérée — l'avoir ne l'annulerait plus, et les deux pièces
  // resteraient au registre en se contredisant.
  //
  // « Une facture émise fige son régime » : c'est ce qui la rend opposable, et
  // le verrou de la TVA ne s'applique qu'aux pièces à VENIR.
  const regimeTva: RegimeTva = isRegimeTva(origine.regimeTva)
    ? origine.regimeTva
    : REGIME_TVA_DEFAUT;
  const tauxStandard = (await getQualiopiConfig("taux_tva_standard_percent")) || TAUX_TVA_STANDARD;
  let lignesOrigine = (origine.lignes ?? []) as unknown as LigneFacture[];
  // Facture sans lignes (reprise d'historique) : une ligne unique, au taux retrouvé sur ses totaux.
  const sansLignes = lignesOrigine.length === 0;
  if (sansLignes) {
    const taux = tauxDeFactureSansLignes(
      origine.montantHtCents,
      origine.montantTvaCents,
      regimeTva,
      tauxStandard,
    );
    if (!taux.ok) throw new Error(taux.message);
    lignesOrigine = [
      {
        designation: `Facture ${origine.numero}`,
        quantite: 1,
        prixUnitaireHtCents: origine.montantHtCents,
        tauxTvaPercent: taux.tauxPercent,
      },
    ];
  }

  // Négation intégrale seulement si aucun avoir antérieur (sinon on
  // dépasserait le restant) ; partiel ↔ ligne unique AU TAUX DE LA FACTURE.
  // Garde M6 (revue adversariale) : un partiel sur facture MULTI-taux est
  // refusé — le taux de la rectification serait ambigu (TVA due au Trésor
  // sans contrepartie). L'admin passe par un avoir total, ou par des lignes
  // explicites après avis comptable.
  const avoirDuRestantTtc =
    input.montantTtcCents !== undefined && input.montantTtcCents === restantTtcCents;
  const negationIntegrale =
    dejaAvoirHtCents === 0 &&
    ((input.montantPartielHtCents === undefined && input.montantTtcCents === undefined) ||
      avoirDuRestantTtc);
  const tauxEffectifs = new Set(
    lignesOrigine.map((l) => l.tauxTvaPercent ?? (regimeTva === "assujetti" ? tauxStandard : 0)),
  );
  if (!negationIntegrale && tauxEffectifs.size > 1) {
    throw new Error(
      "Avoir partiel impossible sur une facture multi-taux — émettre un avoir total (le taux de la rectification serait ambigu).",
    );
  }
  const tauxUniforme = [...tauxEffectifs][0] ?? 0;
  let montantHtPartiel = demandeHtCents;
  if (input.montantTtcCents !== undefined && !negationIntegrale) {
    // Jamais le reste HT « à la main » : le TTC porté par l'avoir doit être EXACTEMENT le TTC demandé.
    const conv = htPourTtcAvoir(input.montantTtcCents, regimeTva, tauxUniforme, tauxStandard);
    if (!conv.ok) throw new Error(conv.message);
    if (conv.htCents > restantHtCents) {
      throw new Error(
        `Montant d'avoir invalide : ${eurosFr(conv.htCents)} HT (restant rectifiable : ${eurosFr(restantHtCents)} HT).`,
      );
    }
    montantHtPartiel = conv.htCents;
  }
  const lignesAvoir = construireLignesAvoir(
    lignesOrigine,
    negationIntegrale ? undefined : montantHtPartiel,
    input.motif,
    tauxUniforme,
  );
  const totaux = computeTotauxFacture(lignesAvoir, regimeTva, tauxStandard);
  // Sans lignes, le taux est déduit : l'avoir total doit annuler la facture au centime près.
  if (
    sansLignes &&
    negationIntegrale &&
    (totaux.totalHtCents !== -origine.montantHtCents ||
      totaux.totalTvaCents !== -origine.montantTvaCents ||
      totaux.totalTtcCents !== -origineTtcCents)
  ) {
    throw new Error(
      "Avoir total impossible au centime : les montants recalculés diffèrent de ceux de la facture d'origine.",
    );
  }
  // Avant toute allocation de numéro : jamais d'avoir à 0 ou positif.
  if (totaux.totalHtCents >= 0) {
    throw new Error("Avoir impossible : le montant HT de l'avoir calculé n'est pas négatif.");
  }
  // Sans lignes, la TVA recalculée sur un HT peut dépasser d'un centime celle de la facture.
  if (sansLignes && Math.abs(totaux.totalTtcCents) > restantTtcCents) {
    const euros = (c: number) => (c / 100).toFixed(2).replace(".", ",");
    throw new Error(
      `Avoir impossible : son TTC (${euros(Math.abs(totaux.totalTtcCents))} €) dépasse le restant de la facture (${euros(restantTtcCents)} €). Saisir un montant HT inférieur d'un centime.`,
    );
  }
  if (
    input.montantTtcCents !== undefined &&
    Math.abs(totaux.totalTtcCents) !== input.montantTtcCents
  ) {
    throw new Error(
      `Avoir impossible au centime : le TTC calculé (${(Math.abs(totaux.totalTtcCents) / 100).toFixed(2).replace(".", ",")} €) diffère du TTC demandé (${(input.montantTtcCents / 100).toFixed(2).replace(".", ",")} €). Passer par le Hub factures.`,
    );
  }

  const identite = await getOrganismeIdentite();
  assertOrganismeComplet(identite, "facture");
  const rib = await resolveRibFacture();
  const now = new Date();
  const annee = anneePiece(now);
  const formatDate = (d: Date) => dateFrPiece(d, now);

  let avoirCree: AvoirCree | null = null;
  let soldeeParAvoir = false;
  const avecCrochets = Boolean(options.avant || options.apres || options.tx);

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    // 🔴 V20. `facture` et `avoir` partagent la TABLE `factures_formation` mais
    // ce sont DEUX séries distinctes, discriminées par le préfixe. Partager la
    // table ne partage pas le compteur — c'est précisément l'amalgame qui
    // rendait faux le dénominateur de `actions/qualiopi/financements.ts`.
    // QNC L02 — l'avoir d'une facture d'ESSAI reste hors suite légale.
    const numero = estNumeroEssai(origine.numero)
      ? numeroEssai("avoir")
      : await nextNumero("avoir", annee, (prefixe) =>
          (options.tx ?? prisma).factureFormation.findMany({
            where: { numero: { startsWith: prefixe } },
            select: { numero: true },
          }),
        );

    try {
      // INT-T05 : l'avoir et `avoir.emis` vivent et meurent ensemble (même patron que la facture).
      // Toujours une VRAIE transaction, même canal partners fermé : le verrou de la facture
      // d'origine, l'avoir, le solde éventuel et l'écriture de la garantie vivent et meurent
      // ensemble. Avec `tx`, c'est celle de l'appelant.
      // Un seul `$transaction(travail)` ci-dessous (cliquet E3 : le travail est l'argument direct de
      // l'appel) ; l'exécuteur choisit la voie.
      const executeur: ExecuteurTransaction = options.tx
        ? { $transaction: (f) => f(options.tx as Prisma.TransactionClient) }
        : prisma;
      const avoir = await executeur.$transaction(async (tx): Promise<AvoirCree> => {
        // 🔒 TOUJOURS en premier, même verrou que l'encaissement : un encaissement ou un autre avoir
        // sur cette facture (Hub ou garantie) attend, et les lectures qui suivent voient le validé.
        await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${origine.id}::uuid FOR UPDATE`;
        if (avecCrochets) {
          // Puis seulement le verrou par facture d'origine des avoirs à crochets (même ordre partout).
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`avoir-origine:${origine.id}`}))`;
        }
        const relu = await tx.factureFormation.aggregate({
          where: { avoirDeId: origine.id, statut: { not: "annulee" } },
          _sum: { montantHtCents: true },
        });
        if (Math.abs(relu._sum.montantHtCents ?? 0) !== dejaAvoirHtCents) {
          throw new Error(
            "Un autre avoir vient d'être émis sur cette facture : recharger la page et recommencer.",
          );
        }
        await options.avant?.(tx);
        const cree = await tx.factureFormation.create({
          data: {
            numero,
            ...(origine.activite !== null ? { activite: origine.activite } : {}),
            ...(origine.clientId !== null ? { clientId: origine.clientId } : {}),
            ...(origine.refClient !== null ? { refClient: origine.refClient } : {}),
            avoirDeId: origine.id,
            ...(input.gesteCommercial === true ? { gesteCommercial: true } : {}),
            destinataire: origine.destinataire,
            destinataireNom: origine.destinataireNom,
            ...(origine.destinataireSiret !== null
              ? { destinataireSiret: origine.destinataireSiret }
              : {}),
            ...(origine.destinataireTvaIntracom !== null
              ? { destinataireTvaIntracom: origine.destinataireTvaIntracom }
              : {}),
            ...(origine.destinataireAdresse !== null
              ? { destinataireAdresse: origine.destinataireAdresse }
              : {}),
            montantHtCents: totaux.totalHtCents,
            tvaExoneree: totaux.totalTvaCents === 0,
            regimeTva,
            montantTvaCents: totaux.totalTvaCents,
            montantTtcCents: totaux.totalTtcCents,
            lignes: lignesAvoir as never,
            // Jamais en brouillon : `factureEteinteParAvoir` compte tout avoir non annulé.
            statut: "emise",
            emiseAt: now,
          },
          select: { id: true, numero: true },
        });
        await emettreFaitFacture(tx, cree.id);
        const complet: AvoirCree = {
          id: cree.id,
          numero: cree.numero,
          montantHtCents: Math.abs(totaux.totalHtCents),
          montantTtcCents: Math.abs(totaux.totalTtcCents),
        };
        await options.apres?.(tx, complet);
        // Avec `tx`, l'avoir rend de l'argent au client : il ne solde jamais.
        soldeeParAvoir = options.tx ? false : await solderParAvoir(tx, origine.id, now);
        return complet;
      });
      avoirCree = avoir;
      break;
    } catch (err: unknown) {
      const isP2002 =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002";
      if (isP2002 && attempt < MAX_ATTEMPTS && !options.tx) continue;
      throw err;
    }
  }

  if (!avoirCree) {
    throw new Error(
      `[genererAvoirFacture] Impossible d'allouer un numéro unique après ${MAX_ATTEMPTS} tentatives.`,
    );
  }

  // Facture annulée, en tout ou en partie : ce qu'elle n'engage plus se repartage. Jamais pour un
  // geste commercial.
  const recalculerParts = async (): Promise<boolean> =>
    input.gesteCommercial === true ? true : reventilerApresAvoir(origine.id);
  const partsAJour = options.tx ? true : await recalculerParts();

  // Pont dossier de financement (best-effort), après NOTRE commit seulement. Après le recalcul des
  // parts : une part libérée par cet avoir retient le dossier. Lui seul décide s'il est soldé. Recalcul
  // en échec : la part libérée n'est portée par aucune créance, le dossier ne bouge pas.
  if (!options.tx && partsAJour && origine.dossierFinancementId != null) {
    await marquerPaiementRecuSiSoldee(origine.dossierFinancementId);
  }

  // PDF APRÈS le create réussi (revue C2) : numéro DB, jamais celui du registre.
  const factureData: FactureData = {
    numero: avoirCree.numero,
    dateEmission: formatDate(now),
    dateEcheance: formatDate(now),
    identite,
    regimeTva,
    tauxTvaStandardPercent: tauxStandard,
    client: {
      // Décision du fondateur : un avoir NEUF pour un particulier affiche « Nom et prénom »,
      // comme la facture d'origine (même fonction, mêmes arguments que l'émission).
      estPersonnePhysique: destinataireEstPersonnePhysique(
        origine.destinataire,
        origine.session?.client ?? null,
      ),
      raisonSociale: origine.destinataireNom,
      ...(origine.destinataireSiret !== null ? { siret: origine.destinataireSiret } : {}),
      ...(origine.destinataireTvaIntracom !== null
        ? { numeroTvaIntracom: origine.destinataireTvaIntracom }
        : {}),
      ...(origine.destinataireAdresse !== null ? { adresse: origine.destinataireAdresse } : {}),
    },
    lignes: lignesAvoir,
    ...(origine.refClient !== null ? { refClient: origine.refClient } : {}),
    ...(rib !== null ? { rib } : {}),
    estAvoir: true,
    avoirSurNumero: origine.numero,
    motifAvoir: input.motif,
  };
  const produirePdf = async (): Promise<string | null> => {
    let documentId: string | null = null;
    try {
      const docResult = await generateDocument({
        type: "avoir",
        identite,
        element: React.createElement(FacturePdf, { data: factureData }),
        ...(origine.clientId !== null ? { refs: { clientId: origine.clientId } } : {}),
      });
      documentId = docResult.id;
      await prisma.factureFormation.update({
        where: { id: avoirId },
        data: { documentId },
      });
    } catch {
      // Fail-soft : l'avoir reste émis sans PDF si le renderer échoue.
    }
    return documentId;
  };
  const avoirId = avoirCree.id;
  if (options.tx) {
    return {
      avoirId,
      numero: avoirCree.numero,
      documentId: null,
      montantHtCents: avoirCree.montantHtCents,
      montantTtcCents: avoirCree.montantTtcCents,
      soldeeParAvoir,
      partsAJour,
      recalculerParts,
      produirePdf,
    };
  }
  const documentId = await produirePdf();

  return {
    avoirId: avoirCree.id,
    numero: avoirCree.numero,
    documentId,
    montantHtCents: avoirCree.montantHtCents,
    montantTtcCents: avoirCree.montantTtcCents,
    soldeeParAvoir,
    partsAJour,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Encaissement
// ─────────────────────────────────────────────────────────────────────────────

export type ModePaiementManuel = "manual_wire" | "manual_check" | "manual_cash";

export interface EnregistrerPaiementInput {
  factureId: string;
  montantCents: number;
  paidAt: Date;
  mode: ModePaiementManuel;
  reference?: string;
  notes?: string;
  recordedByAdminId: string;
  /**
   * Fourni : un montant supérieur au reste dû est refusé, sauf si le reste dû ET le total déjà
   * encaissé confirmés valent ceux relus sous verrou. Le total encaissé change à chaque
   * encaissement : une confirmation ne sert donc qu'une fois, même quand le reste dû reste 0.
   */
  gardeTropPercu?: { confirme?: { resteCents: number; encaisseCents: number } };
}

/** Refus : montant supérieur au reste dû, non confirmé. */
export class TropPercuNonConfirme extends Error {
  constructor(readonly tropPercu: TropPercu) {
    super(`${phraseTropPercu(tropPercu)} Confirmez pour enregistrer ce trop-perçu.`);
    this.name = "TropPercuNonConfirme";
  }
}

export interface EnregistrerPaiementResult {
  paymentId: string;
  statut: "partiellement_payee" | "payee";
  resteACents: number;
  /** Présent si un trop-perçu confirmé vient d'être enregistré. */
  tropPercuAccepte?: { resteDuCents: number };
}

const MODE_TO_LOW_LEVEL: Record<ModePaiementManuel, string> = {
  manual_wire: "sepa_credit_transfer",
  manual_check: "cheque",
  manual_cash: "cash",
};

/**
 * Enregistre un encaissement MANUEL (virement/chèque/espèces) sur une facture
 * CRM et recalcule son statut. Paiement partiel accepté. Miroir de
 * `markInvoicePaidManuallyAction` (booking) — même modèle `Payment`, SSOT
 * commun des encaissements.
 *
 * `paidAt` de la facture = date de SOLDE (`dateDeSolde`), pas la date du dernier paiement
 * saisi. Une facture déjà `payee` est GELÉE : le paiement est enregistré et transmis, la
 * facture n'est plus touchée.
 * ⚠️ Une future annulation d'encaissement devra lever ce gel et recalculer `statut` et `paidAt`.
 */
export async function enregistrerPaiementFacture(
  input: EnregistrerPaiementInput,
): Promise<EnregistrerPaiementResult> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return { paymentId: "stub", statut: "payee", resteACents: 0 };
  }
  if (input.montantCents <= 0) {
    throw new Error("Le montant encaissé doit être strictement positif.");
  }

  const result = await prisma.$transaction(async (tx) => {
    // 🔒 PREMIÈRE instruction : deux encaissements (ou un avoir) sur la même facture passent
    // l'un après l'autre, et chaque lecture qui suit voit ce que le précédent a validé.
    // `FOR UPDATE` et pas `NO KEY UPDATE` : l'insertion d'un paiement ou d'un avoir prend
    // `KEY SHARE` sur la facture. Et AVANT `payment.create` : `emettreFaitPaiement` reprend ce
    // verrou plus tard, deux transactions tenant chacune `KEY SHARE` s'interbloqueraient.
    await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${input.factureId}::uuid FOR UPDATE`;
    const facture = await tx.factureFormation.findUniqueOrThrow({
      where: { id: input.factureId },
      select: {
        id: true,
        statut: true,
        montantTtcCents: true,
        montantHtCents: true,
        montantTvaCents: true,
        dossierFinancementId: true,
        avoirDeId: true,
      },
    });
    if (facture.statut === "brouillon" || facture.statut === "annulee") {
      throw new Error("Un encaissement ne se saisit que sur une facture émise.");
    }
    if (facture.avoirDeId !== null) {
      throw new Error(
        "Un encaissement ne se saisit pas sur un avoir (le remboursement se gère à part).",
      );
    }

    // Montant dû NET : TTC de la facture MOINS les avoirs émis dessus (revue
    // M3/M4 — une créance éteinte par avoir ne doit plus rien attendre).
    // Ligne à ligne (pas un `_sum`) : le repli HT + TVA se fait avoir par avoir.
    const avoirs = await tx.factureFormation.findMany({
      where: { avoirDeId: facture.id, statut: { not: "annulee" } },
      select: { montantTtcCents: true, montantHtCents: true, montantTvaCents: true },
    });
    const avoirsTtcCents = avoirs.reduce((somme, a) => somme + ttcCents(a), 0); // négatif ou 0
    // Montant dû = TTC net des avoirs (repli HT + TVA pour les anciennes pièces).
    const montantDu = ttcCents(facture) + avoirsTtcCents;
    if (factureEteinteParAvoir({ ...facture, avoirs })) {
      throw new Error(
        "Cette facture est entièrement annulée par un avoir : aucun encaissement ne peut y être enregistré. S'il existe une facture de remplacement, saisissez-le sur celle-ci ; sinon, le remboursement au client est à traiter à part.",
      );
    }

    let tropPercuAccepte: { resteDuCents: number } | undefined;
    if (input.gardeTropPercu !== undefined) {
      const anterieurs = await tx.payment.findMany({
        where: { factureFormationId: facture.id, status: "succeeded" },
        select: { amountCents: true },
      });
      const encaisseCents = anterieurs.reduce((somme, p) => somme + p.amountCents, 0);
      const resteDuCents = Math.max(0, montantDu - encaisseCents);
      if (input.montantCents > resteDuCents) {
        const confirme = input.gardeTropPercu.confirme;
        if (confirme?.resteCents !== resteDuCents || confirme.encaisseCents !== encaisseCents) {
          throw new TropPercuNonConfirme({
            montantCents: input.montantCents,
            resteDuCents,
            encaisseCents,
          });
        }
        tropPercuAccepte = { resteDuCents };
      }
    }

    const payment = await tx.payment.create({
      data: {
        factureFormationId: facture.id,
        provider: input.mode,
        amountCents: input.montantCents,
        currency: "EUR",
        type: "balance",
        status: "succeeded",
        paidAt: input.paidAt,
        ...(input.reference !== undefined ? { receivedReference: input.reference } : {}),
        mode: MODE_TO_LOW_LEVEL[input.mode],
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        recordedByAdminId: input.recordedByAdminId,
      },
      select: { id: true },
    });
    // INT-T05 : `paiement.recu`, dans la transaction de l'encaissement (REQ-INT-005).
    await emettreFaitPaiement(tx, payment.id);

    const paiements = await tx.payment.findMany({
      where: { factureFormationId: facture.id, status: "succeeded" },
      select: { amountCents: true, paidAt: true },
    });
    const totalEncaisse = paiements.reduce((somme, p) => somme + p.amountCents, 0);
    const statut = calculerStatutEncaissement(montantDu, totalEncaisse);
    if (statut === "emise") {
      // Défensif : impossible ici (montant > 0 vient d'être encaissé).
      throw new Error("Encaissement non pris en compte.");
    }

    // Facture déjà soldée : gelée (statut et `paidAt` restent ceux du premier solde).
    const dejaPayee = facture.statut === "payee";
    if (!dejaPayee) {
      // LIMITE : dès qu'un avoir non annulé réduit le dû, le dû d'aujourd'hui n'était pas celui
      // des paiements antérieurs à l'avoir : un cumul pourrait « solder » à une date où la
      // facture ne l'était pas. On garde la plus TARDIVE de la date de solde calculée et de la
      // date saisie, pour ne pas antidater le solde quand la saisie est en désordre.
      const solde = dateDeSolde(paiements, montantDu);
      const paidAtSolde =
        avoirsTtcCents !== 0
          ? solde !== null && solde > input.paidAt
            ? solde
            : input.paidAt
          : (solde ??
            // Repli (des paiements sans date) : la plus tardive des dates connues.
            paiements.reduce<Date | null>(
              (max, p) => (p.paidAt !== null && (max === null || p.paidAt > max) ? p.paidAt : max),
              null,
            ) ??
            input.paidAt);

      await tx.factureFormation.update({
        where: { id: facture.id },
        // En littéraux : le cliquet des écrivains (INT-T05) lit l'état posé. Ni l'un ni l'autre
        // n'est un fait du contrat — l'encaissement l'est, émis ci-dessus.
        data:
          statut === "payee"
            ? { statut: "payee", paidAt: paidAtSolde }
            : { statut: "partiellement_payee" },
      });
    }

    return {
      paymentId: payment.id,
      statut: dejaPayee ? ("payee" as const) : statut,
      resteACents: dejaPayee ? 0 : Math.max(0, montantDu - totalEncaisse),
      dossierFinancementId: facture.dossierFinancementId,
      ...(tropPercuAccepte !== undefined ? { tropPercuAccepte } : {}),
    };
  });

  // Pont dossier de financement (best-effort, hors transaction) : quand la
  // facture est soldée et rattachée à un dossier `facture`, celui-ci passe à
  // `paiement_recu` si toutes ses factures sont payées.
  if (result.statut === "payee" && result.dossierFinancementId !== null) {
    await marquerPaiementRecuSiSoldee(result.dossierFinancementId);
  }

  // Lot A8c — circuit REMBOURSEMENT OPCO : la facture de l'entreprise est
  // soldée, elle reçoit (après validation) la facture acquittée et le
  // certificat de réalisation pour se faire rembourser. Le service décide si
  // la facture relève de ce circuit. Best-effort : l'encaissement est acquis.
  if (result.statut === "payee") {
    try {
      await preparerTransmissionRemboursementOpco(input.factureId);
    } catch (err) {
      console.error("[facture-libre] pièces de remboursement OPCO non préparées", {
        factureId: input.factureId,
        err: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return {
    paymentId: result.paymentId,
    statut: result.statut,
    resteACents: result.resteACents,
    ...(result.tropPercuAccepte !== undefined ? { tropPercuAccepte: result.tropPercuAccepte } : {}),
  };
}

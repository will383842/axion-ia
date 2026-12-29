/**
 * Réseau d'apporteurs — FACTURATION DES COMMISSIONS DÈS QU'ELLES SONT DUES (décision de Will, 06/10).
 *
 * Autofacture au fil de l'eau (contrat 5.1) ; le relevé MENSUEL d'information est dans
 * `releve-mensuel/` (décision du 27/11) : il récapitule les autofactures, il ne les remplace pas.
 * Pas de seuil de 50 € : dès qu'une commission est `due` (le client a payé sa
 * commande à 100 %, ou la vigilance vient d'être levée), le système :
 *
 *   1. établit l'autofacture PDF de l'apporteur (numéro de la série, R2) — UNE par apporteur et par
 *      passe, qui regroupe toutes ses commissions devenues dues et déduit ses reprises en attente ;
 *   2. l'envoie à l'apporteur avec le décompte (gabarit `apporteur-releve`, réécrit) ;
 *   3. alerte Williams : « À virer : X € à <apporteur> avant le <objectif> » ;
 *   4. laisse la commission `due`, avec `autofactureNumero` posé : c'est ce qui la distingue d'une
 *      commission pas encore facturée. « Virement fait » (`marquerVerse`) la passe `versee`.
 *
 * Deux délais, qu'il ne faut JAMAIS confondre :
 *   · OBJECTIF (sans pénalité ni frais) : virement sous deux jours ouvrés après l'émission ;
 *   · ÉCHÉANCE FERME : trente jours calendaires après l'émission. Aucune pénalité n'est calculée
 *     ici : la loi s'applique, le contrat le dit.
 * La date d'émission est `autofactureEmiseAt`, posée à la facturation (repli sur `majAt` pour les
 * lignes facturées avant cette colonne).
 *
 * Reprises (art. 4.5) : chacune donne un AVOIR d'autofacture, PDF numéroté dans la MÊME série,
 * qui renvoie à l'autofacture rectifiée et vient en déduction du virement. L'avoir est émis avec
 * l'autofacture suivante : la ligne garde `autofactureNumero` = l'autofacture d'imputation, et
 * porte `avoirNumero`.
 *
 * Montant à VIRER = TTC de l'autofacture moins TTC des avoirs : pour un apporteur qui facture la
 * TVA, c'est TVA comprise (`aVirerTtcCents`).
 *
 * ⚠️ Atteint par le WORKER (job horaire `reseau-facturation`, tsx hors Next) : aucun `server-only`.
 * Idempotent : toute écriture est conditionnelle, e-mail et alerte ont une clé « une fois ».
 */

import { randomUUID } from "node:crypto";

import * as Sentry from "@sentry/nextjs";

import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { preuveContrat } from "./preuve-contrat";
import { enqueueEmail } from "@/server/queue/queues";
import { dateDeSolde } from "@/server/qualiopi/financements/facture-libre-pur";
import { ttcCents } from "@/server/qualiopi/financements/facture-vivante";

import {
  allouerNumerosAutofacture,
  verrouillerSerieAutofacture,
  cumulVigilanceCents,
  dejaEnvoye,
  demanderVigilance,
  genererPdfAutofacture,
  moisParis,
  originesDesReprises,
  piecesVigilanceValides,
  publierPdfApresCommit,
  supprimerPdfTentatives,
} from "./commissions";
import {
  aVirerPartielCents,
  compensationDeclenchee,
  jourParis,
  planCompensation,
  totalTtcPieceCents,
  dateFr,
  donneesManquantesAutofacture,
  echeancePaiement,
  libelleMois,
  objectifVirement,
} from "./autofacture-donnees";
import { alerteInterne } from "./alerte-interne";
import { lireEntrepriseParSiren, type ResultatRegistre } from "./annuaire";
import { justificatifsImmatriculationConformes } from "./controle-registre";
import { envoyerConfirmationVirement, jobIdVirementFait, type ResultatEnvoi } from "./envois";
import { envoyerEmailArgent, signalerSiNonParti } from "./envoi-argent";
import { etatVigilance, euros } from "./regles";
import { horsLitige, litigeDisponible } from "./litige";
import {
  etatExamenDansTransaction,
  etatExamenPresentations,
  examenDisponible,
  filtreHorsExamen,
  MESSAGE_VERSEMENT_EN_ATTENTE,
  verrouillerDemandes,
} from "./examen-commission";
import { PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { PREFIXE_MOTIF_ENCAISSEMENT_REJETE } from "./encaissement-rejete";
import { departDeLaPiece, type EcheancePrime } from "./echeance-prime";
import {
  echeanceContratPiece,
  echeanceRegularisee,
  echeancesContratParPiece,
  lignesDuPlusAncienMois,
  type LigneDeContrat,
} from "./echeance-contrat";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { versementMensuelActif } from "./interrupteur-versement-mensuel";
import { MOTIF_FACTURE_APPORTEUR } from "./contrat-primes-reglement";
import { lireEcheancesRecues } from "./facture-recue-lecture";
import { PREFIXE_FACTURE_RECUE } from "./facture-recue-regles";
import {
  accordsActifs,
  classerPrimesDues,
  ORIGINE_ACCORD_PRIME,
  piecesSousAccord,
  piecesSousAccordDe,
  type AccordFacturePrime,
} from "./accord-facture-prime";
import {
  ACTIVITE_PRIME_CHALLENGE,
  estPrimeChallenge,
  facturesClientDesLignes,
  STATUTS_VERSEMENT_ENGAGE,
} from "./prime-challenge";
import {
  echeancesFigees,
  figerPiece,
  dateEmissionDeLaPiece,
  figerPiecesManquantes,
  piecesFigees,
  piecesFigeesDisponible,
  regimeApplicableAu,
  regimeAuJourDEmission,
  regimesDesPieces,
} from "./tva-pieces";
import { signalerErreurReseau } from "./signaler";
import { annoncerAVirer } from "./paiement-telegram/annonce";
import { prenomEtInitialeDepuisNomComplet } from "@/server/notifications/personne";
import { changementIbanActif } from "./interrupteur-changement-iban";
import {
  demandesQuiGelent,
  ecrirePreuveDeCompte,
  lireComptesVirement,
  MESSAGE_GEL,
  tablePreuveDisponible,
  trancherCompte,
  type SaisieCompte,
} from "./virement-compte";

export function jobIdEmailAutofacture(numero: string): string {
  return `apporteur-releve-${numero}`;
}

export function jobIdAlerteAutofacture(numero: string): string {
  return `apporteur-autofacture-alerte-${numero}`;
}

/** Alerte « autofacture en attente » : une par blocage (clé = première commission bloquée). */
export function jobIdAlerteAttente(apporteurId: string, commissionId: string): string {
  return `apporteur-autofacture-attente-${apporteurId}-${commissionId}`;
}

type Db = Pick<typeof prisma, "commissionApporteur">;

/**
 * Scission d'une reprise pour la compensation (art. 12.4) : la ligne garde la part imputée, une
 * nouvelle ligne porte le reste, en attente. Les deux gardent la référence d'origine (`palier`
 * « reprise-de:… ») ; rien n'est supprimé. Rend `false` si la reprise a changé entre-temps.
 */
async function scinderReprise(s: {
  id: string;
  imputeCents: number;
  resteCents: number;
}): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const o = await tx.commissionApporteur.findUnique({
      where: { id: s.id },
      select: {
        apporteurId: true,
        presentationId: true,
        parrainage: true,
        palier: true,
        statut: true,
        releveMois: true,
        montantCents: true,
        creeAt: true,
        regleAppliquee: true,
        versionContrat: true,
      },
    });
    if (
      !o ||
      o.statut !== "reprise" ||
      o.releveMois !== null ||
      Math.abs(o.montantCents ?? 0) !== s.imputeCents + s.resteCents
    )
      return false;
    const u = await tx.commissionApporteur.updateMany({
      where: { id: s.id, statut: "reprise", releveMois: null, montantCents: o.montantCents },
      data: { montantCents: -s.imputeCents },
    });
    if (u.count !== 1) return false;
    await tx.commissionApporteur.create({
      data: {
        apporteurId: o.apporteurId,
        presentationId: o.presentationId,
        factureId: randomUUID(),
        parrainage: o.parrainage,
        activite: "reprise",
        palier: o.palier,
        factureHtCents: 0,
        montantCents: -s.resteCents,
        statut: "reprise",
        // Date d'ORIGINE de la reprise : les délais de l'art. 12.4 ne repartent pas à zéro.
        creeAt: o.creeAt,
        // Relevé mensuel : le reste de la reprise garde la règle de la ligne scindée (aucun calcul).
        regleAppliquee: o.regleAppliquee,
        versionContrat: o.versionContrat,
      },
      select: { id: true },
    });
    return true;
  });
}

/**
 * Une prime due sans mandat n'entre dans AUCUNE autofacture : la personne établit sa facture. Le motif
 * nul est écrit à part : en SQL, « différent de » écarte les valeurs nulles.
 */
const HORS_FACTURE_APPORTEUR = [
  {
    OR: [
      { autofactureAttenteMotif: null },
      { autofactureAttenteMotif: { not: MOTIF_FACTURE_APPORTEUR } },
    ],
  },
];

/** Lignes à facturer : commissions dues pas encore facturées + reprises pas encore imputées. */
function lireAFacturer(
  db: Db,
  apporteurId: string,
  hors: Record<string, unknown> = {},
  exclus: Iterable<string> = [],
) {
  return db.commissionApporteur.findMany({
    where: {
      apporteurId,
      autofactureNumero: null,
      montantCents: { not: null },
      AND: HORS_FACTURE_APPORTEUR,
      // Une commission suspendue (contestation écrite du client, art. 4.2 bis) n'est pas facturée.
      OR: [
        { statut: "due", ...hors, ...filtreHorsExamen(exclus) },
        { statut: "reprise", releveMois: null },
      ],
    },
    select: {
      id: true,
      presentationId: true,
      factureId: true,
      activite: true,
      statut: true,
      montantCents: true,
      palier: true,
      autofactureAttenteMotif: true,
      // Reprise libérée après une retenue (art. 4.5 bis) : son avoir est DÉJÀ émis, elle est
      // réimputée sans nouvel avoir.
      avoirNumero: true,
    },
    orderBy: { creeAt: "asc" },
  });
}

type LigneAFacturer = Awaited<ReturnType<typeof lireAFacturer>>[number];
type Origines = Map<string, { numero: string | null; mois: string | null; emission?: Date | null }>;

/** Les reprises regroupées par autofacture d'ORIGINE : un avoir par autofacture rectifiée. */
function grouperReprises(
  reprises: readonly LigneAFacturer[],
  origines: Origines,
): Array<{
  origine: string;
  mois: string | null;
  emission: Date | null;
  lignes: LigneAFacturer[];
}> {
  const groupes = new Map<
    string,
    { origine: string; mois: string | null; emission: Date | null; lignes: LigneAFacturer[] }
  >();
  for (const r of reprises) {
    const o = origines.get(r.id);
    // Une reprise porte toujours sur une commission VERSÉE, donc facturée : l'origine est connue.
    // Par prudence, une origine introuvable fait son propre avoir, sans renvoi inventé.
    const cle = o?.numero ?? `?${r.id}`;
    const g = groupes.get(cle) ?? {
      origine: o?.numero ?? "",
      mois: o?.mois ?? null,
      emission: o?.emission ?? null,
      lignes: [],
    };
    g.lignes.push(r);
    groupes.set(cle, g);
  }
  return [...groupes.values()];
}

export type ResultatFacturation =
  | { ok: true; numero: string; totalCents: number; commissions: number; envoi: ResultatEnvoi }
  | { ok: false; message: string };

/**
 * Facture les commissions dues d'UN apporteur, en une autofacture. `ok: false` quand il n'y a rien
 * à facturer ou que la pièce ne peut pas être établie : RIEN n'est facturé, le passage suivant
 * réessaie. Deux cas :
 *   · une DONNÉE de la fiche manque (TVA, SIREN, adresse) : les commissions restent dues, marquées
 *     « en attente : <ce qui manque> » (visible dans la console), UNE alerte au premier blocage,
 *     aucun PDF tenté ni Sentry ; dès que la fiche est complète, le passage suivant facture ;
 *   · une erreur TECHNIQUE (PDF, stockage) : Sentry et nouvel essai à chaque passage.
 */
export const MESSAGE_PRIME_SANS_ACCORD =
  "Une prime attend l'accord de la personne (ou sa facture) : aucune autofacture n'est émise pour elle.";

/** Ce qu'une émission retient : un accord et ses seules lignes, ou tout le reste. */
type Lot =
  | { accord: AccordFacturePrime; titre: string; ids: ReadonlySet<string> }
  | { hors: ReadonlySet<string> };

const duLot = (lot: Lot | null, c: { id: string; statut: string }): boolean =>
  !lot || ("accord" in lot ? c.statut === "due" && lot.ids.has(c.id) : !lot.hors.has(c.id));

/**
 * Facture les commissions dues d'UN apporteur. Une prime sous accord part sur SA PROPRE pièce, sans
 * aucune reprise de commission ; une prime sans contrat qui la prévoie ni accord n'est jamais facturée.
 */
export async function facturerApporteur(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<ResultatFacturation> {
  const [a, lignes] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { id: true, signatureApporteur: true },
    }),
    lireAFacturer(prisma, apporteurId, await horsLitige()),
  ]);
  const classement = a
    ? await classerPrimesDues(
        a,
        lignes.filter((l) => l.statut === "due"),
        maintenant,
      )
    : null;
  if (!classement) return emettreAutofacture(apporteurId, maintenant, null);

  const titres = new Map(
    (
      await prisma.challengeApporteur.findMany({
        where: { id: { in: classement.accords.map((x) => x.accord.challengeId) } },
        select: { id: true, titre: true },
      })
    ).map((c) => [c.id, c.titre]),
  );
  const resultats: ResultatFacturation[] = [];
  for (const { accord, ids } of classement.accords) {
    resultats.push(
      await emettreAutofacture(apporteurId, maintenant, {
        accord,
        titre: titres.get(accord.challengeId) ?? "",
        ids: new Set(ids),
      }),
    );
  }
  const reste = await emettreAutofacture(apporteurId, maintenant, {
    hors: new Set([...classement.sansMandat, ...classement.accords.flatMap((x) => x.ids)]),
  });
  resultats.push(reste);
  const faites = resultats.filter((r) => r.ok);
  if (faites.length > 0)
    return { ...faites[0]!, commissions: faites.reduce((n, r) => n + r.commissions, 0) };
  // Rien d'émis : le motif le plus utile est celui d'une prime, quand le reste n'avait rien à dire.
  const vide = !reste.ok && reste.message === MESSAGE_RIEN_A_FACTURER;
  if (!vide) return reste;
  const autre = resultats.find((r) => !r.ok && r.message !== MESSAGE_RIEN_A_FACTURER);
  if (autre) return autre;
  return classement.sansMandat.length > 0
    ? { ok: false, message: MESSAGE_PRIME_SANS_ACCORD }
    : reste;
}

const MESSAGE_RIEN_A_FACTURER = "Aucune commission due à facturer.";

async function emettreAutofacture(
  apporteurId: string,
  maintenant: Date,
  lot: Lot | null,
): Promise<ResultatFacturation> {
  const accordDuLot = lot && "accord" in lot ? lot : null;
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      prenom: true,
      nom: true,
      email: true,
      signeParApporteurAt: true,
      signeParSocieteAt: true,
      signatureApporteur: true,
      contratSigneCle: true,
    },
  });
  if (!apporteur) return { ok: false, message: "Apporteur introuvable." };
  // #2464 point 34 : le mandat d'autofacturation (annexe 2) fait partie du contrat signé par les
  // DEUX parties. Pas de signature complète = aucune autofacture, une alerte console à la place.
  // Des dates sans signature ne prouvent rien (une signature sans numéro de version, elle, suffit).
  const sansSignature = preuveContrat(apporteur) === "signature_absente";
  if (!apporteur.signeParApporteurAt || !apporteur.signeParSocieteAt || sansSignature) {
    await signalerMandatNonSigne(apporteurId, apporteur, maintenant);
    return {
      ok: false,
      message:
        "Le mandat d'autofacturation (annexe 2 du contrat) n'est pas signé par les deux parties : aucune autofacture n'est émise.",
    };
  }
  const annee = Number(moisParis(maintenant).slice(0, 4));

  // Règle du 25/11 : la commission est due dès le paiement intégral du client, même si la
  // prestation n'est pas livrée. Aucune condition « réalisée » (la colonne n'est plus lue).
  const hors = await horsLitige();
  // Examen de l'appel d'origine : un appel non retenu n'est pas facturé ; un appel en examen l'est
  // (seul le virement attend), sauf quand la facture solde des lignes par compensation (plus bas).
  const examen = await examenDisponible();
  const etat = examen ? await etatExamenPresentations(prisma) : null;
  const nonRetenues = [...(etat?.nonRetenues ?? [])];
  let exclus = nonRetenues;
  let avant = (await lireAFacturer(prisma, apporteurId, hors, exclus)).filter((c) => duLot(lot, c));
  let dues = avant.filter((c) => c.statut === "due");
  if (dues.length === 0) return { ok: false, message: MESSAGE_RIEN_A_FACTURER };
  // Une prime de challenge n'a pas de facture client : son échéance suit la date promise au règlement.
  let { depart: paiementIntegral, primes } = await departDeLaPiece(dues, maintenant);
  // Régime de l'autofacture à ÉMETTRE : celui applicable aujourd'hui (changement daté, sinon fiche).
  const regimeEmission = (await regimeApplicableAu(apporteurId, jourParis(maintenant))).regimeTva;
  // Art. 12.4 : les reprises dépassent les dues → COMPENSATION avec pièces. Les dues sont
  // facturées, les reprises imputées à hauteur exacte (la dernière scindée), le reste attend.
  // Chaque reprise porte le régime de SA pièce d'avoir, donc de l'autofacture d'origine (figé).
  const reprisesEnAttente = avant.filter((c) => c.statut === "reprise");
  const originesCompensation = reprisesEnAttente.length
    ? await originesDesReprises(reprisesEnAttente.filter((c) => !c.avoirNumero))
    : new Map();
  const regimesReprises = reprisesEnAttente.length
    ? await regimesDesPieces(
        reprisesEnAttente.map((c) =>
          c.avoirNumero ? c.avoirNumero : (originesCompensation.get(c.id)?.numero ?? ""),
        ),
      )
    : new Map();
  const reprisesAvecRegime = [
    // Un avoir déjà émis (reprise libérée) n'est jamais scindé, et passe en premier ; les autres
    // sont regroupés comme leurs pièces (une par autofacture d'origine).
    ...reprisesEnAttente.filter((c) => !!c.avoirNumero),
    ...reprisesEnAttente.filter((c) => !c.avoirNumero),
  ].map((c) => {
    const numeroPiece = c.avoirNumero
      ? c.avoirNumero
      : (originesCompensation.get(c.id)?.numero ?? "");
    const regime = regimesReprises.get(numeroPiece);
    return {
      ...c,
      scindable: !c.avoirNumero,
      piece: c.avoirNumero ? `avoir:${c.avoirNumero}` : numeroPiece || `?${c.id}`,
      ...(regime !== undefined ? { regime } : {}),
    };
  });
  let compensation = false;
  // Une compensation passe des lignes en `versee` (rien à virer) : c'est un versement. Une ligne dont
  // l'appel est en examen n'y entre pas ; elle attend, sans facture, la fin de l'examen.
  const estEnExamen = (c: { presentationId: string | null }) =>
    c.presentationId !== null && !!etat?.enExamen.has(c.presentationId);
  if (
    etat &&
    dues.some(estEnExamen) &&
    compensationDeclenchee(
      regimeEmission,
      dues.map((d) => d.montantCents ?? 0),
      reprisesAvecRegime,
    )
  ) {
    exclus = [...nonRetenues, ...etat.enExamen];
    dues = dues.filter((c) => !estEnExamen(c));
    if (dues.length === 0) {
      return {
        ok: false,
        message: MESSAGE_FACTURATION_EN_EXAMEN,
      };
    }
  }
  if (
    compensationDeclenchee(
      regimeEmission,
      dues.map((d) => d.montantCents ?? 0),
      reprisesAvecRegime,
    )
  ) {
    const plan = planCompensation(
      regimeEmission,
      dues.map((d) => d.montantCents ?? 0),
      reprisesAvecRegime,
    );
    if (plan && "bloque" in plan) {
      await signalerSoldeNegatif(apporteurId, dues, avant, maintenant);
      return {
        ok: false,
        message:
          "Un avoir déjà émis dépasse les commissions dues : il sera imputé entier sur une prochaine autofacture ; rien n'est versé d'ici là (art. 12.4).",
      };
    }
    if (!plan) {
      return {
        ok: false,
        message: "Solde nul après déduction des reprises : reporté à la prochaine autofacture.",
      };
    }
    if (plan.scinder && !(await scinderReprise(plan.scinder))) {
      return { ok: false, message: "Les reprises ont changé pendant la compensation : réessai." };
    }
    const garder = new Set([
      ...dues.map((d) => d.id),
      ...plan.imputees,
      ...(plan.scinder ? [plan.scinder.id] : []),
    ]);
    avant = (await lireAFacturer(prisma, apporteurId, hors, exclus)).filter(
      (c) => garder.has(c.id) && duLot(lot, c),
    );
    dues = avant.filter((c) => c.statut === "due");
    if (dues.length === 0) return { ok: false, message: "Aucune commission due à facturer." };
    compensation = true;
  }
  // Une information manquante retarde TOUS les mois, pas seulement celui que cette facture porte.
  const toutesDues = dues;
  // Une facture par mois de paiement du client : les autres mois partent au passage suivant. Jamais
  // si la séparation faisait jouer la compensation : tout reste alors sur la même pièce.
  if (!compensation) {
    const duMois = await lignesDuPlusAncienMois(
      apporteurId,
      dues,
      maintenant,
      versementMensuelActif(),
    );
    if (
      duMois &&
      !compensationDeclenchee(
        regimeEmission,
        duMois.map((d) => d.montantCents ?? 0),
        reprisesAvecRegime,
      )
    ) {
      const garder = new Set(duMois.map((d) => d.id));
      avant = avant.filter((c) => c.statut !== "due" || garder.has(c.id));
      dues = duMois;
      ({ depart: paiementIntegral, primes } = await departDeLaPiece(dues, maintenant));
    }
  }
  const idsAvant = new Set(avant.map((c) => c.id));

  // Vigilance REVÉRIFIÉE à l'émission : une attestation périmée depuis que les commissions sont
  // devenues dues ne doit pas laisser partir une facture au-delà du seuil (art. 5.4 et 6.2).
  const [cumul, valides] = await Promise.all([
    cumulVigilanceCents(apporteurId, undefined, maintenant),
    piecesVigilanceValides(apporteurId, maintenant),
  ]);
  if (etatVigilance({ cumulCents: cumul, nouvelleCents: 0, piecesValides: valides }).attendre) {
    await prisma.commissionApporteur.updateMany({
      where: {
        id: { in: dues.map((d) => d.id) },
        statut: "due",
        autofactureNumero: null,
      },
      data: { statut: "en_attente_vigilance" },
    });
    await demanderVigilance(apporteurId, "premiere");
    return {
      ok: false,
      message:
        "L'attestation de vigilance ou l'immatriculation n'est plus valable : les commissions sont remises en attente de vigilance, rien n'a été facturé.",
    };
  }

  const attente = await mettreEnAttenteSiIncomplet(apporteurId, toutesDues, maintenant);
  if (attente) return { ok: false, message: attente };

  // Lue UNE fois, avant la réservation des numéros et les PDF : contrat illisible = rien n'est émis.
  // La même valeur va au PDF, à l'e-mail, à l'alerte et à l'annonce.
  const echeanceContrat = await echeanceContratPiece(apporteurId, dues, maintenant);

  const reprisesAvant = avant.filter((c) => c.statut === "reprise" && !c.avoirNumero);
  // Avoirs déjà émis (reprise libérée) : imputés ici sous LEUR numéro, aucune nouvelle pièce.
  const dejaEmises = avant.filter((c) => c.statut === "reprise" && !!c.avoirNumero);
  const origines: Origines = reprisesAvant.length
    ? await originesDesReprises(reprisesAvant)
    : new Map();
  const groupes = grouperReprises(reprisesAvant, origines);
  const numeros = await allouerNumerosAutofacture(annee, 1 + groupes.length);
  const numero = numeros[0]!;
  const brut = dues.reduce((s, c) => s + (c.montantCents ?? 0), 0);
  // Sous accord, la date reste celle du règlement : ni figée ni repoussée.
  const echeanceFigee = accordDuLot ? null : await echeanceAFiger(apporteurId, dues, maintenant);
  const echeance =
    echeanceFigee ?? echeanceContrat ?? echeancePaiement(maintenant, paiementIntegral);
  // Identifiant propre à CETTE tentative : les PDF sont déposés sous une clé de tentative, puis
  // publiés sous la clé définitive APRÈS le commit (un job concurrent ne l'écrase jamais).
  const tentative = randomUUID().slice(0, 8);
  const pdf = await genererPdfAutofacture({
    tentative,
    apporteurId,
    numero,
    periodeLibelle: `commissions exigibles au ${dateFr(maintenant)}`,
    commissionIds: dues.map((c) => c.id),
    totalCents: brut,
    maintenant,
    echeanceContrat,
    ...(echeanceFigee ? { echeanceFigee } : {}),
    ...(accordDuLot
      ? { accord: { donneLe: accordDuLot.accord.donneLe, titre: accordDuLot.titre } }
      : {}),
  });
  const avoirsPdf: Array<
    (typeof groupes)[number] & {
      numero: string;
      montant: number;
      pdf: Awaited<ReturnType<typeof genererPdfAutofacture>>;
    }
  > = [];
  for (const [i, g] of groupes.entries()) {
    const numeroAvoir = numeros[i + 1]!;
    const montant = -g.lignes.reduce((s, c) => s + (c.montantCents ?? 0), 0);
    const a = pdf
      ? await genererPdfAutofacture({
          tentative,
          apporteurId,
          numero: numeroAvoir,
          periodeLibelle: `reprise de commissions au ${dateFr(maintenant)}`,
          commissionIds: g.lignes.map((c) => c.id),
          totalCents: montant,
          maintenant,
          avoir: {
            factureInitiale: g.origine || "non retrouvée",
            dateFactureInitiale: g.emission ? dateFr(g.emission) : null,
            imputation: `déduit du virement de l'autofacture N° ${numero}`,
          },
        })
      : null;
    avoirsPdf.push({ ...g, numero: numeroAvoir, montant, pdf: a });
  }
  // Un PDF de TENTATIVE qui ne sera pas publié (refus, échec, job perdant) est supprimé du stockage :
  // il porte le nom et l'adresse de l'apporteur et ne doit pas y rester (#2464, point 14).
  const nettoyerTentatives = async (): Promise<void> => {
    await supprimerPdfTentatives([pdf, ...avoirsPdf.map((g) => g.pdf)]);
  };
  if (!pdf || avoirsPdf.some((a) => !a.pdf)) {
    await nettoyerTentatives();
    return {
      ok: false,
      message:
        "L'autofacture n'a pas pu être établie (identité de facturation, régime de TVA ou stockage) : rien n'a été facturé, nouvel essai au prochain passage.",
    };
  }

  // La somme virée est TVA comprise pour un apporteur assujetti : elle se lit sur les pièces.
  // Un avoir déjà émis compte pour son propre TTC (même calcul que sa pièce).
  const parAvoir = new Map<string, number[]>();
  for (const c of dejaEmises)
    parAvoir.set(c.avoirNumero!, [
      ...(parAvoir.get(c.avoirNumero!) ?? []),
      Math.abs(c.montantCents ?? 0),
    ]);
  // Chaque avoir déjà émis compte à SON régime (figé sur sa pièce) ; sans pièce lue, celui d'émission.
  const regimesDejaEmis = await regimesDesPieces([...parAvoir.keys()]);
  const dejaTtc = [...parAvoir].reduce(
    (s, [n, m]) =>
      s + totalTtcPieceCents(regimesDejaEmis.has(n) ? regimesDejaEmis.get(n)! : regimeEmission, m),
    0,
  );
  const aVirer =
    pdf.totalTtcCents - avoirsPdf.reduce((s, a) => s + (a.pdf?.totalTtcCents ?? 0), 0) - dejaTtc;
  // Jamais de net négatif (il ferait perdre de l'argent) : la compensation l'empêche ; s'il
  // arrivait quand même, rien n'est émis et le passage suivant recommence.
  if (aVirer < 0) {
    signalerErreurReseau(
      "autofacture : net négatif après arrondi",
      new Error("net négatif après arrondi"),
    );
    return {
      ok: false,
      message: "Net négatif après arrondi : rien n'est émis, nouvel essai au prochain passage.",
    };
  }
  // Compensation intégrale (art. 12.4) : rien à virer. Les dues sont réglées par compensation et
  // les reprises imputées soldées DANS LA TRANSACTION D'ÉMISSION (jamais une autofacture à net
  // nul restée « due ») ; le relevé le dit (autofacture, avoir, net).
  const compense = compensation && aVirer === 0;
  const solde = compense ? { verseeAt: maintenant } : {};
  // Si la table des pièces existe, le régime et les totaux de CHAQUE pièce sont figés dans la même
  // transaction que l'émission : jamais de PDF sans pièce figée (une écriture en échec = rien d'émis).
  // #2464 point 15 : table illisible = REFUS (jamais une pièce émise sans être figée, sur le régime
  // courant de la fiche). Rien n'est écrit, nouvel essai au prochain passage.
  if (!(await piecesFigeesDisponible())) {
    signalerErreurReseau(
      "autofacture : table des pièces figées illisible, émission refusée",
      new Error(`autofacture ${numero}`),
    );
    await nettoyerTentatives();
    return {
      ok: false,
      message:
        "La table des pièces figées est illisible : rien n'est émis (une pièce non figée n'est jamais émise), nouvel essai au prochain passage.",
    };
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        // Accord relu sous le verrou que prend son retrait : retiré entre-temps, rien n'est émis.
        if (accordDuLot) {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`facture-recue:${apporteurId}`}))`;
          const actif = (await accordsActifs(tx, apporteurId)).get(accordDuLot.accord.challengeId);
          if (!actif || actif.id !== accordDuLot.accord.id)
            throw new Error("L'accord de la personne a changé pendant la facturation : réessai.");
        }
        // Numéros contrôlés SOUS VERROU dans la transaction qui les écrit (jamais deux fois le même).
        await verrouillerSerieAutofacture(tx, numeros);
        // Examen : verrou partagé des demandes concernées, PUIS relecture. Une décision qui ouvre un
        // examen attend ce verrou, ou est déjà visible ici : la ligne n'est alors plus celle lue plus haut.
        let exclusTx: string[] = [];
        if (examen) {
          await verrouillerDemandes(
            tx,
            avant.flatMap((c) => (c.presentationId ? [c.presentationId] : [])),
          );
          const e = await etatExamenDansTransaction(tx);
          exclusTx = compensation ? [...e.nonRetenues, ...e.enExamen] : [...e.nonRetenues];
        }
        // Seules les lignes retenues plus haut (une compensation n'impute pas tout) ; une ligne
        // apparue entre-temps attend le passage suivant.
        const lues = (await lireAFacturer(tx, apporteurId, hors, exclusTx)).filter((c) =>
          idsAvant.has(c.id),
        );
        const memes =
          lues.length === avant.length &&
          lues.every((c, i) => c.id === avant[i]!.id && c.montantCents === avant[i]!.montantCents);
        if (!memes) throw new Error("Les commissions ont changé pendant la facturation : réessai.");
        // Le mois ne sert qu'à marquer la ligne comme imputée (une reprise imputée n'est plus à déduire).
        const commun = {
          releveMois: moisParis(maintenant),
          autofactureNumero: numero,
          autofactureEmiseAt: maintenant,
          // La DATE d'attente est gardée : le relevé d'un mois clos doit encore la montrer.
          autofactureAttenteMotif: null,
        };
        // Ligne par ligne, au MONTANT lu : une réduction, une suspension ou une annulation faite
        // pendant la facturation fait échouer l'écriture (réessai), jamais une autofacture à
        // l'ancien montant. Réalisée et non suspendue revérifiées dans l'écriture même.
        const dues2 = { count: 0 };
        for (const c of dues) {
          const r = await tx.commissionApporteur.updateMany({
            where: {
              id: c.id,
              statut: "due",
              autofactureNumero: null,
              montantCents: c.montantCents,
              ...hors,
              ...filtreHorsExamen(exclusTx),
            },
            data: compense ? { ...commun, statut: "versee", ...solde } : commun,
          });
          dues2.count += r.count;
        }
        let reprises = 0;
        for (const a of avoirsPdf) {
          const r = await tx.commissionApporteur.updateMany({
            where: { id: { in: a.lignes.map((c) => c.id) }, statut: "reprise", releveMois: null },
            data: { ...commun, avoirNumero: a.numero, ...solde },
          });
          reprises += r.count;
        }
        for (const c of dejaEmises) {
          const r = await tx.commissionApporteur.updateMany({
            where: { id: c.id, statut: "reprise", releveMois: null, avoirNumero: c.avoirNumero },
            data: { ...commun, ...solde },
          });
          reprises += r.count;
        }
        if (dues2.count + reprises !== avant.length)
          throw new Error("Les commissions ont changé pendant la facturation : réessai.");
        {
          await figerPiece(tx, {
            numero,
            apporteurId,
            genre: "facture",
            regimeTva: pdf.regimeTva,
            numeroTva: pdf.numeroTva,
            totalHtCents: pdf.totalHtCents,
            totalTvaCents: pdf.totalTvaCents,
            totalTtcCents: pdf.totalTtcCents,
            emiseAt: maintenant,
            echeanceAt: echeanceFigee,
            ...(accordDuLot ? { origine: ORIGINE_ACCORD_PRIME } : {}),
          });
          for (const a of avoirsPdf)
            await figerPiece(tx, {
              numero: a.numero,
              apporteurId,
              genre: "avoir",
              regimeTva: a.pdf!.regimeTva,
              numeroTva: a.pdf!.numeroTva,
              totalHtCents: a.pdf!.totalHtCents,
              totalTvaCents: a.pdf!.totalTvaCents,
              totalTtcCents: a.pdf!.totalTtcCents,
              factureRectifiee: a.origine || null,
              emiseAt: maintenant,
            });
        }
      },
      { timeout: 15_000 },
    );
  } catch (err) {
    // Job perdant ou transaction en échec : son PDF de tentative n'est jamais publié.
    await nettoyerTentatives();
    throw err;
  }

  // Transaction validée : cette tentative est la gagnante, ses PDF prennent la clé définitive.
  const cles = await publierPdfApresCommit([pdf, ...avoirsPdf.map((a) => a.pdf!)], numero);

  const nom = [decryptPii(apporteur.prenom), decryptPii(apporteur.nom)].filter(Boolean).join(" ");
  // Chaque reprise est un AVOIR numéroté, joint à l'e-mail, qui renvoie à l'autofacture rectifiée.
  const avoirs = avoirsPdf.map((a) => {
    const quand = a.emission
      ? ` du ${dateFr(a.emission)}`
      : a.mois
        ? `, émise en ${libelleMois(a.mois)}`
        : "";
    const renvoi = a.origine ? ` (rectifie l'autofacture ${a.origine}${quand})` : "";
    return `Avoir n° ${a.numero} : ${euros(a.montant)} hors taxes, déduit du virement${renvoi}`;
  });
  for (const [n, m] of parAvoir)
    avoirs.push(
      `Avoir n° ${n} (déjà émis) : ${euros(m.reduce((s, x) => s + x, 0))} hors taxes, déduit de ce virement`,
    );
  const montrerSomme = avoirs.length > 0 || aVirer !== brut;
  let envoi: ResultatEnvoi = "indisponible";
  try {
    envoi = await envoyerEmailArgent(
      {
        gabarit: "apporteur-releve",
        destinataire: decryptPii(apporteur.email) ?? "",
        payload: {
          contactName: nom,
          montant: euros(brut),
          numeroAutofacture: numero,
          ...(compense ? {} : { echeance: dateFr(echeance) }),
          ...(avoirs.length > 0 ? { avoirs } : {}),
          ...(montrerSomme ? { sommeVirement: euros(aVirer) } : {}),
          regimeTva: pdf.regimeTva,
          ...(compense ? { compense: true } : {}),
          ...(dues.every(estPrimeChallenge) ? { prime: true } : {}),
          ...(accordDuLot ? { accordDonneLe: dateFr(accordDuLot.accord.donneLe) } : {}),
        },
        entityType: "ApporteurReseau",
        entityId: apporteurId,
        jobId: jobIdEmailAutofacture(numero),
        attachments: [pdf, ...avoirsPdf.map((a) => a.pdf!)].map((x) => ({
          filename: x.filename,
          r2Key: cles.get(x.cleDefinitive) ?? x.r2Key,
          contentType: "application/pdf",
        })),
      },
      {
        libelle: `Facture de commission (autofacture n° ${numero}), déjà établie`,
        maintenant,
        // Jamais une seconde facture ni un second numéro : on renvoie le MÊME message et les MÊMES pièces.
        rejouable: { contactName: "prenom-nom" },
      },
    );
  } catch (err) {
    signalerErreurReseau("autofacture : e-mail à l'apporteur", err);
  }
  if (envoi === "indisponible") {
    signalerErreurReseau(
      "autofacture : e-mail à l'apporteur non parti",
      new Error(`autofacture ${numero} établie, e-mail non parti`),
    );
  }
  try {
    // Versement mensuel allumé : plus d'alerte par facture, la liste du mois a les siennes
    // (`versement-alertes.ts`).
    if (!compense && !versementMensuelActif())
      await alerterAVirer({
        apporteurId,
        nom,
        numero,
        totalCents: aVirer,
        emission: maintenant,
        paiementIntegral,
        echeanceContrat: echeance,
        ...(echeanceFigee ? { echeanceFigee } : {}),
        regimeTva: pdf.regimeTva,
      });
  } catch (err) {
    signalerErreurReseau("autofacture : alerte interne", err);
  }
  if (!compense)
    await signalerEcheancePrime({ apporteurId, nom, numero, primes, echeanceFigee, maintenant });
  try {
    if (!compense && !versementMensuelActif())
      await annoncerAVirer({
        apporteurId,
        numero,
        echeance,
        prenomInitiale: prenomEtInitialeDepuisNomComplet(nom),
      });
  } catch (err) {
    signalerErreurReseau("autofacture : annonce Telegram", err);
  }
  return { ok: true, numero, totalCents: aVirer, commissions: dues.length, envoi };
}

/** Alerte interne : la date promise au règlement d'une prime est passée, ou illisible. */
async function signalerEcheancePrime(e: {
  apporteurId: string;
  nom: string;
  numero: string;
  primes: readonly EcheancePrime[];
  echeanceFigee: Date | null;
  maintenant: Date;
}): Promise<void> {
  try {
    // Date figée (facture retardée par l'apporteur) : elle fait foi. Encore à venir, rien n'est à virer
    // « tout de suite » ; au jour de l'émission (prime jamais retardée sur la même pièce), l'alerte part.
    const reportee = !!e.echeanceFigee && jourParis(e.echeanceFigee) > jourParis(e.maintenant);
    const passee = reportee ? undefined : e.primes.find((p) => p.depassee);
    const illisible = e.primes.some((p) => !p.promise);
    if (!passee && !illisible) return;
    const jobId = `apporteur-prime-echeance-${e.numero}`;
    if (await dejaEnvoye(jobId)) return;
    const message = passee
      ? `La date de virement promise par le règlement (${dateFr(passee.promise!)}) est passée ou tombe avant l'émission de la facture ${e.numero} : son échéance est le jour d'émission. À virer tout de suite.`
      : `La date de virement promise par le règlement n'a pas pu être lue pour la facture ${e.numero} : son échéance suit le délai légal. Vérifiez la date du règlement avant de virer.`;
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_prime_echeance",
        titre: `Prime : échéance à vérifier (${e.nom || "un apporteur"})`,
        message,
        cibleType: "ApporteurReseau",
        cibleId: e.apporteurId,
        createdAt: e.maintenant.toLocaleDateString("fr-FR"),
        rubrique: "apporteurs",
        chemin: `apporteurs/${e.apporteurId}`,
      },
      { jobId, entityType: "ApporteurReseau", entityId: e.apporteurId },
    );
  } catch (err) {
    signalerErreurReseau("autofacture : alerte échéance de prime", err);
  }
}

/** Le registre est relu au plus une fois par heure et par SIREN (passage horaire). */
const CACHE_REGISTRE_MS = 60 * 60 * 1000;
const cacheRegistre = new Map<string, { lu: number; r: ResultatRegistre }>();

/** Pour les tests : oublie les lectures du registre déjà faites. */
export function oublierCacheRegistre(): void {
  cacheRegistre.clear();
}

async function etatAuRegistre(siren: string, maintenant: Date): Promise<ResultatRegistre> {
  const c = cacheRegistre.get(siren);
  if (c && maintenant.getTime() - c.lu < CACHE_REGISTRE_MS) return c.r;
  let r: ResultatRegistre;
  try {
    r = await lireEntrepriseParSiren(siren);
  } catch {
    r = { ok: false, raison: "indisponible" };
  }
  // Une réponse muette n'est pas gardée : le passage suivant redemande.
  if (r.ok || r.raison !== "indisponible")
    cacheRegistre.set(siren, { lu: maintenant.getTime(), r });
  return r;
}

/** Alerte interne UNE fois par apporteur : autofacture demandée sans mandat signé. */
async function signalerMandatNonSigne(
  apporteurId: string,
  fiche: { prenom: string | null; nom: string | null },
  maintenant: Date,
): Promise<void> {
  try {
    const jobId = `apporteur-mandat-non-signe-${apporteurId}`;
    if (await dejaEnvoye(jobId)) return;
    const nom =
      [decryptPii(fiche.prenom), decryptPii(fiche.nom)].filter(Boolean).join(" ") || "un apporteur";
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_mandat_autofacture_non_signe",
        titre: `Mandat d'autofacturation non signé : ${nom}`,
        message: `Des commissions de ${nom} sont à facturer, mais le mandat d'autofacturation (annexe 2) n'est pas signé par les deux parties : aucune autofacture n'est émise. À vérifier dans la console avant tout versement.`,
        cibleType: "ApporteurReseau",
        cibleId: apporteurId,
        createdAt: maintenant.toLocaleDateString("fr-FR"),
        rubrique: "apporteurs",
        chemin: `apporteurs/${apporteurId}`,
      },
      { jobId, entityType: "ApporteurReseau", entityId: apporteurId },
    );
  } catch (err) {
    signalerErreurReseau("autofacture : mandat non signé, alerte", err);
  }
}

/** Motif posé sur les dues bloquées par un avoir déjà émis trop gros (art. 12.4). */
export const PREFIXE_MOTIF_SOLDE_NEGATIF = "solde négatif :";

/**
 * Art. 12.4 : un avoir déjà émis dépasse les commissions dues, rien n'est émis. Les dues portent
 * « solde négatif : un avoir de N € reste à compenser » (visible dans la console Commissions), et
 * Williams reçoit UNE alerte par avoir. Le motif s'efface à l'émission suivante.
 */
async function signalerSoldeNegatif(
  apporteurId: string,
  dues: ReadonlyArray<{ id: string }>,
  avant: ReadonlyArray<{ statut: string; avoirNumero: string | null; montantCents: number | null }>,
  maintenant: Date,
): Promise<void> {
  try {
    const parAvoir = new Map<string, number>();
    for (const c of avant)
      if (c.statut === "reprise" && c.avoirNumero)
        parAvoir.set(
          c.avoirNumero,
          (parAvoir.get(c.avoirNumero) ?? 0) + Math.abs(c.montantCents ?? 0),
        );
    const [numero, montant] = [...parAvoir.entries()].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
    const motif = `${PREFIXE_MOTIF_SOLDE_NEGATIF} un avoir de ${euros(montant)} reste à compenser`;
    const ids = dues.map((d) => d.id);
    const base = { id: { in: ids }, statut: "due" as const, autofactureNumero: null };
    await prisma.commissionApporteur.updateMany({
      where: { ...base, autofactureAttenteMotif: null },
      data: { autofactureAttenteMotif: motif, autofactureAttenteDepuis: maintenant },
    });
    await prisma.commissionApporteur.updateMany({
      where: { ...base, autofactureAttenteMotif: { not: motif } },
      data: { autofactureAttenteMotif: motif },
    });
    const jobId = `apporteur-solde-negatif-${apporteurId}-${numero}`;
    if (await dejaEnvoye(jobId)) return;
    const fiche = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { prenom: true, nom: true },
    });
    const nom =
      [decryptPii(fiche?.prenom ?? null), decryptPii(fiche?.nom ?? null)]
        .filter(Boolean)
        .join(" ") || "un apporteur";
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_solde_negatif",
        titre: `Solde négatif : ${nom}`,
        message: `L'avoir ${numero} de ${euros(montant)} (déjà émis) dépasse les commissions dues de ${nom} : rien n'est facturé ni versé tant qu'il n'est pas compensé (art. 12.4). Les commissions restent dues ; l'autofacture partira d'elle-même quand elles le couvriront.`,
        cibleType: "ApporteurReseau",
        cibleId: apporteurId,
        createdAt: maintenant.toLocaleDateString("fr-FR"),
        rubrique: "apporteurs",
        chemin: `apporteurs/${apporteurId}`,
      },
      { jobId, entityType: "ApporteurReseau", entityId: apporteurId },
    );
  } catch (err) {
    signalerErreurReseau("solde négatif : signalement", err);
  }
}

/**
 * Le régime de TVA applicable AUJOURD'HUI (changement daté, sinon fiche) : celui de l'autofacture à
 * émettre. Table des pièces figées absente : la fiche, exactement comme avant.
 */
async function regimeDuJourOuFiche(
  apporteurId: string,
  fiche: "assujetti" | "franchise_293b" | null,
  maintenant: Date,
): Promise<"assujetti" | "franchise_293b" | null> {
  if (!(await piecesFigeesDisponible())) return fiche;
  return (await regimeApplicableAu(apporteurId, jourParis(maintenant))).regimeTva;
}

/**
 * Art. 5.4 : une facture retardée par une information manquante de l'apporteur est datée à partir de
 * la régularisation (son émission), et non du paiement du client : 30 jours, ou le 10 du mois qui suit
 * sous le contrat 2.13. Rend l'échéance à inscrire sur la pièce, `null` si rien ne l'a retardée
 * (calcul habituel). La cause est le motif d'attente encore posé sur une ligne (un « solde négatif »
 * n'en est pas une). Une ligne jamais retardée de la même pièce (commission ou prime) garde sa propre
 * date, si elle est plus proche. Rien n'est figé tant que le versement mensuel est éteint.
 */
async function echeanceAFiger(
  apporteurId: string,
  dues: ReadonlyArray<LigneDeContrat & { autofactureAttenteMotif: string | null }>,
  maintenant: Date,
): Promise<Date | null> {
  if (!versementMensuelActif()) return null;
  const retardee = (c: { autofactureAttenteMotif: string | null }) =>
    !!c.autofactureAttenteMotif &&
    !c.autofactureAttenteMotif.startsWith(PREFIXE_MOTIF_SOLDE_NEGATIF);
  if (!dues.some(retardee)) return null;
  const regularisee = await echeanceRegularisee(apporteurId, dues.filter(retardee), maintenant);
  const autres = dues.filter((c) => !retardee(c));
  if (autres.length === 0) return regularisee;
  const leur =
    (await echeanceContratPiece(apporteurId, autres, maintenant)) ??
    echeancePaiement(maintenant, (await departDeLaPiece(autres, maintenant)).depart);
  return leur < regularisee ? leur : regularisee;
}

/**
 * Fiche de l'apporteur incomplète pour l'autofacture : marque les commissions dues « en attente »
 * (motif + date du PREMIER blocage, jamais réécrite) et alerte une seule fois. Renvoie le message
 * à afficher, ou `null` quand rien ne manque.
 */
async function mettreEnAttenteSiIncomplet(
  apporteurId: string,
  dues: ReadonlyArray<{ id: string; autofactureAttenteMotif: string | null }>,
  maintenant: Date,
): Promise<string | null> {
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { prenom: true, nom: true, regimeTva: true, siren: true, adresse: true },
  });
  if (!fiche) return null;
  const manques = donneesManquantesAutofacture({
    regimeTva: await regimeDuJourOuFiche(apporteurId, fiche.regimeTva, maintenant),
    siren: fiche.siren,
    adresse: decryptPii(fiche.adresse),
  });
  // Fiche complète : l'entreprise doit encore être ACTIVE au registre (ordre de Will, 07/10).
  // Registre muet : on ne marque rien et on ne signale rien, le passage suivant réessaie.
  if (manques.length === 0 && fiche.siren) {
    const r = await etatAuRegistre(fiche.siren, maintenant);
    if (!r.ok && r.raison === "indisponible") {
      return "Autofacture reportée : le registre public ne répond pas, nouvel essai au passage suivant.";
    }
    if (!r.ok) manques.push("SIREN introuvable au registre public");
    else if (!r.entreprise.active) manques.push("entreprise radiée au registre public");
  }
  if (manques.length === 0) return null;
  const motif = manques.join(", ");
  const dejaBloque = dues.some((d) => d.autofactureAttenteMotif);
  const ids = dues.map((d) => d.id);
  const base = { id: { in: ids }, statut: "due" as const, autofactureNumero: null };
  const nouvelles = await prisma.commissionApporteur.updateMany({
    where: { ...base, autofactureAttenteMotif: null },
    data: { autofactureAttenteMotif: motif, autofactureAttenteDepuis: maintenant },
  });
  // Ce qui manque a changé (une donnée complétée, une autre encore absente) : le motif suit.
  await prisma.commissionApporteur.updateMany({
    where: { ...base, autofactureAttenteMotif: { not: motif } },
    data: { autofactureAttenteMotif: motif },
  });
  const premierBlocage = nouvelles.count > 0 && !dejaBloque;
  if (premierBlocage) {
    try {
      const nom = [decryptPii(fiche.prenom), decryptPii(fiche.nom)].filter(Boolean).join(" ");
      await alerterAttente({ apporteurId, nom: nom || "un apporteur", motif, ids, maintenant });
    } catch (err) {
      signalerErreurReseau("autofacture en attente : alerte interne", err);
    }
  }
  return `Autofacture en attente : il manque ${motif}. Complétez la fiche de l'apporteur ; l'autofacture partira d'elle-même au passage suivant (toutes les heures).`;
}

async function alerterAttente(e: {
  apporteurId: string;
  nom: string;
  motif: string;
  ids: readonly string[];
  maintenant: Date;
}): Promise<void> {
  const jobId = jobIdAlerteAttente(e.apporteurId, e.ids[0]!);
  if (await dejaEnvoye(jobId)) return;
  await enqueueEmail(
    "qualiopi-alerte-interne",
    destinataireAlertesInternes(),
    "fr",
    {
      niveau: "important",
      code: "apporteur_autofacture_en_attente",
      titre: `Autofacture en attente : ${e.nom}`,
      message: `L'autofacture de ${e.nom} ne peut pas être établie : il manque ${e.motif}. La commission reste due. Complétez sa fiche dans la console : l'autofacture partira d'elle-même au passage suivant (toutes les heures).`,
      cibleType: "ApporteurReseau",
      cibleId: e.apporteurId,
      createdAt: e.maintenant.toLocaleDateString("fr-FR"),
      rubrique: "apporteurs",
      chemin: `apporteurs/${e.apporteurId}`,
    },
    { jobId, entityType: "ApporteurReseau", entityId: e.apporteurId },
  );
}

/** Alerte interne « À virer », une seule fois par autofacture. */
export async function alerterAVirer(e: {
  apporteurId: string;
  nom: string;
  numero: string;
  totalCents: number;
  emission: Date;
  /** Date du paiement intégral du client (le délai de 30 jours court de là). */
  paiementIntegral?: Date | null;
  /** L'échéance déjà calculée pour la pièce (contrat 2.13 compris). */
  echeanceContrat?: Date | null;
  /** Échéance figée sur la pièce (art. 5.4) : elle prime sur le calcul. */
  echeanceFigee?: Date | null;
  /** Régime de TVA de la pièce : dit si la somme est « TVA comprise » ou « sans TVA ». */
  regimeTva?: "assujetti" | "franchise_293b" | null;
}): Promise<boolean> {
  const jobId = jobIdAlerteAutofacture(e.numero);
  if (await dejaEnvoye(jobId)) return false;
  const objectif = dateFr(objectifVirement(e.emission));
  const echeance = dateFr(
    e.echeanceFigee ?? e.echeanceContrat ?? echeancePaiement(e.emission, e.paiementIntegral),
  );
  const nom = e.nom || "un apporteur";
  const r = await enqueueEmail(
    "qualiopi-alerte-interne",
    destinataireAlertesInternes(),
    "fr",
    {
      niveau: "important",
      code: "apporteur_autofacture_a_virer",
      titre: `À virer : ${euros(e.totalCents)} à ${nom}`,
      message: `À virer : ${euros(e.totalCents)} à ${nom} (${e.regimeTva === "assujetti" ? "TVA comprise" : e.regimeTva === "franchise_293b" ? "sans TVA, franchise 293 B" : "TVA comprise si l'apporteur la facture"}) avant le ${objectif} (objectif de virement). Échéance de paiement : ${echeance}. Autofacture ${e.numero} envoyée à l'apporteur ; une fois le virement fait, cliquez « Virement fait » dans les commissions.`,
      cibleType: "ApporteurReseau",
      cibleId: e.apporteurId,
      createdAt: e.emission.toLocaleDateString("fr-FR"),
      rubrique: "apporteurs",
      chemin: `apporteurs/${e.apporteurId}`,
    },
    { jobId, entityType: "ApporteurReseau", entityId: e.apporteurId },
  );
  return r.enqueued === true;
}

export interface BilanFacturation {
  autofactures: number;
  commissions: number;
  ecartees: number;
  erreurs: number;
}

/**
 * L'étape « autofacturation » : une autofacture par apporteur ayant des commissions dues pas encore
 * facturées. Une étape en échec pour un apporteur n'empêche pas les autres.
 */
export async function facturerCommissionsDues(
  maintenant: Date = new Date(),
): Promise<BilanFacturation> {
  const bilan: BilanFacturation = { autofactures: 0, commissions: 0, ecartees: 0, erreurs: 0 };
  const g = await prisma.commissionApporteur.groupBy({
    by: ["apporteurId"],
    where: {
      statut: "due",
      autofactureNumero: null,
      montantCents: { not: null },
      AND: HORS_FACTURE_APPORTEUR,
      ...(await horsLitige()),
    },
  });
  for (const x of g) {
    try {
      const r = await facturerApporteur(x.apporteurId, maintenant);
      if (r.ok) {
        bilan.autofactures += 1;
        bilan.commissions += r.commissions;
      } else {
        bilan.ecartees += 1;
      }
    } catch (err) {
      bilan.erreurs += 1;
      signalerErreurReseau("autofacturation", err);
    }
  }
  // Versement mensuel : une reprise apparue après l'émission est déduite avant le virement.
  try {
    await imputerReprisesSurPiecesEmises(undefined, maintenant);
  } catch (err) {
    signalerErreurReseau("reprise en attente : imputation", err);
  }
  // 3-G2 : après la facturation, l'entreprise de l'apporteur est relue pour les virements qui
  // attendent. Jamais bloquant, ni pour le passage ni pour le virement.
  try {
    await signalerEntreprisesFermeesAvantVirement(maintenant);
  } catch (err) {
    signalerErreurReseau("entreprise fermée avant virement : contrôle", err);
  }
  return bilan;
}

// ── La reprise en attente est déduite du virement (versement mensuel) ────

export function jobIdAlerteRepriseDeduite(numeroAvoir: string): string {
  return `apporteur-reprise-deduite-${numeroAvoir}`;
}

/**
 * Versement mensuel : une reprise qu'aucune pièce ne porte encore est déduite d'une autofacture
 * émise et pas encore virée (art. 12.4), avec son avoir, au lieu d'attendre la facture suivante.
 * Même règle qu'à l'émission : une reprise plus forte que la facture la solde sans virement et le
 * reste attend. Une reprise imputée porte son mois : elle n'est JAMAIS déduite deux fois. Rend le
 * nombre de reprises imputées. Versement mensuel éteint : rien n'est lu ni écrit.
 */
export async function imputerReprisesSurPiecesEmises(
  apporteurId?: string,
  maintenant: Date = new Date(),
): Promise<number> {
  if (!versementMensuelActif() || !(await piecesFigeesDisponible())) return 0;
  const enAttente = await prisma.commissionApporteur.groupBy({
    by: ["apporteurId"],
    where: { ...REPRISE_LIBRE, ...(apporteurId ? { apporteurId } : {}) },
  });
  if (enAttente.length === 0) return 0;
  const virements = await lireVirementsAFaire();
  const sousAccord = await piecesSousAccord(virements.map((v) => v.numero));
  let imputees = 0;
  for (const x of enAttente) {
    // Jamais sur une facture reçue de la personne, ni sur une pièce à ne pas virer.
    const pieces = virements
      .filter(
        (v) =>
          v.apporteurId === x.apporteurId &&
          !v.numero.startsWith(PREFIXE_FACTURE_RECUE) &&
          !sousAccord.has(v.numero) &&
          !v.facturesNonCouvertes,
      )
      .sort((a, b) => a.emissionAt.getTime() - b.emissionAt.getTime());
    for (const v of pieces) {
      try {
        imputees += await imputerSurUnePiece(x.apporteurId, v.numero, maintenant);
      } catch (err) {
        signalerErreurReseau("reprise en attente : imputation avant virement", err);
      }
    }
  }
  return imputees;
}

/** Une reprise que rien ne porte encore : ni facture, ni mois, ni versement. */
const REPRISE_LIBRE = {
  statut: "reprise",
  verseeAt: null,
  releveMois: null,
  autofactureNumero: null,
  montantCents: { not: null },
} as const;

async function imputerSurUnePiece(
  apporteurId: string,
  facture: string,
  maintenant: Date,
): Promise<number> {
  const select = { id: true, montantCents: true, palier: true, avoirNumero: true } as const;
  const lireLibres = () =>
    prisma.commissionApporteur.findMany({
      where: { apporteurId, ...REPRISE_LIBRE },
      select,
      orderBy: { creeAt: "asc" },
    });
  let libres = await lireLibres();
  if (libres.length === 0) return 0;

  const hors = await horsLitige();
  const examen = await examenDisponible();
  const etat = examen ? await etatExamenPresentations(prisma) : null;
  const retenues = etat ? [...etat.nonRetenues, ...etat.enExamen] : [];
  const sansAvoirsEnAttente = await horsAvoirsDesLignesEnAttente(prisma, apporteurId, retenues);
  const [dues, dejaSurLaPiece] = await Promise.all([
    prisma.commissionApporteur.findMany({
      where: {
        apporteurId,
        autofactureNumero: facture,
        statut: "due",
        montantCents: { not: null },
        ...hors,
        ...filtreHorsExamen(retenues),
      },
      select: { id: true, montantCents: true, presentationId: true },
    }),
    prisma.commissionApporteur.findMany({
      where: {
        apporteurId,
        autofactureNumero: facture,
        statut: "reprise",
        verseeAt: null,
        montantCents: { not: null },
        ...sansAvoirsEnAttente,
      },
      select,
    }),
  ]);
  if (dues.length === 0) return 0;

  const origines = await originesDesReprises([...libres, ...dejaSurLaPiece]);
  const pieceDe = (c: (typeof libres)[number]) => c.avoirNumero ?? origines.get(c.id)?.numero ?? "";
  const regimes = await regimesDesPieces(
    [facture, ...[...libres, ...dejaSurLaPiece].map(pieceDe)].filter((n) => n !== ""),
  );
  const fiche = (await regimeApplicableAu(apporteurId, jourParis(maintenant))).regimeTva;
  const regimeFacture = regimes.has(facture) ? regimes.get(facture)! : fiche;
  const regimeDe = (n: string) => (regimes.has(n) ? regimes.get(n)! : regimeFacture);
  const duesCents = dues.map((d) => d.montantCents ?? 0);
  const pourLeCalcul = (c: (typeof libres)[number], scindable: boolean) => ({
    ...c,
    scindable,
    piece: c.avoirNumero ? `avoir:${c.avoirNumero}` : pieceDe(c) || `?${c.id}`,
    regime: regimeDe(pieceDe(c)),
  });
  // Les avoirs déjà établis d'abord, jamais scindés ; les reprises sans avoir ensuite.
  const toutes = [
    ...dejaSurLaPiece.map((c) => pourLeCalcul(c, false)),
    ...libres.filter((c) => !!c.avoirNumero).map((c) => pourLeCalcul(c, false)),
    ...libres.filter((c) => !c.avoirNumero).map((c) => pourLeCalcul(c, true)),
  ];
  const compensation = compensationDeclenchee(regimeFacture, duesCents, toutes);
  if (compensation) {
    const plan = planCompensation(regimeFacture, duesCents, toutes);
    // Un avoir déjà établi plus fort que la facture : il attend une facture plus grande.
    if (plan && "bloque" in plan) return 0;
    // `null` : les reprises égalent la facture au centime près, elles la soldent en entier.
    if (plan) {
      if (plan.scinder && !(await scinderReprise(plan.scinder))) return 0;
      const garder = new Set([...plan.imputees, ...(plan.scinder ? [plan.scinder.id] : [])]);
      libres = (await lireLibres()).filter((c) => garder.has(c.id));
    }
  }
  if (libres.length === 0) return 0;

  // Un avoir neuf par autofacture d'origine, comme à l'émission.
  const groupes = grouperReprises(
    libres.filter((c) => !c.avoirNumero) as unknown as LigneAFacturer[],
    origines,
  );
  const dejaEmises = libres.filter((c) => !!c.avoirNumero);
  const annee = Number(moisParis(maintenant).slice(0, 4));
  const numeros = groupes.length ? await allouerNumerosAutofacture(annee, groupes.length) : [];
  const tentative = randomUUID().slice(0, 8);
  const pdfs: Array<Awaited<ReturnType<typeof genererPdfAutofacture>>> = [];
  for (const [i, g] of groupes.entries()) {
    pdfs.push(
      await genererPdfAutofacture({
        tentative,
        apporteurId,
        numero: numeros[i]!,
        periodeLibelle: `reprise de commissions au ${dateFr(maintenant)}`,
        commissionIds: g.lignes.map((c) => c.id),
        totalCents: -g.lignes.reduce((s, c) => s + (c.montantCents ?? 0), 0),
        maintenant,
        avoir: {
          factureInitiale: g.origine || "non retrouvée",
          dateFactureInitiale: g.emission ? dateFr(g.emission) : null,
          imputation: `déduit du virement de l'autofacture N° ${facture}`,
        },
      }),
    );
  }
  const etablis = pdfs.filter((p): p is NonNullable<typeof p> => !!p);
  if (etablis.length !== groupes.length) {
    await supprimerPdfTentatives(pdfs);
    return 0;
  }

  // Ce qu'il resterait à virer sur la pièce, avoirs comptés pièce par pièce comme sur les PDF.
  const parAvoir = new Map<string, number[]>();
  for (const c of [...dejaSurLaPiece, ...dejaEmises]) {
    const n = c.avoirNumero ?? `?${c.id}`;
    parAvoir.set(n, [...(parAvoir.get(n) ?? []), Math.abs(c.montantCents ?? 0)]);
  }
  const reste =
    totalTtcPieceCents(regimeFacture, duesCents) -
    [...parAvoir].reduce((s, [n, m]) => s + totalTtcPieceCents(regimeDe(n), m), 0) -
    etablis.reduce((s, p) => s + p.totalTtcCents, 0);
  if (reste < 0) {
    await supprimerPdfTentatives(pdfs);
    signalerErreurReseau(
      "reprise en attente : net négatif après arrondi",
      new Error(`autofacture ${facture}`),
    );
    return 0;
  }
  const solde = compensation && reste === 0;

  try {
    await prisma.$transaction(
      async (tx) => {
        if (numeros.length) await verrouillerSerieAutofacture(tx, numeros);
        if (examen) {
          await verrouillerDemandes(
            tx,
            dues.flatMap((c) => (c.presentationId ? [c.presentationId] : [])),
          );
        }
        // Lignes tenues : un « Virement fait » ou un autre passage au même instant est attendu.
        const ids = [...dues, ...dejaSurLaPiece, ...libres].map((c) => c.id);
        await tx.$queryRaw`SELECT id FROM "commissions_apporteur" WHERE id = ANY(${ids}::uuid[]) ORDER BY id FOR UPDATE`;
        const encore = await tx.commissionApporteur.count({
          where: {
            id: { in: dues.map((c) => c.id) },
            statut: "due",
            autofactureNumero: facture,
            verseeAt: null,
            ...hors,
          },
        });
        if (encore !== dues.length) throw new Error("La pièce a changé : réessai.");
        const commun = {
          releveMois: moisParis(maintenant),
          autofactureNumero: facture,
          autofactureEmiseAt: maintenant,
          ...(solde ? { verseeAt: maintenant } : {}),
        };
        let ecrites = 0;
        for (const [i, g] of groupes.entries()) {
          for (const c of g.lignes) {
            const r = await tx.commissionApporteur.updateMany({
              where: { id: c.id, ...REPRISE_LIBRE, montantCents: c.montantCents },
              data: { ...commun, avoirNumero: numeros[i]! },
            });
            ecrites += r.count;
          }
        }
        for (const c of dejaEmises) {
          const r = await tx.commissionApporteur.updateMany({
            where: { id: c.id, ...REPRISE_LIBRE, avoirNumero: c.avoirNumero },
            data: commun,
          });
          ecrites += r.count;
        }
        if (ecrites !== libres.length) throw new Error("Les reprises ont changé : réessai.");
        for (const [i, g] of groupes.entries()) {
          const p = etablis[i]!;
          await figerPiece(tx, {
            numero: numeros[i]!,
            apporteurId,
            genre: "avoir",
            regimeTva: p.regimeTva,
            numeroTva: p.numeroTva,
            totalHtCents: p.totalHtCents,
            totalTvaCents: p.totalTvaCents,
            totalTtcCents: p.totalTtcCents,
            factureRectifiee: g.origine || null,
            emiseAt: maintenant,
          });
        }
        if (solde) {
          await tx.commissionApporteur.updateMany({
            where: { id: { in: dues.map((c) => c.id) }, statut: "due" },
            data: { statut: "versee", verseeAt: maintenant },
          });
          await tx.commissionApporteur.updateMany({
            where: { id: { in: dejaSurLaPiece.map((c) => c.id) }, verseeAt: null },
            data: { verseeAt: maintenant },
          });
        }
      },
      { timeout: 15_000 },
    );
  } catch (err) {
    await supprimerPdfTentatives(pdfs);
    throw err;
  }

  for (const [i, p] of etablis.entries()) await publierPdfApresCommit([p], numeros[i]!);
  // Aucun modèle d'e-mail ne porte ces avoirs seuls : l'équipe les envoie à la main.
  for (const n of numeros) {
    await alerteInterne({
      jobId: jobIdAlerteRepriseDeduite(n),
      code: "apporteur_reprise_deduite_a_envoyer",
      titre: `Avoir ${n} à envoyer à l'apporteur`,
      message: `Une reprise en attente est déduite du virement de l'autofacture ${facture} (avoir ${n})${solde ? " : cette facture est soldée, rien à virer" : " : relisez le montant avant de virer"}. Aucun e-mail n'est parti : envoyez l'avoir à l'apporteur, à la main.`,
      cibleType: "ApporteurReseau",
      cibleId: apporteurId,
      niveau: "important",
      maintenant,
    });
  }
  return libres.length;
}

// ── Entreprise fermée entre l'autofacture et le virement (3-G2) ──────────

export function jobIdAlerteEntrepriseFermee(apporteurId: string, siren: string): string {
  return `apporteur-entreprise-fermee-${apporteurId}-${siren}`;
}

/**
 * Relit au registre l'entreprise des apporteurs dont une autofacture attend son virement. Fermée ou
 * introuvable : UNE alerte interne (clé = apporteur + SIREN ; « introuvable » est tu quand le
 * justificatif d'immatriculation a été validé sur pièce). Rien
 * n'est écrit sur les commissions : le virement n'est pas bloqué. Registre muet : on redemandera.
 * Rend le nombre d'alertes émises.
 */
export async function signalerEntreprisesFermeesAvantVirement(
  maintenant: Date = new Date(),
): Promise<number> {
  const lignes = await prisma.commissionApporteur.findMany({
    where: {
      statut: "due",
      autofactureNumero: { not: null },
      montantCents: { not: null },
      // Une ligne suspendue n'attend pas son virement.
      ...(await horsLitige()),
    },
    select: {
      apporteurId: true,
      autofactureNumero: true,
      apporteur: { select: { siren: true, prenom: true, nom: true } },
    },
    orderBy: { autofactureNumero: "asc" },
  });
  const parApporteur = new Map<string, (typeof lignes)[number]>();
  for (const l of lignes) if (!parApporteur.has(l.apporteurId)) parApporteur.set(l.apporteurId, l);
  let alertes = 0;
  for (const [apporteurId, l] of parApporteur) {
    try {
      const siren = l.apporteur.siren;
      const numero = l.autofactureNumero!;
      if (!siren) continue;
      const jobId = jobIdAlerteEntrepriseFermee(apporteurId, siren);
      if (await dejaEnvoye(jobId)) continue;
      const r = await etatAuRegistre(siren, maintenant);
      if (!r.ok && r.raison === "indisponible") continue;
      if (r.ok && r.entreprise.active) continue;
      if (!r.ok && (await justificatifsImmatriculationConformes([apporteurId])).has(apporteurId))
        continue;
      const constat = r.ok ? "indiquée fermée" : "introuvable";
      const nom =
        [decryptPii(l.apporteur.prenom), decryptPii(l.apporteur.nom)].filter(Boolean).join(" ") ||
        "un apporteur";
      const ficheConsole = `apporteurs/${apporteurId}`;
      const partie = await alerteInterne({
        jobId,
        code: "apporteur_entreprise_fermee_avant_virement",
        titre: `Entreprise ${constat} avant virement : ${nom}`,
        message: `L'entreprise de ${nom} est ${constat} au registre public alors que l'autofacture ${numero} attend son virement. Rien n'est bloqué : demandez un justificatif avant de virer.`,
        cibleType: "ApporteurReseau",
        cibleId: apporteurId,
        chemin: ficheConsole,
        maintenant,
      });
      if (partie) alertes += 1;
    } catch (err) {
      signalerErreurReseau("entreprise fermée avant virement : alerte", err);
    }
  }
  return alertes;
}

// ── Encaissement rejeté (3-G3) ───────────────────────────────────────────

/**
 * ABSENT = ÉTEINT : allumé SEULEMENT si `APPORTEUR_ENCAISSEMENT_REJETE_ENABLED` vaut exactement
 * "true". Lu à chaque appel. Site (geste de la console, virement) ET worker.
 */
export function encaissementRejeteActif(): boolean {
  return process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED === "true";
}

export { PREFIXE_MOTIF_ENCAISSEMENT_REJETE };
export const MOTIF_REJET_MIN = 10;

/** Lignes qui ne sont ni versées ni reprises : celles qu'un rejet suspend. */
const SUSPENDABLES_APRES_REJET = ["a_qualifier", "due", "en_attente_vigilance"] as const;

/** Les factures de la même commande (même devis), sinon la facture seule. */
async function facturesDeLaMemeCommande(
  db: Pick<typeof prisma, "factureFormation">,
  factureIds: readonly string[],
): Promise<Array<{ id: string; devisId: string | null }>> {
  if (factureIds.length === 0) return [];
  const cles = await db.factureFormation.findMany({
    where: { id: { in: [...factureIds] } },
    select: { id: true, devisId: true },
  });
  const devis = [...new Set(cles.map((f) => f.devisId).filter((d): d is string => !!d))];
  const autres = devis.length
    ? await db.factureFormation.findMany({
        where: { devisId: { in: devis }, avoirDeId: null },
        select: { id: true, devisId: true },
      })
    : [];
  return [...new Map([...cles, ...autres].map((f) => [f.id, f])).values()];
}

/** La facture, ses encaissements et ses avoirs : le dû net et ce qui est réellement encaissé. */
async function etatEncaissement(
  db: Pick<typeof prisma, "factureFormation" | "payment">,
  factureId: string,
) {
  const facture = await db.factureFormation.findUnique({
    where: { id: factureId },
    select: {
      numero: true,
      statut: true,
      montantHtCents: true,
      montantTtcCents: true,
      montantTvaCents: true,
      paidAt: true,
      devisId: true,
    },
  });
  if (!facture) return null;
  const [avoirs, paiements] = await Promise.all([
    db.factureFormation.findMany({
      where: { avoirDeId: factureId, statut: { not: "annulee" } },
      select: { montantHtCents: true, montantTtcCents: true, montantTvaCents: true },
    }),
    db.payment.findMany({
      where: { factureFormationId: factureId },
      select: { amountCents: true, status: true, paidAt: true },
    }),
  ]);
  const reussis = paiements.filter((p) => p.status === "succeeded");
  const encaisseCents = reussis.reduce((s, p) => s + p.amountCents, 0);
  const duNetCents = avoirs.reduce((s, a) => s + ttcCents(a), ttcCents(facture));
  const htNetCents = avoirs.reduce((s, a) => s + a.montantHtCents, facture.montantHtCents);
  return {
    numero: facture.numero,
    statut: facture.statut,
    encaisseCents,
    devisId: facture.devisId,
    paidAt: facture.paidAt,
    /** Jour où les encaissements QUI RESTENT ont soldé la facture. */
    soldeLe: dateDeSolde(reussis, duNetCents),
    // Tout annulé par avoir : plus rien à encaisser.
    couverte: htNetCents <= 0 || encaisseCents >= duNetCents,
    avecRejet: paiements.some((p) => p.status === "failed"),
  };
}

/**
 * Le statut « payée » n'est plus cru seul (3-G3) : avant un versement, les encaissements des
 * commandes des lignes à verser sont relus. Rend les numéros des factures qui ne sont pas couvertes :
 * marquées payées sans les encaissements, ou rouvertes après un rejet.
 */
async function facturesNonEncaissees(factureIds: readonly string[]): Promise<string[]> {
  const membres = await facturesDeLaMemeCommande(prisma, factureIds);
  const numeros: string[] = [];
  // Par commande : ce qui est vraiment encaissé. Tout annulé par avoir sans un euro reçu = rien à verser.
  const parCommande = new Map<string, { encaisseCents: number; numeros: string[] }>();
  for (const m of membres) {
    const e = await etatEncaissement(prisma, m.id);
    if (!e || e.statut === "brouillon" || e.statut === "annulee") continue;
    const cle = e.devisId ?? m.id;
    const cur = parCommande.get(cle) ?? { encaisseCents: 0, numeros: [] };
    cur.encaisseCents += e.encaisseCents;
    cur.numeros.push(e.numero);
    parCommande.set(cle, cur);
    if (!e.couverte && (e.statut === "payee" || e.avecRejet)) numeros.push(e.numero);
  }
  for (const c of parCommande.values()) if (c.encaisseCents <= 0) numeros.push(...c.numeros);
  return [...new Set(numeros)].sort();
}

/**
 * Les factures client derrière des lignes à verser. Un COMPLÉMENT porte un identifiant au hasard :
 * sa vraie facture est celle de sa ligne d'origine.
 */
async function facturesDerriere(
  lignes: ReadonlyArray<{ activite: string; factureId: string; palier: string | null }>,
): Promise<string[]> {
  const origines = lignes.flatMap((l) =>
    (l.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT)
      ? [l.palier!.slice(PREFIXE_PALIER_COMPLEMENT.length)]
      : [],
  );
  const lues = origines.length
    ? await prisma.commissionApporteur.findMany({
        where: { id: { in: origines } },
        select: { activite: true, factureId: true },
      })
    : [];
  return facturesClientDesLignes([...lignes, ...lues]);
}

export interface EncaissementRejetable {
  paymentId: string;
  factureNumero: string;
  client: string;
  montantCents: number;
  paidAt: Date | null;
  mode: string | null;
}

/** Les encaissements réussis des commandes qui portent une commission (les plus récents d'abord). */
export async function lireEncaissementsRejetables(): Promise<EncaissementRejetable[]> {
  const lignes = await prisma.commissionApporteur.findMany({
    where: { statut: { not: "annulee" } },
    select: { activite: true, factureId: true },
    orderBy: { creeAt: "desc" },
    take: 500,
  });
  const membres = await facturesDeLaMemeCommande(prisma, facturesClientDesLignes(lignes));
  if (membres.length === 0) return [];
  const paiements = await prisma.payment.findMany({
    where: { factureFormationId: { in: membres.map((m) => m.id) }, status: "succeeded" },
    select: {
      id: true,
      amountCents: true,
      paidAt: true,
      mode: true,
      factureFormation: { select: { numero: true, destinataireNom: true } },
    },
    orderBy: { paidAt: "desc" },
    take: 100,
  });
  return paiements.map((p) => ({
    paymentId: p.id,
    factureNumero: p.factureFormation?.numero ?? "",
    client: p.factureFormation?.destinataireNom ?? "",
    montantCents: p.amountCents,
    paidAt: p.paidAt,
    mode: p.mode,
  }));
}

export type ResultatRejet =
  | { ok: true; message: string; factureRouverte: boolean; suspendues: number; versees: number }
  | { ok: false; message: string };

/**
 * Un encaissement a été annulé par la banque (chèque rejeté) : il passe en échec, la facture est
 * rouverte si elle n'est plus couverte, et les commissions non versées de la commande sont
 * suspendues. Rien n'est supprimé ni envoyé. Deux clics = un geste : seul un encaissement encore
 * « réussi » est pris, sous verrou de la facture.
 */
export async function rejeterEncaissement(e: {
  paymentId: string;
  motif: string;
  acteurId: string;
  maintenant?: Date;
}): Promise<ResultatRejet> {
  if (!encaissementRejeteActif()) return { ok: false, message: "Ce geste est éteint." };
  const motif = e.motif.trim().slice(0, 200);
  if (motif.length < MOTIF_REJET_MIN)
    return { ok: false, message: `Indiquez le motif (${MOTIF_REJET_MIN} caractères au moins).` };
  const maintenant = e.maintenant ?? new Date();
  const lu = await prisma.payment.findUnique({
    where: { id: e.paymentId },
    select: { factureFormationId: true },
  });
  const factureId = lu?.factureFormationId;
  if (!factureId) return { ok: false, message: "Encaissement introuvable." };
  if (!(await litigeDisponible()))
    return { ok: false, message: "La suspension n'est pas disponible : rien n'est fait." };

  return prisma.$transaction(
    async (tx): Promise<ResultatRejet> => {
      // Même verrou que l'encaissement et l'avoir : ces gestes passent l'un après l'autre.
      await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id = ${factureId}::uuid FOR UPDATE`;
      const membres = await facturesDeLaMemeCommande(tx, [factureId]);
      const commande = { factureId: { in: membres.map((m) => m.id) } };
      if ((await tx.commissionApporteur.count({ where: commande })) === 0)
        return { ok: false, message: "Aucune commission d'apporteur sur cette commande." };
      const pris = await tx.payment.updateMany({
        where: { id: e.paymentId, status: "succeeded" },
        data: { status: "failed", failedAt: maintenant, failureReason: motif },
      });
      if (pris.count !== 1)
        return { ok: false, message: "Cet encaissement est déjà annulé : rien n'a changé." };
      const etat = (await etatEncaissement(tx, factureId))!;
      let factureRouverte = false;
      if (!etat.couverte) {
        const data = { paidAt: null };
        const where = { id: factureId, statut: { in: ["payee", "partiellement_payee"] } } as const;
        // En littéraux (cliquet des écrivains) : une réouverture n'est pas une nouvelle émission.
        const u =
          etat.encaisseCents > 0
            ? await tx.factureFormation.updateMany({
                where: { ...where, statut: { in: [...where.statut.in] } },
                data: { ...data, statut: "partiellement_payee" },
              })
            : await tx.factureFormation.updateMany({
                where: { ...where, statut: { in: [...where.statut.in] } },
                data: { ...data, statut: "en_retard" },
              });
        factureRouverte = u.count === 1;
      }
      // Encore couverte, mais soldée plus TARD que ne le disait l'encaissement rejeté : la date suit
      // (elle fixe le délai du virement et le compte des challenges). Jamais avancée.
      if (etat.couverte && etat.soldeLe && etat.paidAt && etat.soldeLe > etat.paidAt)
        await tx.factureFormation.update({
          where: { id: factureId },
          data: { paidAt: etat.soldeLe },
        });
      let suspendues = 0;
      if (!etat.couverte) {
        // Avec la commande : ses compléments, et les primes de challenge qui comptent ces factures.
        const lignes = await tx.commissionApporteur.findMany({
          where: commande,
          select: { id: true, apporteurId: true },
        });
        const ids = new Set(membres.map((m) => m.id));
        const primes = await tx.challengePrime.findMany({
          where: {
            apporteurId: { in: [...new Set(lignes.map((l) => l.apporteurId))] },
            commissionId: { not: null },
          },
          select: { id: true, commissionId: true, preuves: true },
        });
        const primesTouchees = primes.flatMap((p) =>
          Array.isArray(p.preuves) &&
          (p.preuves as Array<{ factureId?: string; factureCleId?: string } | null>).some(
            (x) => ids.has(x?.factureId ?? "") || ids.has(x?.factureCleId ?? ""),
          )
            ? [p]
            : [],
        );
        // Une prime à plusieurs niveaux a une commission par versement : toutes sont suspendues.
        const complements = primesTouchees.length
          ? await tx.challengePrimeVersement.findMany({
              where: {
                primeId: { in: primesTouchees.map((p) => p.id) },
                statut: { in: [...STATUTS_VERSEMENT_ENGAGE] },
                commissionId: { not: null },
              },
              select: { commissionId: true },
            })
          : [];
        const sommesTouchees = [...primesTouchees, ...complements].map((x) => x.commissionId!);
        const u = await tx.commissionApporteur.updateMany({
          where: {
            OR: [
              commande,
              { palier: { in: lignes.map((l) => `${PREFIXE_PALIER_COMPLEMENT}${l.id}`) } },
              { id: { in: sommesTouchees }, activite: ACTIVITE_PRIME_CHALLENGE },
            ],
            litigeDepuis: null,
            statut: { in: [...SUSPENDABLES_APRES_REJET] },
          },
          data: {
            litigeDepuis: maintenant,
            litigeMotif: `${PREFIXE_MOTIF_ENCAISSEMENT_REJETE} ${motif}`.slice(0, 300),
          },
        });
        suspendues = u.count;
      }
      const versees = etat.couverte
        ? 0
        : await tx.commissionApporteur.count({ where: { ...commande, statut: "versee" } });
      await tx.activityLog.create({
        data: {
          adminUserId: e.acteurId,
          action: "facture_formation.encaissement_rejete",
          targetType: "facture_formation",
          targetId: factureId,
          changes: { paymentId: e.paymentId, motif, factureRouverte, suspendues, versees },
        },
      });
      return {
        ok: true,
        factureRouverte,
        suspendues,
        versees,
        message: etat.couverte
          ? `Encaissement annulé. La facture ${etat.numero} reste couverte par les autres encaissements : aucune commission n'est suspendue.`
          : `Encaissement annulé, facture ${etat.numero} rouverte, ${suspendues} commission(s) suspendue(s).` +
            (versees > 0
              ? ` ${versees} commission(s) déjà versée(s) : ne reprenez rien tant que le client peut repayer. S'il ne paie pas, faites l'avoir de la facture : la reprise suivra d'elle-même.`
              : "") +
            " Après le nouveau paiement, levez la suspension à la main.",
      };
    },
    { timeout: 15_000 },
  );
}

// ── « Virement fait » ────────────────────────────────────────────────────

const avoirsDe = (lignes: ReadonlyArray<{ avoirNumero: string | null }>): string[] => [
  ...new Set(lignes.map((l) => l.avoirNumero).filter((n): n is string => !!n)),
];

/**
 * Ce que dit le PDF : TTC de l'autofacture moins TTC de chaque avoir imputé, lus sur les pièces
 * FIGÉES. `null` quand une pièce n'a pas de total figé (reprise à la migration, rattrapage) ou
 * qu'une reprise sans avoir est comptée dans l'autofacture : la garde ne s'applique pas.
 */
function montantDesPdf(
  numero: string,
  lignes: ReadonlyArray<{ statut: string; avoirNumero: string | null }>,
  figeesFactures: Awaited<ReturnType<typeof piecesFigees>>,
  figeesAvoirs: Awaited<ReturnType<typeof piecesFigees>>,
): number | null {
  const f = figeesFactures.get(numero);
  if (!f || f.totalTtcCents === null) return null;
  let total = f.totalTtcCents;
  for (const l of lignes) {
    if (l.statut === "reprise" && !l.avoirNumero) return null;
  }
  for (const n of avoirsDe(lignes)) {
    const a = figeesAvoirs.get(n);
    if (!a || a.totalTtcCents === null) return null;
    total -= a.totalTtcCents;
  }
  return total;
}

/**
 * « Virement fait » : confirme que le virement est parti. Les commissions facturées (statut `due`,
 * `autofactureNumero` posé) passent `versee`, `verseeAt` = maintenant ; les reprises imputées à ces
 * autofactures portent la même date (elles viennent en déduction du versé de l'année, DAS2).
 * AUCUN PDF n'est généré ici.
 *
 * `numero` : une seule autofacture ; sans lui, toutes celles de l'apporteur. RATTRAPAGE : sans
 * `numero`, une commission `due` qui n'a jamais été facturée est d'abord facturée (ancien
 * comportement), pour qu'il n'y ait jamais de versement sans pièce.
 *
 * LOT 7 (changement de compte) :
 *  - REFUSÉ tant qu'une demande de changement de compte de cet apporteur est ouverte (gel calculé à
 *    la lecture, plan §4.2) ; table absente = comportement d'avant ;
 *  - le compte réellement payé est enregistré (empreinte + 4 derniers caractères, jamais l'IBAN) ;
 *    les 4 derniers caractères lus sur le RIB ouvert sont contrôlés (obligatoires interrupteur allumé,
 *    et pendant les 10 jours qui suivent une validation, avec le choix du compte).
 */
/** Un gel apparu pendant la transaction du versement : elle est annulée, rien n'est écrit. */
class GelPendantVersement extends Error {}

/**
 * Refus de `facturerApporteur` quand toutes les lignes à facturer attendent l'examen d'un appel. Seul refus que
 * `marquerVerse` (sans numéro) ne traite pas comme bloquant : les AUTRES pièces déjà émises restent à confirmer.
 */
export const MESSAGE_FACTURATION_EN_EXAMEN =
  "Aucune commission due à facturer : les commissions restantes attendent l'examen d'un appel.";

export async function marquerVerse(
  apporteurId: string,
  maintenant: Date = new Date(),
  /** Une facture, ou la liste EXACTE d'un versement du mois ; absent : toutes les factures émises. */
  numero?: string | readonly string[],
  compteSaisi: SaisieCompte & {
    acteurId?: string | undefined;
    /** Bouton Telegram « Payé » : refus si le total à verser n'est plus celui annoncé (en centimes). */
    montantAttenduCents?: number | undefined;
  } = {},
): Promise<{ ok: true; numeros: string[]; totalCents: number } | { ok: false; message: string }> {
  const apporteur = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: {
      id: true,
      prenom: true,
      nom: true,
      email: true,
      regimeTva: true,
      iban: true,
      siren: true,
    },
  });
  if (!apporteur) return { ok: false, message: "Apporteur introuvable." };

  // Gel (lot 7) : AVANT toute lecture de commission et avant le rattrapage de facturation ci-dessous.
  if ((await demandesQuiGelent([apporteurId], maintenant)).has(apporteurId)) {
    return { ok: false, message: MESSAGE_GEL };
  }
  const comptes = await lireComptesVirement(apporteurId, apporteur.iban, maintenant);
  const compte = trancherCompte(comptes, compteSaisi, changementIbanActif());
  if (!compte.ok) return compte;

  // Une reprise encore en attente est d'abord déduite : le montant affiché n'est alors plus le bon.
  // La facture REÇUE de la personne se vire telle quelle : aucune reprise n'y est imputée.
  // Une pièce établie sous un accord se vire de la même façon : seule, aucune reprise n'y est déduite.
  const seule =
    typeof numero === "string" &&
    (numero.startsWith(PREFIXE_FACTURE_RECUE) || (await piecesSousAccord([numero])).has(numero));
  if (!seule && versementMensuelActif()) {
    if ((await imputerReprisesSurPiecesEmises(apporteurId, maintenant)) > 0) {
      return { ok: false, message: "Le montant a changé, rechargez la page." };
    }
    // Rien n'a pu être déduit alors qu'une reprise attend : jamais un virement entier à la place.
    if (
      (await piecesFigeesDisponible()) &&
      (await prisma.commissionApporteur.count({ where: { apporteurId, ...REPRISE_LIBRE } })) > 0
    ) {
      return {
        ok: false,
        message:
          "Une reprise en attente n'a pas pu être déduite : rien n'est confirmé. Ne faites pas ce virement.",
      };
    }
  }

  // Examen de l'appel d'origine : ni versées (en examen), ni facturées ni versées (non retenues).
  const examen = await examenDisponible();
  const etat = examen ? await etatExamenPresentations(prisma) : null;
  const nonRetenues = [...(etat?.nonRetenues ?? [])];
  const retenues = etat ? [...etat.nonRetenues, ...etat.enExamen] : [];
  const liste = numero === undefined || typeof numero === "string" ? null : [...numero];
  const listeSousAccord = liste ? await piecesSousAccord(liste) : new Set<string>();
  if (
    liste &&
    (liste.length === 0 ||
      liste.some((n) => !n || n.startsWith(PREFIXE_FACTURE_RECUE) || listeSousAccord.has(n)))
  ) {
    return { ok: false, message: "Liste de factures refusée : rien n'est confirmé." };
  }
  const unSeul = typeof numero === "string" && numero ? numero : null;
  const filtreNumeros = liste ? { in: liste } : (unSeul ?? { not: null });

  if (!unSeul && !liste) {
    const sansPiece = await prisma.commissionApporteur.count({
      where: {
        apporteurId,
        statut: "due",
        autofactureNumero: null,
        montantCents: { not: null },
        ...(await horsLitige()),
        // Deux filtres `AND` : réunis à la main, l'un écraserait l'autre.
        AND: [...HORS_FACTURE_APPORTEUR, ...(filtreHorsExamen(nonRetenues).AND ?? [])],
      },
    });
    if (sansPiece > 0) {
      const f = await facturerApporteur(apporteurId, maintenant);
      // « Attendent l'examen » ne bloque pas la confirmation des pièces déjà émises ; toute autre erreur bloque.
      if (
        !f.ok &&
        f.message !== MESSAGE_FACTURATION_EN_EXAMEN &&
        f.message !== MESSAGE_PRIME_SANS_ACCORD
      )
        return f;
    }
  }

  // IMP-22 : sans SIREN, aucun virement (le SIREN actif est exigé à la signature, art. 5.4).
  if (!apporteur.siren) return { ok: false, message: "Sans SIREN, aucun virement." };

  // Seules les lignes SUSPENDUES (contestation écrite, art. 4.2 bis) restent à verser plus tard :
  // les autres lignes de l'autofacture sont versées (art. 5.4).
  const hors = await horsLitige();
  const aPart = unSeul || liste ? [] : [...(await piecesSousAccordDe(apporteurId))];
  const lireAVerser = async (db: Db, exclus: readonly string[]) => {
    const sansAvoirsEnAttente = await horsAvoirsDesLignesEnAttente(db, apporteurId, exclus);
    return db.commissionApporteur.findMany({
      where: {
        apporteurId,
        montantCents: { not: null },
        autofactureNumero: filtreNumeros,
        // Une facture REÇUE de la personne, ou établie sous un accord, se vire toujours seule, par son numéro.
        ...(unSeul || liste
          ? {}
          : {
              NOT:
                aPart.length === 0
                  ? { autofactureNumero: { startsWith: PREFIXE_FACTURE_RECUE } }
                  : [
                      { autofactureNumero: { startsWith: PREFIXE_FACTURE_RECUE } },
                      { autofactureNumero: { in: aPart } },
                    ],
            }),
        OR: [
          { statut: "due", ...hors, ...filtreHorsExamen(exclus) },
          { statut: "reprise", verseeAt: null, ...sansAvoirsEnAttente },
        ],
      },
      select: {
        id: true,
        presentationId: true,
        statut: true,
        activite: true,
        montantCents: true,
        autofactureNumero: true,
        avoirNumero: true,
      },
      orderBy: { creeAt: "asc" },
    });
  };

  const avant = await lireAVerser(prisma, retenues);
  const dues = avant.filter((c) => c.statut === "due");
  // Une facture de la liste qui n'a plus rien à virer : la liste affichée n'est plus la bonne.
  if (liste && liste.some((n) => !dues.some((c) => c.autofactureNumero === n))) {
    return { ok: false, message: "Le montant a changé, rechargez la page." };
  }
  if (dues.length === 0) {
    const suspendues = (await litigeDisponible())
      ? await prisma.commissionApporteur.count({
          where: {
            apporteurId,
            statut: "due",
            autofactureNumero: filtreNumeros,
            litigeDepuis: { not: null },
          },
        })
      : 0;
    const enAttente =
      suspendues === 0 && etat && etat.enExamen.size > 0
        ? await prisma.commissionApporteur.count({
            where: {
              apporteurId,
              statut: "due",
              autofactureNumero: filtreNumeros,
              presentationId: { in: [...etat.enExamen] },
            },
          })
        : 0;
    // Suspendue par un rejet de paiement : ce n'est pas une contestation du client.
    const rejetees =
      suspendues > 0
        ? await prisma.commissionApporteur.count({
            where: {
              apporteurId,
              statut: "due",
              autofactureNumero: filtreNumeros,
              litigeDepuis: { not: null },
              litigeMotif: { startsWith: PREFIXE_MOTIF_ENCAISSEMENT_REJETE },
            },
          })
        : 0;
    return {
      ok: false,
      message:
        rejetees > 0
          ? "Commission suspendue (paiement du client rejeté) : enregistrez le nouvel encaissement, puis levez la suspension."
          : suspendues > 0
            ? "Commission suspendue (contestation écrite du client, art. 4.2 bis) : levez d'abord la suspension avant de confirmer ce virement."
            : enAttente > 0
              ? MESSAGE_VERSEMENT_EN_ATTENTE
              : "Aucun virement à confirmer.",
    };
  }
  // 3-G3 : le statut « payée » n'est plus cru seul (interrupteur éteint : comme avant).
  if (encaissementRejeteActif()) {
    const facturesDesDues = await prisma.commissionApporteur.findMany({
      where: { id: { in: dues.map((c) => c.id) } },
      select: { activite: true, factureId: true, palier: true },
    });
    const manquantes = await facturesNonEncaissees(await facturesDerriere(facturesDesDues));
    if (manquantes.length > 0) {
      return {
        ok: false,
        message: `Les encaissements ne couvrent pas la facture client ${manquantes.join(", ")} : rien n'est versé. Enregistrez l'encaissement, ou signalez le rejet.`,
      };
    }
  }
  // TVA comprise pour un apporteur assujetti, calculée pièce par pièce comme sur les PDF ; une
  // autofacture dont des lignes sont suspendues est versée PAR COMPLÉMENT (`aVirerPartielCents`).
  const suspendues = await suspenduesParNumero(apporteurId, unSeul ?? undefined, retenues);
  const parFacture = new Map<string, typeof avant>();
  for (const c of avant) {
    const k = c.autofactureNumero ?? "";
    parFacture.set(k, [...(parFacture.get(k) ?? []), c]);
  }
  // Le régime de CHAQUE PIÈCE (figé à son émission) : le virement suit le PDF, jamais la fiche.
  // Sans pièce lue (table absente, pièce d'avant), repli sur la fiche : le comportement d'avant.
  // Les pièces émises sans ligne figée (ancien worker) sont figées d'abord, au régime du JOUR
  // D'ÉMISSION : le virement ne se règle jamais sur le régime d'aujourd'hui. Idempotent.
  // Figer AVANT les derniers refus (montant changé, compte, recalcul) est voulu et sans effet sur l'argent :
  // la pièce est déjà émise (son PDF existe), la figer n'écrit ni montant ni versement, seulement son régime
  // au jour d'émission, qu'un second appel retrouverait à l'identique ; un refus ultérieur ne change rien.
  // Une panne pendant ce rattrapage rend un refus, jamais une exception ; Sentry en est averti.
  try {
    await figerPiecesManquantes(apporteurId);
  } catch (err) {
    signalerErreurReseau("virement : rattrapage des pièces figées impossible", err);
    return {
      ok: false,
      message: "Aucun versement n'a été confirmé. Réessayez dans un instant.",
    };
  }
  const numerosDesPieces = avant
    .flatMap((c) => [c.autofactureNumero, c.avoirNumero])
    .filter((n): n is string => !!n);
  const regimes = await regimesDesPieces(numerosDesPieces);
  // Table présente mais régime d'une pièce toujours illisible : on ne devine pas, rien n'est écrit.
  if ((await piecesFigeesDisponible()) && numerosDesPieces.some((n) => !regimes.has(n))) {
    return {
      ok: false,
      message:
        "Le régime de TVA d'une des pièces de ce virement est illisible : rien n'est confirmé. Complétez le régime de TVA de l'apporteur, puis recommencez.",
    };
  }
  const figees = await piecesFigees([...parFacture.keys()].filter((k) => k !== ""));
  let total = 0;
  for (const [k, lignes] of parFacture) {
    const regimeFacture = regimes.has(k) ? regimes.get(k)! : apporteur.regimeTva;
    const p = aVirerPartielCents(
      {
        facture: regimeFacture,
        avoir: (n) => (regimes.has(n) ? regimes.get(n)! : regimeFacture),
      },
      lignes,
      suspendues.get(k) ?? [],
    );
    if (!p.partielPossible) {
      // Des lignes de cette pièce attendent l'examen d'un appel : c'est cela qu'il faut dire à l'équipe.
      const enExamen =
        etat && etat.enExamen.size > 0
          ? await prisma.commissionApporteur.count({
              where: {
                autofactureNumero: k,
                statut: "due",
                presentationId: { in: [...etat.enExamen] },
              },
            })
          : 0;
      return {
        ok: false,
        message:
          enExamen > 0
            ? MESSAGE_VERSEMENT_EN_ATTENTE
            : "Levez d'abord la suspension : les reprises dépassent les lignes à verser de cette autofacture.",
      };
    }
    // Garde « le virement suit le PDF » : sans ligne suspendue, le montant recalculé DOIT être celui
    // des pièces figées (autofacture moins avoirs). Jamais un virement différent du PDF.
    // Seulement si TOUTES les lignes de la pièce sont à verser ici : après un versement partiel
    // (une ligne suspendue puis levée), les lignes restantes ne valent plus le PDF entier.
    const autres = await prisma.commissionApporteur.count({
      where: { autofactureNumero: k, id: { notIn: lignes.map((l) => l.id) } },
    });
    const attendu =
      autres === 0 ? montantDesPdf(k, lignes, figees, await piecesFigees(avoirsDe(lignes))) : null;
    if ((suspendues.get(k) ?? []).length === 0 && attendu !== null && attendu !== p.totalCents) {
      signalerErreurReseau(
        "virement : le montant recalculé ne correspond pas au PDF",
        new Error(`autofacture ${k} : montant recalculé différent du PDF`),
      );
      return {
        ok: false,
        message: `Le montant recalculé ne correspond pas à l'autofacture N° ${k} : signalé, rien n'est confirmé.`,
      };
    }
    total += p.totalCents;
  }
  // Jamais de virement nul ou négatif (il ferait marquer des reprises déduites sans paiement).
  if (total <= 0) {
    return { ok: false, message: "Rien à virer : le total de ce virement n'est pas positif." };
  }
  if (compteSaisi.montantAttenduCents !== undefined && compteSaisi.montantAttenduCents !== total) {
    return {
      ok: false,
      message:
        "Le montant à virer a changé : rien n'est confirmé. Rechargez la page de la console.",
    };
  }
  const aVerser = avant;
  const numerosVerses = [
    ...new Set(aVerser.map((c) => c.autofactureNumero).filter((n): n is string => !!n)),
  ];
  // Preuve du compte payé : sondée AVANT la transaction (une table absente la ferait échouer).
  const preuve = compte.compte?.empreinte && (await tablePreuveDisponible()) ? compte.compte : null;
  // Compte lu mais aucune empreinte : `IBAN_EMPREINTE_SECRET` manque. Le virement est gardé, mais la
  // preuve du compte payé n'est pas écrite : on le signale (Sentry + journal), sans donnée personnelle.
  if (compte.compte && !compte.compte.empreinte) {
    console.warn(
      "[apporteurs] IBAN_EMPREINTE_SECRET absent : virement gardé, preuve du compte payé non écrite",
    );
    try {
      Sentry.captureMessage(
        "apporteurs : IBAN_EMPREINTE_SECRET absent, preuve du compte non écrite",
        { level: "warning", tags: { service: "apporteurs", etape: "virement-fait" } },
      );
    } catch {
      // Sentry muet : rien d'autre à faire.
    }
  }

  try {
    await prisma.$transaction(
      async (tx) => {
        // Seconde lecture du gel, DANS la transaction du versement : une demande ouverte entre le premier
        // contrôle et l'écriture est vue ici, et rien n'est écrit.
        if ((await demandesQuiGelent([apporteurId], new Date(), tx)).has(apporteurId)) {
          throw new GelPendantVersement();
        }
        // Examen : verrou partagé des demandes concernées, PUIS relecture (cf. facturerApporteur).
        let retenuesTx: string[] = [];
        if (examen) {
          await verrouillerDemandes(
            tx,
            avant.flatMap((c) => (c.presentationId ? [c.presentationId] : [])),
          );
          const e = await etatExamenDansTransaction(tx);
          retenuesTx = [...e.nonRetenues, ...e.enExamen];
        }
        // Verrou des lignes AVANT la relecture : un avoir écrit au même instant est attendu, puis vu.
        if (versementMensuelActif()) {
          await tx.$queryRaw`SELECT id FROM "commissions_apporteur" WHERE id = ANY(${dues.map((c) => c.id)}::uuid[]) ORDER BY id FOR UPDATE`;
        }
        const lues = await lireAVerser(tx, retenuesTx);
        const memes =
          lues.length === avant.length &&
          lues.every((c, i) => c.id === avant[i]!.id && c.montantCents === avant[i]!.montantCents);
        if (!memes)
          throw new Error("Les commissions ont changé pendant la confirmation : recommence.");
        const v = await tx.commissionApporteur.updateMany({
          where: {
            id: { in: dues.map((c) => c.id) },
            statut: "due",
            ...hors,
            ...filtreHorsExamen(retenuesTx),
          },
          data: { statut: "versee", verseeAt: maintenant },
        });
        const r = await tx.commissionApporteur.updateMany({
          where: {
            id: { in: aVerser.filter((c) => c.statut === "reprise").map((c) => c.id) },
            statut: "reprise",
            verseeAt: null,
          },
          data: { verseeAt: maintenant },
        });
        if (v.count + r.count !== aVerser.length)
          throw new Error("Les commissions ont changé pendant la confirmation : recommence.");
        if (preuve) {
          await ecrirePreuveDeCompte(tx, {
            apporteurId,
            numeros: numerosVerses,
            verseAt: maintenant,
            compte: { fin4: preuve.fin4, empreinte: preuve.empreinte! },
            declarePar: compteSaisi.acteurId ?? "console",
          });
        }
      },
      { timeout: 15_000 },
    );
  } catch (err) {
    if (err instanceof GelPendantVersement) return { ok: false, message: MESSAGE_GEL };
    throw err;
  }
  const numeros = numerosVerses;
  // E-mail de confirmation à l'apporteur, une seule fois par virement : jamais bloquant.
  try {
    const destinataire = decryptPii(apporteur.email) ?? "";
    if (destinataire) {
      const recues = await lireEcheancesRecues(numeros);
      const retour = await envoyerConfirmationVirement({
        apporteurId,
        destinataire,
        contactName: [decryptPii(apporteur.prenom), decryptPii(apporteur.nom)]
          .filter(Boolean)
          .join(" "),
        montant: euros(total),
        numeros,
        // Facture reçue : on cite le numéro de la PERSONNE, jamais notre référence.
        ...(recues.size ? { numerosAffiches: numeros.map((n) => recues.get(n)?.numero ?? n) } : {}),
        dateVirement: dateFr(maintenant),
        ...(compte.compte ? { compteFin: compte.compte.fin4 } : {}),
        ...(aVerser.filter((c) => c.statut === "due").every(estPrimeChallenge)
          ? { prime: true }
          : {}),
      });
      // File en panne ou adresse bloquée : l'équipe est alertée (« à prévenir à la main »).
      await signalerSiNonParti(
        retour,
        {
          gabarit: "apporteur-virement-fait",
          entityType: "ApporteurReseau",
          entityId: apporteurId,
          jobId: jobIdVirementFait(numeros),
        },
        `Virement fait (${numeros.length > 1 ? "autofactures" : "autofacture"} ${numeros.join(", ")})`,
        maintenant,
      );
    }
  } catch (err) {
    signalerErreurReseau("virement fait : e-mail de confirmation", err);
  }
  return { ok: true, numeros, totalCents: total };
}

// ── Lecture pour la console ──────────────────────────────────────────────

export interface VirementAFaire {
  apporteurId: string;
  apporteur: string;
  numero: string;
  /** À virer : TTC de l'autofacture moins TTC des avoirs imputés (TVA comprise si assujetti). */
  totalCents: number;
  lignes: number;
  /** Date d'émission de l'autofacture (`autofactureEmiseAt`, repli `majAt`). */
  emissionAt: Date;
  /** Paiement intégral du client (le délai de 30 jours court de là), s'il est connu. */
  paiementIntegralAt: Date | null;
  /** SIREN de la fiche (IMP-22) ; null = aucun virement possible. */
  siren: string | null;
  /** Facture reçue de la personne : son numéro. */
  numeroPersonne?: string;
  /** Échéance fixée au contrôle d'une facture reçue, ou figée sur la pièce (art. 5.4). */
  echeanceFigee?: Date;
  /** `echeanceFigee` vient du contrat 2.13 (le 10 du mois qui suit). */
  echeanceDuContrat?: boolean;
  /**
   * 3-G3, réglage allumé : factures client dont les encaissements ne couvrent pas la pièce. Posé
   * seulement s'il y en a : NE PAS VIRER (`marquerVerse` refuserait après coup).
   */
  facturesNonCouvertes?: string[];
}

/**
 * Montants HT des lignes facturées et SUSPENDUES (contestation, art. 4.2 bis) ou RETENUES
 * (manquement, art. 4.5 bis, neutralisées par un avoir déjà soldé), par numéro d'autofacture :
 * elles sortent du virement, qui se calcule par complément (`aVirerPartielCents`).
 */
async function suspenduesParNumero(
  apporteurId?: string,
  numero?: string,
  enAttente: readonly string[] = [],
): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  const avecLitige = await litigeDisponible();
  const ls = await prisma.commissionApporteur.findMany({
    where: {
      ...(apporteurId ? { apporteurId } : {}),
      autofactureNumero: numero ? numero : { not: null },
      montantCents: { not: null },
      OR: [
        { statut: "retenue" },
        ...(avecLitige ? [{ statut: "due" as const, litigeDepuis: { not: null } }] : []),
        // Appel d'origine en examen ou non retenu : la ligne est facturée mais pas versée.
        ...(enAttente.length > 0
          ? [{ statut: "due" as const, presentationId: { in: [...enAttente] } }]
          : []),
      ],
    },
    select: { autofactureNumero: true, montantCents: true },
  });
  for (const l of ls) {
    const k = l.autofactureNumero ?? "";
    out.set(k, [...(out.get(k) ?? []), l.montantCents ?? 0]);
  }
  return out;
}

/**
 * L'avoir qui réduit une ligne part avec ELLE : tant que la ligne est suspendue ou en examen, il
 * n'est pas déduit des autres lignes de la facture (art. 4.5 et 5.4). Versement mensuel éteint :
 * aucun filtre, comme avant.
 */
export async function horsAvoirsDesLignesEnAttente(
  db: Db,
  apporteurId: string | undefined,
  enAttente: readonly string[],
): Promise<{ OR?: Array<{ palier: null } | { palier: { notIn: string[] } }> }> {
  if (!versementMensuelActif()) return {};
  const ou = [
    ...((await litigeDisponible()) ? [{ litigeDepuis: { not: null } }] : []),
    ...(enAttente.length > 0 ? [{ presentationId: { in: [...enAttente] } }] : []),
  ];
  if (ou.length === 0) return {};
  const ls = await db.commissionApporteur.findMany({
    where: {
      ...(apporteurId ? { apporteurId } : {}),
      statut: "due",
      autofactureNumero: { not: null },
      OR: ou,
    },
    select: { id: true },
  });
  if (ls.length === 0) return {};
  const paliers = ls.map((l) => `${PREFIXE_PALIER_REPRISE}${l.id}`);
  // `notIn` seul écarterait aussi les reprises sans palier.
  return { OR: [{ palier: null }, { palier: { notIn: paliers } }] };
}

/** Les autofactures émises dont le virement n'est pas confirmé. */
export async function lireVirementsAFaire(): Promise<VirementAFaire[]> {
  // Une ligne suspendue (contestation écrite, art. 4.2 bis) n'est pas à virer tant qu'elle l'est.
  const hors = await horsLitige();
  // Appel d'origine en examen ou non retenu : la ligne n'est pas à virer (virement partiel).
  const etatExamen = (await examenDisponible()) ? await etatExamenPresentations(prisma) : null;
  const retenues = etatExamen ? [...etatExamen.nonRetenues, ...etatExamen.enExamen] : [];
  const sansAvoirsEnAttente = await horsAvoirsDesLignesEnAttente(prisma, undefined, retenues);
  const lignes = await prisma.commissionApporteur.findMany({
    where: {
      autofactureNumero: { not: null },
      montantCents: { not: null },
      OR: [
        { statut: "due", ...hors, ...filtreHorsExamen(retenues) },
        { statut: "reprise", verseeAt: null, ...sansAvoirsEnAttente },
      ],
    },
    select: {
      apporteurId: true,
      factureId: true,
      activite: true,
      palier: true,
      autofactureNumero: true,
      avoirNumero: true,
      montantCents: true,
      statut: true,
      majAt: true,
      autofactureEmiseAt: true,
      apporteur: { select: { prenom: true, nom: true, regimeTva: true, siren: true } },
    },
  });
  const m = new Map<string, VirementAFaire>();
  const parNumero = new Map<string, typeof lignes>();
  for (const l of lignes) {
    const numero = l.autofactureNumero!;
    parNumero.set(numero, [...(parNumero.get(numero) ?? []), l]);
    const cur = m.get(numero);
    const nom = [decryptPii(l.apporteur.prenom), decryptPii(l.apporteur.nom)]
      .filter(Boolean)
      .join(" ");
    if (!cur) {
      m.set(numero, {
        apporteurId: l.apporteurId,
        apporteur: nom,
        numero,
        totalCents: 0,
        lignes: 1,
        emissionAt: l.autofactureEmiseAt ?? l.majAt, // remplacée plus bas par la définition commune
        paiementIntegralAt: null,
        siren: l.apporteur.siren ?? null,
      });
    } else {
      cur.lignes += 1;
    }
  }
  const suspendues = await suspenduesParNumero(undefined, undefined, retenues);
  // Le régime de chaque PIÈCE (figé) ; sans pièce lue, celui de la fiche (comportement d'avant).
  const regimes = await regimesDesPieces(
    lignes.flatMap((l) => [l.autofactureNumero, l.avoirNumero]).filter((n): n is string => !!n),
  );
  const figees = await echeancesFigees([...parNumero.keys()]);
  const tableLue = await piecesFigeesDisponible();
  const duJour = new Map<string, "assujetti" | "franchise_293b" | null>();
  // Le jour d'émission se calcule sur TOUTES les lignes de la pièce (suspendues et versées comprises),
  // comme le rattrapage : on relit donc celles que la liste a écartées.
  const lignesDeLaPiece = new Map<
    string,
    Array<{ autofactureEmiseAt: Date | null; majAt: Date }>
  >();
  if (parNumero.size > 0) {
    const numeros = [...parNumero.keys()];
    const toutes = await prisma.commissionApporteur.findMany({
      where: { OR: [{ autofactureNumero: { in: numeros } }, { avoirNumero: { in: numeros } }] },
      select: { autofactureNumero: true, avoirNumero: true, autofactureEmiseAt: true, majAt: true },
    });
    for (const l of toutes) {
      for (const n of [l.autofactureNumero, l.avoirNumero]) {
        if (n && parNumero.has(n)) lignesDeLaPiece.set(n, [...(lignesDeLaPiece.get(n) ?? []), l]);
      }
    }
  }
  for (const [numero, ls] of parNumero) {
    const v = m.get(numero);
    // Une seule définition du jour d'émission, la même que le rattrapage du virement.
    if (v) v.emissionAt = dateEmissionDeLaPiece(lignesDeLaPiece.get(numero) ?? ls);
    if (v) v.paiementIntegralAt = (await departDeLaPiece(ls, v.emissionAt)).depart;
    const fiche = ls[0]!.apporteur.regimeTva;
    let regimeFacture = regimes.has(numero) ? regimes.get(numero)! : fiche;
    if (!regimes.has(numero) && tableLue && v) {
      // Ligne figée manquante (affichage seulement, rien n'est écrit) : le régime du jour
      // d'émission de la pièce, jamais celui de la fiche actuelle.
      const jour = jourParis(v.emissionAt);
      const cle = `${v.apporteurId}|${jour}`;
      if (!duJour.has(cle)) {
        duJour.set(cle, await regimeAuJourDEmission(v.apporteurId, v.emissionAt));
      }
      regimeFacture = duJour.get(cle) ?? fiche;
    }
    const p = aVirerPartielCents(
      {
        facture: regimeFacture,
        avoir: (n) => (regimes.has(n) ? regimes.get(n)! : regimeFacture),
      },
      ls,
      suspendues.get(numero) ?? [],
    );
    // Rien à virer tant que la suspension dure (partiel refusé), ou total nul : pas affiché.
    if (!p.partielPossible || p.totalCents <= 0) m.delete(numero);
    else m.get(numero)!.totalCents = p.totalCents;
    // 3-G3 : même contrôle que `marquerVerse`, sur les mêmes lignes (les dues seules).
    if (v && m.has(numero) && encaissementRejeteActif()) {
      const manquantes = await facturesNonEncaissees(
        await facturesDerriere(ls.filter((l) => l.statut === "due")),
      );
      if (manquantes.length > 0) v.facturesNonCouvertes = manquantes;
    }
  }
  const duContrat = await echeancesContratParPiece(
    [...m.values()].map((v) => ({
      numero: v.numero,
      apporteurId: v.apporteurId,
      lignes: parNumero.get(v.numero)!,
      emission: v.emissionAt,
    })),
  );
  for (const [numero, echeance] of duContrat) {
    const v = m.get(numero)!;
    v.echeanceFigee = echeance;
    v.echeanceDuContrat = true;
  }
  // La date écrite sur la pièce (art. 5.4) passe avant celle du contrat.
  for (const [numero, figee] of figees) {
    const v = m.get(numero);
    if (!v) continue;
    v.echeanceFigee = figee;
    delete v.echeanceDuContrat;
  }
  for (const [numero, r] of await lireEcheancesRecues([...m.keys()])) {
    const v = m.get(numero);
    if (!v) continue;
    v.numeroPersonne = r.numero;
    if (r.echeanceLe) v.echeanceFigee = r.echeanceLe;
  }
  // Les plus anciennes d'abord : ce sont les premières à virer.
  return [...m.values()].sort((a, b) => a.emissionAt.getTime() - b.emissionAt.getTime());
}

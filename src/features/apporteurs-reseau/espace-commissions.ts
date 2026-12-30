/**
 * Réseau d'apporteurs — la LECTURE cloisonnée de la page « Mes commissions » (lecture seule).
 *
 * RÈGLES (verrouillées par `__tests__/espace-commissions.spec.ts`) :
 *   · chaque requête porte `apporteurId: dossier.id` dans son `where`, sauf la lecture de
 *     `PresentationReservation`, qui n'a pas de colonne apporteur et se fait par `presentationId`
 *     parmi les présentations de CET apporteur (provenance prouvée par la première requête) ;
 *   · l'identifiant vient de `lireDossierParLien`, jamais de l'adresse ;
 *   · aucun appel aux fonctions de calcul ou d'attribution : on relit ce qui est écrit en base ;
 *   · colonnes ÉNUMÉRÉES : aucune coordonnée, aucun motif de contestation, aucun prix client.
 */
import "server-only";

import { prisma } from "@/lib/prisma";

import { lireAvenantsEnregistres } from "./avenant/depot";
import { espaceV10Pour } from "./design-v10/interrupteur-espace-v10";
import { challengesAvecAccordADonner } from "./accord-facture-prime";
import { accordFacturePrimeActif } from "./interrupteur-accord-facture-prime";
import { regleEcheance } from "./echeance-contrat-regles";
import { versementMensuelActif } from "./interrupteur-versement-mensuel";
import { detailExamenPresentations, type EtatExamenDetail } from "./examen-commission";
import { lireRendezVousPris } from "./rendez-vous-pris";
import { signalerErreurReseau } from "./signaler";
import { tableAbsente } from "./reservation-presentation";
import { echeancesContratParPiece } from "./echeance-contrat";
import { departDeLaPiece, echeancesPrimes, type LigneAEcheance } from "./echeance-prime";
import { paiementIntegralLe, paiementsIntegrauxParFacture } from "./paiement-integral";
import { PREFIXES_GEL_RECOMPTE } from "./challenge-regles";
import { PREFIXE_MOTIF_ENCAISSEMENT_REJETE } from "./encaissement-rejete";
import { challengeIdDuPalier, estPrimeChallenge, facturesClientDesLignes } from "./prime-challenge";
import {
  dateEmissionDeLaPiece,
  echeancesFigees,
  lectureGroupeeDesRegimes,
  piecesFigeesDisponible,
  regimeAuJourDEmission,
  regimesDesPieces,
} from "./tva-pieces";

import {
  assemblerEspaceCommissions,
  BORNE_COMMISSIONS,
  BORNE_PRESENTATIONS,
  type CommissionVue,
  type EspaceCommissionsVue,
  type RegimeTva,
} from "./espace-commissions-assemblage";
import { MOTIF_FACTURE_APPORTEUR } from "./contrat-primes-reglement";
import {
  lireEcheancesRecues,
  lireFacturesRefusees,
  lireLignesAControler,
} from "./facture-recue-lecture";
import { moisDuPaiement } from "./versement-mensuel-regles";
import { sansVirements } from "./gel-affichage";
import { gelDe } from "./virement-compte";

/** Un numéro d'autofacture ou d'avoir bien formé, 40 caractères au plus. */
export const NUMERO_PIECE = /^AXI-APP-\d{4}-\d{4,}$/;
export const NUMERO_PIECE_MAX = 40;

/** La personne relève de la règle « au 10 du mois suivant » (contrat 2.13 ou avenant). */
export async function contratAuDixDe(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<boolean> {
  const [fiche, avenants] = await Promise.all([
    prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { signatureApporteur: true },
    }),
    lireAvenantsEnregistres([apporteurId]),
  ]);
  // À la date du jour : le mois où l'avenant prend effet, un client payé reste à 30 jours.
  const contrat = {
    signature: fiche?.signatureApporteur ?? null,
    avenants: avenants.get(apporteurId) ?? null,
  };
  return regleEcheance(contrat, maintenant) === "dix_du_mois_suivant";
}

/**
 * Le paiement qui donne le MOIS de chaque pièce, comme la liste du mois. `departDeLaPiece` ne
 * convient pas pour une prime : c'est sa date promise ramenée de 30 jours, pas un paiement.
 */
async function paiementsReels(
  pieces: ReadonlyMap<
    string,
    readonly (LigneAEcheance & {
      autofactureEmiseAt: Date | null;
      majAt: Date;
      statut: string;
    })[]
  >,
  integraux: ReadonlyMap<string, Date | null>,
  clients: ReadonlyMap<string, Date | null>,
): Promise<{
  paiements: Map<string, Date>;
  verifiees: Map<string, number>;
  dues: Map<string, { primes: number; commissions: boolean }>;
}> {
  const out = new Map<string, Date>();
  const verifiees = new Map<string, number>();
  const dues = new Map<string, { primes: number; commissions: boolean }>();
  for (const [numero, lignes] of pieces) {
    const emission = dateEmissionDeLaPiece([...lignes]);
    const primes = await echeancesPrimes(lignes, emission);
    const dates = primes.length
      ? [clients.get(numero), ...primes.map((p) => p.conditionsLe ?? emission)]
      : [integraux.get(numero)];
    const t = dates.flatMap((d) => (d ? [d.getTime()] : []));
    if (t.length) out.set(numero, new Date(Math.min(...t)));
    // Une reprise déduite de la pièce ne raconte rien : seules les sommes dues comptent.
    const commissions = primes.length < lignes.filter((l) => l.statut !== "reprise").length;
    if (!commissions && primes.length > 0 && primes.every((p) => p.verifieeApresPaiement))
      verifiees.set(numero, primes.length);
    else if (
      primes.some(
        (p) =>
          p.conditionsLe &&
          p.seuilPayeLe &&
          moisDuPaiement(p.conditionsLe) !== moisDuPaiement(p.seuilPayeLe),
      )
    )
      dues.set(numero, { primes: primes.length, commissions });
  }
  return { paiements: out, verifiees, dues };
}

export async function lireEspaceCommissions(
  dossier: { id: string; regimeTva: RegimeTva },
  maintenant: Date = new Date(),
  /** Lot 5-E8 : remplie par l'assemblage (identifiant de commission par ligne affichée). */
  lignes?: Map<CommissionVue, string>,
): Promise<EspaceCommissionsVue> {
  if (process.env.DATABASE_URL?.includes("stub.invalid")) {
    return {
      entreprises: [],
      horsEntreprise: [],
      virements: [],
      pieces: [],
      tronque: false,
    };
  }
  const apporteurId = dossier.id;
  const [presentations, commissions] = await Promise.all([
    prisma.presentationEntreprise.findMany({
      where: { apporteurId },
      orderBy: { recueAt: "desc" },
      take: BORNE_PRESENTATIONS + 1,
      select: {
        id: true,
        denomination: true,
        recueAt: true,
        statut: true,
        contactEnvoyeAt: true,
        protegeeJusquAt: true,
        confirmeeAt: true,
        apporteur: { select: { resilieAt: true } },
      },
    }),
    prisma.commissionApporteur.findMany({
      where: { apporteurId },
      orderBy: { creeAt: "desc" },
      take: BORNE_COMMISSIONS + 1,
      select: {
        id: true,
        factureId: true,
        presentationId: true,
        parrainage: true,
        activite: true,
        palier: true,
        montantCents: true,
        statut: true,
        releveMois: true,
        autofactureNumero: true,
        autofactureEmiseAt: true,
        avoirNumero: true,
        autofactureAttenteMotif: true,
        litigeDepuis: true,
        verseeAt: true,
        majAt: true,
        regleAppliquee: true,
        motifNul: { select: { motif: true } },
        presentation: { select: { apporteurId: true } },
      },
    }),
  ]);
  const tronque =
    presentations.length > BORNE_PRESENTATIONS || commissions.length > BORNE_COMMISSIONS;
  const mesPresentations = presentations.slice(0, BORNE_PRESENTATIONS);
  const mesCommissions = commissions.slice(0, BORNE_COMMISSIONS);
  const propres = new Set(mesPresentations.map((p) => p.id));

  // Pas de colonne apporteur ici : on lit par `presentationId` parmi les présentations ci-dessus.
  let reservations: Array<{
    presentationId: string;
    reserveeJusquAt: Date;
    valideeAt: Date | null;
    rendezVousPrisAt: Date | null;
  }> = [];
  if (mesPresentations.length > 0) {
    try {
      reservations = await prisma.presentationReservation.findMany({
        where: { presentationId: { in: mesPresentations.map((p) => p.id) } },
        select: {
          presentationId: true,
          reserveeJusquAt: true,
          valideeAt: true,
          rendezVousPrisAt: true,
        },
      });
    } catch (err) {
      // Migration pas encore passée (table absente) : pas de date, la page reste lisible.
      if (!tableAbsente(err)) throw err;
    }
  }

  // Échéance de « Mes commissions » : 30 jours après le paiement INTÉGRAL du client (comme le PDF),
  // une lecture par autofacture, bornée par `BORNE_COMMISSIONS`.
  const parAutofacture = new Map<string, typeof mesCommissions>();
  for (const c of mesCommissions)
    if (c.autofactureNumero)
      parAutofacture.set(c.autofactureNumero, [
        ...(parAutofacture.get(c.autofactureNumero) ?? []),
        c,
      ]);
  const paiementsIntegraux = new Map<string, Date | null>();
  for (const [numero, lignes] of parAutofacture)
    paiementsIntegraux.set(numero, (await departDeLaPiece(lignes)).depart);
  // L'examen d'une commission suit le paiement de SON client, jamais la date d'une prime de la même pièce.
  const paiementsClient = new Map<string, Date | null>();
  for (const [numero, lignes] of parAutofacture)
    if (lignes.some((l) => l.activite === "prime_challenge"))
      paiementsClient.set(numero, await paiementIntegralLe(facturesClientDesLignes(lignes)));

  const echeancesContrat = await echeancesContratParPiece(
    [...parAutofacture].map(([numero, lignes]) => ({
      numero,
      apporteurId,
      lignes,
      emission: dateEmissionDeLaPiece(lignes),
    })),
  );

  // Contrat 2.13 : sur une pièce qui porte aussi une prime, l'examen suit les seules commissions.
  const avecPrime = [...parAutofacture].filter(([, ls]) => ls.some(estPrimeChallenge));
  const sansPrime = await echeancesContratParPiece(
    avecPrime.map(([numero, lignes]) => ({
      numero,
      apporteurId,
      lignes: lignes.filter((l) => !estPrimeChallenge(l)),
      emission: dateEmissionDeLaPiece(lignes),
    })),
  );
  const avecPrimeNumeros = new Set(avecPrime.map(([numero]) => numero));
  const echeancesVerification = new Map([
    ...[...echeancesContrat].filter(([numero]) => !avecPrimeNumeros.has(numero)),
    ...sansPrime,
  ]);

  // Facture retardée par une information manquante : l'échéance inscrite sur la pièce prime.
  const figees = await echeancesFigees([...parAutofacture.keys()], apporteurId);

  // « Pourquoi ce montant ? » : la date du paiement intégral de chaque commande, en une lecture.
  const paiementsParFacture = await paiementsIntegrauxParFacture(
    facturesClientDesLignes(mesCommissions.filter((c) => c.presentationId && !c.parrainage)),
  );

  // Le régime de TVA FIGÉ de chaque pièce de CET apporteur : le virement affiché suit le PDF, pas la
  // fiche. Table absente : carte vide, repli sur la fiche.
  const regimes = await regimesDesPieces(
    mesCommissions
      .flatMap((c) => [c.autofactureNumero, c.avoirNumero])
      .filter((n): n is string => !!n),
    apporteurId,
  );

  // Pièce à virer SANS ligne figée : le régime du jour d'émission, comme la console (affichage seul).
  // Une lecture d'historique pour toutes les pièces ; sans régime lu, la fiche (repli de l'assemblage).
  const sansRegime = new Set(
    mesCommissions.flatMap((c) =>
      c.statut === "due" && c.autofactureNumero && !regimes.has(c.autofactureNumero)
        ? [c.autofactureNumero]
        : [],
    ),
  );
  if (sansRegime.size > 0 && (await piecesFigeesDisponible())) {
    const lecture = lectureGroupeeDesRegimes(apporteurId, dossier.regimeTva);
    for (const numero of sansRegime) {
      const emiseLe = dateEmissionDeLaPiece(
        mesCommissions.filter((c) => c.autofactureNumero === numero || c.avoirNumero === numero),
      );
      const regime = await regimeAuJourDEmission(apporteurId, emiseLe, lecture);
      if (regime) regimes.set(numero, regime);
    }
  }

  // Appel d'origine en examen ou non retenu : le virement à venir ne compte pas ces lignes (jamais dit pourquoi).
  // Même lecture, même traitement de la panne que `examen-commission.ts` : table ou colonne absente = rien en examen,
  // toute autre panne est relancée. Aucune requête sans présentation sur les lignes lues.
  const idsPresentations = [
    ...new Set(mesCommissions.flatMap((c) => (c.presentationId ? [c.presentationId] : []))),
  ];
  // Même lecture que l'argent, étendue à l'affichage : aucune requête de plus. Une lecture en erreur ne casse pas la
  // page : elle s'affiche comme sans examen, et l'erreur est signalée.
  // Mais jamais un montant faux : sans lecture de l'examen, aucun « virement à venir » n'est affiché (il pourrait
  // compter une ligne qui attend).
  let examen: EtatExamenDetail | null = null;
  let lectureExamenEnPanne = false;
  try {
    examen = await detailExamenPresentations(prisma, idsPresentations);
  } catch (err) {
    lectureExamenEnPanne = true;
    signalerErreurReseau("espace commissions : lecture de l'examen impossible", err);
  }
  const presentationsSuspendues = new Set([
    ...(examen?.enExamen ?? []),
    ...(examen?.nonRetenues ?? []),
  ]);

  // Prime suspendue : gel d'un recompte ou litige ? Seuls les identifiants sont lus, jamais le motif.
  const primesSuspendues = mesCommissions.flatMap((c) =>
    c.activite === "prime_challenge" && c.litigeDepuis ? [c.id] : [],
  );
  const geleesParRecompte = new Set(
    primesSuspendues.length === 0
      ? []
      : (
          await prisma.commissionApporteur.findMany({
            where: {
              apporteurId,
              id: { in: primesSuspendues },
              OR: PREFIXES_GEL_RECOMPTE.map((x) => ({ litigeMotif: { startsWith: x } })),
            },
            select: { id: true },
          })
        ).map((c) => c.id),
  );

  // Factures reçues de la personne : son numéro et l'échéance fixée au contrôle.
  const recues = await lireEcheancesRecues([...parAutofacture.keys()]);
  // Suspendue par un paiement rejeté (3-G3) ? Identifiants seuls, lus seulement s'il y a une ligne
  // suspendue : une contestation du client se dit autrement.
  const suspenduesIds = mesCommissions.flatMap((c) => (c.litigeDepuis ? [c.id] : []));
  const rejetees = new Set(
    suspenduesIds.length === 0
      ? []
      : (
          await prisma.commissionApporteur.findMany({
            where: {
              apporteurId,
              id: { in: suspenduesIds },
              litigeMotif: { startsWith: PREFIXE_MOTIF_ENCAISSEMENT_REJETE },
            },
            select: { id: true },
          })
        ).map((c) => c.id),
  );

  // Versement mensuel : le contrat de la personne dit la phrase. Éteint : rien n'est lu.
  const versementMensuel = versementMensuelActif()
    ? {
        auDix: await contratAuDixDe(apporteurId, maintenant),
        ...(await paiementsReels(parAutofacture, paiementsIntegraux, paiementsClient)),
      }
    : undefined;

  const rendezVousPris = await lireRendezVousPris(
    new Map(reservations.map((r) => [r.presentationId, r])),
    mesPresentations.filter((x) => x.statut === "reservee").map((x) => x.id),
  );

  // Prime à payer sur la facture de la personne : l'a-t-elle déjà envoyée, ou a-t-elle été refusée ?
  const attendSaFacture = mesCommissions.some(
    (c) => c.autofactureAttenteMotif === MOTIF_FACTURE_APPORTEUR && !c.autofactureNumero,
  );
  const facturesAControler = attendSaFacture
    ? await lireLignesAControler(apporteurId)
    : new Set<string>();
  const facturesRefusees = attendSaFacture
    ? await lireFacturesRefusees(apporteurId)
    : new Map<string, string>();

  const accordsADonner = attendSaFacture
    ? await challengesAvecAccordADonner(apporteurId, maintenant)
    : new Set<string>();
  const accordsPossibles = new Set(
    mesCommissions.flatMap((c) => {
      const challengeId = accordsADonner.size > 0 ? challengeIdDuPalier(c.palier) : null;
      return challengeId && accordsADonner.has(challengeId) ? [c.id] : [];
    }),
  );

  // Changement de compte en attente : les virements sont gelés. Lecture en panne : aucun virement annoncé.
  let gel: EspaceCommissionsVue["virementsGeles"];
  let gelIllisible = false;
  try {
    const demande = await gelDe(apporteurId, maintenant);
    if (demande) gel = demande.statut === "a_confirmer" ? "a_confirmer" : "confirmee";
  } catch (err) {
    gelIllisible = true;
    signalerErreurReseau("espace commissions : lecture du gel impossible", err);
  }

  const vue = assemblerEspaceCommissions({
    rendezVousPris,
    ...(versementMensuel ? { versementMensuel } : {}),
    facturesAControler,
    facturesRefusees,
    accordsPossibles,
    primesEnPreparation: accordFacturePrimeActif(),
    apporteurId,
    ...(lignes ? { lignes } : {}),
    presentationsSuspendues,
    // Seules les présentations de CET apporteur : la présentation d'un filleul n'y figure jamais (cf. assemblage).
    ...(examen
      ? {
          examen: {
            enCours: new Set([...examen.enExamen].filter((id) => propres.has(id))),
            termines: new Set([...examen.maintenues].filter((id) => propres.has(id))),
            // Jour d'ouverture : la date promise se calcule dans l'assemblage (`echeanceExamen`), avec l'autofacture.
            ouvertures: new Map([...examen.ouvertLe].filter(([id]) => propres.has(id))),
          },
        }
      : {}),
    regimeTva: dossier.regimeTva,
    regimes,
    paiementsIntegraux,
    ...(figees.size > 0 ? { echeancesFigees: figees } : {}),
    recues,
    paiementsClient,
    echeancesContrat,
    echeancesVerification,
    maintenant,
    presentations: mesPresentations,
    nouvelEspace: espaceV10Pour(apporteurId),
    reservations,
    examenIllisible: lectureExamenEnPanne,
    commissions: mesCommissions.map(({ presentation, factureId, motifNul, ...c }) => ({
      ...c,
      motifNul: motifNul?.motif ?? null,
      paiementIntegralLe: paiementsParFacture.get(factureId) ?? null,
      geleeParRecompte: geleesParRecompte.has(c.id),
      rejetBancaire: rejetees.has(c.id),
      presentationApporteurId: presentation?.apporteurId ?? null,
    })),
    tronque,
  });
  // « Aucun virement » et « information indisponible » ne se disent pas pareil : une liste tronquée ou un examen
  // illisible vident les virements sans que rien ne soit su.
  const lue: EspaceCommissionsVue = {
    ...vue,
    ...(gel ? { virementsGeles: gel } : {}),
    ...(gelIllisible ? { gelIllisible: true as const } : {}),
  };
  if (lectureExamenEnPanne || gelIllisible) return sansVirements(lue);
  return tronque ? { ...lue, virementsIndisponibles: true } : lue;
}

/**
 * La pièce (autofacture ou avoir) de CET apporteur, par son numéro : `null` pour un numéro mal
 * formé, inexistant ou appartenant à un autre (même réponse dans les trois cas).
 */
export async function numeroDePieceDeLApporteur(
  apporteurId: string,
  numero: string,
): Promise<string | null> {
  if (numero.length > NUMERO_PIECE_MAX || !NUMERO_PIECE.test(numero)) return null;
  const l = await prisma.commissionApporteur.findFirst({
    where: { apporteurId, OR: [{ autofactureNumero: numero }, { avoirNumero: numero }] },
    select: { id: true },
  });
  return l ? numero : null;
}

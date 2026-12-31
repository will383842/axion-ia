// Réseau d'apporteurs — MANQUEMENT ou FRAUDE sur une affaire (contrat 2.3, art. 4.5 bis).
//
// « Aucune commission n'est due au titre d'une affaire pour laquelle l'Apporteur a manqué à
// l'article 3.7 (déclaration non sincère) ou à l'article 8.4 (intérêt non déclaré), ni en cas de
// fraude ; les commissions déjà versées font l'objet d'une reprise (art. 4.5). Le manquement est
// notifié à l'Apporteur avec les faits qui le fondent ; il peut le contester par écrit, et la
// Société y répond de façon motivée dans les trente jours. »
//
// Un seul geste PAR PRÉSENTATION (un second constat est refusé), avec les FAITS (obligatoires) :
//   · la présentation (en cours OU terminée) passe « démentie » : le passage quotidien ne crée
//     plus aucune commission sur cette affaire ;
//   · chaque commission de l'affaire, PART DU PARRAIN COMPRISE, selon son état :
//       - pas encore facturée → ANNULÉE (la ligne reste) ;
//       - facturée, pas encore versée → RETENUE (statut propre « retenue », hors des virements à
//         faire, non levable par le geste du litige) et NEUTRALISÉE par un AVOIR numéroté qui
//         renvoie à l'autofacture (art. 4.5) ; le reste de l'autofacture est versé par complément ;
//       - déjà versée → REPRISE du montant restant, déduite de la prochaine autofacture ;
//   · l'apporteur reçoit les faits et la façon de contester (UNE fois) ; le parrain dont la part
//     est retirée reçoit un simple avis, SANS les faits ; tout est tracé au journal.
// Rien n'est supprimé.

import { randomUUID } from "node:crypto";

import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { existsInR2 } from "@/lib/r2-storage";
import { enqueueEmail } from "@/server/queue/queues";

import { dateFr, jourParis, totalTtcPieceCents } from "./autofacture-donnees";
import { figerPiece, piecesFigees, piecesFigeesDisponible, regimeApplicableAu } from "./tva-pieces";
import {
  ACTIVITE_NEUTRALISATION,
  allouerNumerosAutofacture,
  dejaEnvoye,
  genererPdfAutofacture,
  moisParis,
  verrouillerSerieAutofacture,
} from "./commissions";
import { aVirerPartielCents } from "./autofacture-donnees";
import { envoyerEmailArgent } from "./envoi-argent";
import { enregistrerReprise, PREFIXE_PALIER_REPRISE } from "./resiliation";
import { MESSAGE_VAUT_ECHANGE, presentationNeeDUneAcceptation } from "./offre-acceptee";
import { signalerErreurReseau } from "./signaler";
import { ACTION_RETENUE_APPEL_NON_RETENU } from "./trace-appel-non-retenu";
import { estFactureRecue, MESSAGE_PRIME_PAYEE_SUR_FACTURE } from "./facture-recue-regles";
import { litigeDisponible } from "./litige";
import { etatExamenPresentations, examenDisponible } from "./examen-commission";

export const FAITS_MIN = 10;
export const FAITS_MAX = 1500;
const ACTION = "presentation_entreprise.manquement";
/** Trace écrite avec chaque avoir qui RÉDUIT une ligne facturée pas encore versée. */
const AVOIR_PARTIEL = "commission_apporteur.avoir_partiel";
/** Trace écrite sur la ligne retenue par un manquement constaté : elle seule prouve l'origine de l'avoir. */
const ACTION_RETENUE_MANQUEMENT = "commission_apporteur.retenue";
const DESIGNATION_PARTIELLE = "Réduction d'une commission d'apport avant son versement (art. 4.5)";
const imputationPartielle = (numero: string) => `déduit du virement de l'autofacture N° ${numero}`;
/** Libellé de période d'un avoir issu de la suite d'un appel non retenu : neutre, il ne dit pas pourquoi. */
export const libelleAvoirNeutre = (jour: Date): string =>
  `régularisation de l'autofacture au ${dateFr(jour)}`;
const MOTIF_LIBERATION_MANQUEMENT =
  "Ligne retenue (art. 4.5 bis) : reprise réimputée sur la prochaine autofacture, sous le même avoir.";
const MOTIF_LIBERATION_NEUTRE =
  "Ligne retenue : reprise réimputée sur la prochaine autofacture, sous le même avoir.";
const MODIFIABLES = ["a_qualifier", "due", "en_attente_vigilance"] as const;

export interface BilanManquement {
  annulees: number;
  retenues: number;
  reprises: number;
  avertissements: string[];
}

export interface LigneAffaire {
  id: string;
  apporteurId: string;
  statut: string;
  montantCents: number | null;
  autofactureNumero: string | null;
  autofactureEmiseAt: Date | null;
  parrainage: boolean;
  /** Relevé mensuel : repris tels quels sur la ligne de neutralisation (jamais recalculés). */
  regleAppliquee?: string | null;
  versionContrat?: string | null;
}

export type Piece = { r2Key: string; filename: string };

async function tracer(
  action: string,
  type: string,
  id: string,
  acteurId: string | null,
  changes: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: acteurId,
        action,
        targetType: type,
        targetId: id,
        changes: changes as object,
      },
    });
  } catch (err) {
    // La trace ne fait jamais échouer le geste.
    signalerErreurReseau("manquement : trace non écrite", err);
  }
}

/**
 * RETENUE : la ligne facturée (non versée) passe « retenue », et un AVOIR la neutralise sur son
 * autofacture. L'avoir est une ligne de reprise rattachée à l'autofacture et déjà SOLDÉE (elle
 * n'est jamais déduite ailleurs) ; le virement du reste se calcule par complément.
 */
/**
 * Une commission FACTURÉE pas encore versée est RETENUE et NEUTRALISÉE par un avoir numéroté
 * (art. 4.5). Sert au manquement (4.5 bis) et à l'avoir du client (`avoir-client.ts`).
 */
export async function retenir(
  l: LigneAffaire,
  motif: string,
  maintenant: Date,
  periodeLibelle = `annulation pour manquement au ${dateFr(maintenant)} (art. 4.5 bis)`,
  /** Vrai : la trace de libération d'une reprise ne cite aucun manquement (retenue née d'un appel non retenu). */
  traceNeutre = false,
): Promise<{ ok: boolean; avoir?: Piece; avertissement?: string; numero?: string }> {
  // Facture reçue de la personne : c'est à elle d'établir l'avoir, jamais à nous.
  if (estFactureRecue(l.autofactureNumero))
    return { ok: false, avertissement: MESSAGE_PRIME_PAYEE_SUR_FACTURE };
  const montant = l.montantCents ?? 0;
  // L'avoir de neutralisation prend le régime de l'AUTOFACTURE qu'il rectifie (figé sur sa pièce),
  // jamais celui de la fiche : un apporteur passé en franchise depuis garde un avoir AVEC TVA.
  // #2464 point 15 : table des pièces illisible = refus, jamais un avoir non figé.
  if (!(await piecesFigeesDisponible())) {
    signalerErreurReseau(
      "manquement : table des pièces figées illisible, avoir refusé",
      new Error("table des pièces figées illisible"),
    );
    return {
      ok: false,
      avertissement:
        "La table des pièces figées est illisible : l'avoir n'est pas émis, réessayez plus tard.",
    };
  }
  const pieceOrigine = l.autofactureNumero
    ? (await piecesFigees([l.autofactureNumero])).get(l.autofactureNumero)
    : undefined;
  const regimeAvoir = pieceOrigine
    ? { regimeTva: pieceOrigine.regimeTva, numeroTva: pieceOrigine.numeroTva }
    : await regimeApplicableAu(l.apporteurId, jourParis(maintenant));
  // Relecture de a1 (09/10) : le numéro de l'avoir est pris DANS la transaction gagnante, après le
  // verrou de la série et la prise de la ligne — un passage concurrent perdant n'en réserve aucun.
  let numeroAvoir: string | undefined;
  // Ce que des avoirs partiels ont déjà retiré de la ligne n'est pas neutralisé une seconde fois.
  let reste = montant;
  let dejaDeduit = false;
  const repriseId = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('serie-autofacture-apporteur'))`;
    const r = await tx.commissionApporteur.updateMany({
      where: { id: l.id, statut: "due", autofactureNumero: l.autofactureNumero, verseeAt: null },
      data: { statut: "retenue" },
    });
    if (r.count !== 1) return null;
    const partiels = l.autofactureNumero
      ? await tx.commissionApporteur.findMany({
          where: {
            apporteurId: l.apporteurId,
            palier: `${PREFIXE_PALIER_REPRISE}${l.id}`,
            statut: "reprise",
            avoirNumero: { not: null },
          },
          select: { id: true, montantCents: true, verseeAt: true },
        })
      : [];
    reste = montant - partiels.reduce((s, x) => s + Math.abs(x.montantCents ?? 0), 0);
    dejaDeduit = partiels.some((x) => x.verseeAt !== null);
    // Pas encore déduits : soldés avec la ligne retenue, qui sort entière du virement.
    const aSolder = partiels.filter((x) => x.verseeAt === null).map((x) => x.id);
    if (aSolder.length > 0)
      await tx.commissionApporteur.updateMany({
        where: { id: { in: aSolder }, verseeAt: null },
        data: {
          activite: ACTIVITE_NEUTRALISATION,
          autofactureNumero: l.autofactureNumero,
          releveMois: moisParis(maintenant),
          verseeAt: maintenant,
        },
      });
    [numeroAvoir] = await allouerNumerosAutofacture(Number(moisParis(maintenant).slice(0, 4)), 1);
    await verrouillerSerieAutofacture(tx, [numeroAvoir!]);
    const rep = await tx.commissionApporteur.create({
      data: {
        apporteurId: l.apporteurId,
        factureId: randomUUID(),
        parrainage: l.parrainage,
        // Marque propre : exclue de la DAS2 (la ligne retenue n'a jamais été versée).
        activite: ACTIVITE_NEUTRALISATION,
        palier: `${PREFIXE_PALIER_REPRISE}${l.id}`,
        factureHtCents: 0,
        montantCents: -reste,
        statut: "reprise",
        releveMois: moisParis(maintenant),
        autofactureNumero: l.autofactureNumero,
        autofactureEmiseAt: maintenant,
        avoirNumero: numeroAvoir!,
        regleAppliquee: l.regleAppliquee ?? null,
        versionContrat: l.versionContrat ?? null,
        // Soldée d'office : elle neutralise la ligne retenue, elle n'est déduite de rien d'autre.
        verseeAt: maintenant,
      },
      select: { id: true },
    });
    if (regimeAvoir.regimeTva) {
      const ttc = totalTtcPieceCents(regimeAvoir.regimeTva, [reste]);
      await figerPiece(tx, {
        numero: numeroAvoir!,
        apporteurId: l.apporteurId,
        genre: "avoir",
        regimeTva: regimeAvoir.regimeTva,
        numeroTva: regimeAvoir.numeroTva,
        totalHtCents: reste,
        totalTvaCents: ttc - reste,
        totalTtcCents: ttc,
        factureRectifiee: l.autofactureNumero,
        emiseAt: maintenant,
      });
    }
    return rep.id;
  });
  if (!repriseId) return { ok: false };
  await libererReprisesBloquees(l.autofactureNumero!, l.apporteurId, traceNeutre);
  const pdf = await genererPdfAutofacture({
    apporteurId: l.apporteurId,
    numero: numeroAvoir!,
    periodeLibelle,
    commissionIds: [repriseId],
    totalCents: reste,
    maintenant,
    regime: regimeAvoir,
    avoir: {
      factureInitiale: l.autofactureNumero ?? "non retrouvée",
      dateFactureInitiale: l.autofactureEmiseAt ? dateFr(l.autofactureEmiseAt) : null,
      imputation: `annule la ligne retenue de l'autofacture N° ${l.autofactureNumero ?? ""}`,
    },
  });
  if (!pdf) {
    signalerErreurReseau("manquement : avoir de neutralisation non établi", new Error(numeroAvoir));
    return {
      ok: true,
      numero: numeroAvoir!,
      avertissement: `L'avoir ${numeroAvoir} est enregistré mais son PDF n'a pas pu être établi : à régénérer.`,
    };
  }
  await tracer(PIECE_VERIFIEE, "commission_apporteur", repriseId, null, { avoir: numeroAvoir });
  return {
    ok: true,
    numero: numeroAvoir!,
    avoir: { r2Key: pdf.r2Key, filename: pdf.filename },
    // Un avoir partiel déjà déduit d'un autre virement, sur une ligne retenue : à vérifier.
    ...(dejaDeduit
      ? {
          avertissement: `Avoir ${numeroAvoir} : une réduction avait déjà été déduite, à vérifier.`,
        }
      : {}),
  };
}

/**
 * RÉDUCTION avant versement (art. 4.5) : une partie d'une ligne facturée, pas encore versée, est
 * retirée par un AVOIR rattaché à sa facture, donc déduit du MÊME virement. La ligne reste due.
 * `dejaCents` : ce que l'appelant a vu déjà retiré (deux passages simultanés : un seul écrit).
 * Rend `ok: false` sans rien écrire quand il faut attendre (ligne suspendue, appel en examen,
 * virement qui ne resterait pas positif) : la reprise suivra alors le versement.
 */
export async function reduireAvantVirement(
  l: LigneAffaire,
  partCents: number,
  dejaCents: number,
  maintenant: Date,
  periodeLibelle: string,
): Promise<{ ok: boolean; avoir?: Piece; numero?: string }> {
  const numero = l.autofactureNumero;
  if (!numero || estFactureRecue(numero) || partCents <= 0) return { ok: false };
  if (!(await piecesFigeesDisponible())) return { ok: false };
  const origine = (await piecesFigees([numero])).get(numero);
  const regime = origine
    ? { regimeTva: origine.regimeTva, numeroTva: origine.numeroTva }
    : await regimeApplicableAu(l.apporteurId, jourParis(maintenant));
  const litige = await litigeDisponible();
  const examen = (await examenDisponible()) ? await etatExamenPresentations(prisma) : null;
  const attend = (p: string | null) =>
    p !== null && !!examen && (examen.enExamen.has(p) || examen.nonRetenues.has(p));

  let numeroAvoir: string | undefined;
  const repriseId = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('serie-autofacture-apporteur'))`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reprise:${l.id}`}))`;
    // Écriture sans effet : elle prend le verrou de la ligne face au « Virement fait ».
    const prise = await tx.commissionApporteur.updateMany({
      where: {
        id: l.id,
        statut: "due",
        autofactureNumero: numero,
        verseeAt: null,
        montantCents: l.montantCents,
        ...(litige ? { litigeDepuis: null } : {}),
      },
      data: { statut: "due" },
    });
    if (prise.count !== 1) return null;
    const reprises = await tx.commissionApporteur.findMany({
      where: { apporteurId: l.apporteurId, palier: `${PREFIXE_PALIER_REPRISE}${l.id}` },
      select: { montantCents: true },
    });
    const deja = reprises.reduce((s, x) => s + Math.abs(x.montantCents ?? 0), 0);
    if (deja !== dejaCents || partCents >= (l.montantCents ?? 0) - deja) return null;
    const piece = await tx.commissionApporteur.findMany({
      where: { apporteurId: l.apporteurId, autofactureNumero: numero, verseeAt: null },
      select: {
        id: true,
        palier: true,
        statut: true,
        montantCents: true,
        presentationId: true,
        ...(litige ? { litigeDepuis: true } : {}),
      },
    });
    const enAttente = (x: (typeof piece)[number]) =>
      !!(x as { litigeDepuis?: Date | null }).litigeDepuis || attend(x.presentationId);
    // L'avoir d'une ligne en attente n'est pas déduit de ce virement (même règle qu'au versement).
    const attendent = new Set(
      piece
        .filter((x) => x.statut === "due" && enAttente(x))
        .map((x) => `${PREFIXE_PALIER_REPRISE}${x.id}`),
    );
    const resteAVirer = piece.reduce((s, x) => {
      if (x.statut === "reprise")
        return x.palier && attendent.has(x.palier) ? s : s - Math.abs(x.montantCents ?? 0);
      return x.statut === "due" && !enAttente(x) ? s + (x.montantCents ?? 0) : s;
    }, 0);
    const ligne = await tx.commissionApporteur.findUnique({
      where: { id: l.id },
      select: { presentationId: true, activite: true },
    });
    if (!ligne || attend(ligne.presentationId) || resteAVirer - partCents <= 0) return null;
    [numeroAvoir] = await allouerNumerosAutofacture(Number(moisParis(maintenant).slice(0, 4)), 1);
    await verrouillerSerieAutofacture(tx, [numeroAvoir!]);
    const rep = await tx.commissionApporteur.create({
      data: {
        apporteurId: l.apporteurId,
        factureId: randomUUID(),
        parrainage: l.parrainage,
        // L'activité d'origine : la DAS2 déduit cette reprise du montant de la ligne versée.
        activite: ligne.activite,
        palier: `${PREFIXE_PALIER_REPRISE}${l.id}`,
        factureHtCents: 0,
        montantCents: -partCents,
        statut: "reprise",
        releveMois: moisParis(maintenant),
        autofactureNumero: numero,
        autofactureEmiseAt: maintenant,
        avoirNumero: numeroAvoir!,
        regleAppliquee: l.regleAppliquee ?? null,
        versionContrat: l.versionContrat ?? null,
      },
      select: { id: true },
    });
    if (regime.regimeTva) {
      const ttc = totalTtcPieceCents(regime.regimeTva, [partCents]);
      await figerPiece(tx, {
        numero: numeroAvoir!,
        apporteurId: l.apporteurId,
        genre: "avoir",
        regimeTva: regime.regimeTva,
        numeroTva: regime.numeroTva,
        totalHtCents: partCents,
        totalTvaCents: ttc - partCents,
        totalTtcCents: ttc,
        factureRectifiee: numero,
        emiseAt: maintenant,
      });
    }
    await tx.activityLog.create({
      data: {
        adminUserId: null,
        action: AVOIR_PARTIEL,
        targetType: "commission_apporteur",
        targetId: rep.id,
        changes: { avoir: numeroAvoir!, ligne: l.id, partCents },
      },
    });
    return rep.id;
  });
  if (!repriseId) return { ok: false };
  const avoir = {
    factureInitiale: numero,
    dateFactureInitiale: l.autofactureEmiseAt ? dateFr(l.autofactureEmiseAt) : null,
    imputation: imputationPartielle(numero),
    designation: DESIGNATION_PARTIELLE,
  };
  const pdf = await genererPdfAutofacture({
    apporteurId: l.apporteurId,
    numero: numeroAvoir!,
    periodeLibelle,
    commissionIds: [repriseId],
    totalCents: partCents,
    maintenant,
    regime,
    avoir,
  });
  if (!pdf) {
    signalerErreurReseau("avoir partiel : pièce non établie", new Error(numeroAvoir));
    return { ok: true, numero: numeroAvoir! };
  }
  await tracer(PIECE_VERIFIEE, "commission_apporteur", repriseId, null, { avoir: numeroAvoir });
  return { ok: true, numero: numeroAvoir!, avoir: { r2Key: pdf.r2Key, filename: pdf.filename } };
}

/**
 * Cas de bord : une fois la ligne retenue, l'autofacture peut n'avoir plus assez de lignes libres
 * pour absorber les reprises qui y étaient imputées sans être versées. Ces reprises ne seraient
 * plus jamais déduites (créance perdue, art. 12.4) : elles sont LIBÉRÉES pour être réimputées sur
 * la prochaine autofacture, et la libération est tracée.
 */
async function libererReprisesBloquees(
  numero: string,
  apporteurId: string,
  traceNeutre = false,
): Promise<void> {
  const lignes = await prisma.commissionApporteur.findMany({
    where: { apporteurId, autofactureNumero: numero },
    select: {
      id: true,
      statut: true,
      montantCents: true,
      avoirNumero: true,
      verseeAt: true,
      activite: true,
    },
  });
  const libres = lignes.filter((x) => x.statut === "due");
  const enAttente = lignes.filter(
    (x) => x.statut === "reprise" && !x.verseeAt && x.activite !== ACTIVITE_NEUTRALISATION,
  );
  if (enAttente.length === 0) return;
  const retenues = lignes.filter((x) => x.statut === "retenue").map((x) => x.montantCents ?? 0);
  // Sans TVA connue ici : le contrôle porte sur le signe, identique HT ou TTC.
  const p = aVirerPartielCents(null, [...libres, ...enAttente], retenues);
  if (libres.length > 0 && p.partielPossible) return;
  for (const r of enAttente) {
    const u = await prisma.commissionApporteur.updateMany({
      where: { id: r.id, statut: "reprise", verseeAt: null, autofactureNumero: numero },
      // L'avoir déjà émis est GARDÉ (sa pièce reste portée par cette ligne) : seule l'imputation
      // est détachée ; la facturation suivante la réimpute sous ce numéro, sans nouvel avoir.
      data: { releveMois: null, autofactureNumero: null },
    });
    if (u.count === 1)
      await tracer("commission_apporteur.reprise_liberee", "commission_apporteur", r.id, null, {
        autofacture: numero,
        avoir: r.avoirNumero,
        motif: traceNeutre ? MOTIF_LIBERATION_NEUTRE : MOTIF_LIBERATION_MANQUEMENT,
      });
  }
}

async function reprendre(l: LigneAffaire, motif: string, maintenant: Date): Promise<boolean> {
  if (estFactureRecue(l.autofactureNumero)) return false;
  const deja = await prisma.commissionApporteur.findMany({
    where: { apporteurId: l.apporteurId, palier: `${PREFIXE_PALIER_REPRISE}${l.id}` },
    select: { montantCents: true },
  });
  const restant =
    (l.montantCents ?? 0) - deja.reduce((s, x) => s + Math.abs(x.montantCents ?? 0), 0);
  if (restant <= 0) return false;
  const r = await enregistrerReprise({
    commissionId: l.id,
    apporteurId: l.apporteurId,
    demandeeCents: restant,
    motif,
    annulationLe: maintenant,
    maintenant,
  });
  return r.ok;
}

export async function prevenir(
  apporteurId: string,
  presentationId: string,
  payload: Record<string, unknown>,
  jobId: string,
  pieces: readonly Piece[],
): Promise<void> {
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { prenom: true, email: true },
    });
    const destinataire = a ? (decryptPii(a.email) ?? "") : "";
    if (!destinataire) return;
    await envoyerEmailArgent(
      {
        gabarit: "apporteur-manquement",
        destinataire,
        payload: { contactName: decryptPii(a!.prenom) ?? "", ...payload },
        entityType: "PresentationEntreprise",
        entityId: presentationId,
        jobId,
        ...(pieces.length
          ? {
              attachments: pieces.map((x) => ({
                filename: x.filename,
                r2Key: x.r2Key,
                contentType: "application/pdf",
              })),
            }
          : {}),
      },
      { libelle: "Manquement constaté (art. 4.5 bis), avec les faits", apporteurId },
    );
  } catch (err) {
    // Prévenir ne doit jamais faire échouer le geste : on signale, sans donnée personnelle.
    signalerErreurReseau("manquement : e-mail non envoyé", err);
  }
}

export async function constaterManquement(e: {
  presentationId: string;
  faits: string;
  acteurId?: string | null;
  maintenant?: Date;
}): Promise<
  { ok: true; message: string; bilan: BilanManquement } | { ok: false; message: string }
> {
  const maintenant = e.maintenant ?? new Date();
  const faits = e.faits.trim().slice(0, FAITS_MAX);
  if (faits.length < FAITS_MIN)
    return { ok: false, message: "Décrivez les faits qui fondent le manquement (art. 4.5 bis)." };
  const p = await prisma.presentationEntreprise.findUnique({
    where: { id: e.presentationId },
    select: { id: true, apporteurId: true, statut: true },
  });
  if (!p) return { ok: false, message: "Présentation introuvable." };
  // Verdict G1 : aucun constat au titre de l'article 3.7 sur une réservation née de l'acceptation d'une offre.
  if (await presentationNeeDUneAcceptation(p.id))
    return { ok: false, message: MESSAGE_VAUT_ECHANGE };
  const deja = await prisma.activityLog.findFirst({
    where: { action: ACTION, targetType: "presentation_entreprise", targetId: p.id },
    select: { id: true },
  });
  if (deja)
    return { ok: false, message: "Un manquement est déjà constaté sur cette présentation." };
  const motif = `Art. 4.5 bis : ${faits}`.slice(0, 300);
  const acteur = e.acteurId ?? null;

  // En cours OU terminée : plus aucune commission ne naîtra de cette affaire.
  await prisma.presentationEntreprise.updateMany({
    where: { id: p.id, statut: { in: ["reservee", "confirmee", "terminee"] } },
    data: { statut: "dementie" },
  });

  // Les commissions de l'affaire, et les parts du parrain nées des mêmes factures.
  const filleul = await prisma.commissionApporteur.findMany({
    where: { presentationId: p.id, parrainage: false },
    select: { factureId: true },
  });
  const factures = [...new Set(filleul.map((l) => l.factureId))];
  const lignes: LigneAffaire[] = factures.length
    ? (
        await prisma.commissionApporteur.findMany({
          where: { factureId: { in: factures } },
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
          },
        })
      ).map((l) => ({ ...l }))
    : [];

  const bilan: BilanManquement = { annulees: 0, retenues: 0, reprises: 0, avertissements: [] };
  const piecesDe = new Map<string, Piece[]>();
  const parrains = new Set<string>();
  for (const l of lignes) {
    let touchee = false;
    if (!l.autofactureNumero && (MODIFIABLES as readonly string[]).includes(l.statut)) {
      const r = await prisma.commissionApporteur.updateMany({
        where: { id: l.id, autofactureNumero: null, statut: { in: [...MODIFIABLES] } },
        data: { statut: "annulee" },
      });
      if (r.count === 1) {
        bilan.annulees += 1;
        touchee = true;
        await tracer("commission_apporteur.annulee", "commission_apporteur", l.id, acteur, {
          statutAvant: l.statut,
          montantAvantCents: l.montantCents,
          motif,
        });
      }
    } else if (l.statut === "due" && l.autofactureNumero) {
      const r = await retenir(l, motif, maintenant);
      if (r.ok) {
        bilan.retenues += 1;
        touchee = true;
        if (r.avoir) piecesDe.set(l.apporteurId, [...(piecesDe.get(l.apporteurId) ?? []), r.avoir]);
        if (r.avertissement) bilan.avertissements.push(r.avertissement);
        await tracer(ACTION_RETENUE_MANQUEMENT, "commission_apporteur", l.id, acteur, {
          autofacture: l.autofactureNumero,
          montantCents: l.montantCents,
          motif,
        });
      }
    } else if (l.statut === "versee" && (l.montantCents ?? 0) > 0) {
      if (await reprendre(l, motif, maintenant)) {
        bilan.reprises += 1;
        touchee = true;
      }
    }
    if (touchee && l.parrainage && l.apporteurId !== p.apporteurId) parrains.add(l.apporteurId);
  }

  await tracer(ACTION, "presentation_entreprise", p.id, acteur, {
    faits,
    statutAvant: p.statut,
    annulees: bilan.annulees,
    retenues: bilan.retenues,
    reprises: bilan.reprises,
  });

  // UNE notification (clé stable) avec les faits ; le parrain, un simple avis sans les faits.
  await prevenir(
    p.apporteurId,
    p.id,
    { faits },
    `apporteur-manquement-${p.id}`,
    piecesDe.get(p.apporteurId) ?? [],
  );
  for (const parrain of parrains) {
    await prevenir(
      parrain,
      p.id,
      { parrain: true },
      `apporteur-manquement-${p.id}-parrain-${parrain}`,
      piecesDe.get(parrain) ?? [],
    );
  }

  const suite = bilan.avertissements.length ? ` ⚠️ ${bilan.avertissements.join(" ")}` : "";
  return {
    ok: true,
    bilan,
    message: `Manquement notifié à l'apporteur : ${bilan.annulees} commission(s) annulée(s), ${bilan.retenues} retenue(s) avec avoir, ${bilan.reprises} reprise(s). Il peut contester par écrit : réponse motivée sous 30 jours.${suite}`,
  };
}

/**
 * RATTRAPAGE (passage horaire) : un avoir de neutralisation dont le PDF n'a pas pu être établi
 * (numéro écrit, pièce absente du stockage) est RÉGÉNÉRÉ, puis envoyé à l'apporteur. S'il échoue
 * encore, Williams est alerté (une fois par numéro). Rend le nombre d'avoirs régénérés.
 */
/** Marque au journal : la pièce de cet avoir est présente au stockage (vérifiée une fois). */
const PIECE_VERIFIEE = "commission_apporteur.avoir_piece_verifiee";
/** En deçà de cet âge (pièce figée), l'émission peut encore être en cours : la reprise n'y touche pas. */
const DELAI_REPRISE_AVOIR_MS = 15 * 60_000;

/**
 * UNE seule reprise à la fois par numéro d'avoir : verrou Postgres non bloquant, tenu jusqu'à la fin de
 * `reprise`. Une reprise simultanée ne l'obtient pas et ne fait rien ; il tombe seul si le processus meurt.
 */
async function sousVerrouDeLAvoir(numero: string, reprise: () => Promise<void>): Promise<void> {
  await prisma.$transaction(
    async (tx) => {
      const [verrou] = await tx.$queryRaw<
        { pris: boolean }[]
      >`SELECT pg_try_advisory_xact_lock(hashtext(${`reprise-avoir:${numero}`})) AS pris`;
      if (verrou?.pris) await reprise();
    },
    // Le rendu et le dépôt du PDF dépassent les 5 s accordées par défaut.
    { maxWait: 10_000, timeout: 10 * 60_000 },
  );
}

/**
 * RATTRAPAGE (passage horaire) : un avoir de neutralisation dont le PDF n'a pas pu être établi
 * (numéro écrit, pièce absente du stockage) est RÉGÉNÉRÉ à ses dates d'origine, puis envoyé à
 * l'apporteur. Date d'émission et facture rectifiée sont lues sur la PIÈCE FIGÉE, jamais sur la
 * commission (la libération puis la réimputation les y changent) ; sans elles, aucun PDF n'est établi.
 * Seule exception : l'avoir de NEUTRALISATION figé au rattrapage, sans facture rectifiée (voir plus bas).
 * Un avoir figé depuis 15 minutes ou moins est laissé à son émission, et un verrou par numéro interdit
 * deux reprises simultanées.
 * S'il échoue encore, Williams est alerté (une fois par numéro). Seuls les avoirs
 * pas encore confirmés présents sont vérifiés ; une panne du stockage n'arrête pas l'étape.
 * Rend le nombre d'avoirs régénérés.
 */
export async function regenererAvoirsSansPiece(maintenant: Date = new Date()): Promise<number> {
  const candidates = await prisma.commissionApporteur.findMany({
    where: { statut: "reprise", avoirNumero: { not: null } },
    select: {
      id: true,
      apporteurId: true,
      montantCents: true,
      avoirNumero: true,
      autofactureNumero: true,
      autofactureEmiseAt: true,
      presentationId: true,
      palier: true,
      activite: true,
    },
  });
  if (candidates.length === 0) return 0;
  // Parmi les autres avoirs, seuls ceux qui réduisent une ligne avant versement se rattrapent ici.
  const partiels = new Set<string | null>(
    (
      await prisma.activityLog.findMany({
        where: { action: AVOIR_PARTIEL, targetId: { in: candidates.map((l) => l.id) } },
        select: { targetId: true },
      })
    ).map((x) => x.targetId),
  );
  const lignes = candidates.filter(
    (l) => l.activite === ACTIVITE_NEUTRALISATION || partiels.has(l.id),
  );
  if (lignes.length === 0) return 0;
  const verifiees = new Set(
    (
      await prisma.activityLog.findMany({
        where: { action: PIECE_VERIFIEE, targetId: { in: lignes.map((l) => l.id) } },
        select: { targetId: true },
      })
    ).map((x) => x.targetId),
  );
  let n = 0;
  for (const l of lignes) {
    if (verifiees.has(l.id)) continue;
    const numero = l.avoirNumero!;
    try {
      await sousVerrouDeLAvoir(numero, async () => {
        if (await existsInR2(`apporteurs/autofactures/${l.apporteurId}/${numero}.pdf`)) {
          await tracer(PIECE_VERIFIEE, "commission_apporteur", l.id, null, { avoir: numero });
          return;
        }
        // Dates d'ORIGINE, lues sur les pièces figées : l'avoir, et l'autofacture qu'il rectifie.
        const figee = await prisma.pieceAutofactureApporteur.findUnique({
          where: { numero },
          select: {
            emiseAt: true,
            factureRectifiee: true,
            regimeTva: true,
            numeroTva: true,
            totalHtCents: true,
          },
        });
        // Émission trop récente : le passage suivant la reprendra, sans alerte d'ici là.
        if (figee && maintenant.getTime() - figee.emiseAt.getTime() <= DELAI_REPRISE_AVOIR_MS)
          return;
        const partiel = partiels.has(l.id);
        const origineId = l.palier?.startsWith(PREFIXE_PALIER_REPRISE)
          ? l.palier.slice(PREFIXE_PALIER_REPRISE.length)
          : null;
        const origine = origineId
          ? await prisma.commissionApporteur.findUnique({
              where: { id: origineId },
              select: { autofactureNumero: true, autofactureEmiseAt: true },
            })
          : null;
        // Pièce figée au rattrapage : elle ne dit pas la facture rectifiée. Un avoir de neutralisation naît
        // soldé, jamais libéré ni réimputé : sa ligne la porte encore. On la croit si la ligne d'origine dit
        // la même, et si la date figée est bien celle de l'émission. Un avoir partiel, lui, a pu être réimputé.
        const retrouvee =
          !partiel &&
          !!figee &&
          !!l.autofactureNumero &&
          l.autofactureNumero === origine?.autofactureNumero &&
          l.autofactureEmiseAt?.getTime() === figee.emiseAt.getTime()
            ? l.autofactureNumero
            : null;
        const facture = figee?.factureRectifiee ?? retrouvee;
        if (!figee || !facture) {
          await alerterAvoirSansPiece(l.apporteurId, numero, maintenant, "incomplete");
          return;
        }
        const figeeFacture = await prisma.pieceAutofactureApporteur.findUnique({
          where: { numero: facture },
          select: { emiseAt: true, origine: true },
        });
        // Une facture figée après coup peut porter une date de repli (`majAt`) : la ligne d'origine fait foi.
        const dateSure =
          !!figeeFacture && !["rattrapage", "reprise_migration"].includes(figeeFacture.origine);
        if (!dateSure && origine?.autofactureNumero !== facture) {
          await alerterAvoirSansPiece(l.apporteurId, numero, maintenant, "incomplete");
          return;
        }
        const dateFacture = dateSure ? figeeFacture.emiseAt : origine?.autofactureEmiseAt;
        // Le motif du manquement (libellé et e-mail) n'est repris que s'il est PROUVÉ par la trace écrite à
        // l'émission, jamais re-déduit d'un état qui a pu changer depuis : `retenir` sert aussi à l'avoir du
        // client, à la reprise d'une prime et à l'appel non retenu, qui gardent un libellé NEUTRE. Lecture
        // impossible : l'avoir est sauté pour ce passage (repris au suivant).
        const manquement = origineId && !partiel ? await avoirNeDUnManquement(origineId) : false;
        if (manquement === null) return;
        const jourAvoir = figee.emiseAt;
        const pdf = await genererPdfAutofacture({
          apporteurId: l.apporteurId,
          numero,
          periodeLibelle: partiel
            ? `réduction après l'avoir du client au ${dateFr(jourAvoir)} (art. 4.5)`
            : manquement
              ? `annulation pour manquement au ${dateFr(jourAvoir)} (art. 4.5 bis)`
              : libelleAvoirNeutre(jourAvoir),
          commissionIds: [l.id],
          // Montant FIGÉ (vide sur une pièce figée au rattrapage) : s'il ne retombe pas sur la ligne,
          // le générateur refuse la pièce.
          totalCents: figee.totalHtCents ?? Math.abs(l.montantCents ?? 0),
          maintenant: figee.emiseAt,
          regime: { regimeTva: figee.regimeTva, numeroTva: figee.numeroTva },
          avoir: {
            factureInitiale: facture,
            dateFactureInitiale: dateFacture ? dateFr(dateFacture) : null,
            ...(partiel
              ? {
                  imputation: imputationPartielle(facture),
                  designation: DESIGNATION_PARTIELLE,
                }
              : {
                  imputation: `annule la ligne retenue de l'autofacture N° ${facture}`,
                }),
          },
        });
        if (!pdf) {
          await alerterAvoirSansPiece(l.apporteurId, numero, maintenant, "non_etabli");
          return;
        }
        n += 1;
        await tracer(PIECE_VERIFIEE, "commission_apporteur", l.id, null, { avoir: numero });
        // Sans manquement prouvé, aucun e-mail : le gabarit parlerait d'un manquement qui n'a pas eu lieu.
        if (manquement)
          await prevenir(
            l.apporteurId,
            l.presentationId ?? l.apporteurId,
            { avoirSeul: true },
            `apporteur-manquement-avoir-${numero}`,
            [{ r2Key: pdf.r2Key, filename: pdf.filename }],
          );
      });
    } catch (err) {
      signalerErreurReseau(`manquement : rattrapage de l'avoir ${numero}`, err);
    }
  }
  return n;
}

/**
 * L'avoir dont la ligne retenue a pour identifiant `origineId` vient-il d'un manquement constaté ? Réponse donnée par
 * les traces écrites à l'émission sur la ligne d'origine : celle du manquement, et aucune d'un appel non retenu.
 * Rend `null` quand elles ne peuvent pas être lues : l'appelant saute l'avoir pour ce passage.
 */
async function avoirNeDUnManquement(origineId: string): Promise<boolean | null> {
  try {
    const trace = (action: string) =>
      prisma.activityLog.findFirst({
        where: { action, targetType: "commission_apporteur", targetId: origineId },
        select: { id: true },
      });
    if ((await trace(ACTION_RETENUE_APPEL_NON_RETENU)) !== null) return false;
    return (await trace(ACTION_RETENUE_MANQUEMENT)) !== null;
  } catch (err) {
    signalerErreurReseau("manquement : origine d'un avoir à régénérer (lecture)", err);
    return null;
  }
}

/** Une alerte par numéro d'avoir, lue par l'équipe : ce qui bloque, et ce qu'il faut faire. */
async function alerterAvoirSansPiece(
  apporteurId: string,
  numero: string,
  maintenant: Date,
  raison: "non_etabli" | "incomplete",
) {
  const jobId = `apporteur-avoir-sans-piece-${numero}`;
  if (await dejaEnvoye(jobId)) return;
  const suite =
    raison === "incomplete"
      ? "Il manque dans nos données la facture qu'il corrige ou sa date d'origine : par prudence, aucun PDF n'est créé tant que cette information manque. Transmettez ce numéro à la personne qui s'occupe du site."
      : "À vérifier : le nom, l'adresse et le SIREN sur la fiche de l'apporteur. Un nouvel essai a lieu à chaque heure ; si la fiche est complète, la panne vient du site : transmettez ce numéro à la personne qui s'en occupe.";
  await enqueueEmail(
    "qualiopi-alerte-interne",
    destinataireAlertesInternes(),
    "fr",
    {
      niveau: "important",
      code: "apporteur_avoir_sans_piece",
      titre: `Avoir ${numero} : PDF non créé`,
      message: `L'avoir ${numero} est enregistré, mais son PDF n'existe pas encore : l'apporteur ne l'a pas reçu. ${suite} Cette alerte n'est envoyée qu'une fois.`,
      cibleType: "ApporteurReseau",
      cibleId: apporteurId,
      createdAt: maintenant.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
    },
    { jobId, entityType: "ApporteurReseau", entityId: apporteurId },
  );
}

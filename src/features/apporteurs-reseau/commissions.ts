/**
 * Réseau d'apporteurs (démarrage manuel) — les COMMISSIONS.
 *
 * Elles naissent dans le passage (`passage-quotidien.ts`) ; la console les qualifie
 * (formation : choix du palier). Dès qu'une commission est DUE, `facturation.ts` établit
 * l'autofacture et l'envoie ; « Virement fait » la marque versée. Montants en centimes,
 * arrondis au centime le plus proche (`regles.ts`, contrat 4.5).
 *
 * Autofacture : numéro de série `AXI-APP-AAAA-NNNN`, UN numéro par apporteur et par passe
 * (toutes les lignes facturées ensemble le partagent). Le PDF est généré par
 * `genererPdfAutofacture` ; s'il rend `null`, rien n'est écrit (pas de facture sans pièce).
 */

// ⚠️ Atteint par le WORKER (passage quotidien, tsx hors Next) : aucun `server-only` ici.

import { echeanceContratPiece, echeancesContratParPiece } from "./echeance-contrat";
import { departsEcheance, echeancesPrimes } from "./echeance-prime";
import { paiementsIntegrauxParFacture } from "./paiement-integral";
import {
  ACTIVITE_PRIME_CHALLENGE,
  LIBELLE_PRIME_PAR_DEFAUT,
  PREFIXE_PALIER_CHALLENGE,
  challengeIdDuPalier,
  estPrimeChallenge,
  facturesClientDesLignes,
  titresDesPrimes,
} from "./prime-challenge";
import {
  dateEmissionDeLaPiece,
  echeancesFigees,
  piecesFigees,
  piecesFigeesDisponible,
  regimeApplicableAu,
  regimesDesPieces,
  type RegimeFige,
} from "./tva-pieces";
import { prisma } from "@/lib/prisma";
import { decryptPii } from "@/lib/pii-crypto";
import type { Prisma, StatutCommissionApporteur } from "../../../prisma/generated/client";

import {
  construireDonneesAutofacture,
  jourParis,
  regimeHonorairesApporteur,
  totalTtcPieceCents,
  type ApporteurPourAutofacture,
} from "./autofacture-donnees";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { computeTotauxFacture, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import { regimeFactureDepuisHonoraires } from "@/server/qualiopi/remuneration/autofacture-pieces";
import { siretDe, siretsDe } from "./siret-apporteur";
import { envoyer, type ResultatEnvoi } from "./envois";
import { urlDossier } from "./jeton";
import { MESSAGE_JOURNEE_IA_GRILLE_V2 } from "./journee-ia-grille";
import { signalerErreurReseau } from "./signaler";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { enqueueEmail } from "@/server/queue/queues";
import { dateEffetAvenant } from "./regle-attribution";
import { lireAvenantEnregistre } from "./avenant/depot";
import {
  calculerCommissionSelonGrilleAvecRegle,
  analyserLignesConference,
  versionContratSignee,
  type RegleAppliquee,
  DEVELOPPEMENT_WEB_COMMISSIONNE_DEPUIS,
  estPalierFormation,
  JOURNEES_MIN_FORMATION_LONGUE,
  palierFormationLongue,
  grilleDeLaCommande,
  MESSAGE_GRILLE_INCONNUE,
  type GrilleCommission,
  commissionJourneeIaCents,
  PALIER_JOURNEE_IA,
  PRIX_REFERENCE_JOURNEE_IA_CENTS,
  quantiteSessions,
  type CalculCommission,
  etatVigilance,
  euros,
  PALIER_CONFERENCE,
  PARRAINAGE_BPS,
} from "./regles";
import { nomErreurNeutre } from "./nom-erreur-neutre";

type RegimeApporteur = ApporteurPourAutofacture["regimeTva"];

// ── Vigilance ────────────────────────────────────────────────────────────

/** Statuts qui comptent dans le cumul de vigilance (contrat art. 5.4). */
export const STATUTS_CUMUL: readonly StatutCommissionApporteur[] = [
  "due",
  "versee",
  "en_attente_vigilance",
];

/** Pièces courantes `vigilance` ET `immatriculation` conformes, l'attestation non expirée. */
export function piecesVigilanceConformes(
  pieces: ReadonlyArray<{
    type: string;
    statut: string;
    expireAt: Date | null;
    remplaceeAt: Date | null;
  }>,
  maintenant: Date,
): boolean {
  const courantes = pieces.filter((p) => p.remplaceeAt === null && p.statut === "conforme");
  const vigilance = courantes.some(
    (p) =>
      p.type === "vigilance" && p.expireAt !== null && p.expireAt.getTime() > maintenant.getTime(),
  );
  const immatriculation = courantes.some((p) => p.type === "immatriculation");
  return vigilance && immatriculation;
}

export async function piecesVigilanceValides(
  apporteurId: string,
  maintenant: Date,
): Promise<boolean> {
  const pieces = await prisma.pieceApporteur.findMany({
    where: { apporteurId, type: { in: ["vigilance", "immatriculation"] }, remplaceeAt: null },
    select: { type: true, statut: true, expireAt: true, remplaceeAt: true },
  });
  return piecesVigilanceConformes(pieces, maintenant);
}

/** Relances de la demande de pièces : une tous les 15 jours après le dernier envoi, trois au plus. */
export const RELANCE_VIGILANCE_JOURS = 15;
export const RELANCES_VIGILANCE_MAX = 3;

/**
 * Quelle relance envoyer maintenant ? `envoisAt` = dates d'envoi de la demande initiale puis
 * de chaque relance déjà partie (ordre chronologique). Rend le numéro de la relance (1 à 3), ou
 * `null` : rien n'est parti, le délai n'est pas écoulé, ou les trois relances sont faites. Pur.
 */
export function relanceVigilanceDue(envoisAt: readonly Date[], maintenant: Date): 1 | 2 | 3 | null {
  if (envoisAt.length === 0 || envoisAt.length > RELANCES_VIGILANCE_MAX) return null;
  const dernier = Math.max(...envoisAt.map((d) => d.getTime()));
  if (maintenant.getTime() < dernier + RELANCE_VIGILANCE_JOURS * 86_400_000) return null;
  return envoisAt.length as 1 | 2 | 3;
}

/** Clé « une fois » d'une relance : une par numéro. */
export function jobIdRelanceVigilance(apporteurId: string, numero: 1 | 2 | 3): string {
  return `apporteur-vigilance-relance-${apporteurId}-${numero}`;
}

/** Envoi de la demande initiale et des relances déjà parties, dans l'ordre. */
async function envoisDemandeVigilance(apporteurId: string): Promise<Date[]> {
  const l = await prisma.emailLog.findMany({
    where: {
      template: "apporteur-vigilance",
      entityType: "ApporteurReseau",
      entityId: apporteurId,
      sentAt: { not: null },
      status: { not: "failed" },
      OR: [
        { jobId: jobIdVigilance(apporteurId, "premiere") },
        { jobId: { startsWith: `apporteur-vigilance-relance-${apporteurId}-` } },
      ],
    },
    select: { sentAt: true },
    orderBy: { sentAt: "asc" },
  });
  return l.map((x) => x.sentAt).filter((d): d is Date => d instanceof Date);
}

/** Clé « une fois » de l'alerte quand les trois relances sont faites et que rien n'est revenu. */
export function jobIdAlerteRelancesEpuisees(apporteurId: string, dernierEnvoiAt: number): string {
  return `apporteur-vigilance-abandon-alerte-${apporteurId}-${dernierEnvoiAt}`;
}

/**
 * Les trois relances sont parties et, 15 jours après la dernière, aucune pièce n'est arrivée : plus rien
 * ne part et les commissions restent bloquées. L'équipe est alertée, UNE fois (clé = apporteur + date du dernier envoi : un blocage ultérieur, après de nouveaux envois, alerte à nouveau). Interne :
 * jamais l'apporteur, ni adresse ni nom. Ne lève pas.
 */
async function alerterRelancesEpuisees(
  apporteurId: string,
  envoisAt: readonly Date[],
  maintenant: Date,
): Promise<void> {
  try {
    if (envoisAt.length <= RELANCES_VIGILANCE_MAX) return;
    const dernier = Math.max(...envoisAt.map((d) => d.getTime()));
    if (maintenant.getTime() < dernier + RELANCE_VIGILANCE_JOURS * 86_400_000) return;
    // Une pièce déposée attend la vérification de Williams : il est déjà alerté (alerte-vigilance).
    const enAttente = await prisma.pieceApporteur.count({
      where: {
        apporteurId,
        type: { in: ["vigilance", "immatriculation"] },
        statut: "deposee",
        remplaceeAt: null,
        purgeeAt: null,
      },
    });
    if (enAttente > 0) return;
    const jobId = jobIdAlerteRelancesEpuisees(apporteurId, dernier);
    if (await dejaEnvoye(jobId)) return;
    await enqueueEmail(
      "qualiopi-alerte-interne",
      destinataireAlertesInternes(),
      "fr",
      {
        niveau: "important",
        code: "apporteur_vigilance_relances_epuisees",
        titre: "Pièces de vigilance : trois relances sans réponse, commissions bloquées",
        message:
          "Un apporteur n'a pas répondu aux trois relances de ses pièces (attestation de vigilance, justificatif d'immatriculation). Plus aucune relance ne part et ses commissions restent en attente. Le contacter directement.",
        cibleType: "ApporteurReseau",
        cibleId: apporteurId,
        rubrique: "apporteurs",
        chemin: `apporteurs/${apporteurId}`,
        createdAt: maintenant.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
      },
      { jobId, entityType: "ApporteurReseau", entityId: apporteurId },
    );
  } catch (err) {
    signalerErreurReseau("alerte : relances de vigilance épuisées", err);
  }
}

/**
 * Relance la demande de pièces si elle est due (et qu'aucune pièce n'attend déjà la vérification
 * de Williams). Même gabarit que la demande initiale. Rend vrai si une relance est partie.
 */
export async function relancerVigilance(apporteurId: string, maintenant: Date): Promise<boolean> {
  const envois = await envoisDemandeVigilance(apporteurId);
  const numero = relanceVigilanceDue(envois, maintenant);
  if (numero === null) {
    await alerterRelancesEpuisees(apporteurId, envois, maintenant);
    return false;
  }
  const enAttente = await prisma.pieceApporteur.count({
    where: {
      apporteurId,
      type: { in: ["vigilance", "immatriculation"] },
      statut: "deposee",
      remplaceeAt: null,
      purgeeAt: null,
    },
  });
  if (enAttente > 0) return false;
  const jobId = jobIdRelanceVigilance(apporteurId, numero);
  if (await dejaEnvoye(jobId)) return false;
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, prenom: true, nom: true, email: true, versionLien: true },
  });
  if (!a) return false;
  const dossierUrl = urlDossier(a.id, a.versionLien);
  const r = await envoyer({
    gabarit: "apporteur-vigilance",
    destinataire: decryptPii(a.email) ?? "",
    payload: {
      contactName: [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" "),
      ...(dossierUrl ? { dossierUrl } : {}),
      variante: "premiere",
      // Gabarit « Petit rappel » : même demande, objet et ouverture distincts de la demande initiale.
      relance: numero,
    },
    entityType: "ApporteurReseau",
    entityId: a.id,
    jobId,
  });
  return r === "envoye";
}

/**
 * Libère les commissions en attente dès que les pièces sont conformes — appelée au jugement de la
 * pièce par Williams, pas au passage du lendemain. Rend le nombre de commissions libérées.
 */
export async function libererSiPiecesValides(
  apporteurId: string,
  maintenant: Date = new Date(),
): Promise<number> {
  if (!(await piecesVigilanceValides(apporteurId, maintenant))) return 0;
  const r = await prisma.commissionApporteur.updateMany({
    where: { apporteurId, statut: "en_attente_vigilance" },
    data: { statut: "due" },
  });
  return r.count;
}

export async function cumulVigilanceCents(
  apporteurId: string,
  saufId?: string,
  maintenant: Date = new Date(),
): Promise<number> {
  const where = {
    apporteurId,
    statut: { in: [...STATUTS_CUMUL] },
    ...(saufId ? { id: { not: saufId } } : {}),
  };
  const r = await prisma.commissionApporteur.aggregate({ where, _sum: { montantCents: true } });
  const ht = r._sum.montantCents ?? 0;
  // Art. 6.2 (analyse du 09/10) : la Société apprécie le cumul TOUTES TAXES COMPRISES, par
  // prudence. Un apporteur en franchise : TTC = HT. Régime illisible : le HT (comportement d'avant).
  try {
    // Une commission pas encore facturée prend le régime applicable à `maintenant` ; une commission
    // facturée garde celui de SON autofacture (décision de Will : le régime est figé par pièce).
    const auj = await regimeApplicableAu(apporteurId, jourParis(maintenant));
    const base = totalTtcPieceCents(auj.regimeTva, [ht]);
    if (!(await piecesFigeesDisponible())) return base;
    const groupes = await prisma.commissionApporteur.groupBy({
      by: ["autofactureNumero"],
      where: { ...where, autofactureNumero: { not: null } },
      _sum: { montantCents: true },
    });
    const regimes = await regimesDesPieces(groupes.map((g) => g.autofactureNumero!));
    // Aucune pièce d'un autre régime que celui d'aujourd'hui : le calcul d'avant, à l'identique.
    if (
      !groupes.some(
        (g) =>
          regimes.has(g.autofactureNumero!) && regimes.get(g.autofactureNumero!) !== auj.regimeTva,
      )
    )
      return base;
    let reste = ht;
    let total = 0;
    for (const g of groupes) {
      const somme = g._sum.montantCents ?? 0;
      reste -= somme;
      total += totalTtcPieceCents(regimes.get(g.autofactureNumero!) ?? auj.regimeTva, [somme]);
    }
    return total + totalTtcPieceCents(auj.regimeTva, [reste]);
  } catch {
    return ht;
  }
}

/** Un e-mail de la journée est-il déjà parti (ou en route) sous ce `jobId` ? */
export async function dejaEnvoye(jobId: string): Promise<boolean> {
  const n = await prisma.emailLog.count({ where: { jobId, status: { not: "failed" } } });
  return n > 0;
}

export type VarianteVigilance = "premiere" | "renouvellement";

/** Clé « une fois » de la demande de pièces. */
export function jobIdVigilance(
  apporteurId: string,
  variante: VarianteVigilance,
  echeance?: Date,
): string {
  return variante === "premiere"
    ? `apporteur-vigilance-premiere-${apporteurId}`
    : `apporteur-vigilance-renouvellement-${apporteurId}-${(echeance ?? new Date(0)).toISOString().slice(0, 10)}`;
}

/** Demande les pièces de vigilance, UNE fois par clé. */
export async function demanderVigilance(
  apporteurId: string,
  variante: VarianteVigilance,
  echeance?: Date,
): Promise<ResultatEnvoi | "deja"> {
  const jobId = jobIdVigilance(apporteurId, variante, echeance);
  if (await dejaEnvoye(jobId)) return "deja";
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { id: true, prenom: true, nom: true, email: true, versionLien: true },
  });
  if (!a) return "indisponible";
  const dossierUrl = urlDossier(a.id, a.versionLien);
  return envoyer({
    gabarit: "apporteur-vigilance",
    destinataire: decryptPii(a.email) ?? "",
    payload: {
      contactName: [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" "),
      ...(dossierUrl ? { dossierUrl } : {}),
      variante,
    },
    entityType: "ApporteurReseau",
    entityId: a.id,
    jobId,
  });
}

/**
 * Statut d'une commission CALCULÉE au regard de la vigilance, et faut-il demander les pièces.
 */
export async function statutApresVigilance(
  apporteurId: string,
  montantCents: number,
  maintenant: Date,
  saufId?: string,
): Promise<{ statut: "due" | "en_attente_vigilance"; demander: boolean }> {
  const [cumul, valides] = await Promise.all([
    cumulVigilanceCents(apporteurId, saufId, maintenant),
    piecesVigilanceValides(apporteurId, maintenant),
  ]);
  // Le cumul est en TTC (art. 6.2) : la nouvelle commission s'y ajoute en TTC aussi, au régime
  // applicable à `maintenant`, comme `cumulVigilanceCents` et la facturation.
  const regime = (await regimeApplicableAu(apporteurId, jourParis(maintenant))).regimeTva;
  const v = etatVigilance({
    cumulCents: cumul,
    nouvelleCents: totalTtcPieceCents(regime, [montantCents]),
    piecesValides: valides,
  });
  return { statut: v.attendre ? "en_attente_vigilance" : "due", demander: v.demander };
}

// ── Grille de la ligne (décision du 27/11) ───────────────────────────────

/**
 * La grille d'une ligne de commission et la date de signature de sa commande : version signée par
 * l'apporteur de la présentation, date de déclaration, date de signature de la commande (devis
 * accepté, sinon émission de la facture). Une donnée manquante → grille `null` (ESCALADE).
 */
export async function grilleDeLaLigne(c: {
  presentationId: string | null;
  factureId: string;
}): Promise<{ grille: GrilleCommission | null; signeeAt: Date | null }> {
  const [fac, pres] = await Promise.all([
    prisma.factureFormation.findUnique({
      where: { id: c.factureId },
      select: { emiseAt: true, devis: { select: { acceptedAt: true } } },
    }),
    c.presentationId
      ? prisma.presentationEntreprise.findUnique({
          where: { id: c.presentationId },
          select: {
            recueAt: true,
            apporteurId: true,
            apporteur: { select: { signatureApporteur: true } },
          },
        })
      : null,
  ]);
  const signeeAt = fac?.devis?.acceptedAt ?? fac?.emiseAt ?? null;
  if (!pres || !signeeAt) return { grille: null, signeeAt };
  // Avenant 2.8 ENREGISTRÉ : sa date d'effet bascule la grille (art. 13.5), pas celle d'une
  // simple acceptation ni d'un refus.
  const avenant = await lireAvenantEnregistre(pres.apporteurId);
  return {
    grille: grilleDeLaCommande({
      signature: pres.apporteur?.signatureApporteur,
      declareeAt: pres.recueAt,
      commandeSigneeAt: signeeAt,
      avenant28EffetAt: dateEffetAvenant(avenant),
    }),
    signeeAt,
  };
}

// ── Qualifier une formation ──────────────────────────────────────────────

/** Version du contrat signée par cet apporteur (`null` si illisible : rien n'est inventé). */
async function versionSignee(apporteurId: string): Promise<string | null> {
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signatureApporteur: true },
  });
  return versionContratSignee(a?.signatureApporteur);
}

export async function qualifierCommission(
  id: string,
  palier: string,
  quantite: number = 1,
  maintenant: Date = new Date(),
  /** Formation de 3 jours ou plus seulement : nombre de sessions (`null` : non indiqué). */
  sessions: number | null = null,
): Promise<{ ok: true; montantCents: number } | { ok: false; message: string }> {
  // Le suffixe « -2s » est posé par le calcul, jamais reçu.
  const longue = palierFormationLongue(palier);
  if (longue && longue.p.id !== palier) return { ok: false, message: "Palier inconnu." };
  if (palier !== PALIER_CONFERENCE && palier !== PALIER_JOURNEE_IA && !estPalierFormation(palier))
    return { ok: false, message: "Palier inconnu." };
  const c = await prisma.commissionApporteur.findUnique({
    where: { id },
    select: {
      id: true,
      apporteurId: true,
      presentationId: true,
      factureId: true,
      parrainage: true,
      activite: true,
      factureHtCents: true,
      statut: true,
    },
  });
  if (!c) return { ok: false, message: "Commission introuvable." };
  if (c.statut !== "a_qualifier" || c.parrainage)
    return { ok: false, message: "Cette commission n'est pas à qualifier." };
  const journeeIa = palier === PALIER_JOURNEE_IA;
  // Journée IA (A1.1) : Williams tranche une commande que le passage n'a pas su lire seul ; elle
  // peut porter l'activité formation, audit, intégration ou aucune (« inconnue »).
  // Journée IA : décision humaine, quelle que soit l'activité de la facture.
  if (!journeeIa && c.activite !== "formation" && c.activite !== "conference")
    return { ok: false, message: "Seule une formation se qualifie par palier." };
  const q = quantiteSessions(quantite);
  // Grille de la version signée (27/11) ; conférence en grille v3 : la date de signature de la
  // commande décide du forfait (avant le 26/11/2026) ou de 0 €.
  const { grille, signeeAt } = await grilleDeLaLigne(c);
  if (grille === null) return { ok: false, message: MESSAGE_GRILLE_INCONNUE };
  // Point 17 : la Journée IA n'est pas dans la grille v2 (A1.5, A1.7) ; ni 500 € ni 0 € ici.
  if (journeeIa && grille === "v2") return { ok: false, message: MESSAGE_JOURNEE_IA_GRILLE_V2 };
  if (!longue && sessions !== null)
    return {
      ok: false,
      message: "Pour ce palier, laissez la case Sessions vide : la quantité suffit.",
    };
  // Grille v3 : 1 000 € par session. À partir de 6 journées il peut y en avoir plusieurs : à dire.
  if (
    longue &&
    grille === "v3" &&
    sessions === null &&
    quantite >= 2 * JOURNEES_MIN_FORMATION_LONGUE
  )
    return {
      ok: false,
      message:
        "6 journées ou plus : indiquez le nombre de sessions (1 s'il n'y en a qu'une). La commission est de 1 000 € par session.",
    };
  if (
    longue &&
    sessions !== null &&
    quantite >= JOURNEES_MIN_FORMATION_LONGUE &&
    quantite < JOURNEES_MIN_FORMATION_LONGUE * sessions
  )
    return {
      ok: false,
      message:
        "Chaque session doit durer au moins 3 journées : vérifiez les journées et les sessions.",
    };
  const palierCalcul =
    longue && grille === "v3" && (sessions ?? 1) > 1 ? `${palier}-${sessions}s` : palier;
  let regle: RegleAppliquee | null = null;
  let calc: CalculCommission;
  if (journeeIa) {
    calc = {
      statut: "calculee",
      montantCents: commissionJourneeIaCents(c.factureHtCents, q),
      palier: PALIER_JOURNEE_IA,
      prixPublicCents: PRIX_REFERENCE_JOURNEE_IA_CENTS * q,
    };
    regle = "journee_ia";
  } else {
    const r = calculerCommissionSelonGrilleAvecRegle({
      activite: palier === PALIER_CONFERENCE ? "conference" : "formation",
      factureHtCents: c.factureHtCents,
      palier: palierCalcul,
      quantite,
      signeeAt,
      grille,
    });
    calc = r.calcul;
    regle = r.regle;
  }
  if (calc.statut !== "calculee")
    return {
      ok: false,
      message:
        palier === PALIER_CONFERENCE
          ? "Conférence signée à partir du 26/11/2026 : aucune commission (contrat 2.8)."
          : estPalierFormation(palier) && palier.endsWith("-3j-plus")
            ? "Formation de 3 jours ou plus : indiquez le nombre de journées (3 au moins) en quantité."
            : "Calcul impossible pour ce palier.",
    };
  const v = await statutApresVigilance(c.apporteurId, calc.montantCents, maintenant, c.id);
  const r = await prisma.commissionApporteur.updateMany({
    where: { id, statut: "a_qualifier" },
    data: {
      // Une facture de conférence typée « formation » : la ligne devient une conférence.
      ...(palier === PALIER_CONFERENCE ? { activite: "conference" } : {}),
      palier: calc.palier,
      prixPublicHtCents: calc.prixPublicCents,
      montantCents: calc.montantCents,
      statut: v.statut,
      // Règle et version posées au calcul, sous la garde `a_qualifier` : jamais rétroactif.
      regleAppliquee: regle,
      versionContrat: await versionSignee(c.apporteurId),
    },
  });
  if (r.count !== 1) return { ok: false, message: "Cette commission vient d'être qualifiée." };
  if (v.demander) await demanderVigilance(c.apporteurId, "premiere");
  await qualifierPartParrainage(c.factureId, c.apporteurId, calc.montantCents, maintenant);
  return { ok: true, montantCents: calc.montantCents };
}

/** Activités qu'une ligne « à qualifier » peut recevoir quand la facture n'en portait pas. */
export const ACTIVITES_CLASSABLES = [
  "formation",
  "un_a_un",
  "audit",
  "implementation",
  "site_web",
  "conference",
] as const;
export type ActiviteClassable = (typeof ACTIVITES_CLASSABLES)[number];

/**
 * Une ligne « à qualifier » qui n'est pas une formation (activité de la facture inconnue) :
 * Williams la classe. 1-to-1, audit, intégration : la commission se calcule tout de suite sur le
 * HT facturé. Site web : 15 % du HT facturé (annexe 1, A1.5 du contrat 2.8). Coaching : aucune commission, ligne close à 0 €. Formation :
 * l'activité est posée, le palier se choisit ensuite comme d'habitude.
 */
export async function classerActiviteCommission(
  id: string,
  activite: string,
  maintenant: Date = new Date(),
): Promise<{ ok: true; message: string } | { ok: false; message: string }> {
  if (!(ACTIVITES_CLASSABLES as readonly string[]).includes(activite))
    return { ok: false, message: "Activité inconnue." };
  const c = await prisma.commissionApporteur.findUnique({
    where: { id },
    select: {
      id: true,
      apporteurId: true,
      presentationId: true,
      factureId: true,
      parrainage: true,
      activite: true,
      factureHtCents: true,
      statut: true,
    },
  });
  if (!c) return { ok: false, message: "Commission introuvable." };
  if (
    c.statut !== "a_qualifier" ||
    c.parrainage ||
    c.activite === "formation" ||
    c.activite === ACTIVITE_PRIME_CHALLENGE
  )
    return { ok: false, message: "Cette commission n'est pas à classer." };
  const choisie = activite as ActiviteClassable;
  if (choisie === "formation") {
    const r = await prisma.commissionApporteur.updateMany({
      where: { id, statut: "a_qualifier" },
      data: { activite: "formation" },
    });
    return r.count === 1
      ? { ok: true, message: "Classée en formation : choisissez maintenant son palier." }
      : { ok: false, message: "Cette commission vient d'être modifiée." };
  }
  // Grille de la version signée (27/11) : inconnue → ESCALADE, rien n'est clos ni calculé.
  const { grille, signeeAt } = await grilleDeLaLigne(c);
  if (grille === null) return { ok: false, message: MESSAGE_GRILLE_INCONNUE };
  // Développement web (grille v3) : jamais de commission rétroactive (4.1) — une commande signée
  // avant la date d'effet est close à 0 €, comme au passage quotidien.
  const venteAnterieure =
    grille === "v3" &&
    choisie === "site_web" &&
    (!signeeAt || signeeAt < DEVELOPPEMENT_WEB_COMMISSIONNE_DEPUIS);
  // Conférences (A1.4 bis, 500 € chacune) : le nombre se lit sur les lignes du devis, jamais 1 par défaut.
  let quantiteConf: number | null = null;
  if (choisie === "conference") {
    const fac = await prisma.factureFormation.findUnique({
      where: { id: c.factureId },
      select: { lignes: true, devis: { select: { lignes: true } } },
    });
    quantiteConf = analyserLignesConference(fac?.devis ? fac.devis.lignes : fac?.lignes).quantite;
  }
  const avecRegle = venteAnterieure
    ? null
    : calculerCommissionSelonGrilleAvecRegle({
        activite: choisie,
        factureHtCents: c.factureHtCents,
        ...(quantiteConf !== null ? { quantite: quantiteConf } : {}),
        signeeAt,
        grille,
      });
  const calc: CalculCommission = avecRegle ? avecRegle.calcul : { statut: "aucune" };
  // Quantité illisible : même règle que le passage quotidien (PR 2521) — refus dès que le calcul
  // tomberait sur 1 conférence = 500 € par défaut, quelle que soit la grille. Si la grille ne paie
  // rien (« aucune »), le nombre est sans objet et la ligne se clôt à 0 € comme avant.
  if (choisie === "conference" && quantiteConf === null && calc.statut === "calculee") {
    // Rien n'est calculé, mais l'activité est posée : la console ne propose le palier « Conférence »
    // que sur une ligne d'activité conférence. La ligne reste « à qualifier », sans montant, pour que
    // la quantité puisse être saisie ensuite.
    const r = await prisma.commissionApporteur.updateMany({
      where: { id, statut: "a_qualifier" },
      data: { activite: "conference" },
    });
    if (r.count !== 1) return { ok: false, message: "Cette commission vient d'être modifiée." };
    return {
      ok: false,
      message:
        "Nombre de conférences illisible sur le devis : qualifiez la ligne avec le palier « Conférence » et la quantité.",
    };
  }
  if (calc.statut === "aucune") {
    // La vraie raison, jamais un message générique : une commande de développement web signée avant
    // la date d'effet n'est pas « sans commission », elle est antérieure au contrat 2.8.
    const raison = venteAnterieure
      ? "Commande antérieure au contrat 2.8 (développement web) : aucune commission, ligne close à 0 €."
      : "Aucune commission pour ce type de prestation : ligne close à 0 €.";
    const r = await prisma.commissionApporteur.updateMany({
      where: { id, statut: "a_qualifier" },
      data: {
        activite: choisie,
        palier: "aucune-commission",
        montantCents: 0,
        statut: "versee",
        verseeAt: maintenant,
      },
    });
    if (r.count !== 1) return { ok: false, message: "Cette commission vient d'être modifiée." };
    // La part du parrain suit la commission du filleul : aucune non plus.
    await clorePartParrainage(c.factureId, c.apporteurId, maintenant);
    return {
      ok: true,
      message: raison,
    };
  }
  if (calc.statut !== "calculee") return { ok: false, message: "Calcul impossible." };
  const v = await statutApresVigilance(c.apporteurId, calc.montantCents, maintenant, c.id);
  const r = await prisma.commissionApporteur.updateMany({
    where: { id, statut: "a_qualifier" },
    data: {
      activite: choisie,
      ...(calc.palier ? { palier: calc.palier } : {}),
      montantCents: calc.montantCents,
      statut: v.statut,
      regleAppliquee: avecRegle?.regle ?? null,
      versionContrat: await versionSignee(c.apporteurId),
    },
  });
  if (r.count !== 1) return { ok: false, message: "Cette commission vient d'être modifiée." };
  if (v.demander) await demanderVigilance(c.apporteurId, "premiere");
  await qualifierPartParrainage(c.factureId, c.apporteurId, calc.montantCents, maintenant);
  return { ok: true, message: `Qualifiée : ${euros(calc.montantCents)}.` };
}

/** Ferme à 0 € la part du parrain d'une commission sans commission. */
async function clorePartParrainage(
  factureId: string,
  filleulId: string,
  maintenant: Date,
): Promise<void> {
  const filleul = await prisma.apporteurReseau.findUnique({
    where: { id: filleulId },
    select: { parrainId: true },
  });
  if (!filleul?.parrainId) return;
  await prisma.commissionApporteur.updateMany({
    where: { factureId, apporteurId: filleul.parrainId, parrainage: true, statut: "a_qualifier" },
    data: { montantCents: 0, statut: "versee", verseeAt: maintenant, palier: "aucune-commission" },
  });
}

/** La part du parrain, restée « à qualifier » avec la commission du filleul. */
async function qualifierPartParrainage(
  factureId: string,
  filleulId: string,
  montantFilleulCents: number,
  maintenant: Date,
): Promise<void> {
  const filleul = await prisma.apporteurReseau.findUnique({
    where: { id: filleulId },
    select: { parrainId: true },
  });
  if (!filleul?.parrainId) return;
  const part = await prisma.commissionApporteur.findUnique({
    where: {
      factureId_apporteurId_parrainage: {
        factureId,
        apporteurId: filleul.parrainId,
        parrainage: true,
      },
    },
    select: { id: true, statut: true, apporteurId: true },
  });
  if (!part || part.statut !== "a_qualifier") return;
  // La fenêtre de 6 mois a déjà été vérifiée à la création de la ligne.
  const montant = Math.round((montantFilleulCents * PARRAINAGE_BPS) / 10_000);
  const v = await statutApresVigilance(part.apporteurId, montant, maintenant, part.id);
  await prisma.commissionApporteur.updateMany({
    where: { id: part.id, statut: "a_qualifier" },
    data: {
      montantCents: montant,
      statut: v.statut,
      regleAppliquee: "parrainage_10",
      versionContrat: await versionSignee(part.apporteurId),
    },
  });
  if (v.demander) await demanderVigilance(part.apporteurId, "premiere");
}

// ── Lecture pour la console ──────────────────────────────────────────────

export interface CommissionVue {
  id: string;
  apporteurId: string;
  apporteur: string;
  entreprise: string | null;
  factureNumero: string | null;
  parrainage: boolean;
  activite: string;
  palier: string | null;
  factureHtCents: number;
  montantCents: number | null;
  statut: StatutCommissionApporteur;
  releveMois: string | null;
  autofactureNumero: string | null;
  /** Reprise : numéro de son avoir d'autofacture. */
  avoirNumero: string | null;
  /** Autofacture impossible faute de donnée : ce qui manque, depuis quand. */
  autofactureAttenteMotif: string | null;
  /** Contestation écrite du client en cours (art. 4.2 bis) : depuis quand, et laquelle. */
  litigeDepuis: Date | null;
  litigeMotif: string | null;
  /** Prestation réalisée (art. 4.2) : date et source ; `null` = en attente de réalisation. */
  prestationRealiseeAt: Date | null;
  prestationRealiseePar: string | null;
  autofactureAttenteDepuis: Date | null;
  verseeAt: Date | null;
  creeAt: Date;
  /** Encaissement (paiement soldant la facture), repli : création de la ligne. */
  encaisseeAt: Date;
  /**
   * Paiement INTÉGRAL de la commande (`paiementIntegralLe`, même source que l'autofacture, son PDF
   * et l'alerte « à virer ») : le délai de 30 jours en part. Lu pour les lignes facturées.
   */
  paiementIntegralAt: Date | null;
  /** Contrat 2.13 : l'échéance de la pièce, qui remplace le calcul à 30 jours. */
  echeanceContrat?: Date;
  /** Échéance figée sur la pièce (art. 5.4), sinon `null`. */
  echeanceFigee?: Date | null;
  /** Date d'émission de l'autofacture (`autofactureEmiseAt`, repli sur la dernière écriture). */
  emissionAt: Date;
}

/** Taille d'une page de la liste des commissions (précédent / suivant dans la console). */
export const COMMISSIONS_PAR_PAGE = 100;

export async function lireCommissions(
  statut: StatutCommissionApporteur | null,
  page = 1,
): Promise<CommissionVue[]> {
  const p = Math.max(1, Math.floor(page));
  const lignes = await prisma.commissionApporteur.findMany({
    where: statut ? { statut } : {},
    orderBy: [{ creeAt: "desc" }, { id: "asc" }],
    take: COMMISSIONS_PAR_PAGE,
    skip: (p - 1) * COMMISSIONS_PAR_PAGE,
    include: {
      apporteur: { select: { prenom: true, nom: true } },
      presentation: { select: { denomination: true } },
    },
  });
  // Une prime de challenge n'a pas de facture client : sa jointure est absente, jamais une erreur.
  const factures = await prisma.factureFormation.findMany({
    where: { id: { in: [...new Set(facturesClientDesLignes(lignes))] } },
    select: { id: true, numero: true, paidAt: true },
  });
  const numero = new Map(factures.map((f) => [f.id, f.numero]));
  const paye = new Map(factures.map((f) => [f.id, f.paidAt]));
  // Une seule source pour l'échéance de 30 jours : le paiement intégral de la commande.
  // IMP-20b : UNE lecture pour toute la page (c'était une requête par ligne : N+1).
  const aIntegrer = lignes.filter((l) => l.statut === "due" && l.autofactureNumero);
  const integral = aIntegrer.length
    ? await departsEcheance(aIntegrer)
    : new Map<string, Date | null>();
  // Une pièce peut déborder de la page : ses lignes sont relues en entier.
  const facturees = aIntegrer.length
    ? await prisma.commissionApporteur.findMany({
        where: { autofactureNumero: { in: aIntegrer.map((l) => l.autofactureNumero!) } },
      })
    : [];
  const echeances = await echeancesContratParPiece(
    [...new Set(aIntegrer.map((l) => l.autofactureNumero!))].map((n) => {
      const piece = facturees.filter((l) => l.autofactureNumero === n);
      return {
        numero: n,
        apporteurId: aIntegrer.find((l) => l.autofactureNumero === n)!.apporteurId,
        lignes: piece,
        emission: dateEmissionDeLaPiece(piece),
      };
    }),
  );
  const figees = await echeancesFigees(
    lignes.map((l) => l.autofactureNumero).filter((n): n is string => !!n),
  );
  return lignes.map((l) => ({
    ...(l.autofactureNumero && echeances.has(l.autofactureNumero)
      ? { echeanceContrat: echeances.get(l.autofactureNumero)! }
      : {}),
    id: l.id,
    apporteurId: l.apporteurId,
    apporteur: [decryptPii(l.apporteur.prenom), decryptPii(l.apporteur.nom)]
      .filter(Boolean)
      .join(" "),
    entreprise: estPrimeChallenge(l)
      ? LIBELLE_PRIME_PAR_DEFAUT
      : (l.presentation?.denomination ?? null),
    factureNumero: numero.get(l.factureId) ?? null,
    parrainage: l.parrainage,
    activite: l.activite,
    palier: l.palier,
    factureHtCents: l.factureHtCents,
    montantCents: l.montantCents,
    statut: l.statut,
    releveMois: l.releveMois,
    autofactureNumero: l.autofactureNumero,
    avoirNumero: l.avoirNumero,
    autofactureAttenteMotif: l.autofactureAttenteMotif,
    litigeDepuis: l.litigeDepuis ?? null,
    litigeMotif: l.litigeMotif ?? null,
    prestationRealiseeAt: l.prestationRealiseeAt ?? null,
    prestationRealiseePar: l.prestationRealiseePar ?? null,
    autofactureAttenteDepuis: l.autofactureAttenteDepuis,
    verseeAt: l.verseeAt,
    creeAt: l.creeAt,
    encaisseeAt: paye.get(l.factureId) ?? l.creeAt,
    paiementIntegralAt: integral.get(l.factureId) ?? null,
    ...(figees.has(l.autofactureNumero ?? "")
      ? { echeanceFigee: figees.get(l.autofactureNumero ?? "")! }
      : {}),
    emissionAt: l.autofactureEmiseAt ?? l.majAt,
  }));
}

export async function compterCommissions(): Promise<Record<StatutCommissionApporteur, number>> {
  const g = await prisma.commissionApporteur.groupBy({ by: ["statut"], _count: { _all: true } });
  const out: Record<StatutCommissionApporteur, number> = {
    a_qualifier: 0,
    due: 0,
    en_attente_vigilance: 0,
    versee: 0,
    reprise: 0,
    annulee: 0,
    retenue: 0,
  };
  for (const x of g) out[x.statut] = x._count._all;
  return out;
}

// ── Dates ────────────────────────────────────────────────────────────────

/** « 2026-10 » en heure de Paris. */
export function moisParis(d: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
  }).format(d);
  return p.slice(0, 7);
}

// ── Autofacture et versement ─────────────────────────────────────────────

export const PREFIXE_AUTOFACTURE = "AXI-APP";

/** Séquence d'un numéro de la série de l'année, ou `null` s'il n'en est pas. */
export function sequenceAutofacture(numero: string, annee: number): number | null {
  const m = new RegExp(`^${PREFIXE_AUTOFACTURE}-${annee}-(\\d{4,})$`).exec(numero);
  return m ? Number(m[1]) : null;
}

export function formaterAutofacture(annee: number, seq: number): string {
  return `${PREFIXE_AUTOFACTURE}-${annee}-${String(seq).padStart(4, "0")}`;
}

/**
 * Prochain numéro `AXI-APP-AAAA-NNNN` : borne haute + 1 (jamais un comptage), en lisant
 * la table (autofactures ET avoirs : une seule série) et le registre des numéros émis s'il le
 * connaît (lecture seule, tolérante).
 */
export async function allouerNumeroAutofacture(annee: number): Promise<string> {
  return (await allouerNumerosAutofacture(annee, 1))[0]!;
}

/** Activité de la ligne d'AVOIR qui neutralise une commission retenue (art. 4.5 bis). */
export const ACTIVITE_NEUTRALISATION = "neutralisation";

/**
 * Série des autofactures et avoirs : verrou consultatif de TRANSACTION, puis contrôle que les
 * numéros alloués sont encore libres (lignes et registre). À appeler dans la transaction qui
 * ÉCRIT les numéros : deux émissions concurrentes ne peuvent plus prendre le même numéro, et
 * rien n'est réservé à l'avance (une pièce qui échoue ne laisse pas de trou dans la série).
 */
export async function verrouillerSerieAutofacture(
  tx: Pick<typeof prisma, "$executeRaw" | "commissionApporteur" | "numeroEmis">,
  numeros: readonly string[],
): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('serie-autofacture-apporteur'))`;
  const pris = await tx.commissionApporteur.count({
    where: {
      OR: [{ autofactureNumero: { in: [...numeros] } }, { avoirNumero: { in: [...numeros] } }],
    },
  });
  let registre = 0;
  try {
    registre = await tx.numeroEmis.count({ where: { numero: { in: [...numeros] } } });
  } catch {
    registre = 0;
  }
  if (pris + registre > 0) throw new Error("Numéro d'autofacture déjà émis : nouvel essai.");
}

/** `n` numéros consécutifs de la série (l'autofacture puis ses avoirs, dans cet ordre). */
export async function allouerNumerosAutofacture(annee: number, n: number): Promise<string[]> {
  const prefixe = `${PREFIXE_AUTOFACTURE}-${annee}-`;
  const [factures, avoirs] = await Promise.all([
    prisma.commissionApporteur.findMany({
      where: { autofactureNumero: { startsWith: prefixe } },
      select: { autofactureNumero: true },
      distinct: ["autofactureNumero"],
    }),
    prisma.commissionApporteur.findMany({
      where: { avoirNumero: { startsWith: prefixe } },
      select: { avoirNumero: true },
      distinct: ["avoirNumero"],
    }),
  ]);
  const lignes = [...factures.map((l) => l.autofactureNumero), ...avoirs.map((l) => l.avoirNumero)];
  let registre: Array<{ numero: string }> = [];
  try {
    registre = await prisma.numeroEmis.findMany({
      where: { numero: { startsWith: prefixe } },
      select: { numero: true },
    });
  } catch {
    registre = [];
  }
  let borne = 0;
  for (const x of [...lignes, ...registre.map((r) => r.numero)]) {
    const s = x ? sequenceAutofacture(x, annee) : null;
    if (s !== null && s > borne) borne = s;
  }
  return Array.from({ length: n }, (_, i) => formaterAutofacture(annee, borne + 1 + i));
}

/**
 * Pour chaque reprise, l'autofacture d'ORIGINE (numéro, mois et jour d'émission) : le renvoi de
 * l'avoir (art. 4.5). Clé = id de la ligne de reprise. Le jour vient de `autofactureEmiseAt`
 * (absent pour les autofactures émises avant cette colonne : seul le mois est alors connu).
 */
export async function originesDesReprises(
  reprises: ReadonlyArray<{ id: string; palier: string | null }>,
): Promise<Map<string, { numero: string | null; mois: string | null; emission?: Date | null }>> {
  const origineDe = new Map<string, string>();
  for (const r of reprises) {
    if (r.palier?.startsWith(PREFIXE_PALIER_REPRISE))
      origineDe.set(r.id, r.palier.slice(PREFIXE_PALIER_REPRISE.length));
  }
  const out = new Map<
    string,
    { numero: string | null; mois: string | null; emission?: Date | null }
  >();
  if (origineDe.size === 0) return out;
  const origines = await prisma.commissionApporteur.findMany({
    where: { id: { in: [...new Set(origineDe.values())] } },
    select: { id: true, autofactureNumero: true, releveMois: true, autofactureEmiseAt: true },
  });
  const parId = new Map(origines.map((o) => [o.id, o]));
  for (const [repriseId, origineId] of origineDe) {
    const o = parId.get(origineId);
    out.set(repriseId, {
      numero: o?.autofactureNumero ?? null,
      mois: o?.releveMois ?? null,
      emission: o?.autofactureEmiseAt ?? null,
    });
  }
  return out;
}

/**
 * Le régime de TVA d'une pièce à établir : celui de la pièce si elle est DÉJÀ figée (régénération),
 * sinon — pour un avoir — celui de l'autofacture rectifiée, sinon le régime applicable au jour
 * d'émission (le changement daté du jour, sinon la fiche).
 */
async function regimeDeLaPiece(e: {
  apporteurId: string;
  numero: string;
  maintenant?: Date;
  avoir?: { factureInitiale: string };
}): Promise<RegimeFige> {
  const figees = await piecesFigees([e.numero, ...(e.avoir ? [e.avoir.factureInitiale] : [])]);
  const p = figees.get(e.numero) ?? (e.avoir ? figees.get(e.avoir.factureInitiale) : undefined);
  if (p) return { regimeTva: p.regimeTva, numeroTva: p.numeroTva };
  return regimeApplicableAu(e.apporteurId, jourParis(e.maintenant ?? new Date()));
}

/**
 * Génère le PDF de l'autofacture (gabarit des formateurs, vendeur = l'apporteur), le dépose
 * sur R2 et rend sa clé. Rend `null` (log + Sentry) à la moindre difficulté : l'appelant
 * n'enregistre alors AUCUNE facturation.
 */
/** La pièce (ou celle que l'avoir rectifie) a été établie sous un accord : lequel ? */
async function accordDeLaPiece(
  apporteurId: string,
  numero: string,
): Promise<{ donneLe: Date; titre: string } | null> {
  // Chargé à la demande : ce module-ci est importé bien au-delà de la facturation.
  const { dernierAccord, piecesSousAccord } = await import("./accord-facture-prime");
  if (!(await piecesSousAccord([numero])).has(numero)) return null;
  const ligne = await prisma.commissionApporteur.findFirst({
    // La ligne d'un avoir porte aussi ce numéro : seule celle de la prime nomme le challenge.
    where: {
      apporteurId,
      autofactureNumero: numero,
      palier: { startsWith: PREFIXE_PALIER_CHALLENGE },
    },
    select: { palier: true },
  });
  const challengeId = challengeIdDuPalier(ligne?.palier);
  if (!challengeId) return null;
  const [accord, challenge] = await Promise.all([
    dernierAccord(apporteurId, challengeId),
    prisma.challengeApporteur.findUnique({
      where: { id: challengeId },
      select: { titre: true },
    }),
  ]);
  return accord ? { donneLe: accord.donneLe, titre: challenge?.titre ?? "" } : null;
}

export async function genererPdfAutofacture(e: {
  apporteurId: string;
  numero: string;
  /** Période des prestations imprimée sur la pièce, ex. « commissions exigibles au 6 octobre 2026 ». */
  periodeLibelle: string;
  commissionIds: readonly string[];
  totalCents: number;
  maintenant?: Date;
  /** AVOIR : `commissionIds` = les reprises, `totalCents` = leur total POSITIF. */
  avoir?: { factureInitiale: string; dateFactureInitiale: string | null; imputation: string };
  /**
   * Régime de TVA à imprimer. Absent : celui de la PIÈCE si elle est déjà figée (régénération), sinon
   * — pour un avoir — celui de l'autofacture qu'il rectifie, sinon le régime applicable au jour
   * d'émission (changement daté ou fiche).
   */
  regime?: RegimeFige;
  /**
   * Identifiant de TENTATIVE (émission : `facturation.ts`). Présent, le PDF est déposé sous une clé
   * PROPRE à la tentative (`…/<numero>.<tentative>.pdf`) et `cleDefinitive` dit où le publier une
   * fois la transaction validée : un job relancé pendant qu'un premier tourne n'écrase jamais le
   * PDF du vainqueur (PR 2464, point 14). Absent : dépôt direct sous la clé définitive (régénération).
   */
  tentative?: string;
  /**
   * Échéance du contrat DÉJÀ lue par l'émission (`null` : 30 jours) : le PDF imprime la même valeur que
   * l'e-mail. Absente (régénération) : lue ici.
   */
  echeanceContrat?: Date | null;
  /** Échéance figée d'une facture retardée (art. 5.4) ; absente : calcul habituel. */
  echeanceFigee?: Date | null;
  /** Émission sous l'accord d'une prime. Absent (avoir, régénération) : lu sur la pièce d'origine. */
  accord?: { donneLe: Date; titre: string };
}): Promise<{
  r2Key: string;
  /** Clé définitive (celle que lisent la console et l'espace). Égale à `r2Key` sans `tentative`. */
  cleDefinitive: string;
  /** Le PDF, pour le publier après le commit. */
  buffer: Buffer;
  filename: string;
  totalTtcCents: number;
  /** Ce que le PDF a imprimé : à FIGER sur la pièce (régime, n° de TVA, totaux). */
  regimeTva: "assujetti" | "franchise_293b";
  numeroTva: string | null;
  totalHtCents: number;
  totalTvaCents: number;
} | null> {
  try {
    const [apporteur, commissions] = await Promise.all([
      prisma.apporteurReseau.findUnique({
        where: { id: e.apporteurId },
        select: {
          prenom: true,
          nom: true,
          email: true,
          denomination: true,
          siren: true,
          adresse: true,
          regimeTva: true,
          numeroTva: true,
        },
      }),
      prisma.commissionApporteur.findMany({
        where: { id: { in: [...e.commissionIds] } },
        select: {
          id: true,
          factureId: true,
          activite: true,
          palier: true,
          parrainage: true,
          montantCents: true,
          prixPublicHtCents: true,
          factureHtCents: true,
          statut: true,
        },
        orderBy: { creeAt: "asc" },
      }),
    ]);
    if (!apporteur) throw new Error("apporteur introuvable");
    const regime = e.regime ?? (await regimeDeLaPiece(e));
    const origines = await originesDesReprises(commissions);
    // Une prime de challenge n'a pas de facture client : son échéance suit la date de son règlement.
    const paiements = await paiementsIntegrauxParFacture(facturesClientDesLignes(commissions));
    const primes = await echeancesPrimes(commissions, e.maintenant ?? new Date());
    const titres = await titresDesPrimes(commissions);
    const dates = [...paiements.values(), ...primes.map((p) => p.depart)].filter(
      (d): d is Date => d !== null,
    );
    const [
      { getOrganismeIdentite },
      { renderPdfToBuffer, storeAndSignPdf },
      { garantirGlyphesJustes },
      { AutofactureHonorairesPdf },
      React,
    ] = await Promise.all([
      import("@/server/qualiopi/documents/organisme"),
      import("@/server/qualiopi/documents/render"),
      import("@/lib/pdf/glyphes-justes"),
      import("@/server/qualiopi/documents/templates/autofacture-honoraires"),
      import("react"),
    ]);
    // Contrat 2.13 : la même date que l'e-mail, la console et le relevé ; sinon `null`.
    const echeanceContrat =
      e.echeanceContrat !== undefined
        ? e.echeanceContrat
        : await echeanceContratPiece(e.apporteurId, commissions, e.maintenant ?? new Date());
    const accord =
      e.accord ?? (await accordDeLaPiece(e.apporteurId, e.avoir?.factureInitiale ?? e.numero));
    const construit = construireDonneesAutofacture({
      ...(accord ? { accord } : {}),
      echeanceContrat,
      numero: e.numero,
      periodeLibelle: e.periodeLibelle,
      dateEmission: e.maintenant ?? new Date(),
      // L'échéance part du paiement intégral le plus ancien ; la date de prestation, de chaque commande.
      paiementIntegral: dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null,
      ...(e.echeanceFigee ? { echeanceFigee: e.echeanceFigee } : {}),
      apporteur: {
        nom: [decryptPii(apporteur.prenom), decryptPii(apporteur.nom)].filter(Boolean).join(" "),
        denomination: apporteur.denomination,
        siren: apporteur.siren,
        siret: await siretDe(e.apporteurId),
        adresse: decryptPii(apporteur.adresse),
        regimeTva: regime.regimeTva,
        numeroTva: regime.numeroTva,
        email: decryptPii(apporteur.email) ?? null,
      },
      commissions: commissions.map((l) => ({
        ...l,
        ...(estPrimeChallenge(l) ? { titrePrime: titres.get(l.id) ?? null } : {}),
        paiementIntegralAt: estPrimeChallenge(l) ? null : (paiements.get(l.factureId) ?? null),
        origineNumero: origines.get(l.id)?.numero ?? null,
        origineMois: origines.get(l.id)?.mois ?? null,
      })),
      organisme: await getOrganismeIdentite(),
      totalAttenduCents: e.totalCents,
      ...(e.avoir ? { avoir: e.avoir } : {}),
    });
    if (!construit.ok) throw new Error(`autofacture non établie : ${construit.motif}`);
    garantirGlyphesJustes();
    const { buffer } = await renderPdfToBuffer(
      React.createElement(AutofactureHonorairesPdf, { data: construit.data }),
    );
    const cleDefinitive = `apporteurs/autofactures/${e.apporteurId}/${e.numero}.pdf`;
    const r2Key = e.tentative
      ? `apporteurs/autofactures/${e.apporteurId}/${e.numero}.${e.tentative}.pdf`
      : cleDefinitive;
    if ((await storeAndSignPdf(buffer, r2Key)) === null) throw new Error("R2 non configuré");
    // Totaux : la MÊME fonction que le gabarit, pour que la pièce figée retombe sur le PDF.
    const honoraires = regimeHonorairesApporteur(regime.regimeTva)!;
    const totaux = computeTotauxFacture(
      construit.data.lignes.map((l) => ({ quantite: 1, prixUnitaireHtCents: l.montantHtCents })),
      regimeFactureDepuisHonoraires(honoraires),
      TAUX_TVA_STANDARD,
    );
    return {
      r2Key,
      cleDefinitive,
      buffer,
      filename: `${e.numero}.pdf`,
      totalTtcCents: totaux.totalTtcCents,
      regimeTva: regime.regimeTva as "assujetti" | "franchise_293b",
      numeroTva: regime.regimeTva === "assujetti" ? regime.numeroTva : null,
      totalHtCents: totaux.totalHtCents,
      totalTvaCents: totaux.totalTtcCents - totaux.totalHtCents,
    };
  } catch (err) {
    console.error(
      `[reseau-apporteurs] autofacture ${e.numero} : PDF non généré :`,
      nomErreurNeutre(err),
    );
    signalerErreurReseau("autofacture pdf", err);
    return null;
  }
}

/**
 * Publie, sous leur clé définitive, les PDF déposés sous une clé de tentative (APRÈS le commit).
 * Un échec (deux essais) est signalé à Sentry : la pièce est émise, son PDF reste sous la clé de
 * tentative (rendue ici pour la pièce jointe de l'e-mail). ⚠️ Les routes de la console et de l'espace
 * ne lisent QUE la clé définitive et ne régénèrent rien : tant que le PDF n'est pas republié à la
 * main sous la clé définitive (l'alerte Sentry porte les deux clés), ces routes répondent 404 pour
 * cette pièce. Rend, par clé définitive, la clé à utiliser.
 */
export async function publierPdfApresCommit(
  pdfs: ReadonlyArray<{ r2Key: string; cleDefinitive: string; buffer: Buffer }>,
  numero: string,
): Promise<Map<string, string>> {
  const cles = new Map<string, string>();
  const [{ storeAndSignPdf }, { deleteFromR2 }] = await Promise.all([
    import("@/server/qualiopi/documents/render"),
    import("@/lib/r2-storage"),
  ]);
  for (const x of pdfs) {
    if (x.r2Key === x.cleDefinitive) continue;
    let ok = false;
    for (let essai = 0; essai < 2 && !ok; essai++) {
      try {
        ok = (await storeAndSignPdf(x.buffer, x.cleDefinitive)) !== null;
      } catch (err) {
        if (essai === 1) signalerErreurReseau("autofacture : PDF non publié après commit", err);
      }
    }
    if (ok) {
      cles.set(x.cleDefinitive, x.cleDefinitive);
      await deleteFromR2(x.r2Key).catch(() => undefined);
    } else {
      cles.set(x.cleDefinitive, x.r2Key);
      signalerErreurReseau(
        "autofacture : PDF non publié après commit",
        new Error(`autofacture ${numero} émise, PDF à republier`),
      );
    }
  }
  return cles;
}

/** Supprime les PDF de TENTATIVE qui ne seront pas publiés (refus, échec, job perdant). */
export async function supprimerPdfTentatives(
  pdfs: ReadonlyArray<{ r2Key: string; cleDefinitive: string } | null>,
): Promise<void> {
  const { deleteFromR2 } = await import("@/lib/r2-storage");
  for (const x of pdfs)
    if (x && x.r2Key !== x.cleDefinitive) await deleteFromR2(x.r2Key).catch(() => undefined);
}

// ── Export annuel (DAS2) ─────────────────────────────────────────────────

function champCsv(v: string | number | null): string {
  const s = v === null ? "" : String(v);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function centimesCsv(c: number): string {
  return (c / 100).toFixed(2).replace(".", ",");
}

export interface LigneDas2 {
  denomination: string | null;
  siren: string | null;
  /** SIRET de l'établissement de l'apporteur, s'il est connu. */
  siret?: string | null;
  nom: string;
  adresse: string | null;
  totalCents: number;
  lignes: number;
}

/** Seuil de déclaration DAS 2 par bénéficiaire et par an (sommes versées depuis 2024). */
export const SEUIL_DAS2_CENTS = 240_000;

export function construireCsvDas2(annee: number, lignes: readonly LigneDas2[]): string {
  const entete = [
    "annee",
    "beneficiaire",
    "denomination",
    "siren",
    "siret",
    "adresse",
    "montant_verse_eur",
    "nombre_commissions",
    "a_declarer_seuil_2400",
  ];
  const corps = lignes.map((l) =>
    [
      annee,
      l.nom,
      l.denomination,
      l.siren,
      l.siret ?? null,
      l.adresse,
      centimesCsv(l.totalCents),
      l.lignes,
      // Seuil DAS 2 : 2 400 € par an et par bénéficiaire (BOFiP ACTU-2024-00154).
      l.totalCents > SEUIL_DAS2_CENTS ? "oui" : "non",
    ]
      .map(champCsv)
      .join(";"),
  );
  return `﻿${[entete.join(";"), ...corps].join("\r\n")}\r\n`;
}

/**
 * Le total TTC de la DAS2 PIÈCE PAR PIÈCE, pour les apporteurs dont au moins une pièce n'a pas le
 * régime de leur fiche ; absent de la carte = le calcul d'avant convient. Une pièce dont toutes les
 * lignes sont versées dans l'année (somme HT = HT du PDF) compte pour le TTC de son PDF.
 */
async function das2ParPiece(
  ou: Prisma.CommissionApporteurWhereInput,
  apporteurIds: readonly string[],
): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  try {
    if (apporteurIds.length === 0 || !(await piecesFigeesDisponible())) return out;
    const lignes = await prisma.commissionApporteur.findMany({
      where: { ...ou, apporteurId: { in: [...apporteurIds] } },
      select: {
        apporteurId: true,
        statut: true,
        montantCents: true,
        autofactureNumero: true,
        avoirNumero: true,
      },
    });
    const numeros = [
      ...new Set(
        lignes.flatMap((l) => [l.autofactureNumero, l.avoirNumero]).filter((n): n is string => !!n),
      ),
    ];
    const pieces = await piecesFigees(numeros);
    const fiches = await prisma.apporteurReseau.findMany({
      where: { id: { in: [...apporteurIds] } },
      select: { id: true, regimeTva: true },
    });
    const regimeFiche = new Map(fiches.map((f) => [f.id, f.regimeTva as RegimeApporteur]));
    type Groupe = { apporteurId: string; numero: string; avoir: boolean; ms: number[] };
    const groupes = new Map<string, Groupe>();
    for (const l of lignes) {
      const m = l.montantCents ?? 0;
      // Une reprise AVEC numéro d'avoir est une pièce d'avoir (déduite) ; sinon une ligne de
      // l'autofacture, comme dans `aVirerTtcCents`.
      const avoir = l.statut === "reprise" && !!l.avoirNumero;
      const numero = avoir ? l.avoirNumero! : (l.autofactureNumero ?? "");
      const cle = `${avoir ? "a" : "f"}:${numero}`;
      const g = groupes.get(cle) ?? { apporteurId: l.apporteurId, numero, avoir, ms: [] };
      g.ms.push(avoir ? Math.abs(m) : m);
      groupes.set(cle, g);
    }
    const differents = new Set<string>();
    for (const g of groupes.values()) {
      const p = pieces.get(g.numero);
      if (p && p.regimeTva !== regimeFiche.get(g.apporteurId)) differents.add(g.apporteurId);
    }
    for (const id of differents) {
      let total = 0;
      for (const g of groupes.values()) {
        if (g.apporteurId !== id) continue;
        const p = pieces.get(g.numero);
        const ht = g.ms.reduce((s, m) => s + m, 0);
        const ttc =
          p && p.totalHtCents !== null && p.totalTtcCents !== null && p.totalHtCents === ht
            ? p.totalTtcCents
            : totalTtcPieceCents(p ? p.regimeTva : (regimeFiche.get(id) ?? null), g.ms);
        total += g.avoir ? -ttc : ttc;
      }
      out.set(id, total);
    }
  } catch {
    // Lecture impossible : le calcul d'avant.
  }
  return out;
}

/** Commissions VERSÉES dans l'année civile (Paris approximée en UTC), par apporteur. */
export async function exportDas2(annee: number): Promise<string> {
  return construireCsvDas2(annee, await lignesDas2Apporteurs(annee));
}

/**
 * Les lignes de `exportDas2`, sans le CSV : la déclaration commune des paiements
 * sortants (`server/paiements-sortants`, FAC-9) les relit telles quelles.
 */
export async function lignesDas2Apporteurs(annee: number): Promise<LigneDas2[]> {
  const ou: Prisma.CommissionApporteurWhereInput = {
    // Les reprises imputées à un relevé viennent en déduction du versé de l'année. L'avoir qui
    // NEUTRALISE une ligne retenue (art. 4.5 bis) n'en est pas une : la ligne n'a jamais été
    // versée, il n'y a rien à déduire.
    OR: [
      { statut: "versee" },
      {
        statut: "reprise",
        releveMois: { not: null },
        NOT: { activite: ACTIVITE_NEUTRALISATION },
      },
    ],
    verseeAt: {
      gte: new Date(Date.UTC(annee, 0, 1) - 3_600_000),
      lt: new Date(Date.UTC(annee + 1, 0, 1) - 3_600_000),
    },
  };
  const g = await prisma.commissionApporteur.groupBy({
    by: ["apporteurId"],
    where: ou,
    _sum: { montantCents: true },
    _count: { _all: true },
  });
  const parPiece = await das2ParPiece(
    ou,
    g.map((x) => x.apporteurId),
  );
  const apporteurs = await prisma.apporteurReseau.findMany({
    where: { id: { in: g.map((x) => x.apporteurId) } },
    select: {
      id: true,
      prenom: true,
      nom: true,
      denomination: true,
      siren: true,
      adresse: true,
      regimeTva: true,
    },
  });
  const parId = new Map(apporteurs.map((a) => [a.id, a]));
  const sirets = await siretsDe(apporteurs.map((a) => a.id)).catch(() => new Map<string, string>());
  const lignes: LigneDas2[] = g.map((x) => {
    const a = parId.get(x.apporteurId);
    return {
      denomination: a?.denomination ?? null,
      siren: a?.siren ?? null,
      nom: a ? [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ") : "",
      siret: a ? (sirets.get(a.id) ?? null) : null,
      adresse: a?.adresse ?? null,
      // La DAS 2 se déclare TVA comprise (analyse du 09/10) : TTC pour un apporteur assujetti.
      // Régime de chaque PIÈCE (figé) : une commission facturée sans TVA en mars reste sans TVA
      // dans la déclaration, même si l'apporteur est passé à la TVA depuis. Sans pièce d'un autre
      // régime que la fiche, le calcul d'avant (un seul TTC sur le total), à l'identique.
      totalCents:
        parPiece.get(x.apporteurId) ??
        totalTtcPieceCents((a?.regimeTva ?? null) as RegimeApporteur, [x._sum.montantCents ?? 0]),
      lignes: x._count._all,
    };
  });
  lignes.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  return lignes;
}

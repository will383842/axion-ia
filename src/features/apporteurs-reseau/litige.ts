// Réseau d'apporteurs — commission SUSPENDUE pendant une contestation écrite du client
// (contrat 2.3, art. 4.2 bis ; décision de Will, 07/10/2026).
//
// Tant que le client conteste PAR ÉCRIT la prestation ou sa facture, la commission n'est ni
// facturée ni versée. À l'issue, Williams lève la suspension : la commission suit son cours
// (autofacture, virement), ou une reprise est enregistrée selon le prix finalement conservé.
// Aucun délai n'est promis, rien n'est effacé.
//
// ⚠️ Atteint par le WORKER (job horaire de facturation), qui peut tourner AVANT que la migration
// des colonnes ne soit passée (le worker atterrit ~50 min avant l'app) : la présence des
// colonnes est vérifiée, et sans elles le filtre ne s'applique pas (aucune commission ne peut
// alors être suspendue). Aucun `server-only`.

import {
  estPrimeRetablie,
  fenetreDeLaPrime,
  PREFIXE_MOTIF_NIVEAU_A_VERIFIER,
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
} from "./challenge-regles";
import { PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { suspenduePourRejet } from "./encaissement-rejete";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { paiementIntegralLe } from "./paiement-integral";
import { aDesVersements, challengeIdDuPalier, estPrimeChallenge } from "./prime-challenge";
import { signalerErreurReseau } from "./signaler";
import { prisma } from "@/lib/prisma";

/** La colonne est-elle en base ? Relu au plus toutes les dix minutes. */
let disponible: { valeur: boolean; lu: number } | null = null;
const RELIRE_MS = 10 * 60 * 1000;

export async function litigeDisponible(): Promise<boolean> {
  // Seule la PRÉSENCE est mémorisée : tant que la colonne manque, on reteste à chaque appel,
  // pour qu'une commission suspendue juste après la migration ne soit jamais facturée.
  if (disponible && Date.now() - disponible.lu < RELIRE_MS) return true;
  try {
    await prisma.$queryRaw`SELECT litige_depuis FROM commissions_apporteur LIMIT 0`;
    disponible = { valeur: true, lu: Date.now() };
    return true;
  } catch {
    disponible = null;
    return false;
  }
}

/** Pour les tests : oublie la lecture de la colonne. */
export function oublierLitigeDisponible(): void {
  disponible = null;
}

/** Le filtre « hors litige » à ajouter aux requêtes de facturation et de versement. */
export async function horsLitige(): Promise<{ litigeDepuis: null } | Record<string, never>> {
  return (await litigeDisponible()) ? { litigeDepuis: null } : {};
}

/** E-mail à l'apporteur (suspension, puis issue) : une fois par événement, jamais bloquant. */
async function prevenir(
  apporteurId: string,
  commissionId: string,
  etat: "suspendue" | "levee",
  prime = false,
): Promise<void> {
  try {
    const [{ decryptPii }, { envoyerEmailArgent }] = await Promise.all([
      import("@/lib/pii-crypto"),
      import("./envoi-argent"),
    ]);
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { prenom: true, email: true },
    });
    const destinataire = a ? (decryptPii(a.email) ?? "") : "";
    if (!destinataire) return;
    await envoyerEmailArgent(
      {
        gabarit: "apporteur-commission-suspension",
        destinataire,
        payload: {
          contactName: decryptPii(a!.prenom) ?? "",
          etat,
          ...(prime ? { prime: true } : {}),
        },
        entityType: "ApporteurReseau",
        entityId: apporteurId,
        jobId: `apporteur-commission-suspension-${commissionId}-${etat}-${Date.now()}`,
      },
      { libelle: etat === "suspendue" ? "Commission suspendue" : "Suspension de commission levée" },
    );
  } catch (err) {
    signalerErreurReseau("litige : alerte de suspension non envoyée", err);
    // Prévenir ne doit jamais faire échouer le geste.
  }
}

/** Statuts qu'une contestation peut suspendre : tout ce qui n'est pas encore versé ni repris. */
const SUSPENDABLES = ["a_qualifier", "due", "en_attente_vigilance"] as const;

/** Journal d'audit (qui, quand, quoi) ; jamais bloquant. */
async function tracer(
  action: "commission_apporteur.suspendue" | "commission_apporteur.suspension_levee",
  id: string,
  acteurId: string | null,
  changes: Record<string, unknown>,
): Promise<void> {
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: acteurId,
        action,
        targetType: "commission_apporteur",
        targetId: id,
        changes: changes as object,
      },
    });
  } catch (err) {
    signalerErreurReseau("litige : trace non écrite", err);
    // La trace ne doit jamais faire échouer le geste.
  }
}

export async function suspendreCommission(
  id: string,
  motif: string,
  maintenant: Date = new Date(),
  acteurId: string | null = null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const m = motif.trim().slice(0, 300);
  if (!m) return { ok: false, message: "Indiquez la contestation du client (date, objet)." };
  const ligne = await prisma.commissionApporteur.findUnique({
    where: { id },
    select: { factureId: true, parrainage: true, apporteurId: true, activite: true },
  });
  const r = await prisma.commissionApporteur.updateMany({
    where: { id, litigeDepuis: null, statut: { in: [...SUSPENDABLES] } },
    data: { litigeDepuis: maintenant, litigeMotif: m },
  });
  // Une prime de challenge n'a pas de part de parrain (son `factureId` n'est pas une facture).
  if (r.count === 1 && ligne && !ligne.parrainage && !estPrimeChallenge(ligne)) {
    // La part du parrain naît de la MÊME facture : elle est suspendue avec elle (art. 4.6), et le
    // parrain est prévenu lui aussi (même e-mail : ni montant ni client).
    const parts = await prisma.commissionApporteur.findMany({
      where: {
        factureId: ligne.factureId,
        parrainage: true,
        litigeDepuis: null,
        statut: { in: [...SUSPENDABLES] },
      },
      select: { id: true, apporteurId: true },
    });
    for (const p of parts) {
      const rp = await prisma.commissionApporteur.updateMany({
        where: { id: p.id, litigeDepuis: null, statut: { in: [...SUSPENDABLES] } },
        data: { litigeDepuis: maintenant, litigeMotif: m },
      });
      if (rp.count === 1) await prevenir(p.apporteurId, p.id, "suspendue");
    }
  }
  if (r.count !== 1) {
    return {
      ok: false,
      message: "Cette commission ne peut pas être suspendue (déjà suspendue, versée ou reprise).",
    };
  }
  await tracer("commission_apporteur.suspendue", id, acteurId, {
    depuis: maintenant.toISOString(),
    motif: m,
  });
  // (a) L'apporteur est PRÉVENU de la suspension (art. 4.2 bis) ; jamais bloquant.
  if (ligne) await prevenir(ligne.apporteurId, id, "suspendue", estPrimeChallenge(ligne));
  return { ok: true };
}

const MESSAGE_PRIME_A_REPRENDRE =
  "Cette commission attend la décision sur la reprise de la prime : décidez sur la page des primes du challenge.";

/** La prime de cette commission (première somme ou complément) attend-elle une décision de reprise ? */
async function primeAReprendre(
  commissionId: string,
  challengeId: string,
  apporteurId: string,
): Promise<boolean> {
  const primes = await prisma.challengePrime.findMany({
    where: { challengeId, apporteurId, statut: "a_reprendre" },
    select: { id: true, commissionId: true, palierRang: true },
  });
  if (primes.some((p) => p.commissionId === commissionId)) return true;
  // Niveaux éteints après usage : une prime née avec des niveaux garde ses compléments.
  const avecVersements = primes.filter(aDesVersements);
  if (avecVersements.length === 0) return false;
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { primeId: { in: avecVersements.map((p) => p.id) } },
    select: { commissionId: true },
  });
  return versements.some((v) => v.commissionId === commissionId);
}

/** Un complément porte un identifiant au hasard : sa facture est celle de sa ligne d'origine. */
async function factureDerriere(l: { factureId: string; palier: string | null }): Promise<string> {
  if (!(l.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT)) return l.factureId;
  const origine = await prisma.commissionApporteur.findUnique({
    where: { id: l.palier!.slice(PREFIXE_PALIER_COMPLEMENT.length) },
    select: { factureId: true },
  });
  return origine?.factureId ?? l.factureId;
}

/** Un encaissement de cette commande a été rejeté (aucun autre geste n'écrit « en échec »). */
async function encaissementRejete(factureId: string): Promise<boolean> {
  // Réglage éteint : aucune lecture de plus.
  if (process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED !== "true") return false;
  const f = await prisma.factureFormation.findUnique({
    where: { id: factureId },
    select: { devisId: true },
  });
  if (!f) return false;
  const facture = f.devisId ? { devisId: f.devisId } : { id: factureId };
  return (
    (await prisma.payment.count({ where: { status: "failed", factureFormation: facture } })) > 0
  );
}

const NIVEAU_BAISSE = "niveau_baisse";

const COMPTE_NON_ATTEINT =
  "Le compte du challenge n'est plus atteint : enregistrez le nouvel encaissement, ou attendez le prochain constat pour décider de la prime.";

/**
 * Une prime suspendue par un rejet ne se libère que si le compte, refait maintenant, tient encore,
 * ou si le dirigeant a choisi de la garder. `null` : libre ; sinon la raison du refus.
 */
async function refusDeLiberer(commissionId: string): Promise<string | null> {
  // La commission d'un complément n'est pas sur la prime : elle est sur son versement.
  const versement = await prisma.challengePrimeVersement.findFirst({ where: { commissionId } });
  const prime = await prisma.challengePrime.findFirst({
    where: versement ? { id: versement.primeId } : { commissionId },
  });
  if (!prime) return null;
  if (prime.statut === "a_reprendre")
    return "Cette prime est à reprendre : décidez d'abord sur la page des primes du challenge.";
  if ((prime.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE)) return null;
  try {
    // Import à la demande : le constat est un gros module, et ce cas est rare.
    const { recompterPrime } = await import("./challenge-constat");
    const challenge = await prisma.challengeApporteur.findUniqueOrThrow({
      where: { id: prime.challengeId },
    });
    // Prime de présentation : ce sont les Journées de la personne présentée qui comptent.
    if (prime.presenteId) {
      const { presentationEncoreDue } = await import("./challenge-cooptation");
      return (await presentationEncoreDue(
        challenge,
        prime.presenteId,
        estPrimeRetablie(prime.motif),
      ))
        ? null
        : COMPTE_NON_ATTEINT;
    }
    const { nbJournees } = await recompterPrime(
      {
        ...challenge,
        // La fenêtre de la prime et, créée à la main, ses seules pièces : comme au constat et au clic.
        fenetreEnregistree: fenetreDeLaPrime(prime),
        ...(prime.creeePar
          ? {
              pieces: (Array.isArray(prime.preuves) ? prime.preuves : []).map((p) =>
                String((p as { numero?: unknown }).numero),
              ),
            }
          : {}),
      },
      prime.apporteurId,
      estPrimeRetablie(prime.motif),
    );
    // Le niveau PAYÉ par ce versement, pas seulement le premier seuil.
    const palier = versement
      ? await prisma.challengePalier.findFirst({
          where: {
            challengeId: challenge.id,
            versionReglement: challenge.version ?? 1,
            rang: versement.palierRang,
          },
          select: { seuilJournees: true },
        })
      : null;
    if (versement && !palier) throw new Error("niveau du versement introuvable");
    if (nbJournees >= (palier?.seuilJournees ?? challenge.seuil)) return null;
    // Déjà sur autofacture, un niveau plus bas reste atteint : la ligne ne se libère pas, elle passe à
    // « ramener au niveau atteint ». Sans autofacture, le constat ajuste la somme même suspendue.
    if (palier && challengesPaliersActifs() && nbJournees >= challenge.seuil) {
      const ligne = await prisma.commissionApporteur.findUnique({
        where: { id: commissionId },
        select: { autofactureNumero: true },
      });
      if (ligne?.autofactureNumero) return NIVEAU_BAISSE;
    }
    return COMPTE_NON_ATTEINT;
  } catch (err) {
    signalerErreurReseau("litige : compte du challenge non refait", err);
    return "Le compte du challenge n'a pas pu être refait : réessayez dans un moment.";
  }
}

export async function leverSuspension(
  id: string,
  acteurId: string | null = null,
  maintenant: Date = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  // La suspension levée est d'abord TRACÉE (date, motif d'origine), puis la ligne est remise
  // dans le circuit : rien ne disparaît sans trace.
  const avant = await prisma.commissionApporteur.findUnique({
    where: { id },
    select: {
      litigeDepuis: true,
      litigeMotif: true,
      palier: true,
      factureId: true,
      parrainage: true,
      apporteurId: true,
      activite: true,
    },
  });
  if (!avant?.litigeDepuis) return { ok: false, message: "Cette commission n'est pas suspendue." };
  // Le gel d'une prime à reprendre ne se lève que par la décision sur la prime (ou le recompte).
  if ((avant.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_PRIME_A_REPRENDRE))
    return { ok: false, message: MESSAGE_PRIME_A_REPRENDRE };
  // Levée à la main, la ligne repartirait avec l'ancien montant : seul « Ramener au niveau atteint » (ou
  // le recompte) la sort.
  if ((avant.litigeMotif ?? "").startsWith(PREFIXE_MOTIF_NIVEAU_A_VERIFIER))
    return {
      ok: false,
      message:
        "Le niveau atteint a baissé après l'autofacture : cette commission doit être ramenée au niveau atteint depuis la prime du challenge.",
    };
  const parRejet = suspenduePourRejet(avant);
  if (!estPrimeChallenge(avant)) {
    // Encaissement rejeté : sans nouveau paiement, l'autofacture partirait sur une vente impayée.
    // Vaut aussi quand le client contestait déjà avant le rejet (le motif d'origine est gardé).
    const factureId = await factureDerriere(avant);
    if (
      (parRejet || (await encaissementRejete(factureId))) &&
      (await paiementIntegralLe([factureId])) === null
    )
      return {
        ok: false,
        message:
          "Le client n'a pas encore repayé : enregistrez d'abord le nouvel encaissement, puis levez la suspension.",
      };
  } else if (parRejet || process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED === "true") {
    // Même contrôle quand la prime était déjà contestée avant le rejet (le motif d'origine est
    // gardé). Réglage éteint : comme avant.
    const refus = await refusDeLiberer(id);
    if (refus && refus !== NIVEAU_BAISSE) return { ok: false, message: refus };
  }
  const challengeId = estPrimeChallenge(avant) ? challengeIdDuPalier(avant.palier) : null;
  // Suspendue à la main AVANT que la prime passe « à reprendre », la ligne ne porte pas le gel automatique :
  // levée, elle repartirait au virement alors que plus rien n'est dû.
  if (challengeId && (await primeAReprendre(id, challengeId, avant.apporteurId)))
    return { ok: false, message: MESSAGE_PRIME_A_REPRENDRE };
  const depuis = new Date(avant.litigeDepuis.getTime());
  const motif = avant.litigeMotif;
  const liberer = {
    where: { id, litigeDepuis: depuis },
    data: { litigeDepuis: null, litigeMotif: null },
  };
  if (
    estPrimeChallenge(avant) &&
    (parRejet || process.env.APPORTEUR_ENCAISSEMENT_REJETE_ENABLED === "true")
  ) {
    // Un rejet peut arriver pendant la levée : même verrou que lui (les factures qui comptent), puis
    // le compte est refait une dernière fois. Le rejet passe avant (levée refusée) ou après (il suspend).
    const refus = await prisma.$transaction(
      async (tx) => {
        // La commission d'un complément n'est pas sur la prime : elle est sur son versement.
        const versement = await tx.challengePrimeVersement.findFirst({
          where: { commissionId: id },
          select: { primeId: true },
        });
        const prime = await tx.challengePrime.findFirst({
          where: versement ? { id: versement.primeId } : { commissionId: id },
          select: { preuves: true },
        });
        const preuves = (Array.isArray(prime?.preuves) ? prime.preuves : []) as Array<{
          factureId?: string;
          factureCleId?: string;
        } | null>;
        const ids = [
          ...new Set(preuves.flatMap((x) => [x?.factureId, x?.factureCleId]).filter((x) => !!x)),
        ] as string[];
        if (ids.length > 0)
          // Avec toutes les factures des mêmes devis : un rejet sur un acompte de la commande attend aussi.
          await tx.$queryRaw`SELECT id FROM "factures_formation" WHERE id::text = ANY(${ids}) OR devis_id IN (SELECT devis_id FROM "factures_formation" WHERE id::text = ANY(${ids}) AND devis_id IS NOT NULL) ORDER BY id FOR UPDATE`;
        const raison = await refusDeLiberer(id);
        if (raison && raison !== NIVEAU_BAISSE) return raison;
        // Jamais libre, même un instant : seul le motif change, et le constat qui suit fait le reste.
        const r = await tx.commissionApporteur.updateMany({
          where: liberer.where,
          data: raison
            ? {
                litigeMotif: `${PREFIXE_MOTIF_NIVEAU_A_VERIFIER} le niveau atteint a baissé pendant la suspension.`,
              }
            : liberer.data,
        });
        return r.count === 1 ? null : "Cette commission n'est pas suspendue.";
      },
      { timeout: 15_000 },
    );
    if (refus) return { ok: false, message: refus };
  } else {
    const r = await prisma.commissionApporteur.updateMany(liberer);
    if (r.count !== 1) return { ok: false, message: "Cette commission n'est pas suspendue." };
  }
  // Le niveau de la prime a pu baisser pendant cette suspension : le compte est refait TOUT DE SUITE, sinon
  // l'ancienne somme pourrait être virée, donc acquise, avant le passage du lendemain.
  if (challengeId && challengesPaliersActifs()) {
    const { constaterChallengesAvecEtat } = await import("./challenge-constat");
    await constaterChallengesAvecEtat(maintenant, { challengeId });
    const apres = await prisma.commissionApporteur.findUnique({
      where: { id },
      select: { litigeDepuis: true },
    });
    if (apres?.litigeDepuis) {
      await tracer("commission_apporteur.suspension_levee", id, acteurId, {
        suspendueDepuis: depuis.toISOString(),
        leveeLe: maintenant.toISOString(),
        motif,
      });
      return {
        ok: false,
        message:
          "Suspension levée, puis reposée : le niveau atteint a baissé. Décidez depuis la prime du challenge.",
      };
    }
  }
  if (!avant.parrainage && !estPrimeChallenge(avant)) {
    // La part du parrain suspendue avec elle reprend aussi son cours ; le parrain est prévenu.
    const parts = await prisma.commissionApporteur.findMany({
      where: { factureId: avant.factureId, parrainage: true, litigeDepuis: depuis },
      select: { id: true, apporteurId: true },
    });
    for (const p of parts) {
      const rp = await prisma.commissionApporteur.updateMany({
        where: { id: p.id, litigeDepuis: depuis },
        data: { litigeDepuis: null, litigeMotif: null },
      });
      if (rp.count === 1 && !parRejet) await prevenir(p.apporteurId, p.id, "levee");
    }
  }
  // L'e-mail de levée dit « la contestation du client est close » : faux après un rejet, qui n'a
  // d'ailleurs été annoncé à personne. L'espace, lui, est à jour.
  if (!parRejet) await prevenir(avant.apporteurId, id, "levee", estPrimeChallenge(avant));
  await tracer("commission_apporteur.suspension_levee", id, acteurId, {
    suspendueDepuis: depuis.toISOString(),
    leveeLe: maintenant.toISOString(),
    motif,
  });
  return { ok: true };
}

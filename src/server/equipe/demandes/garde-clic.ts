/**
 * Le bouton « Je prends cette demande » (offre de priorité, décision du 17/12/2026).
 *
 * Règles :
 *  · l'acceptation est REFUSÉE côté serveur dès que l'heure limite de l'offre est atteinte
 *    (`maintenant >= gardeJusquAt`), même si le passage planifié n'a pas encore rendu l'offre caduque ;
 *  · l'acceptation VAUT DÉCLARATION (art. 3.2 du contrat) : elle crée la présentation « reservee » et la réservation
 *    provisoire (60 jours ; 6 mois si rendez-vous ou commande : cycle existant de la présentation). Avenant [X].4 :
 *    la réservation NAÎT À L'ACCEPTATION (fin = fin du 60e jour depuis `maintenant`, le jour d'acceptation comptant pour
 *    le premier). La date de réception reste sur la présentation (`recueAt`) pour le rang et pour l'exception du
 *    rendez-vous pris entre réception et acceptation ; elle ne raccourcit JAMAIS la réservation ;
 *  · l'acceptation vaut ÉCHANGE (avenant [X].3, verdict G1) : aucun geste de suivi « joint » n'est écrit (ce serait un
 *    compte rendu que l'avenant écarte), et la réservation née d'ici (et non une présentation déjà déclarée, simplement liée) ne peut être ni démentie ni constatée au titre de
 *    3.7 (`offre-acceptee.ts`, lu depuis la demande liée) ;
 *  · concurrence acceptation / caducité : même ligne, deux écritures conditionnelles opposées
 *    (`gardeJusquAt > / <= maintenant`), Postgres n'en laisse passer qu'une ; la présentation n'est créée que si
 *    l'acceptation a gagné, dans la MÊME transaction sérialisable, avec le même verrou par SIREN que l'affectation forcée ;
 *  · idempotent : un second clic rend « déjà noté », aucune seconde ligne de réservation ;
 *  · l'acceptation n'est JAMAIS refusée pour une raison qui relève de la Société (verdict [X].9 et [X].3) : sans SIREN
 *    connu, l'acceptation est enregistrée sans présentation (« SIRET à trouver », trace pour la console) ; une fiche sans
 *    nom ou sans e-mail n'empêche rien. Seule une autre occupation survenue entre-temps refuse, avec un message vrai, et
 *    rien n'est écrit : jamais un « réservée » affiché sans réservation.
 *
 * Pannes de lecture : la lecture de la fiche de l'apporteur (SIREN) se fait dans la transaction ; une erreur de base
 * à cet endroit annule l'acceptation (refus générique `MESSAGE_REFUS`, rien n'est écrit). C'est distinct de la panne du
 * calcul « même entreprise » (`estEntrepriseDeLApporteur`), qui laisse passer et prévient l'équipe.
 *
 * Une présentation déjà déclarée par l'apporteur avant l'acceptation et liée ici telle quelle n'est PAS « née d'une
 * acceptation » : `offre-acceptee.ts` la distingue par sa date de création et elle reste démentissable.
 *
 * Aucun e-mail ni aucune vérification auprès du client. Les coordonnées du client ne sortent ni dans un journal ni dans
 * un message.
 *
 * Interrupteur `equipe.garde_demandes` ÉTEINT (décision A) : seule la POSE de nouvelles offres s'arrête (`poserGarde`).
 * Une offre DÉJÀ posée reste ouverte jusqu'à son heure limite et le clic reste accepté : la Société ne retire pas une
 * offre avant son délai, et l'offre ne devient jamais caduque parce que le clic aurait été refusé.
 */
import {
  enregistrerEtablissement,
  lireEtablissements,
  memePerimetre,
  siretNet,
} from "@/features/apporteurs-reseau/etablissement-presentation";
import { lireAvenantEnregistre } from "@/features/apporteurs-reseau/avenant/depot";
import { validationParRendezVousActive } from "@/features/apporteurs-reseau/interrupteur-rendez-vous";
import { estEntrepriseDeLApporteur } from "@/features/apporteurs-reseau/presentations";
import {
  finReservation,
  presentationOccupe,
  regleDe,
  versReservationProvisoire,
} from "@/features/apporteurs-reseau/regle-attribution";
import { lireReservations } from "@/features/apporteurs-reseau/reservation-presentation";
import {
  OPTIONS_SERIALIZABLE,
  avecRelanceSerialisation,
} from "@/features/apporteurs-reseau/serialisation";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";

import { ISSUE_ACCEPTEE, REGIME_GARDE } from "./garde-repository";
import {
  MESSAGE_APRES_HEURE,
  MESSAGE_DEJA,
  MESSAGE_NON_RESERVABLE,
  MESSAGE_REFUS,
  RAISONS_REFUS,
  type Raison,
} from "./garde-messages";
import { occupeeParUnAutre } from "./garde-occupation";

export const ISSUES_CLIC = [ISSUE_ACCEPTEE] as const;
export type IssueClic = (typeof ISSUES_CLIC)[number];

export { MESSAGE_APRES_HEURE, MESSAGE_DEJA, MESSAGE_NON_RESERVABLE, MESSAGE_REFUS, RAISONS_REFUS };
export type { Raison };

export type ResultatClicGarde =
  | { ok: true; deja: false }
  | { ok: true; deja: true }
  | { ok: false; raison: Raison; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const refus = (raison: Raison): ResultatClicGarde => ({
  ok: false,
  raison,
  message:
    raison === "apres_heure"
      ? MESSAGE_APRES_HEURE
      : raison === "non_reservable"
        ? MESSAGE_NON_RESERVABLE
        : MESSAGE_REFUS,
});

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/** Signal interne : annule la transaction (rien n'est écrit) et porte la raison du refus. */
class RefusClic extends Error {
  constructor(readonly raison: "apres_heure" | "refus" | "deja" | "non_reservable") {
    super(raison);
  }
}

export interface EntreeClicGarde {
  demandeId: string;
  /** Identifiant de l'apporteur DÉJÀ authentifié par son lien (jamais lu dans le formulaire). */
  apporteurId: string;
  issue: IssueClic;
  maintenant?: Date;
}

export async function enregistrerClicGarde(e: EntreeClicGarde): Promise<ResultatClicGarde> {
  const maintenant = e.maintenant ?? new Date();
  try {
    // PAS de garde sur l'interrupteur ici : seule une offre déjà posée (régime, heure limite future, promesse client) peut
    // être acceptée, et l'interrupteur éteint empêche d'en poser de nouvelles.
    if (!ISSUES_CLIC.includes(e.issue)) return refus("refus");
    return await accepterOffre(e.demandeId, e.apporteurId, maintenant);
  } catch (err) {
    if (codeAbsent(err)) return refus("indisponible");
    console.error("[demandes-garde] acceptation non enregistrée");
    return refus("refus");
  }
}

async function accepterOffre(
  demandeId: string,
  apporteurId: string,
  maintenant: Date,
): Promise<ResultatClicGarde> {
  let sansSiren = false;
  try {
    await avecRelanceSerialisation(() =>
      prisma.$transaction(async (tx) => {
        const d = await tx.teamMemberDemande.findFirst({
          where: { id: demandeId, apporteurId, regime: REGIME_GARDE },
          select: {
            id: true,
            memberId: true,
            siret: true,
            siren: true,
            submissionId: true,
            creeAt: true,
            gardeJusquAt: true,
            promesseClientAt: true,
            rappelPersonneAt: true,
            repriseAt: true,
            presentationId: true,
          },
        });
        if (!d || !d.gardeJusquAt) throw new RefusClic("refus");
        // Un doublon (sans promesse client) n'a pas d'offre à prendre.
        if (d.promesseClientAt === null) throw new RefusClic("refus");
        if (d.rappelPersonneAt) throw new RefusClic("deja");
        if (d.repriseAt || d.gardeJusquAt.getTime() <= maintenant.getTime()) {
          throw new RefusClic("apres_heure");
        }

        // L'acceptation gagne ou perd ICI : même ligne que la reprise du passage, conditions opposées.
        const n = await tx.teamMemberDemande.updateMany({
          where: {
            id: demandeId,
            apporteurId,
            regime: REGIME_GARDE,
            rappelPersonneAt: null,
            repriseAt: null,
            gardeJusquAt: { gt: maintenant },
          },
          data: {
            rappelPersonneAt: maintenant,
            rappelPersonneIssue: ISSUE_ACCEPTEE,
          },
        });
        if (n.count !== 1) throw new RefusClic("apres_heure");

        // Aucun geste « joint » : l'acceptation vaut échange, elle n'affirme pas que l'apporteur a joint le client.

        // L'acceptation vaut déclaration. Sans SIREN, elle est enregistrée telle quelle : la Société cherche le SIRET,
        // la présentation naîtra à l'identification (la réservation comptera depuis l'acceptation, `rappelPersonneAt`).
        sansSiren = !d.siren;
        if (d.siren && !d.presentationId && !(await reserver(tx, d, apporteurId, maintenant))) {
          // Autre occupation apparue entre-temps : la transaction est annulée, rien n'est écrit.
          throw new RefusClic("non_reservable");
        }
      }, OPTIONS_SERIALIZABLE),
    );
  } catch (err) {
    if (err instanceof RefusClic) {
      if (err.raison === "deja") return { ok: true, deja: true };
      return refus(err.raison);
    }
    throw err;
  }
  await trace(demandeId, apporteurId, "demande.offre_acceptee", {});
  // Tâche pour la console : la demande est dans « Prise par l'apporteur, traitée par la Société » ; la Société trouve le SIRET.
  if (sansSiren) await trace(demandeId, apporteurId, "demande.siret_a_trouver", {});
  return { ok: true, deja: false };
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

async function reserver(
  tx: Tx,
  d: {
    id: string;
    siret: string | null;
    siren: string | null;
    submissionId: string;
    creeAt: Date;
  },
  apporteurId: string,
  maintenant: Date,
): Promise<boolean> {
  const siren = d.siren as string;
  // MÊME verrou que `creerPresentation`, `prendreEnCharge` et l'affectation forcée, en première requête.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`apporteurs-siren:${siren}`}))`;

  // Lu sous le verrou, dans la transaction : la fiche de l'apporteur ne peut pas changer entre la lecture et l'écriture.
  const moi = await tx.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { siren: true, signatureApporteur: true },
  });
  // Même entreprise que celle de l'apporteur : non réservable (message neutre existant), transaction annulée.
  // Deux valeurs vides ne sont jamais égales (`sirenNormalise`). Rien au-delà du même SIREN.
  if (estEntrepriseDeLApporteur({ siren: moi?.siren ?? null }, siren)) return false;

  const siennes = await tx.presentationEntreprise.findMany({
    where: { apporteurId, siren, statut: { in: ["reservee", "confirmee"] } },
    select: { id: true, statut: true, protegeeJusquAt: true, recueAt: true },
  });
  if (siennes.length > 0) {
    // Une présentation existante ne suffit que si elle porte sur le MÊME périmètre ET occupe encore à cet instant.
    const ids = siennes.map((p) => p.id);
    const perimetre = { siret: siretNet(d.siret), entreprise: false, exclus: [] };
    const etabs = await lireEtablissements(ids, tx);
    const reservations = await lireReservations(ids, tx);
    const vivante = siennes.find(
      (p) =>
        memePerimetre(perimetre, etabs.get(p.id)!) &&
        presentationOccupe(
          p,
          maintenant,
          versReservationProvisoire(p.recueAt, reservations.get(p.id)),
        ),
    );
    if (vivante) {
      // Liée telle quelle : ses dates ne bougent pas.
      await tx.teamMemberDemande.updateMany({
        where: { id: d.id, apporteurId, presentationId: null },
        data: { presentationId: vivante.id },
      });
      return true;
    }
    // Sinon (autre établissement, réservation échue) : chemin normal d'une nouvelle présentation. Aucune contrainte
    // unique ne porte sur (apporteur, SIREN) : seul `codeReservation` est unique, et il n'est pas posé ici.
  }

  // Le conflit avec une autre personne est tranché à la réception (`poserGarde`). Si une autre occupation est apparue
  // entre-temps, l'offre ne peut pas être acceptée : refus sans aucune conséquence pour l'apporteur.
  if (await occupeeParUnAutre(tx, { siren, siret: d.siret, apporteurId, maintenant })) return false;

  const s = await tx.submission.findUnique({
    where: { id: d.submissionId },
    select: { companyName: true, contactName: true, contactEmail: true, contactPhone: true },
  });
  // Une fiche incomplète (nom ou e-mail absent) ne bloque pas l'acceptation : elle n'est pas du fait de l'apporteur.
  const nom = s?.contactName ? decryptPii(s.contactName).trim() : "";
  const email = s?.contactEmail ? decryptPii(s.contactEmail).trim() : "";
  const denomination = (s?.companyName ?? "").trim() || "Entreprise à identifier";

  // Réception : sert au rang et à l'exception « rendez-vous entre réception et acceptation » ([X].4 al. 2).
  const recueAt = d.creeAt;
  const c = await tx.presentationEntreprise.create({
    data: {
      apporteurId,
      siren,
      statut: "reservee",
      denomination: denomination.slice(0, 250),
      personneNom: encryptPii(nom),
      personneEmail: encryptPii(email),
      personneEmailHash: EMAIL.test(email) ? hashEmailForLookup(email) || null : null,
      personneTelephone: s?.contactPhone ? encryptPii(decryptPii(s.contactPhone).trim()) : null,
      recueAt,
      note: "Offre acceptée par l'apporteur",
    },
    select: { id: true },
  });
  if (d.siret) await enregistrerEtablissement(c.id, d.siret, false, tx);

  const signature = moi?.signatureApporteur;
  const avenant = await lireAvenantEnregistre(apporteurId).catch(() => null);
  const regle = regleDe(signature, validationParRendezVousActive(), avenant, maintenant);
  // `regleDe` sans `reservationSuffit` : jamais « reservation » ici (voir appel-reservation.ts) : choix de
  // produit à trancher par le dirigeant avant d'allumer l'interrupteur, pas un oubli de lecteur.
  if (regle === "rendez_vous") {
    await tx.presentationReservation.create({
      data: {
        presentationId: c.id,
        regle: "rendez_vous",
        // Avenant [X].4 : la réservation court depuis l'ACCEPTATION, pas depuis la réception.
        reserveeJusquAt: finReservation(maintenant),
      },
    });
  }
  await tx.teamMemberDemande.updateMany({
    where: { id: d.id, apporteurId, presentationId: null },
    data: { presentationId: c.id },
  });
  return true;
}

async function trace(
  demandeId: string,
  apporteurId: string,
  action: string,
  details: { [k: string]: string | number | boolean | null },
): Promise<void> {
  try {
    const d = await prisma.teamMemberDemande.findFirst({
      where: { id: demandeId, apporteurId },
      select: { memberId: true },
    });
    if (!d) return;
    await prisma.teamMemberEvent.create({
      data: {
        memberId: d.memberId,
        action,
        actor: "collaborateur",
        details: { demandeId, ...details },
      },
    });
  } catch {
    // La trace manque, le fait est écrit : on ne défait rien.
  }
}

/**
 * Réseau d'apporteurs — l'e-mail « votre prime est validée », envoyé après la validation d'une prime (ou d'un
 * complément). Seul émetteur du gabarit `apporteur-prime-validee`.
 *
 * Un envoi par commission : clé `apporteur-prime-validee-<commissionId>`, relue dans le journal (`dejaEnvoye`).
 * PAS de `gabaritRepli` : aucun gabarit ancien n'est vrai pour ce message (même cas que le refus de
 * présentation) ; n'allumer qu'une fois le worker en ligne avec ce gabarit.
 * Ne LÈVE jamais : la prime validée ne se défait pas si l'e-mail échoue.
 */

import { ADRESSE_CONTACT } from "@/lib/email/enveloppe";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";

import { echeancePaiement, jourParis, totalTtcPieceCents } from "./autofacture-donnees";
import { dejaEnvoye } from "./commissions";
import { challengesAvecAccordADonner } from "./accord-facture-prime";
import { montantEnLettres } from "./challenge-regles";
import { echeanceContratPiece, regleFactureRecue } from "./echeance-contrat";
import type { RegleEcheance } from "./echeance-contrat-regles";
import { echeancesPrimes } from "./echeance-prime";
import { envoyer } from "./envois";
import { lirePrimesAttendues } from "./facture-recue";
import { delaiEcritSurLaFacture, joursOuvresAvant } from "./facture-recue-regles";
import { emailPrimeValideeActif } from "./interrupteur-email-prime-validee";
import {
  ACTIVITE_PRIME_CHALLENGE,
  challengeIdDuPalier,
  explicationsDesPrimes,
} from "./prime-challenge";
import { euros } from "./regles";
import { dateLongue } from "./reponse-presentation";
import { signalerErreurReseau } from "./signaler";
import { regimeApplicableAu } from "./tva-pieces";

export const jobIdPrimeValidee = (commissionId: string): string =>
  `apporteur-prime-validee-${commissionId}`;

const jourEnClair = (j: string): string => dateLongue(new Date(`${j}T12:00:00Z`));

export async function annoncerPrimeValidee(e: {
  commissionId: string;
  titre: string;
  complement: boolean;
  /** Le règlement la doit sans que le contrat la prévoie. */
  sansAvenant: boolean;
  maintenant?: Date;
}): Promise<boolean> {
  if (!emailPrimeValideeActif()) return false;
  try {
    const maintenant = e.maintenant ?? new Date();
    const jobId = jobIdPrimeValidee(e.commissionId);
    if (await dejaEnvoye(jobId)) return false;
    const c = await prisma.commissionApporteur.findUnique({
      where: { id: e.commissionId },
      select: {
        apporteurId: true,
        factureId: true,
        palier: true,
        statut: true,
        montantCents: true,
        autofactureAttenteMotif: true,
        apporteur: { select: { prenom: true, nom: true, email: true } },
      },
    });
    if (!c || c.montantCents === null) return false;
    // Seules ces deux issues de la validation sont annoncées.
    if (c.statut !== "due" && c.statut !== "en_attente_vigilance") return false;
    const destinataire = decryptPii(c.apporteur.email) ?? "";
    if (!destinataire) return false;
    const [attendue] = await lirePrimesAttendues({ ids: [e.commissionId] });
    const piecesAttendues = c.statut === "en_attente_vigilance";
    const commun = {
      contactName: [decryptPii(c.apporteur.prenom), decryptPii(c.apporteur.nom)]
        .filter(Boolean)
        .join(" "),
      titre: e.titre,
      complement: e.complement,
      montant: euros(c.montantCents),
      surFacture: !!attendue,
      piecesAttendues,
      // Facultatif : un worker plus ancien l'ignore.
      ...(await totalAvecLaPrimeDuMois(e.commissionId, c.palier)),
    };
    let payload: Record<string, unknown> = commun;
    if (attendue) {
      const societe = await getOrganismeIdentite();
      const { regimeTva } = await regimeApplicableAu(c.apporteurId, jourParis(maintenant));
      const regle = await regleFactureRecue(c.apporteurId, jourParis(maintenant));
      const challengeId = challengeIdDuPalier(c.palier);
      const accordPossible =
        challengeId !== null &&
        (await challengesAvecAccordADonner(c.apporteurId, maintenant)).has(challengeId);
      const promise = attendue.datePromise;
      const avant = promise ? joursOuvresAvant(promise, 5) : null;
      payload = {
        ...commun,
        // Identité non configurée : l'adresse de contact, jamais une phrase à trou.
        adresse: societe.email || ADRESSE_CONTACT,
        sansAvenant: e.sansAvenant,
        // Facultatifs : un worker plus ancien les ignore.
        ...(regle === "dix_du_mois_suivant" ? { auDix: true } : {}),
        ...(accordPossible ? { accordPossible: true } : {}),
        ...(promise && avant && avant >= jourParis(maintenant)
          ? { datePromise: jourEnClair(promise), recevoirAvant: jourEnClair(avant) }
          : {}),
        aEcrire: regimeTva
          ? lignesAEcrire({
              titre: e.titre,
              complement: e.complement,
              montantHtCents: c.montantCents,
              atteintLe: attendue.atteintLe,
              regimeTva,
              regle,
              societe: {
                raisonSociale: societe.raisonSociale,
                adresse: societe.adresseSiege,
                siren: societe.siren || societe.siret.slice(0, 9),
                tvaIntracom: societe.tvaIntracom ?? null,
              },
            })
          : [],
      };
    } else {
      const versementLe = piecesAttendues ? null : await dateDeVersement(c, maintenant);
      payload = { ...commun, ...(versementLe ? { versementLe } : {}) };
    }
    const r = await envoyer({
      gabarit: "apporteur-prime-validee",
      destinataire,
      payload,
      entityType: "ApporteurReseau",
      entityId: c.apporteurId,
      jobId,
    });
    return r === "envoye" || r === "en-validation";
  } catch (err) {
    signalerErreurReseau("annonce de prime validée", err);
    return false;
  }
}

/** Prime d'un challenge du mois comprise : le total des deux, lu sur les sommes enregistrées. */
async function totalAvecLaPrimeDuMois(
  commissionId: string,
  palier: string | null,
): Promise<{ primeComprise?: { mois: string; total: string } }> {
  try {
    const p = (
      await explicationsDesPrimes([
        { id: commissionId, activite: ACTIVITE_PRIME_CHALLENGE, palier },
      ])
    ).get(commissionId);
    return p?.compriseMois && p.montantPalierCents !== null
      ? { primeComprise: { mois: p.compriseMois, total: montantEnLettres(p.montantPalierCents) } }
      : {};
  } catch (err) {
    signalerErreurReseau("annonce de prime validée : prime du mois illisible", err);
    return {};
  }
}

/**
 * La date de versement d'une prime facturée par Axion-IA.com : la formule de la facture (`echeanceContratPiece`,
 * sinon 30 jours ou la date du règlement), établie le jour même (passage de facturation chaque heure ; contrat 2.13,
 * article 4.8.5) : l'e-mail et la facture disent la même date. Date promise déjà passée : `null`, la facture la dira.
 */
async function dateDeVersement(
  c: { apporteurId: string; factureId: string; statut: string },
  maintenant: Date,
): Promise<string | null> {
  try {
    const ligne = {
      activite: ACTIVITE_PRIME_CHALLENGE,
      factureId: c.factureId,
      statut: c.statut,
    };
    const auContrat = await echeanceContratPiece(c.apporteurId, [ligne], maintenant);
    const [prime] = auContrat ? [] : await echeancesPrimes([ligne], maintenant);
    const le = auContrat ?? (prime?.promise ? echeancePaiement(maintenant, prime.depart) : null);
    return le && jourParis(le) > jourParis(maintenant) ? dateLongue(le) : null;
  } catch (err) {
    signalerErreurReseau("annonce de prime validée : date illisible", err);
    return null;
  }
}

/** Ce que la personne écrit sur SA facture : les mêmes mentions que le détail de la console. */
export function lignesAEcrire(e: {
  titre: string;
  complement: boolean;
  montantHtCents: number;
  atteintLe: string | null;
  regimeTva: "assujetti" | "franchise_293b";
  regle?: RegleEcheance;
  societe: { raisonSociale: string; adresse: string; siren: string; tvaIntracom: string | null };
}): string[] {
  const montant = euros(e.montantHtCents);
  const ttc = totalTtcPieceCents(e.regimeTva, [e.montantHtCents]);
  const tva =
    e.regimeTva === "assujetti"
      ? `TVA 20 % : ${euros(ttc - e.montantHtCents)}, total TTC : ${euros(ttc)}, votre numéro de TVA et le nôtre${e.societe.tvaIntracom ? ` (${e.societe.tvaIntracom})` : ""}`
      : `« TVA non applicable, article 293 B du CGI », total ${montant}`;
  return [
    "Vos nom, adresse et numéro SIREN.",
    e.societe.adresse && e.societe.siren
      ? `${e.societe.raisonSociale}, ${e.societe.adresse}, SIREN ${e.societe.siren}.`
      : "Le nom, l'adresse et le numéro SIREN d'Axion-IA.com, écrits au bas de cet e-mail.",
    "Un numéro qui suit vos autres factures, et la date.",
    `« ${e.complement ? "Complément de prime" : "Prime"} du challenge ${e.titre} », quantité 1, ${montant} HT.`,
    ...(e.atteintLe
      ? [`Date de la prestation : ${e.atteintLe.split("-").reverse().join("/")}.`]
      : []),
    `${tva}.`,
    `« ${delaiEcritSurLaFacture(e.regle)}. Pas d'escompte pour paiement anticipé. Pénalités de retard : taux de la Banque centrale européenne majoré de dix points. Indemnité forfaitaire pour frais de recouvrement : 40 €. »`,
  ];
}

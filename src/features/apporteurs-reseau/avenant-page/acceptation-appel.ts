/**
 * Avenant « option d'appel » (`option-appel-v1`) — la décision de la personne dans son espace.
 *
 * Accepter exige : l'interrupteur `equipe.avenant_appel` allumé, un lien valide (jamais « Voir en tant que » sur
 * un apporteur réel), un contrat signé, une proposition de CETTE version en attente, un apporteur encore
 * éligible (contrat 2.8, 2.9 ou 2.11, SIREN, non retiré, pas de résiliation en cours), les DEUX cases cochées,
 * et l'empreinte du texte LU égale à celle de la proposition. Refuser ne demande rien et n'a aucune conséquence.
 *
 * Preuve (article 16.2) : date et heure, texte exact rempli et son empreinte, empreinte du texte lu, les deux
 * cases, IP hachée, navigateur résumé. L'acceptation n'a PAS d'effet par elle-même : la notification par
 * e-mail part APRÈS l'écriture, et c'est son envoi réussi qui date l'effet (`notification-appel.ts`).
 * Deux clics simultanés : l'écriture est conditionnée par le statut lu, une seule passe ; seule celle-là
 * met la notification en file (clé d'envoi fixe `…-1` en plus).
 */
import "server-only";

import { timingSafeEqual } from "node:crypto";

import { resumerNavigateur } from "@/lib/navigateur";
import { prisma } from "@/lib/prisma";
import { avecRelanceSerialisation, OPTIONS_SERIALIZABLE } from "../serialisation";

import { adminPath } from "@/lib/admin-path";
import { SITE_URL } from "@/lib/site-url";

import {
  alerterAvenantAppelContratChange,
  alerterAvenantAppelMiseEnFileEchouee,
} from "../alerte-telegram";
import { lireDossierParLien } from "../donnees";
import { JETON_EMPRUNT } from "../emprunt/jeton-emprunt";
import { MESSAGE_SIGNATURE_EMPRUNT } from "../emprunt/message-signature";
import { dateHeureParis, etatDeLaPage, valeursDuContrat } from "../signature-regles";
import { AvenantPageErreur, changerStatutPage, lireAvenantPage } from "./depot";
import {
  avenantAppelActif,
  contratEnVigueurPourAppel,
  nonEligibiliteAvenantAppel,
  notifierAcceptationAppel,
} from "./proposition-appel";
import {
  CASES_AVENANT_APPEL,
  VERSION_AVENANT_APPEL,
  remplirAcceptationAppel,
  sha256TexteAppel,
} from "./texte-option-appel";

export type DecisionAvenantAppel = "accepte" | "decline";

export type RefusAvenantAppel =
  | "non_eligible"
  | "rien_a_accepter"
  | "cases"
  | "texte_modifie"
  | "contrat_change"
  | "statut_final"
  | "signature_emprunt";

export const LIBELLE_REFUS_AVENANT_APPEL: Readonly<Record<RefusAvenantAppel, string>> = {
  non_eligible: "Cet avenant n'est plus disponible pour votre contrat.",
  rien_a_accepter: "Aucun avenant ne vous est actuellement proposé.",
  cases: "Cochez les deux cases avant d'accepter.",
  texte_modifie:
    "Le texte de l'avenant a changé depuis l'affichage de cette page. Rechargez la page, relisez-le, puis acceptez.",
  contrat_change: "Votre contrat a changé, nous vous envoyons une nouvelle proposition.",
  statut_final: "Vous avez déjà répondu à cet avenant.",
  signature_emprunt: MESSAGE_SIGNATURE_EMPRUNT,
};

/** La preuve rangée dans `team_page_avenants.preuve` (complétée plus tard par `notifieAt`, puis `fin`). */
export interface PreuveAvenantAppel {
  cases: string[];
  ipHash: string | null;
  navigateur: string | null;
  accepteAt: string;
  /** SHA-256 du texte de la proposition, celui que la personne a lu. */
  texteSha256: string;
  /** Version et empreinte du contrat en vigueur, telles que contrôlées à l'acceptation. */
  contrat?: { version: string; sha256: string };
  /** Le texte REMPLI au clic (signataire, date, empreinte), figé. */
  texteRempli: string;
  texteRempliSha256: string;
  version: typeof VERSION_AVENANT_APPEL;
}

export type ResultatDecisionAppel =
  | { ok: true; statut: DecisionAvenantAppel }
  | { ok: false; raison: "introuvable" | "refus" | "panne"; message: string };

const INTROUVABLE = "Ce lien ne fonctionne plus.";

/** `preuve.contrat` de la proposition : version et empreinte du contrat utilisées au remplissage, ou `null`. */
function contratDeLaLigne(preuve: unknown): { version: string; sha256: string } | null {
  if (typeof preuve !== "object" || preuve === null || Array.isArray(preuve)) return null;
  const c = (preuve as { contrat?: unknown }).contrat;
  if (typeof c !== "object" || c === null) return null;
  const { version, sha256 } = c as { version?: unknown; sha256?: unknown };
  return typeof version === "string" && typeof sha256 === "string" && version && sha256
    ? { version, sha256 }
    : null;
}

function empreintesEgales(lue: string, calculee: string): boolean {
  if (!lue || lue.length !== calculee.length) return false;
  return timingSafeEqual(Buffer.from(lue, "utf8"), Buffer.from(calculee, "utf8"));
}

export async function deciderAvenantAppel(e: {
  apporteurId: string;
  jeton: string;
  decision: DecisionAvenantAppel;
  cases: readonly string[];
  ipHash: string | null;
  userAgent: string | null;
  empreinteLue: string;
  maintenant?: Date;
}): Promise<ResultatDecisionAppel> {
  // « Voir en tant que » sur un apporteur RÉEL : aucune réponse à un avenant (décision de Will, N1).
  if (e.jeton === JETON_EMPRUNT) {
    const { signatureInterditeEnEmprunt } = await import("../emprunt/verification");
    if (await signatureInterditeEnEmprunt(e.apporteurId, "avenant_appel")) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.signature_emprunt };
    }
  }
  if (!(await avenantAppelActif())) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.rien_a_accepter };
  }
  const dossier = await lireDossierParLien(e.apporteurId, e.jeton);
  if (!dossier || dossier.restreint)
    return { ok: false, raison: "introuvable", message: INTROUVABLE };
  if (etatDeLaPage(dossier.statut) !== "signe") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.non_eligible };
  }
  const ligne = await lireAvenantPage(dossier.id, VERSION_AVENANT_APPEL);
  if (!ligne || (ligne.statut === "retire" && !ligne.accepteAt)) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.rien_a_accepter };
  }
  if (ligne.statut === e.decision) return { ok: true, statut: e.decision };
  if (ligne.statut !== "propose") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.statut_final };
  }

  const maintenant = e.maintenant ?? new Date();
  const rattraperCourse = async (
    decision: DecisionAvenantAppel,
    err: unknown,
  ): Promise<ResultatDecisionAppel> => {
    if (err instanceof AvenantPageErreur) {
      const relue = await lireAvenantPage(dossier.id, VERSION_AVENANT_APPEL);
      if (relue?.statut === decision) return { ok: true, statut: decision };
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.statut_final };
    }
    throw err;
  };

  if (e.decision === "decline") {
    try {
      await changerStatutPage(ligne.id, "propose", "decline", {
        maintenant,
        version: VERSION_AVENANT_APPEL,
      });
      return { ok: true, statut: "decline" };
    } catch (err) {
      return rattraperCourse("decline", err);
    }
  }

  // Acceptation : les DEUX cases, aucune autre.
  const cochees = CASES_AVENANT_APPEL.map((c) => c.cle).filter((c) => e.cases.includes(c));
  if (cochees.length !== CASES_AVENANT_APPEL.length) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.cases };
  }
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: dossier.id },
    select: {
      id: true,
      statut: true,
      siren: true,
      signatureApporteur: true,
      signeParSocieteAt: true,
    },
  });
  if (!a || (await nonEligibiliteAvenantAppel(a, maintenant)) !== null) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.non_eligible };
  }
  if (!empreintesEgales(ligne.texteSha256, sha256TexteAppel(ligne.texte))) {
    return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT_APPEL.texte_modifie };
  }
  if (!empreintesEgales(e.empreinteLue, ligne.texteSha256)) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.texte_modifie };
  }
  // Le contrat en vigueur doit être celui utilisé au remplissage (version et empreinte rangées dans la ligne à la
  // proposition ; à défaut, l'empreinte se relit dans le texte proposé). Sinon : refus, et l'équipe est prévenue.
  const courant = await contratEnVigueurPourAppel(a, dossier.contratSigneSha256, maintenant);
  const attendu = contratDeLaLigne(ligne.preuve);
  const memeContrat =
    courant !== null &&
    (attendu
      ? attendu.version === courant.version && attendu.sha256 === courant.sha256
      : ligne.texte.includes(courant.sha256));
  if (!memeContrat) {
    try {
      await alerterAvenantAppelContratChange({
        apporteurId: dossier.id,
        lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${dossier.id}`)}`,
      });
    } catch {
      // L'alerte se perd, le refus reste.
    }
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.contrat_change };
  }
  // Le contrôle de la version et de l'empreinte du contrat est RELU dans la transaction d'écriture : verrou de la
  // ligne en première requête, lectures avec `tx`, heure prise dans la fonction relancée. Un avenant de contrat
  // validé avant le verrou est donc vu (rien n'est écrit) ; validé après, l'acceptation le précède (Serializable) et le résultat reste cohérent.
  const contratChange = Symbol("contrat-change");
  const nonEligibleTx = Symbol("non-eligible");
  const texteImpossible = Symbol("texte-impossible");
  try {
    await avecRelanceSerialisation(() =>
      prisma.$transaction(async (tx) => {
        const maintenantTx = e.maintenant ?? new Date();
        await tx.$queryRaw`SELECT "id" FROM "team_page_avenants" WHERE "id" = ${ligne.id}::uuid FOR UPDATE`;
        const apporteurTx = await tx.apporteurReseau.findUnique({
          where: { id: dossier.id },
          select: {
            id: true,
            statut: true,
            siren: true,
            signatureApporteur: true,
            signeParSocieteAt: true,
          },
        });
        // Éligibilité relue avec `tx`, sous le verrou : statut, SIREN, retrait, résiliation (la version du contrat
        // est relue plus bas).
        if (
          !apporteurTx ||
          apporteurTx.statut !== "signe" ||
          !apporteurTx.signeParSocieteAt ||
          !apporteurTx.siren ||
          !/^\d{9}$/.test(apporteurTx.siren)
        ) {
          throw nonEligibleTx;
        }
        const retraitTx = await tx.apporteurReseauRetrait.findUnique({
          where: { apporteurId: dossier.id },
          select: { remisLe: true },
        });
        if (retraitTx && !retraitTx.remisLe) throw nonEligibleTx;
        const resiliationTx = await tx.apporteurResiliation.findUnique({
          where: { apporteurId: dossier.id },
          select: { executeeAt: true },
        });
        if (resiliationTx && !resiliationTx.executeeAt) throw nonEligibleTx;
        const courantTx = apporteurTx
          ? await contratEnVigueurPourAppel(
              apporteurTx,
              dossier.contratSigneSha256,
              maintenantTx,
              tx,
            )
          : null;
        const identique =
          courantTx !== null &&
          (attendu
            ? attendu.version === courantTx.version && attendu.sha256 === courantTx.sha256
            : ligne.texte.includes(courantTx.sha256)) &&
          courant !== null &&
          courantTx.version === courant.version &&
          courantTx.sha256 === courant.sha256;
        if (!identique) throw contratChange;
        // Une seule heure pour la preuve, le texte rempli et la colonne `accepteAt` : celle de la transaction.
        const signataire = valeursDuContrat(dossier, maintenantTx).identite;
        let texteRempli: string;
        try {
          texteRempli = remplirAcceptationAppel(ligne.texte, {
            apporteurSignataire: signataire,
            dateAcceptation: dateHeureParis(maintenantTx),
            texteSha256: ligne.texteSha256,
          });
        } catch {
          throw texteImpossible;
        }
        const preuve: PreuveAvenantAppel = {
          cases: cochees,
          ipHash: e.ipHash,
          navigateur: resumerNavigateur(e.userAgent),
          accepteAt: maintenantTx.toISOString(),
          texteSha256: ligne.texteSha256,
          texteRempli,
          texteRempliSha256: sha256TexteAppel(texteRempli),
          version: VERSION_AVENANT_APPEL,
          contrat: courant,
        };
        await changerStatutPage(ligne.id, "propose", "accepte", {
          preuve,
          maintenant: maintenantTx,
          version: VERSION_AVENANT_APPEL,
          db: tx,
        });
      }, OPTIONS_SERIALIZABLE),
    );
  } catch (err) {
    if (err === nonEligibleTx) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.non_eligible };
    }
    if (err === texteImpossible) {
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT_APPEL.texte_modifie };
    }
    if (err === contratChange) {
      // Alerte APRÈS la transaction ; le refus reste même si elle se perd.
      try {
        await alerterAvenantAppelContratChange({
          apporteurId: dossier.id,
          lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${dossier.id}`)}`,
        });
      } catch {
        // L'alerte se perd, le refus reste.
      }
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_APPEL.contrat_change };
    }
    return rattraperCourse("accepte", err);
  }
  // APRÈS l'écriture, et par le seul clic qui l'a faite : la notification qui fera prendre effet.
  const mise = await notifierAcceptationAppel(ligne.id, "1");
  if (mise === "echec") {
    // La première mise en file a échoué : rien ne la relance seul, l'équipe est alertée (salon Technique).
    try {
      await alerterAvenantAppelMiseEnFileEchouee({
        ligneId: ligne.id,
        lienConsole: `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${dossier.id}`)}`,
      });
    } catch {
      // Jamais bloquant : la fiche de la console montre l'état de la confirmation.
    }
  }
  return { ok: true, statut: "accepte" };
}

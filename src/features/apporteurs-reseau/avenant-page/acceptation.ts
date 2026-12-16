/**
 * Avenant « Demandes reçues par votre page » (E9a) — décision de la personne dans son espace.
 *
 * Accepter exige : un lien valide, un contrat signé, une proposition en attente, un avenant encore éligible,
 * la case cochée, et que la personne ait LU le texte exact (empreinte). Refuser n'a aucune conséquence et ne
 * demande rien. Aucun e-mail n'est envoyé. La preuve garde l'IP hachée, le navigateur résumé, la case,
 * l'empreinte du texte lu et le texte rempli au clic.
 */
import "server-only";

import { timingSafeEqual } from "node:crypto";

import { resumerNavigateur } from "@/lib/navigateur";
import { lireDossierParLien } from "../donnees";
import { JETON_EMPRUNT } from "../emprunt/jeton-emprunt";
import { dateFrancaise, etatDeLaPage } from "../signature-regles";
import {
  AvenantPageErreur,
  changerStatutPage,
  lireAvenantPage,
  type LigneAvenantPage,
} from "./depot";
import { avenantPageEligible } from "./eligibilite";
import { CASE_AVENANT_PAGE, LIBELLE_REFUS_AVENANT_PAGE, type PreuveAvenantPage } from "./regles";
import { remplirAcceptationAvenantPage, sha256Texte } from "./texte";
import { prisma } from "@/lib/prisma";

export type DecisionAvenantPage = "accepte" | "decline";

export type ResultatDecisionPage =
  | { ok: true; statut: DecisionAvenantPage }
  | { ok: false; raison: "introuvable" | "refus" | "panne"; message: string };

const INTROUVABLE = "Ce lien ne fonctionne plus.";

function empreintesEgales(lue: string, calculee: string): boolean {
  if (!lue || lue.length !== calculee.length) return false;
  return timingSafeEqual(Buffer.from(lue, "utf8"), Buffer.from(calculee, "utf8"));
}

export async function deciderAvenantPage(e: {
  apporteurId: string;
  jeton: string;
  decision: DecisionAvenantPage;
  /** Clés des cases cochées (une seule existe). */
  cases: readonly string[];
  ipHash: string | null;
  userAgent: string | null;
  /** SHA-256 du texte AFFICHÉ (obligatoire pour « accepte »). */
  empreinteLue: string;
  maintenant?: Date;
}): Promise<ResultatDecisionPage> {
  // « Voir en tant que » sur un apporteur RÉEL : aucune réponse à un avenant, même en « Agir comme
  // lui » (décision de Will, N1). Contrôlé AVANT toute lecture ; import paresseux, rien sinon.
  if (e.jeton === JETON_EMPRUNT) {
    const { signatureInterditeEnEmprunt } = await import("../emprunt/verification");
    if (await signatureInterditeEnEmprunt(e.apporteurId, "avenant_page")) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.signature_emprunt };
    }
  }
  const dossier = await lireDossierParLien(e.apporteurId, e.jeton);
  // Mode restreint (retiré du réseau) : aucune acceptation (résilié : plus de lien).
  if (!dossier || dossier.restreint)
    return { ok: false, raison: "introuvable", message: INTROUVABLE };
  if (etatDeLaPage(dossier.statut) !== "signe") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.non_eligible };
  }
  const ligne = await lireAvenantPage(dossier.id);
  if (!ligne || ligne.statut === "retire" || ligne.statut === "propose_v2") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.rien_a_accepter };
  }
  // Idempotence : un double clic ne réécrit jamais.
  if (ligne.statut === e.decision) return { ok: true, statut: e.decision };
  if (ligne.statut !== "propose") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.statut_final };
  }

  const maintenant = e.maintenant ?? new Date();
  const rattraperCourse = async (
    decision: DecisionAvenantPage,
    err: unknown,
  ): Promise<ResultatDecisionPage> => {
    if (err instanceof AvenantPageErreur) {
      const relue = await lireAvenantPage(dossier.id);
      if (relue?.statut === decision) return { ok: true, statut: decision };
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.statut_final };
    }
    throw err;
  };

  if (e.decision === "decline") {
    try {
      await changerStatutPage(ligne.id, ligne.statut, "decline", { maintenant });
      return { ok: true, statut: "decline" };
    } catch (err) {
      return rattraperCourse("decline", err);
    }
  }

  // Acceptation.
  if (!e.cases.includes(CASE_AVENANT_PAGE.cle)) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.case };
  }
  const a = await prisma.apporteurReseau.findUnique({
    where: { id: dossier.id },
    select: { id: true, statut: true, signatureApporteur: true },
  });
  if (!a || !(await avenantPageEligible(a, maintenant))) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.non_eligible };
  }
  // Le texte stocké doit être intègre, et la personne doit avoir LU ce texte exact.
  if (!empreintesEgales(ligne.texteSha256, sha256Texte(ligne.texte))) {
    return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT_PAGE.texte_modifie };
  }
  if (!empreintesEgales(e.empreinteLue, ligne.texteSha256)) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT_PAGE.texte_modifie };
  }
  const texteRempli = remplirAcceptationAvenantPage(ligne.texte, {
    dateAcceptation: dateFrancaise(maintenant),
    texteSha256: ligne.texteSha256,
  });
  const preuve: PreuveAvenantPage = {
    case: CASE_AVENANT_PAGE.cle,
    ipHash: e.ipHash,
    navigateur: resumerNavigateur(e.userAgent),
    accepteAt: maintenant.toISOString(),
    texteSha256: ligne.texteSha256,
    texteRempli,
    texteRempliSha256: sha256Texte(texteRempli),
    version: ligne.version,
  };
  try {
    await changerStatutPage(ligne.id, ligne.statut, "accepte", { preuve, maintenant });
    return { ok: true, statut: "accepte" };
  } catch (err) {
    return rattraperCourse("accepte", err);
  }
}

export type { LigneAvenantPage };

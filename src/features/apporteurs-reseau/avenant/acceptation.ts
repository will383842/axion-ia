/**
 * Avenant 2.8 (PR 2512, lot S2) — l'ACCEPTATION dans l'espace apporteur.
 *
 * La fonction SERVEUR `deciderAvenant`, calquée sur la signature du contrat (`signature.ts`) :
 *
 *   1. le lien (jeton) et un dossier SIGNÉ (ni retiré, ni résilié) ;
 *   2. un avenant pour cet apporteur, encore « propose » (refus sinon : rien à accepter,
 *      ou statut déjà final) ;
 *   3. pour « accepte » : les 2 cases de l'article 7 de l'avenant, l'empreinte du texte lu
 *      (le texte stocké doit aussi être intègre : `texteAvenantSha256` = SHA-256 du
 *      `texteAvenant`), et celle du texte 2.8 (`texteContratSha256` = SHA-256 du contrat
 *      déployé : si le contrat a changé depuis la proposition, on refuse) ;
 *   4. le PDF de l'avenant avec son certificat de preuve, posé sur R2 ;
 *   5. l'écriture en base (statut `accepte` ou `decline`), conditionnée au statut lu : deux
 *      décisions simultanées n'en écrivent qu'une (`changerStatut`), et un double clic est
 *      idempotent. `enregistreAt` (date d'effet) n'est JAMAIS fixé ici : c'est l'enregistrement
 *      par Will en console (lot S3).
 *
 * « decline » n'a AUCUNE conséquence et arrête les relances ; aucun e-mail n'est envoyé ici.
 */

import "server-only";

import { timingSafeEqual } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { resumerNavigateur } from "@/lib/navigateur";
import { uploadToR2 } from "@/lib/r2-storage";

import { CONTRAT_V2_MARKDOWN } from "../contrat-v2";
import { empreinte } from "../contrat-pdf";
import { lireDossierParLien } from "../donnees";
import { etatDeLaPage } from "../signature-regles";
import { AvenantErreur, changerStatut } from "./depot";
import { rendreAvenantPdf } from "./acceptation-pdf";
import {
  casesCompletesAvenant,
  casesConnuesAvenant,
  cleAvenantApporteur,
  LIBELLE_REFUS_AVENANT,
  type PreuveAvenant,
} from "./acceptation-regles";

export type DecisionAvenant = "accepte" | "decline";

export type ResultatDecision =
  | { ok: true; statut: "accepte" | "decline" }
  | { ok: false; raison: "introuvable" | "refus" | "panne"; message: string };

const INTROUVABLE = "Ce lien ne fonctionne plus.";

/** Égalité de deux empreintes hexadécimales (vide ou de longueur différente : jamais égales). */
function empreintesEgales(lue: string, calculee: string): boolean {
  if (!lue || lue.length !== calculee.length) return false;
  return timingSafeEqual(Buffer.from(lue, "utf8"), Buffer.from(calculee, "utf8"));
}

export async function deciderAvenant(e: {
  apporteurId: string;
  jeton: string;
  decision: DecisionAvenant;
  cases: readonly string[];
  ipHash: string | null;
  userAgent: string | null;
  /** SHA-256 du texte de l'avenant AFFICHÉ (obligatoire pour « accepte »). */
  empreinteLue: string;
  maintenant?: Date;
}): Promise<ResultatDecision> {
  const dossier = await lireDossierParLien(e.apporteurId, e.jeton);
  // Mode restreint (retiré du réseau) et archive (résilié, payé) : aucune acceptation.
  if (!dossier || dossier.restreint || dossier.archive) {
    return { ok: false, raison: "introuvable", message: INTROUVABLE };
  }
  if (etatDeLaPage(dossier.statut) !== "signe") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.non_signe };
  }

  const avenant = await prisma.apporteurAvenant.findFirst({
    where: { apporteurId: dossier.id },
    orderBy: { numero: "desc" },
  });
  // Aucun avenant, ou un avenant retiré : rien à accepter.
  if (!avenant || avenant.statut === "retire") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.rien_a_accepter };
  }
  // Idempotence : un double clic ne réécrit jamais (le statut est déjà la décision).
  if (avenant.statut === e.decision) return { ok: true, statut: e.decision };
  // Statut déjà final (enregistre, decline pour une acceptation, accepte pour un refus…) : refus.
  if (avenant.statut !== "propose") {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.statut_final };
  }

  // Course perdue (double clic, deux onglets) : le statut a changé entre la lecture et
  // l'écriture. Si la décision est déjà actée, c'est idempotent ; sinon, refus.
  const rattraperCourse = async (
    decision: DecisionAvenant,
    err: unknown,
  ): Promise<ResultatDecision> => {
    if (err instanceof AvenantErreur) {
      const relu = await prisma.apporteurAvenant.findUnique({ where: { id: avenant.id } });
      if (relu?.statut === decision) return { ok: true, statut: decision };
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.statut_final };
    }
    throw err;
  };

  const maintenant = e.maintenant ?? new Date();

  if (e.decision === "accepte") {
    const cases = casesConnuesAvenant([...e.cases]);
    if (!casesCompletesAvenant(cases)) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.cases };
    }
    // Le texte stocké doit être intègre, et la personne doit avoir LU ce texte exact.
    if (!empreintesEgales(avenant.texteAvenantSha256, empreinte(avenant.texteAvenant))) {
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }
    if (!empreintesEgales(e.empreinteLue, avenant.texteAvenantSha256)) {
      return { ok: false, raison: "refus", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }
    // Le texte 2.8 proposé est figé par son empreinte : si le contrat déployé a changé
    // depuis la proposition, l'apporteur accepterait un autre texte que celui annoncé.
    if (!empreintesEgales(avenant.texteContratSha256, empreinte(CONTRAT_V2_MARKDOWN))) {
      return { ok: false, raison: "panne", message: LIBELLE_REFUS_AVENANT.texte_modifie };
    }

    const preuve: PreuveAvenant = {
      cases,
      ipHash: e.ipHash,
      navigateur: resumerNavigateur(e.userAgent),
      accepteAt: maintenant.toISOString(),
      texteAvenantSha256: avenant.texteAvenantSha256,
      texteContratSha256: avenant.texteContratSha256,
      versionDepart: avenant.versionDepart,
      versionCible: avenant.versionCible,
    };

    const pdf = await rendreAvenantPdf({
      texteAvenant: avenant.texteAvenant,
      versionDepart: avenant.versionDepart,
      versionCible: avenant.versionCible,
      preuve,
    });
    const pdfCle = cleAvenantApporteur(dossier.id, avenant.texteAvenantSha256, maintenant);
    await uploadToR2(pdfCle, pdf, "application/pdf", {
      sha256: avenant.texteAvenantSha256,
      apporteurId: dossier.id,
    });

    try {
      await changerStatut(avenant.id, "accepte", { preuve, accepteAt: maintenant, pdfCle });
      return { ok: true, statut: "accepte" };
    } catch (err) {
      return rattraperCourse("accepte", err);
    }
  }

  try {
    await changerStatut(avenant.id, "decline", {});
    return { ok: true, statut: "decline" };
  } catch (err) {
    return rattraperCourse("decline", err);
  }
}

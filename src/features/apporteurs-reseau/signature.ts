/**
 * Dossier en ligne de l'apporteur — la SIGNATURE de son contrat (démarrage manuel, 2026-10-05).
 *
 * Les règles pures (nom tapé, cases, états de la page, valeurs du contrat) vivent dans
 * `signature-regles.ts`, lisible par le navigateur ; elles sont réexportées ici. Ce module
 * ajoute la fonction SERVEUR `signerContrat`, qui revérifie tout sans croire le navigateur :
 *
 *   1. le lien (jeton) et un dossier modifiable (en cours, ou à compléter) ;
 *   2. ce qui manque pour signer, les 4 déclarations, les 6 acceptations, le nom tapé ;
 *   3. le texte rempli (`texteDuContrat`) et son empreinte SHA-256 ;
 *   4. le PDF avec le certificat de signature de l'apporteur, posé sur R2 ;
 *   5. l'écriture en base (statut `a_verifier`), conditionnée au statut lu : deux
 *      signatures simultanées n'en écrivent qu'une ;
 *   6. les déclarations, puis l'alerte interne à Williams.
 *
 * `signatureApporteur` garde aussi les `valeurs` EXACTES passées à `texteDuContrat` et le
 * TEXTE signé : la contresignature (console) fabrique le PDF depuis ce texte archivé (après avoir
 * vérifié son empreinte contre `texteSha256`) ; sans archive (ancien dossier), elle reconstruit
 * le texte et compare l'empreinte.
 */

import "server-only";

import { timingSafeEqual } from "node:crypto";

import * as Sentry from "@sentry/nextjs";

import { adminPath } from "@/lib/admin-path";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { prisma } from "@/lib/prisma";
import { uploadToR2 } from "@/lib/r2-storage";
import { SITE_URL } from "@/lib/site-url";
import type { Prisma } from "../../../prisma/generated/client";

import { empreinte, rendreContratPdf, texteDuContrat, type ValeursContrat } from "./contrat-pdf";
import { lireRegistre } from "./annuaire";
import { pieceContratDeLAccuse } from "./documents-joints";
import { enregistrerDeclarations, lireDossierParLien } from "./donnees";
import { sortirCandidatDeLaCorbeille } from "./sortir-candidat-corbeille";
import { jugerAdmission, LIBELLE_REFUS_ADMISSION } from "./regles";
import { lireVersionASigner } from "./version-a-signer-lecture";
import { alerterSignatureApporteur } from "./alerte-telegram";
import { envoyer } from "./envois";
import { urlDossier } from "./jeton";
import { signalerErreurReseau } from "./signaler";
import {
  CLE_REGISTRE_INDISPONIBLE,
  CLES_ACCEPTATIONS,
  CLES_DECLARATIONS,
  LIBELLE_REFUS_SIGNATURE,
  casesConnues,
  cleContratApporteur,
  dateHeureParis,
  manquesDuDossier,
  resumerNavigateur,
  valeursDuContrat,
  verifierAvantSignature,
} from "./signature-regles";
import { nomErreurNeutre } from "./nom-erreur-neutre";
import {
  enregistrerAccordProvisoire,
  validerLieuProvisoire,
  type ChoixProvisoire,
} from "./page-provisoire-accord";
import { JETON_EMPRUNT } from "./emprunt/jeton-emprunt";
import { MESSAGE_SIGNATURE_EMPRUNT } from "./emprunt/message-signature";

export * from "./signature-regles";

/** Le JSON rangé dans `ApporteurReseau.signatureApporteur`. */
export interface SignatureApporteurJson {
  nomTape: string;
  /** Instant de la signature, ISO 8601 (UTC). */
  signeAt: string;
  /** Empreinte de l'IP (`hashIp`), jamais l'IP. */
  ipHash: string | null;
  /** Navigateur résumé (« Chrome sur Android »), jamais l'agent complet. */
  navigateur: string | null;
  acceptations: string[];
  declarations: string[];
  /** SHA-256 du texte signé : celui que reconstruit `texteDuContrat(valeurs)`. */
  texteSha256: string;
  /** Version du contrat signé (`CONTRAT_VERSION`). Absente des signatures d'avant le 07/10 (v2). */
  version?: string;
  /** Les valeurs EXACTES passées à `texteDuContrat`. */
  valeurs: ValeursContrat;
  /**
   * Le TEXTE EXACT signé (rendu avec les valeurs de l'apporteur). La contresignature fabrique le
   * PDF depuis cette archive : un changement du contrat après la signature ne la bloque plus.
   * Absent des dossiers signés avant cette archive. Jamais recopié dans l'export RGPD.
   */
  texte?: string;
}

export type ResultatSignature =
  | { ok: true; sha256: string }
  | { ok: false; raison: "introuvable" | "refus" | "panne"; message: string };

const INTROUVABLE = "Ce lien ne fonctionne plus.";

/** Égalité de deux empreintes hexadécimales (vide ou de longueur différente : jamais égales). */
function empreintesEgales(lue: string, calculee: string): boolean {
  if (!lue || lue.length !== calculee.length) return false;
  return timingSafeEqual(Buffer.from(lue, "utf8"), Buffer.from(calculee, "utf8"));
}

export async function signerContrat(e: {
  apporteurId: string;
  jeton: string;
  nomTape: string;
  declarations: readonly string[];
  acceptations: readonly string[];
  ipHash: string | null;
  userAgent: string | null;
  /**
   * Empreinte SHA-256 du texte que la page a AFFICHÉ à la personne. Obligatoire : si le contrat
   * a changé depuis (mise en ligne, passage de minuit), on refuse plutôt que de signer un texte
   * jamais lu.
   */
  empreinteLue: string;
  /**
   * Case FACULTATIVE « page provisoire » et lieu public choisi. `null` = non proposée (interrupteur éteint) ou non
   * cochée : rien n'est écrit et la signature se passe comme avant. Cochée avec un lieu invalide : refus AVANT la
   * signature (la personne corrige ou décoche), jamais une signature sans le lieu qu'elle a choisi.
   */
  pageProvisoire?: ChoixProvisoire | null;
  maintenant?: Date;
}): Promise<ResultatSignature> {
  // « Voir en tant que » sur un apporteur RÉEL : jamais de signature, même en « Agir comme lui »
  // (décision de Will, N1). Contrôlé AVANT toute lecture ; import paresseux, rien sinon.
  if (e.jeton === JETON_EMPRUNT) {
    const { signatureInterditeEnEmprunt } = await import("./emprunt/verification");
    if (await signatureInterditeEnEmprunt(e.apporteurId, "signature_contrat")) {
      return { ok: false, raison: "refus", message: MESSAGE_SIGNATURE_EMPRUNT };
    }
  }
  const dossier = await lireDossierParLien(e.apporteurId, e.jeton);
  // Mode restreint (retiré du réseau, 2026-10-07) : aucune signature.
  if (!dossier || dossier.restreint) {
    return { ok: false, raison: "introuvable", message: INTROUVABLE };
  }

  const nomTape = e.nomTape.replace(/\s+/g, " ").trim().slice(0, 200);
  const declarations = casesConnues(e.declarations, CLES_DECLARATIONS);
  const acceptations = casesConnues(e.acceptations, CLES_ACCEPTATIONS);
  const verdict = verifierAvantSignature({
    statut: dossier.statut,
    manques: manquesDuDossier(dossier),
    declarations,
    acceptations,
    nomTape,
    prenom: dossier.prenom,
    nom: dossier.nom,
  });
  if (!verdict.ok)
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_SIGNATURE[verdict.refus] };

  // Contrat 2.3 (art. 5.4 et 6.1) : SIREN valide et ACTIF. Si le registre public n'avait pas
  // répondu à l'étape 2, il est RELU ici : une entreprise cessée (ou hors champ) ne signe pas.
  // Encore muet : on signe, et la contresignature reste bloquée tant que le registre ne confirme
  // pas (`sirenAContresigner`). Rien de la saisie n'est réécrit : le texte signé reste celui lu.
  let registreConfirme = false;
  if (dossier.siren) {
    const lu = await prisma.apporteurReseau.findUnique({
      where: { id: dossier.id },
      select: { declarations: true },
    });
    const marque = (lu?.declarations as Record<string, unknown> | null)?.[
      CLE_REGISTRE_INDISPONIBLE
    ];
    if (marque) {
      const r = await lireRegistre(dossier.siret ?? dossier.siren);
      if (r.ok) {
        const admission = jugerAdmission(r.entreprise);
        if (!admission.ok)
          return { ok: false, raison: "refus", message: LIBELLE_REFUS_ADMISSION[admission.motif] };
        // Le registre répond et admet : le Kbis n'est plus exigé (marqueur retiré à l'écriture).
        registreConfirme = true;
      }
    }
  }

  // Page provisoire (facultative) : le lieu est validé AVANT toute signature ; l'accord s'écrit après.
  let lieuProvisoire: Awaited<ReturnType<typeof validerLieuProvisoire>> | null = null;
  if (e.pageProvisoire?.accepte) {
    lieuProvisoire = await validerLieuProvisoire(e.pageProvisoire);
    if (!lieuProvisoire.ok) return { ok: false, raison: "refus", message: lieuProvisoire.message };
  }

  const maintenant = e.maintenant ?? new Date();
  const valeurs = valeursDuContrat(dossier, maintenant);
  // LA version à signer, relue ICI côté serveur (interrupteur du contrat 2.11, signature antérieure) : jamais celle
  // que dit le navigateur. Éteint : la version en service, `texteDuContrat(valeurs)` comme avant.
  const choix = await lireVersionASigner(dossier.id);
  const texte = choix.gabarit
    ? texteDuContrat(valeurs, choix.version, choix.gabarit)
    : texteDuContrat(valeurs);
  // Défense en profondeur (L2d) : jamais de contrat signé avec une case « à compléter »,
  // même si une règle en amont laissait passer un dossier incomplet. Avant le PDF, R2 et la base.
  if (texte.includes("[à compléter]")) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_SIGNATURE.incomplet };
  }
  const sha256 = empreinte(texte);
  // Ce que la personne a LU doit être ce qu'elle signe : sinon rien n'est rendu, envoyé ni écrit. Les textes 2.9 et
  // 2.11 diffèrent : un interrupteur basculé entre l'affichage et le clic est refusé ici.
  if (!empreintesEgales(e.empreinteLue, sha256)) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_SIGNATURE.texte_modifie };
  }
  const navigateur = resumerNavigateur(e.userAgent);

  const pdf = await rendreContratPdf({
    // Certificat et libellés des cases de la version signée ; éteint, aucune version passée (comme avant).
    ...(choix.gabarit ? { version: choix.version } : {}),
    texte,
    apporteur: {
      nomTape,
      signeAt: dateHeureParis(maintenant),
      ipHash: e.ipHash,
      navigateur,
      acceptations,
      declarations,
    },
    societe: null,
  });
  const cle = cleContratApporteur(dossier.id, sha256);
  await uploadToR2(cle, pdf, "application/pdf", { sha256, apporteurId: dossier.id });

  const signature: SignatureApporteurJson = {
    nomTape,
    signeAt: maintenant.toISOString(),
    ipHash: e.ipHash,
    navigateur,
    acceptations,
    declarations,
    texteSha256: sha256,
    version: choix.version,
    valeurs,
    texte,
  };
  // Écriture conditionnée au statut : un dossier passé entre-temps « à vérifier »
  // (double clic, deux onglets) n'est pas réécrit.
  const ecrit = await prisma.apporteurReseau.updateMany({
    where: { id: dossier.id, statut: { in: ["dossier_en_cours", "a_completer"] } },
    data: {
      contratCle: cle,
      contratSha256: sha256,
      signatureApporteur: signature as unknown as Prisma.InputJsonValue,
      signeParApporteurAt: maintenant,
      statut: "a_verifier",
    },
  });
  if (ecrit.count === 0) {
    return { ok: false, raison: "refus", message: LIBELLE_REFUS_SIGNATURE.non_modifiable };
  }
  // Une fiche candidate restée à la corbeille sort de la corbeille (best-effort : la signature est actée).
  try {
    await sortirCandidatDeLaCorbeille(prisma, dossier.id);
  } catch (err) {
    signalerErreurReseau("signature : fiche candidate non sortie de la corbeille", err);
  }
  // Accord facultatif de la page provisoire : jamais bloquant, la signature est actée. Un échec est signalé ;
  // sans accord enregistré, aucune page provisoire n'est créée (D19), la personne passe par « Ma page ».
  if (lieuProvisoire?.ok) {
    try {
      await enregistrerAccordProvisoire({
        apporteurId: dossier.id,
        lieu: lieuProvisoire,
        ipHash: e.ipHash,
        userAgent: e.userAgent,
        maintenant,
      });
    } catch (err) {
      signalerErreurReseau("signature : accord page provisoire non enregistré", err);
    }
  }
  // La signature est actée et le dossier est « à vérifier » : un échec de l'enregistrement des
  // déclarations ne doit ni faire voir une erreur à l'apporteur ni retarder l'alerte à Williams.
  try {
    await enregistrerDeclarations(dossier.id, declarations, { registreConfirme });
  } catch (err) {
    console.error("[apporteur-dossier] déclarations non enregistrées :", nomErreurNeutre(err));
    signalerErreurReseau("signature : déclarations non enregistrées", err);
  }

  const lienConsole = `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `apporteurs/${dossier.id}`)}`;
  // Clé d'idempotence PAR SIGNATURE (horodatage inclus) : une re-signature après
  // « à compléter » alerte de nouveau, même si le texte du contrat n'a pas changé.
  const jobIdAlerte = `apporteur-dossier-a-verifier-${dossier.id}-${maintenant.getTime()}`;
  const alerte = await envoyer({
    gabarit: "apporteur-dossier-a-verifier",
    destinataire: destinataireAlertesInternes(),
    payload: { contactName: `${dossier.prenom} ${dossier.nom}`.trim(), lienConsole },
    entityType: "ApporteurReseau",
    entityId: dossier.id,
    jobId: jobIdAlerte,
  });
  if (alerte !== "envoye") {
    // La signature est actée : on ne la défait pas. Mais on ne perd pas l'alerte en silence
    // (message sans donnée personnelle : ni nom, ni identifiant du dossier).
    console.warn(`[apporteur-dossier] alerte « à vérifier » non partie (${alerte})`);
    Sentry.captureMessage("apporteur-dossier : alerte interne « à vérifier » non envoyée", {
      level: "warning",
      tags: { service: "apporteur-dossier", etape: "alerte-a-verifier", resultat: alerte },
    });
  }
  // Même fait, salon Telegram « Apporteurs » : mêmes clé et jamais bloquant (le module ne lève pas).
  await alerterSignatureApporteur({
    cleSignature: jobIdAlerte,
    prenom: dossier.prenom,
    nom: dossier.nom,
    lienConsole,
  });
  // « Dossier bien reçu » à l'apporteur, une fois par signature (même horodatage que l'alerte) :
  // jamais bloquant, la signature est actée. Il porte le contrat qu'il vient de signer (déposé
  // sur R2 plus haut) ; si R2 ne répond plus, l'accusé part sans pièce, comme avant.
  try {
    const url = urlDossier(dossier.id, dossier.versionLien);
    const pieces = await pieceContratDeLAccuse(cle);
    const accuse = await envoyer({
      gabarit: "apporteur-dossier-recu",
      destinataire: dossier.email,
      payload: { contactName: dossier.prenom, ...(url ? { dossierUrl: url } : {}) },
      entityType: "ApporteurReseau",
      entityId: dossier.id,
      jobId: `apporteur-dossier-recu-${dossier.id}-${maintenant.getTime()}`,
      ...(pieces.length > 0 ? { attachments: pieces } : {}),
    });
    if (accuse !== "envoye") {
      console.warn(`[apporteur-dossier] « dossier bien reçu » non parti (${accuse})`);
    }
  } catch (err) {
    signalerErreurReseau("signature : e-mail « dossier bien reçu »", err);
  }
  return { ok: true, sha256 };
}

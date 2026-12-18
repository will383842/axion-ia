/**
 * Préparation de l'envoi d'un devis : TOUT sauf l'e-mail (2026-12-18).
 *
 * Extrait de `sendDevisAction` pour que l'e-mail du questionnaire avant audit puisse porter les
 * devis du client dans le MÊME message. Le comportement de l'action « Envoyer au client » est
 * inchangé : elle appelle `preparerDevisPourEnvoi` puis `emettreLienSignature`, dans le même ordre
 * et la même transaction qu'avant.
 *
 *   · `preparerDevisPourEnvoi` : verrou d'envoi, gardes, données et PDF numéroté (étapes 1 à 3) ;
 *   · `emettreLienSignature`   : le lien « bon pour accord » (jeton `/portail/signer/`) ;
 *   · `preparerEnvoiDevis`     : les deux ensemble, pour un appelant qui envoie lui-même l'e-mail.
 *
 * Aucune des trois n'écrit « envoyé » ni n'envoie quoi que ce soit : `marquerDevisEnvoye` reste à
 * l'appelant, APRÈS le succès de la mise en file. Le code de signature n'est pas dans l'e-mail : il
 * est émis par le portail, à la demande du client, une fois le lien ouvert.
 */

import React from "react";
import type { Prisma } from "../../../../prisma/generated/client";
import { computeTotauxFacture, TAUX_TVA_STANDARD } from "@/server/qualiopi/legal/tva";
import {
  raisonEcheancierRefuse,
  TITRE_ECHEANCIER,
} from "@/server/qualiopi/devis/assistant/conditions-prix-unique";
import { refusFraisJourneeIa } from "@/server/qualiopi/devis/journee-ia-sans-deplacement";
import { generateDocument } from "@/server/qualiopi/documents/documents-service";
import { DevisPdf, type DevisData } from "@/server/qualiopi/documents/templates/devis";
import {
  MSG_VERSION_REMPLACEE_ACCEPTEE,
  versionRemplaceeBloqueEmission,
} from "@/server/qualiopi/devis/version-remplacee";
import { formulesActives } from "@/server/qualiopi/devis/interrupteur-formules";
import { offreDevisV1 } from "@/server/qualiopi/devis/offre-devis";
import { refusReglesFormules } from "@/server/qualiopi/devis/regles-commerciales";
import {
  donneesPdfDevis,
  lireContextePdfDevis,
  OffreDevisInvalideError,
} from "@/server/qualiopi/documents/donnees-pdf-devis";
import { publicUrl } from "@/lib/public-url";
import { prendreVerrouEnvoiDevis } from "@/server/qualiopi/devis/marquer-devis-envoye";
import { emailDevisEnAttente } from "@/server/qualiopi/devis/email-devis-en-attente";
import { creerTokenDocument } from "@/server/qualiopi/documents/signature/token-document";

/** Désignations des lignes d'un devis lues dans la colonne JSON (valeurs inattendues ignorées). */
function designationsDesLignes(lignes: unknown): Array<{ designation: string }> {
  if (!Array.isArray(lignes)) return [];
  return lignes.flatMap((l) =>
    l !== null &&
    typeof l === "object" &&
    typeof (l as { designation?: unknown }).designation === "string"
      ? [{ designation: (l as { designation: string }).designation }]
      : [],
  );
}

/** Refus d'envoi : le message est celui affiché à l'admin ; `motif` (code court) va au journal. */
export class EnvoiRefuse extends Error {
  constructor(
    message: string,
    readonly motif: string,
  ) {
    super(message);
  }
}
/** Le verrou d'envoi de ce devis est déjà pris (autre clic, autre onglet). */
export class EnvoiDejaEnCours extends EnvoiRefuse {}

export const MSG_RIEN_NE_PART = "Rien n'est parti ; le devis reste en brouillon.";
const MSG_PAS_EMAIL = `Ce client n'a pas d'adresse e-mail de contact. Ajoutez-la sur sa fiche, puis renvoyez le devis. ${MSG_RIEN_NE_PART}`;
/** Ajoutée aux refus d'un devis CLASSIQUE seulement : un devis à formules se signe en ligne. */
export const MSG_MAIN_PROPRE =
  " Si vous remettez le devis en main propre, utilisez « Remis en main propre » sur la fiche du devis.";
const MSG_PDF_RATE = `Le PDF du devis n'a pas pu être créé. ${MSG_RIEN_NE_PART} Réessayez dans un instant.`;
const MSG_VERROU =
  "Cet envoi est déjà en cours. Patientez quelques secondes, puis rechargez la page.";
const MSG_DEJA_ENVOYE =
  "Ce devis a déjà été envoyé : rien n'a été renvoyé. Pour le transmettre de nouveau, utilisez « Renvoyer par email ».";
const MSG_DEJA_GARE =
  "Un e-mail de ce devis attend dans « E-mails à valider » ou est en cours d'envoi. S'il est encore à valider, approuvez-le ou refusez-le ; s'il est en cours d'envoi, patientez quelques minutes puis rechargez la page ; si rien ne change au bout d'une heure, voyez la page « E-mails envoyés » de la console. Rien n'est parti ; le devis reste en brouillon.";
export const MSG_JETON = `Le lien de signature n'a pas pu être créé. ${MSG_RIEN_NE_PART} Réessayez dans un instant.`;

/** Ce que l'appelant garde pour défaire ce qui a été produit si l'envoi échoue ensuite. */
export interface EtatPreparation {
  documentGenereId: string | null;
  fichierPdfUrl: string | null;
  jetonCree: boolean;
  numeroDevis: string;
}

/** Les champs du devis lus par l'envoi (relus DANS la transaction). */
const SELECT_DEVIS_ENVOI = {
  id: true,
  numero: true,
  clientId: true,
  statut: true,
  // Version lue : l'écriture finale exige qu'elle n'ait pas bougé pendant le PDF.
  updatedAt: true,
  lignes: true,
  // Journée IA : le prix comprend le déplacement (CGV art. 47.5).
  journeeIa: true,
  activite: true,
  refClient: true,
  replacesDevisId: true,
  // Devis à formules : l'envoi est refusé tant que la signature des formules n'existe pas.
  offre: true,
  // Avec `offre` : un devis CLASSIQUE n'a ni offre ni empreinte (message de refus).
  offreSha256: true,
  // Texte imprimé sur le PDF (devis classique) : sans lui, il disparaîtrait de la pièce envoyée.
  conditionsParticulieres: true,
  // Pièce de la version REMPLACÉE : son lien de signature doit mourir avec
  // elle (voir l'écriture plus bas).
  replacesDevis: { select: { statut: true, documentGenereId: true } },
  financementSuggere: true,
  montantTotalHtCents: true,
  montantOpcoEstimeCents: true,
  resteAChargeCents: true,
  dateValidite: true,
  client: {
    select: {
      // 🔴 2026-08-25, cahier D4-3 — sans `type`, le devis d'un particulier
      // s'intitulait « Raison sociale : Prenom Nom » et lui opposait une
      // clause sur « toutes conditions d'achat du client », qu'il n'a pas.
      type: true,
      raisonSociale: true,
      siret: true,
      adresse: true,
      adresseRue: true,
      adresseCodePostal: true,
      adresseVille: true,
      contactNom: true,
      // Salutation « Bonjour Madame Dupont, » (B4) : champs saisis à part, jamais découpés.
      contactCivilite: true,
      contactPrenom: true,
      contactNomFamille: true,
      contactEmail: true,
      // 🔴 Repris comme QUALITÉ figée du signataire (opposabilité du POUVOIR de
      // signer au moment de l'engagement).
      contactFonction: true,
    },
  },
} satisfies Prisma.DevisSelect;

export type DevisPrepare = Prisma.DevisGetPayload<{ select: typeof SELECT_DEVIS_ENVOI }>;

export interface OptionsPreparation {
  /** Contrôle propre à l'appelant (objet, message), joué après les gardes et avant tout effet. */
  readonly controleContenu?: (devis: DevisPrepare) => void;
}

/** Le tx transactionnel de Prisma, tel que reçu par `prisma.$transaction(async (tx) => …)`. */
export type TxPrisma = Prisma.TransactionClient;

export async function preparerDevisPourEnvoi(
  tx: TxPrisma,
  devisId: string,
  etat: EtatPreparation,
  opts?: OptionsPreparation,
) {
  // ── 1. Verrou consultatif non bloquant : un 2e envoi simultané est refusé sans attendre.
  if (!(await prendreVerrouEnvoiDevis(tx, devisId)))
    throw new EnvoiDejaEnCours(MSG_VERROU, "verrou_pris");

  // ── 2. Relecture DANS la transaction, puis gardes dans l'ordre.
  const devis = await tx.devis.findUnique({
    where: { id: devisId },
    select: SELECT_DEVIS_ENVOI,
  });
  if (!devis) throw new EnvoiRefuse("Devis introuvable", "introuvable");
  etat.numeroDevis = devis.numero;

  // (a) Seul un BROUILLON s'envoie. Le renvoi d'un devis déjà émis passe par
  // envoyerDevisEmailAction (e-mail seul, pas de nouveau lien).
  if (devis.statut === "envoye") throw new EnvoiRefuse(MSG_DEJA_ENVOYE, "deja_envoye");
  if (devis.statut !== "brouillon") {
    throw new EnvoiRefuse(
      `Seul un devis en brouillon peut être envoyé (statut actuel : ${devis.statut}).`,
      "statut_non_brouillon",
    );
  }
  // (a ter) Journée IA : un devis d'avant (ou une révision qui en recopie les lignes) peut
  // porter une ligne de frais de déplacement ; elle ne part jamais chez le client.
  if (devis.journeeIa === true) {
    const refus = refusFraisJourneeIa(designationsDesLignes(devis.lignes));
    if (refus !== null) throw new EnvoiRefuse(refus, "journee_ia_frais_deplacement");
  }
  // (a bis) Révision : la version remplacée ne doit être ni signée par le client, ni
  // acceptée, ni transformée — relu ICI, avant tout effet externe (PDF, jeton, courriel).
  if (
    await versionRemplaceeBloqueEmission(tx, {
      replacesDevisId: devis.replacesDevisId,
      statutRemplace: devis.replacesDevis?.statut,
    })
  ) {
    throw new EnvoiRefuse(MSG_VERSION_REMPLACEE_ACCEPTEE, "version_remplacee_signee");
  }
  // (b) Devis à formules : l'interrupteur `qualiopi.devis_formules.actif` doit être allumé.
  // Éteint, le PDF ignorerait l'offre et le client recevrait un devis classique vide.
  const aFormules = devis.offre !== null && devis.offre !== undefined;
  // L'interrupteur n'est lu qu'UNE fois ici : la valeur est transmise au PDF plus bas
  // (jamais deux lectures qui pourraient diverger entre la garde et le rendu).
  const formulesOk = aFormules
    ? await formulesActives(undefined, { clientId: devis.clientId, tx })
    : false;
  if (aFormules && !formulesOk) {
    throw new EnvoiRefuse(
      "Ce devis à formules ne peut pas être envoyé tant que les devis à formules sont désactivés dans la configuration. Gardez-le en brouillon.",
      "formules_eteintes",
    );
  }
  // (b bis) D4/D6, côté serveur : pas de formules pour un particulier, indemnité de sortie
  // à zéro. Refus AVANT tout PDF, jeton ou courriel. Une offre illisible garde son message
  // dédié (`offre_invalide`, plus bas) : on ne la juge pas ici.
  if (aFormules) {
    const o = offreDevisV1.safeParse(devis.offre);
    if (o.success) {
      const msg = refusReglesFormules(o.data, devis.client.type);
      if (msg) throw new EnvoiRefuse(msg, "regle_formules");
    }
  }
  // (c) Un devis CLASSIQUE à 0,00 € ne part pas en signature (le garde du formulaire ne
  // protège rien : l'action est appelable depuis un onglet resté ouvert). Un devis à
  // formules n'a pas de total de lignes : ses formules sont contrôlées plus bas.
  if (!aFormules && devis.montantTotalHtCents <= 0) {
    throw new EnvoiRefuse(
      "Devis à 0,00 € HT : chiffrez les lignes avant l'envoi (une offre sans prix ferme ne pré-remplit aucun montant).",
      "total_nul",
    );
  }
  // (d) TOUS les devis : sans e-mail de contact, ni courriel ni lien de signature.
  const contactEmail = devis.client.contactEmail;
  const classique = devis.offre === null && devis.offreSha256 === null;
  if (!contactEmail) {
    throw new EnvoiRefuse(classique ? MSG_PAS_EMAIL + MSG_MAIN_PROPRE : MSG_PAS_EMAIL, "pas_email");
  }
  // (e) Un courriel de ce devis attend déjà dans la corbeille : pas de doublon.
  // « À valider » ET « approuvé » (en cours d'envoi) : dans les deux cas un e-mail attend.
  const dejaGare = await emailDevisEnAttente(tx, devisId);
  if (dejaGare) throw new EnvoiRefuse(MSG_DEJA_GARE, "deja_gare");

  // Objet et message du fondateur relus ICI, avant tout effet externe (PDF, jeton, courriel).
  opts?.controleContenu?.(devis);

  // Données du PDF : même fonction pure que l'aperçu du brouillon.
  let data: DevisData;
  try {
    const contexte = await lireContextePdfDevis(formulesOk);
    data = donneesPdfDevis(devis, contexte, new Date());
  } catch (err) {
    // Offre illisible : le message dit QUOI corriger, pas « PDF non créé ».
    if (err instanceof OffreDevisInvalideError) {
      throw new EnvoiRefuse(err.message, "offre_invalide");
    }
    console.warn("[sendDevisAction] données du PDF devis non construites", err);
    throw new EnvoiRefuse(MSG_PDF_RATE, "pdf_rate");
  }
  // Échéancier de l'assistant : jamais un PDF dont les versements ≠ le total TTC imprimé.
  const raisonEcheancier = data.conditionsParticulieres?.startsWith(TITRE_ECHEANCIER)
    ? raisonEcheancierRefuse(
        data.conditionsParticulieres,
        computeTotauxFacture(
          data.lignes,
          data.regimeTva,
          data.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD,
        ).totalTtcCents,
        data.regimeTva,
      )
    : null;
  if (raisonEcheancier !== null) {
    throw new EnvoiRefuse(raisonEcheancier, "echeancier_incoherent");
  }
  if (aFormules) {
    // Interrupteur allumé et offre présente : le PDF DOIT porter les formules.
    if (data.formules === undefined) {
      throw new EnvoiRefuse(
        "Les formules du devis n'ont pas pu être construites : envoi refusé.",
        "formules_absentes",
      );
    }
    // Remise 100 % — une formule dont le TOTAL est <= 0 est refusée si l'abonnement n'a
    // aucune période, OU si UNE SEULE période a une mensualité nette <= 0 : le client
    // choisit sa période, une période à 0 €/mois est un engagement ferme à zéro euro.
    const formuleVide = data.formules.formules.some((f) => {
      if (f.totalHtCents > 0) return false;
      const periodes = f.abonnement?.periodes ?? [];
      return periodes.length === 0 || periodes.some((p) => p.mensuelNetHtCents <= 0);
    });
    if (formuleVide) {
      throw new EnvoiRefuse(
        "Une formule du devis est à 0,00 € HT sans mensualité (ou avec une période à 0 €/mois) : chiffrez-la avant l'envoi.",
        "formule_vide",
      );
    }
  }

  // ── 3. PDF — un échec refuse l'envoi (tous les devis). La pièce numérotée déjà
  // produite reste telle quelle : rien n'est effacé.
  let pdfCle: string;
  let pieceId: string;
  try {
    const yearGeneration = new Date().getFullYear();
    const doc = await generateDocument({
      type: "devis",
      // Élément PRÉ-CONSTRUIT : le PDF affiche le numéro du Devis CRM.
      element: React.createElement(DevisPdf, { data }),
      identite: data.identite,
      refs: { clientId: devis.clientId },
    });
    if (!doc.id) throw new Error("pièce sans identifiant");
    // Clé R2 stable (l'URL signée retournée expire en 900 s — on stocke la clé).
    pdfCle = `documents/${yearGeneration}/devis/${doc.numero}.pdf`;
    pieceId = doc.id;
    etat.fichierPdfUrl = pdfCle;
    etat.documentGenereId = pieceId;
  } catch (err) {
    console.warn("[sendDevisAction] génération PDF devis échouée", err);
    throw new EnvoiRefuse(MSG_PDF_RATE, "pdf_rate");
  }

  return { devis, data, pdfCle, pieceId, contactEmail, classique };
}

/** Le lien de signature « bon pour accord » de la pièce (jeton `/portail/signer/`), ou refus. */
export async function emettreLienSignature(
  devis: Pick<DevisPrepare, "client" | "dateValidite">,
  pieceId: string,
  contactEmail: string,
  etat: EtatPreparation,
): Promise<string> {
  let signatureUrl: string;
  try {
    const { token } = await creerTokenDocument({
      documentGenereId: pieceId,
      // Le client est la partie qui reçoit le lien — l'organisme contresigne depuis la
      // console, authentifié, et n'a donc jamais de jeton.
      partie: "client",
      // 🔴 Identité résolue depuis la FICHE CLIENT, côté serveur, et figée.
      signataireNom: devis.client.contactNom ?? devis.client.raisonSociale,
      signataireEmail: contactEmail,
      signataireQualite: devis.client.contactFonction,
      // La date de validité borne le lien : tenir une offre ferme au-delà n'aurait aucun sens.
      borneMetier: devis.dateValidite,
    });
    signatureUrl = publicUrl(`/fr/portail/signer/${token}`).toString();
  } catch (err) {
    // Aucune donnée client dans le journal : le détail reste dans les logs serveur.
    console.warn("[sendDevisAction] émission du lien de signature échouée", err);
    throw new EnvoiRefuse(MSG_JETON, "jeton_rate");
  }
  etat.jetonCree = true;
  return signatureUrl;
}

export interface EnvoiDevisPrepare {
  readonly devisId: string;
  readonly numero: string;
  readonly montantTtcCents: number;
  readonly montantHtCents: number;
  readonly lienSignature: string;
  /** Le code de signature n'est jamais dans l'e-mail : le portail l'émet à la demande du client. */
  readonly codeSignature: null;
  readonly pdf: { readonly nom: string; readonly r2Key: string };
  readonly devis: DevisPrepare;
  readonly pieceId: string;
  readonly pdfCle: string;
  readonly contactEmail: string;
}

/** Tout sauf l'e-mail : gardes, PDF numéroté, lien de signature. N'écrit PAS « envoyé ». */
export async function preparerEnvoiDevis(
  tx: TxPrisma,
  devisId: string,
  etat: EtatPreparation,
  opts?: OptionsPreparation,
): Promise<EnvoiDevisPrepare> {
  const { devis, data, pdfCle, pieceId, contactEmail } = await preparerDevisPourEnvoi(
    tx,
    devisId,
    etat,
    opts,
  );
  const lienSignature = await emettreLienSignature(devis, pieceId, contactEmail, etat);
  const totaux = computeTotauxFacture(
    data.lignes,
    data.regimeTva,
    data.tauxTvaStandardPercent ?? TAUX_TVA_STANDARD,
  );
  return {
    devisId,
    numero: devis.numero,
    montantTtcCents: totaux.totalTtcCents,
    montantHtCents: devis.montantTotalHtCents,
    lienSignature,
    codeSignature: null,
    pdf: { nom: `${devis.numero}.pdf`, r2Key: pdfCle },
    devis,
    pieceId,
    pdfCle,
    contactEmail,
  };
}

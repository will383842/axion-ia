/**
 * Qualiopi — Service central de génération des documents officiels.
 *
 * `generateDocument` : workflow complet :
 *   1. Allocation numéro séquentiel (AXI-<TYPE>-YYYY-NNN, retry P2002)
 *   2. renderPdfToBuffer — si `buildElement` fourni, le numéro alloué est
 *      injecté dans le template avant le rendu (correction bug en-tête) ;
 *      sinon `element` legacy est utilisé (backward-compat).
 *   3. Upload R2 + URL signée 900s (fail-soft si R2 absent)
 *   4. Création `DocumentGenere` en DB (suppressionPrevueAt = +5 ans)
 *   5. Audit logQualiopiActivity (best-effort)
 *
 * Stub-aware (build stub.invalid) : si DATABASE_URL contient "stub.invalid",
 * skip toutes les opérations DB et retourne un objet minimal.
 */

import React from "react";
import { capturerException } from "@/lib/observability/sentry-capture";
import { prisma } from "@/lib/prisma";
import type { DocumentType, Prisma } from "../../../../prisma/generated/client";
import { renderPdfToBuffer, storeAndSignPdf } from "@/server/qualiopi/documents/render";
import { nextNumero } from "@/server/qualiopi/numbering/allocate";
import { DOCUMENT_REGISTER_TYPES } from "@/server/qualiopi/numbering/formats";
import { DOCUMENT_RETENTION_YEARS } from "@/server/qualiopi/legal/legal-mentions";
import { evaluerIdentite, exigeIdentiteComplete } from "@/server/qualiopi/documents/conformite";
import { getOrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  partiesRequisesPour,
  pieceSignable,
} from "@/server/qualiopi/documents/signature/parties-requises";
import { revoquerTokensDocument } from "@/server/qualiopi/documents/signature/token-document";
import {
  verifierVersionDuComposant,
  versionGabaritAEcrire,
} from "@/server/qualiopi/documents/templates/versions-arretees";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { numeroEssai } from "@/server/qualiopi/essai/numerotation";

/**
 * Mappage DocumentType → série de numérotation.
 *
 * 🔴 V19 — CE QUE CETTE TABLE FAISAIT DE FAUX, et pourquoi il ne faut pas la
 * « simplifier » en revenant en arrière. Elle projetait 12 types sur la série
 * « formation » et 6 sur « session », c'est-à-dire sur les séries des TABLES
 * MÉTIER. Or `documents_generes` a son propre compteur : les deux registres
 * frappaient les mêmes chaînes, chacun sans voir l'autre, et l'unicité de
 * `numero` étant déclarée table par table, Postgres ne pouvait rien y faire.
 * En production (SELECT du 2026-07-26), `AXI-FORM-2026-001` désigne la
 * formation « IA Express » ET un livret d'accueil ; `AXI-SESS-2026-001` une
 * session ET une feuille d'émargement ; 7 numéros portent chacun deux pièces
 * sans rapport.
 *
 * RÈGLE, désormais tenue par le TYPE et non par la vigilance du lecteur : toute
 * valeur de cette table appartient à `DOCUMENT_REGISTER_TYPES`. Remapper
 * `livret_accueil: "formation"` ne compile plus. Ne conservent un préfixe propre
 * que les séries dont le numéro est IMPRIMÉ sur la pièce remise au tiers et
 * vérifié par QR — attestation et certificat de réalisation — et dont
 * `documents_generes` est l'unique propriétaire.
 *
 * Cas `facture` / `devis` / `avoir` : le PDF imprime déjà le numéro de
 * l'ENTITÉ comptable (`factureFormation.numero`, `devis.numero` — cf.
 * facturation-service.ts « #7 »). Le numéro DocumentGenere n'est qu'une cote
 * de classement interne. Le faire ressembler à un numéro de facture est
 * précisément le piège : une pièce classée `AXI-FACT-…` introuvable dans les
 * livres, c'est un refus au contrôle.
 */
const DOC_TYPE_TO_NUMBERING: Record<DocumentType, (typeof DOCUMENT_REGISTER_TYPES)[number]> = {
  convention: "document",
  convention_tripartite: "document",
  contrat: "document",
  convocation: "document",
  emargement: "document",
  releve_connexion: "document",
  positionnement: "document",
  grille_evaluation: "document",
  satisfaction: "document",
  // Numéro imprimé sur la pièce remise au stagiaire et vérifié par QR.
  attestation: "attestation",
  attestation_partielle: "attestation",
  certificat_realisation: "certificat",
  // Cote de classement interne — le PDF porte le numéro comptable de l'entité.
  facture: "document",
  // Idem : le PDF porte le numéro de la pièce comptable (série `AXI-AUTOF`,
  // portée par `trainer_statements.numero_facture`), celui-ci n'est que la cote
  // de classement du TIRAGE. C'est exactement la séparation V19.
  autofacture_honoraires: "document",
  devis: "document",
  avoir: "document",
  kit_opco: "document",
  kit_cpf: "document",
  kit_france_travail: "document",
  lettre_mission: "document",
  reglement_interieur: "document",
  livret_accueil: "document",
  // Valeur d'enum HÉRITÉE, plus jamais émise (module AFEST 1-to-1 supprimé le
  // 2026-08-10, décision Will) — l'entrée reste car le Record est exhaustif
  // sur `DocumentType` et l'enum Prisma n'est pas modifié à cette étape.
  protocole_afest: "document",
  // Inventaire des moyens pédagogiques (A14).
  inventaire_moyens: "document",
  // Contrat de sous-traitance (ind. 27).
  contrat_sous_traitance: "document",
  // Contrat de travail d'un formateur salarié. Série « document » comme toute
  // pièce non comptable : ce contrat n'entre dans aucun livre, la paie s'en
  // charge par ses propres numéros.
  contrat_travail: "document",
  // Mandat de l'entreprise pour déposer sa demande auprès de l'OPCO. Série
  // « document », sur le modèle de `convention_tripartite` : pièce contractuelle
  // non comptable, qu'aucun livre ne numérote.
  mandat_opco: "document",
  procedure_sous_traitance: "document",
  // Fiche formateur versée au dossier (ind. 21).
  cv_formateur: "document",
  // Programme de l'action, annexe de la convention (art. R.6351-5).
  programme: "document",
  // Organisation de l'action : calendrier, durée, rythme, lieu (art. R.6351-5).
  organisation_action: "document",
  // Consentement image et voix (art. 9 C. civ. + RGPD).
  autorisation_captation: "document",
  // Liste des formateurs et qualifications (art. R.6351-5, indicateur 21).
  liste_formateurs: "document",
};

export interface GenerateDocumentInput {
  type: DocumentType;
  /**
   * INT-T65-A — colonnes de la condition suspensive OPCO, écrites sur la
   * convention avec la pièce (forme d'A02). Absentes : la case reste à `false`
   * et tout le reste à NULL, comme toute pièce existante. Les CHECK SQL
   * (`convention_condition_coherente`, `_seuil_bps_borne`, `_seuil_cents_positif`)
   * refusent une combinaison incohérente : on ne la répare pas ici.
   */
  conditionSuspensiveOpco?: {
    seuilConditionBps: number | null;
    seuilConditionCents: number | null;
    dateLimiteCondition: Date;
  };
  /**
   * Élément React pré-construit (legacy — le numéro séquentiel NE sera PAS
   * injecté dans le rendu, utiliser `buildElement` pour corriger l'en-tête).
   * Obligatoire si `buildElement` est absent.
   */
  element?: React.ReactElement;
  /**
   * Factory qui reçoit le numéro séquentiel alloué juste avant le rendu.
   * Utiliser cette forme pour que l'en-tête du PDF affiche le vrai numéro.
   * Prioritaire sur `element` quand les deux sont fournis.
   */
  buildElement?: (numero: string) => React.ReactElement;
  /**
   * Identité de l'organisme. Si fournie ET que le type de document a une valeur
   * juridique/fiscale (facture, convention, tripartite, contrat), un garde-fou
   * de conformité (`assertOrganismeComplet`) refuse la génération si un champ
   * obligatoire (SIRET, NDA, adresse siège, Qualiopi) est vide — plutôt que de
   * masquer la ligne en silence. Optionnel pour rétro-compatibilité.
   */
  identite?: OrganismeIdentite;
  refs?: {
    formationId?: string;
    sessionId?: string;
    traineeId?: string;
    /** Sous-traitant partie au contrat — sans lui, aucun lien de signature émissible. */
    sousTraitantId?: string;
    clientId?: string;
    /** Coaching 1-to-1 (conseil) : rattache le document à son parcours. */
    coachingSessionId?: string;
    /**
     * Formateur MANDATÉ par la pièce (lettre de mission). Indispensable à la
     * lettre-cadre, où `sessionId` est absent : sans lui, ni l'espace formateur
     * ni l'action de signature ne sauraient à qui la pièce appartient.
     */
    trainerId?: string;
  };
  /**
   * Métadonnées de PRODUCTION à figer sur la pièce.
   *
   * 🔴 Sert à enregistrer les conditions dans lesquelles le PDF a été calculé,
   * pas son contenu. L'usage qui l'a fait naître (régime de preuve AFEST,
   * module supprimé le 2026-08-10) : une pièce produite sous une condition de
   * calcul continuait d'être servie telle quelle après changement de la
   * condition, parce que la génération est IDEMPOTENTE — la pièce disait alors
   * une chose pendant que les autres surfaces du même dossier en disaient une
   * autre.
   *
   * ⚠️ Ce n'est PAS un fourre-tout. Une donnée qui appartient au contenu de la
   * pièce doit être dans le PDF, où elle est hachée ; ici rien n'est scellé.
   *
   * ⚠️ Le marquage SPÉCIMEN reste prioritaire et n'est jamais écrasé : c'est une
   * information de conformité, pas une condition de calcul.
   */
  metadata?: Record<string, unknown>;
  /**
   * Force le filigrane « COPIE ».
   *
   * Laissé vide, il est DÉDUIT : toute régénération d'un document de même type
   * et de mêmes références en est une. Sans cette déduction, deux originaux non
   * filigranés circulaient avec deux numéros officiels différents pour la même
   * prestation — ce qu'un contrôle relève immédiatement.
   */
  estCopie?: boolean;
  /**
   * Version du GABARIT que l'élément rendu porte réellement.
   *
   * Laissée vide : la version courante, comme avant. Seul un émetteur qui rend
   * une version ARRÊTÉE en avance (`templates/versions-arretees.ts`) la donne,
   * et une version ni courante ni arrêtée fait échouer l'émission AVANT
   * l'allocation du numéro : on ne scelle pas une pièce dont l'exemplaire
   * signé ne pourrait pas être rejoué.
   */
  gabaritVersion?: number;
  /**
   * `true` pour un duplicata ou une régénération d'une pièce DÉJÀ ÉMISE : la version
   * demandée peut alors être une version ARCHIVÉE (celle de l'original). Sans ce
   * drapeau, émettre une pièce neuve sous une version archivée reste refusé.
   */
  reeditionPieceEmise?: boolean;
  /**
   * Numéro de la pièce que celle-ci **rectifie**, et motif de la rectification.
   *
   * 🔴 Audit pré-visite 2026-08-03. Régénérer une pièce parce que la DONNÉE a
   * changé produisait un filigrane « COPIE ». C'est faux : ce n'est pas un
   * duplicata, c'est une version corrigée qui remplace la précédente.
   *
   * Constaté sur le premier dossier réel. L'attestation `AXI-ATT-2026-003`
   * portait « Évaluation des acquis non réalisée » ; l'évaluation a ensuite été
   * enregistrée et l'attestation régénérée en `AXI-ATT-2026-004` — laquelle est
   * sortie filigranée « COPIE ». L'organisme se retrouvait à devoir présenter
   * soit un original faux, soit une copie juste.
   *
   * Le filigrane « COPIE » garde tout son sens pour un duplicata : il empêche
   * deux originaux concurrents de circuler. Une rectification, elle, ne
   * concurrence pas l'original — elle le remplace. Elle sort donc **sans
   * filigrane**, et la traçabilité vit au registre : la nouvelle pièce dit ce
   * qu'elle rectifie, l'ancienne dit par quoi elle est remplacée. C'est
   * exactement ce qu'un auditeur recoupe, et c'est le même principe que l'avoir
   * en facturation.
   *
   * ⚠️ Le marquage SPÉCIMEN reste prioritaire : une identité incomplète déclasse
   * la pièce, rectification ou non.
   */
  rectifie?: { numero: string; motif: string };
  /**
   * Motif d'une rectification dont le NUMÉRO de la pièce remplacée est à
   * résoudre ici, depuis le type et les références.
   *
   * 🔴 Audit pré-visite 2026-08-04. Le mécanisme `rectifie` ci-dessus était
   * générique depuis le 03/08 — et **un seul appelant sur vingt-quatre le
   * passait** (`attestation-service`). Les vingt-trois actions de la console
   * régénéraient donc en « COPIE », et l'organisme se retrouvait à devoir
   * présenter à l'auditeur soit un original au rendu cassé (kit OPCO
   * `AXI-DOC-2026-018`, cinq lignes imprimées l'une par-dessus l'autre), soit
   * une copie exacte. Motif dominant de ce dépôt : le code existe, il est
   * testé, et personne ne l'appelle au bon endroit.
   *
   * La raison pour laquelle ils ne le passaient pas est mécanique : `rectifie`
   * exige le numéro de la pièce précédente, que l'appelant n'a pas sous la main
   * — il faudrait rejouer la requête « même type, mêmes refs » que le service
   * fait DÉJÀ pour décider du filigrane. Vingt-trois copies de cette requête
   * n'auraient pas été écrites, donc le mécanisme serait resté lettre morte.
   * L'appelant fournit désormais la seule chose qu'il sait : POURQUOI.
   *
   * ⚠️ Si aucune pièce précédente n'existe, la génération est un premier
   * original et sort sans mention — ne pas faire échouer sur une absence.
   */
  rectificationMotif?: string;
  qrToken?: string | null;
  /**
   * Clé R2 du fichier source original (ex. CSV relevé de connexion archivé).
   * Stockée dans `DocumentGenere.fichierOriginalPath` pour traçabilité CDC.
   * Optionnel — absent pour les documents PDF sans source d'import.
   */
  fichierOriginalPath?: string;
}

export interface GenerateDocumentResult {
  id: string;
  numero: string;
  pdfUrl: string | null;
  hashSha256: string;
}

/**
 * Ce tirage reprend-il une pièce DÉJÀ émise ?
 *
 * ## Le piège que cette fonction évite
 *
 * Sa première version filtrait sur les seules références FOURNIES. Or six types
 * de documents sont établis PAR STAGIAIRE mais rattachés à la seule session
 * (contrat de formation, convocation, grille d'évaluation, certificat de
 * réalisation, kits CPF et France Travail). Sur une session de huit personnes,
 * le premier contrat était un original et les sept suivants étaient enregistrés
 * « copie ». Un certificat de réalisation marqué copie, c'est une pièce
 * affaiblie devant un financeur.
 *
 * Deux règles corrigent ça.
 *
 * **La correspondance est EXACTE.** Les références absentes sont comparées à
 * `null`, pas ignorées : une pièce rattachée à une session ET à un stagiaire ne
 * peut plus être confondue avec une pièce rattachée à la seule session.
 *
 * **Sans aucune référence, on ne conclut pas.** Quatre types n'en portent
 * aucune (inventaire des moyens, contrat de sous-traitance, fiche formateur,
 * facture 1-to-1) : le compte dégénérait alors en « deuxième document de ce type
 * jamais émis » — et marquait copie le contrat d'un AUTRE sous-traitant, ou la
 * deuxième facture de l'histoire. Mieux vaut ne pas savoir que se tromper : un
 * appelant qui veut le filigrane passe `estCopie: true`.
 */
/**
 * Le filtre « c'est la MÊME pièce », ou `null` si la question n'a pas de sens
 * pour ce type / ces références.
 *
 * Extrait de `estUneRegenerationDe` le 04/08 pour être partagé avec la
 * résolution de rectification : les deux doivent désigner exactement le même
 * ensemble de pièces, faute de quoi une génération pourrait se croire
 * rectification d'une pièce que l'heuristique du filigrane, elle, ne voit pas.
 * Deux copies de ce filtre auraient divergé au premier type ajouté.
 */
function filtreMemePiece(input: GenerateDocumentInput): Prisma.DocumentGenereWhereInput | null {
  // 🔴 #8 — Les FACTURES, AVOIRS et DEVIS sont MULTIPLES par session/client.
  // Cf. le commentaire détaillé dans `estUneRegenerationDe`.
  if (input.type === "facture" || input.type === "avoir" || input.type === "devis") return null;
  if (input.type === "lettre_mission" && input.refs?.sessionId == null) return null;

  const refs = input.refs;
  // 🔴 `D2-5-07` (2026-08-20) — `sousTraitantId` MANQUAIT à cette liste.
  //
  // Un contrat de sous-traitance ne porte AUCUNE des cinq autres références :
  // `identifiants.every(v => v == null)` était donc vrai, la fonction rendait
  // `null`, et la question « est-ce la même pièce ? » n'était jamais posée.
  //
  // Conséquence : régénérer le contrat d'un sous-traitant produisait un SECOND
  // ORIGINAL. Pas de filigrane « COPIE », pas de `rectifie`, pas de
  // `remplaceeParNumero` — deux contrats concurrents au registre, aucun des deux
  // ne disant lequel fait foi. C'est la situation que tout ce mécanisme existe
  // pour empêcher, et elle était ouverte sur le seul type de pièce dont
  // l'identité ne passe par rien d'autre.
  //
  // ⚠️ Le renouvellement annuel d'un contrat-cadre est un ORIGINAL, pas une
  // copie. L'échappement est celui qui existe déjà partout ailleurs :
  // `estCopie: false` explicite court-circuite l'heuristique (cf. la résolution
  // de `estCopie` plus bas). Mieux vaut un appelant qui déclare son intention
  // qu'une identité aveugle — le dépôt a tranché dans ce sens pour les factures
  // et les lettres-cadres, pour la même raison.
  const identifiants = [
    refs?.formationId,
    refs?.sessionId,
    refs?.traineeId,
    refs?.clientId,
    refs?.coachingSessionId,
    refs?.sousTraitantId,
  ];
  // 🔴 `trainerId` entre dans l'identité, mais SEULEMENT quand il est la seule
  // référence — et l'exception est la raison d'être de la condition.
  //
  // Le contrat de travail est dans la situation qu'occupait le contrat de
  // sous-traitance avant `D2-5-07` : il ne porte AUCUNE des six autres
  // références. Sans ce cas, `identifiants.every(v => v == null)` serait vrai, la
  // question « est-ce la même pièce ? » ne serait jamais posée, et régénérer le
  // contrat d'un salarié produirait un SECOND ORIGINAL — deux contrats
  // concurrents, aucun des deux ne disant lequel fait foi.
  //
  // ⛔ MAIS `trainerId` NE DOIT PAS entrer dans l'identité des lettres de
  // mission DE SESSION, et c'est écrit deux fois dans ce fichier : les lettres
  // héritées portent `trainer_id` NULL en base, et l'y inclure ferait passer
  // toute réémission post-migration pour un premier original. La lettre-CADRE,
  // elle, est court-circuitée plus haut — elle est un original à chaque envoi.
  //
  // La condition « seule référence » satisfait les deux : elle ne s'arme que
  // là où rien d'autre n'identifie la pièce.
  const trainerSeuleReference = refs?.trainerId != null && identifiants.every((v) => v == null);
  if (identifiants.every((v) => v == null) && !trainerSeuleReference) return null;

  return {
    type: input.type,
    formationId: refs?.formationId ?? null,
    sessionId: refs?.sessionId ?? null,
    traineeId: refs?.traineeId ?? null,
    clientId: refs?.clientId ?? null,
    coachingSessionId: refs?.coachingSessionId ?? null,
    sousTraitantId: refs?.sousTraitantId ?? null,
    ...(trainerSeuleReference ? { trainerId: refs?.trainerId } : {}),
  };
}

/**
 * La pièce que cette génération RECTIFIE : le dernier ORIGINAL (jamais une
 * copie) du même type et des mêmes références, annulées exclues.
 *
 * Le kit OPCO en est l'illustration : un original (`018`, rendu cassé), une
 * copie corrigée (`024`), puis la rectification. La nouvelle pièce déclare
 * rectifier `018`, l'original ; `024` n'est pas visée ici, mais la contre-trace
 * la marque elle aussi remplacée (`marquerCopiesRemplacees`). Ni l'une ni
 * l'autre ne reste en concurrence avec la nouvelle.
 *
 * ⚠️ Les pièces DÉJÀ annulées sont exclues : rectifier une pièce annulée n'a pas
 * de sens, et la chaîne de remplacement doit désigner un original qui faisait foi.
 */
async function piecePrecedenteDe(
  input: GenerateDocumentInput,
): Promise<{ id: string; numero: string } | null> {
  const filtre = filtreMemePiece(input);
  if (filtre === null) return null;
  return prisma.documentGenere.findFirst({
    // Une rectification remplace un original : une copie, même plus récente, n'est pas visée.
    where: { ...filtre, annuleeAt: null, estCopie: false },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, numero: true },
  });
}

/**
 * Les COPIES de la pièce rectifiée, tirées avant la nouvelle : elles sont
 * remplacées comme l'original.
 *
 * Sans filtre (factures, devis, avoirs…), rien ne dit qu'une copie est celle de
 * CETTE pièce : aucune n'est marquée. De même quand la pièce nommée par
 * l'appelant n'entre pas dans le filtre.
 *
 * Rend les identifiants des copies marquées, pour révoquer aussi leurs liens.
 *
 * `trainerId` s'ajoute ici quand il est connu : deux lettres de mission d'une
 * même session ne diffèrent que par lui.
 */
async function marquerCopiesRemplacees(
  input: GenerateDocumentInput,
  rectifiee: { id: string },
  nouvelle: { id: string; numero: string; createdAt: Date },
): Promise<string[]> {
  const filtre = filtreMemePiece(input);
  if (filtre === null) return [];
  // Un appelant explicite (`rectifie`) nomme la pièce : encore faut-il que ce
  // soit la même que celle qu'il génère.
  if (input.rectifie !== undefined) {
    const memePiece = await prisma.documentGenere.findFirst({
      where: { ...filtre, id: rectifiee.id },
      select: { id: true },
    });
    if (memePiece === null) return [];
  }
  const trainerId = input.refs?.trainerId;
  const copies = await prisma.documentGenere.findMany({
    where: {
      ...filtre,
      ...(trainerId != null ? { trainerId } : {}),
      estCopie: true,
      annuleeAt: null,
      remplaceeParNumero: null,
      createdAt: { lt: nouvelle.createdAt },
      id: { not: nouvelle.id },
    },
    select: { id: true },
  });
  if (copies.length === 0) return [];
  const ids = copies.map((c) => c.id);
  await prisma.documentGenere.updateMany({
    where: { id: { in: ids }, remplaceeParNumero: null },
    data: { remplaceeParNumero: nouvelle.numero },
  });
  return ids;
}

async function estUneRegenerationDe(input: GenerateDocumentInput): Promise<boolean> {
  // 🔴 #8 — Les FACTURES, AVOIRS et DEVIS sont MULTIPLES par session/client (facture
  // OPCO + reste-à-charge stagiaire, une facture par participant inter-entreprises,
  // un avoir rectificatif, plusieurs devis distincts pour un même client…). Chacun
  // est un ORIGINAL unique, pas une réédition. Les soumettre à l'heuristique « même
  // ref = régénération » estampillait « COPIE » toute pièce distincte après la
  // première — un devis/facture qu'un client rejette. Une vraie réédition passe par
  // `estCopie: true` explicite.
  if (input.type === "facture" || input.type === "avoir" || input.type === "devis") return false;

  // Une lettre de mission-CADRE (sessionId absent, trainerId seul) est un
  // ORIGINAL à chaque émission : deux lettres-cadre du même formateur couvrent
  // des périodes différentes, jamais la même prestation. La soumettre à
  // l'heuristique marquerait « COPIE » toute lettre-cadre après la première.
  // ⚠️ `trainerId` ne participe pas non plus à l'identité de régénération des
  // lettres DE SESSION (comparaison exacte ci-dessous) : les lettres legacy ont
  // `trainer_id` NULL en base, et l'y inclure ferait passer toute réémission
  // post-migration pour un premier original.
  if (input.type === "lettre_mission" && input.refs?.sessionId == null) return false;

  // Le filtre est partagé avec `piecePrecedenteDe` — cf. `filtreMemePiece`.
  const filtre = filtreMemePiece(input);
  if (filtre === null) return false;

  // ⚠️ Les pièces ANNULÉES ne comptent pas. Une pièce annulée ne circule plus :
  // filigraner « COPIE » son remplacement ferait porter au tirage valable la
  // marque d'un duplicata dont l'original a précisément cessé de faire foi.
  const count = await prisma.documentGenere.count({ where: { ...filtre, annuleeAt: null } });
  return count > 0;
}

/**
 * Injecte le filigrane « COPIE » dans les données du gabarit.
 *
 * ⚠️ Sans ce passage, `estCopie` était écrit en base et n'atteignait JAMAIS le
 * PDF : `buildElement(numero)` ne reçoit que le numéro. La base disait « copie »
 * et la pièce sortait identique à l'original — soit très exactement ce que le
 * filigrane devait empêcher.
 *
 * Fait ici plutôt que dans les 43 appelants : les 26 gabarits concernés lisent
 * tous `data.estCopie`, et un oubli dans un seul appelant serait invisible.
 */
function avecFiligraneCopie(element: React.ReactElement, estCopie: boolean): React.ReactElement {
  if (!estCopie) return element;
  const props = element.props as { data?: unknown };
  if (typeof props.data !== "object" || props.data === null) return element;
  return React.cloneElement(element, {
    data: { ...(props.data as Record<string, unknown>), estCopie: true },
  } as Partial<unknown>);
}

/**
 * Injecte le marquage SPÉCIMEN dans `data` (même mécanique que le filigrane
 * COPIE, et pour la même raison : le faire ici plutôt que dans les 43
 * appelants). `QualiopiPage` lit `estSpecimen` / `specimenMotif` et rend le
 * filigrane plus le bandeau d'explication.
 */
function avecMarquageSpecimen(
  element: React.ReactElement,
  specimen: { manquants: string[]; motif: string } | null,
): React.ReactElement {
  if (!specimen) return element;
  const props = element.props as { data?: unknown };
  if (typeof props.data !== "object" || props.data === null) return element;
  return React.cloneElement(element, {
    data: {
      ...(props.data as Record<string, unknown>),
      estSpecimen: true,
      specimenMotif: specimen.motif,
    },
  } as Partial<unknown>);
}

/**
 * Génère un document officiel Qualiopi (PDF + DB + R2).
 *
 * Stub-aware : si DATABASE_URL contient "stub.invalid", retourne un objet
 * minimal sans toucher la DB ni R2 (le build SSG ne doit pas muter).
 *
 * Ordre des opérations (correction bug numéro en-tête) :
 *   1. Allocation du numéro séquentiel.
 *   2. Rendu PDF — si `buildElement` fourni, le numéro alloué est passé au
 *      template ; sinon `element` legacy est utilisé (backward-compat).
 *   3. Upload R2 + création DB.
 *   Sur collision P2002 : ré-alloue un nouveau numéro ET re-rend le PDF.
 */
export async function generateDocument(
  input: GenerateDocumentInput,
): Promise<GenerateDocumentResult> {
  // Stub-aware early-exit (build GitHub Actions) — AVANT toute validation pour
  // ne jamais casser le build SSG (le contrat stub.invalid prime).
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    return {
      id: "stub-id",
      numero: "AXI-STUB-0000-000",
      pdfUrl: null,
      hashSha256: "0".repeat(64),
    };
  }

  const gabaritVersion = versionGabaritAEcrire(
    input.type,
    input.gabaritVersion,
    input.reeditionPieceEmise === true,
  );

  // Garde-fou conformité (runtime only) : refuse un document à valeur
  // juridique/fiscale si l'identité de l'OF est incomplète (SIRET/NDA/adresse/
  // Qualiopi vides) plutôt que de masquer la ligne en silence. Systématique
  // pour ces types : si l'appelant ne fournit pas `identite`, on la relit depuis
  // la config (le `??` évite la lecture DB quand elle est déjà passée).
  // Audit certification 2026-07-25 : on ne REFUSE plus, on DÉCLASSE. Un refus
  // rendait toute la chaîne inexerçable avant l'obtention du SIRET/NDA — et
  // remontait à l'utilisateur sous forme d'écran de plantage générique, sans
  // jamais lui dire ce qui manquait. Le document est désormais produit, marqué
  // SPÉCIMEN (filigrane + bandeau + `metadata.specimen`), donc impossible à
  // confondre avec une pièce valable.
  let specimen: { manquants: string[]; motif: string } | null = null;
  if (exigeIdentiteComplete(input.type)) {
    const identite = input.identite ?? (await getOrganismeIdentite());
    const verdict = evaluerIdentite(identite, input.type);
    if (!verdict.conforme && verdict.motif) {
      specimen = { manquants: verdict.manquants, motif: verdict.motif };
    }
  }

  // QNC L02 — une pièce de session d'ESSAI prend un numéro hors suite légale
  // (`-ESSAI-`), et c'est ce numéro, imprimé en en-tête, qui fait poser le
  // filigrane ESSAI par `QualiopiPage`. Lu SANS tolérance : une base illisible
  // fait échouer la génération plutôt que de consommer un numéro légal.
  const estEssai =
    input.refs?.sessionId !== undefined
      ? (
          await prisma.trainingSession.findUnique({
            where: { id: input.refs.sessionId },
            select: { estTestInterne: true },
          })
        )?.estTestInterne === true
      : false;

  // 1. Allocation numéro séquentiel + rendu PDF (retry sur P2002 contrainte unique).
  const year = new Date().getFullYear();
  // Pas de `?? "formation"` : `DOC_TYPE_TO_NUMBERING` est un Record EXHAUSTIF
  // sur `DocumentType`, le repli était du code mort. Pire, il aurait absorbé en
  // silence l'oubli d'un futur type — en le renvoyant sur la série des
  // formations, c'est-à-dire exactement la collision que V19 corrige. Sans lui,
  // l'oubli devient une erreur de type au build.
  const numberingType = DOC_TYPE_TO_NUMBERING[input.type];

  // Résolution de la rectification, UNE fois et hors de la boucle de reprise :
  // une collision P2002 réalloue un numéro, elle ne change pas quelle pièce est
  // remplacée. `rectifie` explicite (attestation-service, qui connaît déjà le
  // numéro qu'il remplace) reste prioritaire sur la résolution automatique.
  //
  // ⚠️ La pièce précédente est résolue DANS LES DEUX CAS — motif seul, ou
  // `rectifie` explicite. L'appelant explicite connaît le numéro mais pas l'id,
  // et sans cette lecture la contre-trace ci-dessous n'aurait jamais couvert
  // l'attestation, c'est-à-dire le seul circuit qui rectifiait déjà.
  const piecePrecedente =
    input.rectifie !== undefined
      ? await prisma.documentGenere.findUnique({
          where: { numero: input.rectifie.numero },
          select: { id: true, numero: true },
        })
      : input.rectificationMotif !== undefined
        ? await piecePrecedenteDe(input)
        : null;
  const rectifieResolu: { numero: string; motif: string } | undefined =
    input.rectifie ??
    (piecePrecedente !== null && input.rectificationMotif !== undefined
      ? { numero: piecePrecedente.numero, motif: input.rectificationMotif }
      : undefined);

  let created: {
    id: string;
    numero: string;
    pdfUrl: string | null;
    hashSha256: string;
    createdAt: Date;
  } | null = null;
  let attempt = 0;
  const MAX_ATTEMPTS = 5;

  while (attempt < MAX_ATTEMPTS) {
    attempt++;

    // 1a. Prochain numéro de la série DOCUMENTAIRE — borne haute, pas cardinalité.
    //
    // 🔴 V20. `count(*) + 1` est DÉTERMINISTE : deux tours de cette boucle
    // rendaient le MÊME numéro, donc la reprise sur P2002 rejouait cinq fois la
    // même collision avant d'échouer durement. Un simple trou dans la série (une
    // pièce purgée, une création annulée) verrouillait la génération pour de bon.
    // `nextNumero` lit MAX(séquence) : il progresse dès qu'une insertion
    // concurrente a abouti — la reprise CONVERGE — et un numéro déjà émis n'est
    // jamais réattribué (CGI, art. 242 nonies A ann. II).
    //
    // 🔴 V19. La série lue est celle de `documents_generes` et d'elle seule. La
    // table est écrite ici, à la main, parce qu'une série est le couple
    // (PRÉFIXE, TABLE) : la déduire du type était précisément l'erreur qui
    // faisait frapper `AXI-FORM-2026-001` par deux registres différents.
    const numero = estEssai
      ? numeroEssai(numberingType)
      : await nextNumero(numberingType, year, (prefixe) =>
          prisma.documentGenere.findMany({
            where: { numero: { startsWith: prefixe } },
            select: { numero: true },
          }),
        );

    // 🔴 Une régénération n'est JAMAIS un original. Chaque tirage alloue un
    // nouveau numéro séquentiel : sans filigrane, deux pièces d'apparence
    // officielle circuleraient pour la même prestation, avec des numéros
    // différents. C'est exactement ce qu'un contrôleur remarque.
    // Une rectification n'est pas un duplicata : elle remplace l'original au
    // lieu de circuler à côté. `estCopie` explicite reste prioritaire — un
    // appelant qui demande le filigrane l'obtient.
    const estUneRegeneration =
      input.estCopie ?? (rectifieResolu !== undefined ? false : await estUneRegenerationDe(input));

    // 1b. Rendu PDF — le numéro alloué est injecté via buildElement si fourni.
    let elementToRender: React.ReactElement;
    if (input.buildElement !== undefined) {
      elementToRender = input.buildElement(numero);
    } else if (input.element !== undefined) {
      elementToRender = input.element;
    } else {
      throw new Error(
        "[generateDocument] L'un des champs `element` ou `buildElement` est obligatoire.",
      );
    }
    verifierVersionDuComposant(input.type, elementToRender.type, gabaritVersion);
    elementToRender = avecFiligraneCopie(elementToRender, estUneRegeneration);
    elementToRender = avecMarquageSpecimen(elementToRender, specimen);
    const { buffer, hashSha256, sizeBytes } = await renderPdfToBuffer(elementToRender);

    /**
     * 🔴 INSTANTANÉ des données de rendu — c'est ce qui rend l'exemplaire SIGNÉ
     * possible sans reconstruire, type par type, ce que le template attendait.
     *
     * ## Le défaut que cela ferme
     *
     * Le socle `DocumentSignature` écrit la preuve en base, et AUCUN template ne
     * la rendait : sur les onze qui appellent `SignatureZone`, aucun ne passait
     * de prop `signature`. Le signataire signait, la preuve entrait au registre,
     * et la pièce qu'on lui remettait continuait d'afficher des cadres vides.
     *
     * ## Pourquoi un instantané, et pas une reconstruction
     *
     * Reconstruire les données depuis les entités vivantes produirait un
     * document DÉRIVÉ du présent : un prix révisé, un contact renommé, une
     * session replanifiée, et l'exemplaire « signé » ne correspondrait plus à ce
     * qui a été signé. C'est exactement la raison pour laquelle ce module
     * snapshote déjà l'identité de l'organisme et le numéro.
     *
     * ⚠️ On ne RÉGÉNÈRE jamais la pièce : `hash_sha256` est scellé dans
     * `document_signatures.document_hash_sha256`. L'exemplaire signé est un
     * rendu à la volée, jamais persisté, jamais renuméroté.
     *
     * ⚠️ Les données sont déjà sérialisables : tous les templates portent leurs
     * dates en chaînes préformatées, jamais en `Date`. Un `JSON.stringify`
     * défensif refuse silencieusement le contraire plutôt que de faire échouer
     * une génération de pièce pour un instantané qui n'est qu'un confort.
     *
     * 🔴 `identite` est capturée À PART, et ce n'est pas un détail : les formes
     * de props ne sont PAS uniformes. `DevisPdf` prend
     * `{ data }` avec l'identité DANS `data` ; `ConventionPdf`,
     * `ConventionTripartitePdf`, `ContratFormationPdf` et
     * `ContratSousTraitancePdf` prennent `{ data, identite }`. N'instantanéiser
     * que `data` aurait produit, pour ces quatre-là, un exemplaire sans en-tête
     * d'organisme — et le rendu aurait planté sur `identite.raisonSociale`.
     */
    let renderData: unknown = null;
    try {
      const props = elementToRender.props as { data?: unknown; identite?: unknown };
      if (typeof props.data === "object" && props.data !== null) {
        renderData = JSON.parse(
          JSON.stringify({
            data: props.data,
            ...(typeof props.identite === "object" && props.identite !== null
              ? { identite: props.identite }
              : {}),
            // 🔴 La VERSION DU GABARIT, à côté des données.
            //
            // L'instantané garantissait la fidélité des données et pas celle du
            // texte : on rejouait de vieilles données à travers le composant
            // d'aujourd'hui. Retoucher une convention réécrivait donc
            // rétroactivement l'exemplaire signé de toutes les conventions déjà
            // signées — des clauses que le signataire n'a jamais lues, sous un
            // document présenté comme sa copie.
            //
            // ⚠️ `null` quand la pièce n'est pas signable : la question ne se
            // pose pas, et stocker un nombre laisserait croire qu'elle se pose.
            ...(gabaritVersion !== null ? { gabaritVersion } : {}),
          }),
        ) as unknown;
      }
    } catch {
      renderData = null;
    }

    // 2. Upload R2 (fail-soft).
    const key = `documents/${year}/${input.type}/${numero}.pdf`;
    const pdfUrl = await storeAndSignPdf(buffer, key);

    // 3. Création DB.
    const now = new Date();
    const suppressionPrevueAt = new Date(now);
    suppressionPrevueAt.setFullYear(suppressionPrevueAt.getFullYear() + DOCUMENT_RETENTION_YEARS);

    try {
      const doc = await prisma.documentGenere.create({
        data: {
          type: input.type,
          numero,
          pdfUrl,
          hashSha256,
          sizeBytes,
          estCopie: estUneRegeneration,
          suppressionPrevueAt,
          // 🔴 Une pièce SIGNABLE naît EN ATTENTE de signature.
          //
          // Laissée à `non_requise`, elle dirait qu'elle suit son cours sans
          // être signée, et le registre du mode auditeur ne la ferait jamais
          // remonter — alors que « cette pièce est-elle signée ? » est
          // exactement la question qu'un contrôle pose.
          //
          // ⚠️ La réponse vient du SSOT `parties-requises.ts`, jamais d'une
          // liste locale et jamais d'un circuit appelant. La première version
          // faisait poser `en_attente` par chaque circuit après coup : c'était
          // N endroits à ne pas oublier, et un `UPDATE` de plus après un
          // `create`. Le SSOT sait, donc c'est ici que ça se décide — une fois.
          //
          // ⚠️ Un SPÉCIMEN reste signable au sens du statut : il EXIGE une
          // signature, il ne peut simplement pas la recevoir tant qu'il est
          // déclassé (`signerDocument` le refuse explicitement). Le marquer
          // `non_requise` masquerait une pièce qu'il faut précisément corriger.
          ...(pieceSignable(input.type) ? { statutSignature: "en_attente" as const } : {}),
          // Traçabilité du déclassement : un document SPÉCIMEN doit rester
          // identifiable comme tel en base, pas seulement à l'impression.
          //
          // ⚠️ Les deux sources sont FUSIONNÉES, et le SPÉCIMEN est écrit en
          // DERNIER : un appelant ne doit pas pouvoir effacer, même par
          // inadvertance, le marquage qui dit que la pièce n'a pas de valeur
          // juridique.
          ...(specimen !== null ||
          input.metadata !== undefined ||
          renderData !== null ||
          rectifieResolu !== undefined
            ? {
                metadata: {
                  ...(input.metadata ?? {}),
                  // Sous une clé DÉDIÉE : `metadata` porte déjà `specimen` et
                  // `champsManquants`, que rien ne doit écraser.
                  ...(renderData !== null ? { renderData } : {}),
                  // La pièce dit ce qu'elle rectifie. Sans cette trace, deux
                  // numéros du même type coexistent au registre sans que rien
                  // n'indique lequel fait foi.
                  ...(rectifieResolu !== undefined
                    ? {
                        rectifie: {
                          numero: rectifieResolu.numero,
                          motif: rectifieResolu.motif,
                          at: now.toISOString(),
                        },
                      }
                    : {}),
                  ...(specimen ? { specimen: true, champsManquants: specimen.manquants } : {}),
                },
              }
            : {}),
          ...(input.qrToken != null ? { qrToken: input.qrToken, qrTokenCreatedAt: now } : {}),
          ...(input.refs?.formationId != null ? { formationId: input.refs.formationId } : {}),
          ...(input.refs?.sessionId != null ? { sessionId: input.refs.sessionId } : {}),
          ...(input.refs?.traineeId != null ? { traineeId: input.refs.traineeId } : {}),
          ...(input.refs?.clientId != null ? { clientId: input.refs.clientId } : {}),
          ...(input.refs?.sousTraitantId != null
            ? { sousTraitantId: input.refs.sousTraitantId }
            : {}),
          ...(input.refs?.coachingSessionId != null
            ? { coachingSessionId: input.refs.coachingSessionId }
            : {}),
          ...(input.refs?.trainerId != null ? { trainerId: input.refs.trainerId } : {}),
          ...(input.fichierOriginalPath != null
            ? { fichierOriginalPath: input.fichierOriginalPath }
            : {}),
          // INT-T65-A — la pièce naît EN ATTENTE de l'accord de l'OPCO.
          ...(input.conditionSuspensiveOpco !== undefined
            ? {
                conditionSuspensiveOpco: true,
                seuilConditionBps: input.conditionSuspensiveOpco.seuilConditionBps,
                seuilConditionCents: input.conditionSuspensiveOpco.seuilConditionCents,
                dateLimiteCondition: input.conditionSuspensiveOpco.dateLimiteCondition,
                etatConditionSuspensive: "en_attente" as const,
              }
            : {}),
        },
        select: { id: true, numero: true, pdfUrl: true, hashSha256: true, createdAt: true },
      });

      created = doc;
      break;
    } catch (err: unknown) {
      // P2002 = contrainte unique violée (course condition sur le numéro).
      const isPrismaUniqueError =
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code: string }).code === "P2002";

      if (isPrismaUniqueError && attempt < MAX_ATTEMPTS) {
        // Retry : ré-alloue un nouveau numéro + re-rend le PDF au prochain tour.
        continue;
      }
      throw err;
    }
  }

  if (!created) {
    throw new Error(
      `[generateDocument] Impossible d'allouer un numéro unique après ${MAX_ATTEMPTS} tentatives (type=${input.type}, year=${year})`,
    );
  }

  // 4bis. CONTRE-TRACE sur la pièce remplacée.
  //
  // 🔴 Le commentaire de `rectifie` affirmait depuis le 03/08 que « la nouvelle
  // pièce dit ce qu'elle rectifie, l'ancienne dit par quoi elle est remplacée ».
  // La seconde moitié n'était écrite NULLE PART. Conséquence concrète :
  // l'auditeur qui ouvre la pièce périmée n'avait aucun moyen d'apprendre
  // qu'elle ne faisait plus foi — il fallait déjà connaître la nouvelle pour le
  // savoir, c'est-à-dire avoir la réponse avant de poser la question.
  //
  // ⚠️ Fail-soft, et volontairement : la pièce neuve EXISTE déjà et est valable.
  // Faire échouer la génération sur l'écriture d'une trace laisserait
  // l'appelant croire que rien n'a été produit, alors qu'un numéro est consommé
  // et un PDF est en ligne. L'incohérence resterait, aggravée.
  if (rectifieResolu !== undefined && piecePrecedente !== null) {
    try {
      await prisma.documentGenere.update({
        where: { id: piecePrecedente.id },
        data: { remplaceeParNumero: created.numero },
      });
    } catch (err) {
      console.error(
        `[generateDocument] contre-trace de remplacement non écrite sur ${piecePrecedente.numero}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
    let copies: string[] = [];
    try {
      copies = await marquerCopiesRemplacees(input, piecePrecedente, created);
    } catch (err) {
      console.error(
        `[generateDocument] contre-trace non écrite sur les copies de ${piecePrecedente.numero}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
    // Les liens de l'ANCIENNE pièce meurent. Bloc SÉPARÉ de la contre-trace : l'échec de l'une
    // n'empêche pas l'autre. Fail-soft : `signerDocument` refuse de toute façon une pièce remplacée.
    try {
      await revoquerLiensPieceRemplacee(piecePrecedente.id, input.type, created.numero);
    } catch (err) {
      capturerException(err, {
        tags: { action: "generateDocument:revocation_liens_remplacee" },
        extra: { numero: piecePrecedente.numero },
      });
    }
    for (const copie of copies) {
      try {
        await revoquerLiensPieceRemplacee(copie, input.type, created.numero);
      } catch (err) {
        capturerException(err, {
          tags: { action: "generateDocument:revocation_liens_remplacee" },
          extra: { numero: piecePrecedente.numero },
        });
      }
    }
  }

  // 5. Audit (best-effort — logQualiopiActivity est fail-silent).
  // Note : logQualiopiActivity requiert un AdminSession. Ici on appelle
  // la version best-effort directement via prisma pour éviter la dépendance
  // sur next/headers dans ce module pur. On log via un pseudo-système.
  try {
    await prisma.activityLog.create({
      data: {
        adminUserId: null,
        action: `qualiopi.document.generate`,
        targetType: "DocumentGenere",
        targetId: created.id,
        changes: {
          type: input.type,
          numero: created.numero,
          hashSha256: created.hashSha256,
        } as never,
        ipAddress: null,
        userAgent: null,
      },
    });
  } catch {
    // Best-effort : un log raté n'invalide pas la génération.
  }

  return {
    id: created.id,
    numero: created.numero,
    pdfUrl: created.pdfUrl,
    hashSha256: created.hashSha256,
  };
}

/**
 * Révoque les liens d'une pièce remplacée, partie par partie pour celles qui n'ont PAS signé : qui a
 * déjà signé garde son lien (et la relecture de ce qu'il a signé).
 */
async function revoquerLiensPieceRemplacee(
  documentGenereId: string,
  type: string,
  numeroNeuf: string,
): Promise<void> {
  const parties = partiesRequisesPour(type);
  if (parties === null) return;
  const signees = await prisma.documentSignature.findMany({
    where: { documentGenereId, revokedAt: null },
    select: { partie: true },
  });
  const motif = `Pièce remplacée par ${numeroNeuf}`;
  if (signees.length === 0) {
    await revoquerTokensDocument({ documentGenereId, motif });
    return;
  }
  const dejaSigne = new Set<string>(signees.map((s) => s.partie));
  for (const partie of parties) {
    if (dejaSigne.has(partie)) continue;
    await revoquerTokensDocument({ documentGenereId, partie, motif });
  }
}

// 🔴 `getNumberingPrefixSegment` a été SUPPRIMÉE (V19).
//
// Elle réécrivait à la main le segment de préfixe de chaque type — une SECONDE
// source de vérité en face de `NUMBERING_PREFIX`, avec un repli `?? "FORM"` qui
// renvoyait tout type inconnu sur la série des formations. C'est cette double
// écriture qui a rendu la dérive possible et invisible : ajouter une entrée d'un
// côté sans l'autre ne cassait rien, et n'était détecté par aucun test.
//
// La seule source est désormais `seriesPrefix()` (numbering/formats.ts), appelée
// par `nextNumero`. Ne pas réintroduire de table de correspondance locale.

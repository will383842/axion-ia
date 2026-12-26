/**
 * Qualiopi — Dossier d'audit d'UNE session (oubli M2 du plan).
 *
 * ## Le problème que ça règle
 *
 * `genererDossierAuditZip` fait un `findMany` SANS `where` et range les PDF en
 * `preuves/<type>/<numero>.pdf` — groupés par TYPE, jamais par session. Devant
 * un auditeur qui demande « montrez-moi le dossier de la session de juin »,
 * reconstituer l'ensemble revenait à ouvrir les PDF un par un pour lire de quelle
 * session ils relèvent.
 *
 * Une preuve qu'on ne peut pas retrouver n'est pas une preuve.
 *
 * ## Ce que le dossier contient
 *
 * Les documents générés de la session, rangés par TYPE dans un dossier qui porte
 * son numéro · la feuille d'émargement telle qu'elle serait tirée aujourd'hui,
 * en JSON, avec les écarts de signature et l'ancrage de chaîne · le résultat de
 * la VÉRIFICATION D'INTÉGRITÉ de chaque chaîne de signatures · et un index
 * lisible qui dit ce qui manque, plutôt que de le taire.
 *
 * ⚠️ Un dossier incomplet est signalé comme tel. Livrer un ZIP silencieusement
 * amputé à un auditeur est pire que de ne rien livrer : il aurait l'air complet.
 *
 * ⚠️ Les pièces ANNULÉES n'y sont pas jointes — elles ne font plus foi — mais
 * elles y sont NOMMÉES, avec leur motif et leur date. Les taire laisserait un
 * trou inexpliqué dans la série des numéros ; les joindre sans marquage
 * reviendrait à présenter comme preuve un document qu'on a soi-même annulé.
 *
 * Stub-safe.
 */

import { createHash } from "node:crypto";
import JSZip from "jszip";
import { prisma } from "@/lib/prisma";
import { lignesDeChaine } from "@/server/qualiopi/emargement/lignes-de-chaine";
import { isR2Configured, getObjectBufferR2, documentPdfKey } from "@/lib/r2-storage";
import { verifierChaine } from "@/server/qualiopi/emargement/hash";
import { resumerProvenance } from "@/server/qualiopi/presence/provenance";
// 🔴 2026-08-24, cahier D9 — cet export n'avait AUCUN appelant de production.
// Le dossier promet « la VÉRIFICATION D'INTÉGRITÉ de CHAQUE chaîne de
// signatures » et n'en vérifiait que deux familles sur trois : les signatures
// des PIÈCES CONTRACTUELLES (convention, devis, lettre de mission) n'étaient
// vérifiées nulle part. La fonction pour le faire existait, écrite et testée,
// simplement jamais appelée.
import { verifierChaineDocument } from "@/server/qualiopi/documents/signature/registre-verification";
import {
  maillonDepuisLigne,
  verrouColonnes,
  verrouColonnesContresignature,
} from "@/server/qualiopi/emargement/reconstruction";
import { maillonContresignatureDepuisLigne } from "@/server/qualiopi/emargement/contresignature-hash";
// 🔴 Le certificateur et le financeur ne lisent pas la même chose. La section
// « contresignatures » répondait au premier (l'intégrité des chaînes) et se
// taisait sur le second (« cette pièce conditionne-t-elle mon règlement ? »).
// La règle vit dans UN module pur, partagé avec l'écran d'émargement : deux
// libellés divergents sur la même question feraient deux vérités.
import {
  attenteContresignature,
  type FinancementSession,
} from "@/server/qualiopi/emargement/contresignature-attendue";
import { construireFeuillePdf } from "@/server/qualiopi/emargement/feuille-pdf";
import { rendreTirageEmargementAJour } from "@/server/qualiopi/documents/emargement-tirage";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import { documentJointAuDossierAudit, lignePiecesHorsDossier } from "./hors-dossier-audit";
import { colonneDeclarationDisponible } from "@/server/qualiopi/adaptation/colonne-declaration";
// Chantier QNC, L11 — le dossier complet (destinataire, canal, date), écrit par
// le MÊME rendu que l'onglet « Dossier » de la fiche session.
import { sectionIndicateur10Session } from "@/server/qualiopi/dossier-session/adaptation-session";
import {
  dossierCompletActifPour,
  lireEtatDossierSession,
} from "@/server/qualiopi/dossier-session/interrupteur";
import {
  chargerDossierSession,
  type LecteurDossier,
} from "@/server/qualiopi/dossier-session/chargement";
import { ecrireDossierComplet } from "@/server/qualiopi/dossier-session/ecrire-zip";
import { motifModeleVierge, remplaceePar } from "@/server/qualiopi/dossier-session/classement";
import {
  MENTION_RESERVE_REFERENT,
  lecteurEstReferentHandicap,
} from "@/server/qualiopi/dossier-session/blocs";
// ADR 0060 (D8) — le verrou, ses réouvertures, les signatures révoquées et
// l'origine des réponses : ce que le certificateur doit voir, écrit par les
// MÊMES fonctions que l'écran (`texteEtatVerrou`).
import { chargerEtatVerrou, texteEtatVerrou } from "@/server/qualiopi/sessions/verrou-dossier";
import {
  avertissementReouvertures,
  lireEvenementsDossier,
  lireJournalSession,
  sectionHistoriqueDossier,
  sectionOrigineReponses,
  sectionSignaturesRevoquees,
  type SignatureRevoquee,
} from "@/server/qualiopi/sessions/historique-dossier";

export interface DossierSessionResult {
  base64: string;
  filename: string;
  incomplet: boolean;
  /** Pièces EN VIGUEUR de la session en base, qu'elles relèvent du dossier ou non. */
  nbDocuments: number;
  nbDocumentsJoints: number;
  /**
   * Pièces en vigueur ÉCARTÉES du dossier remis (RH, rémunération, facturation —
   * `hors-dossier-audit.ts`). Elles restent au registre ; ce compteur permet de
   * le tracer au journal de l'export.
   */
  nbDocumentsHorsDossier: number;
  /**
   * Pièces ANNULÉES de la session, écartées du ZIP mais NOMMÉES dans l'index.
   *
   * Exposé pour que l'écran qui déclenche le dossier puisse le dire lui aussi :
   * un compteur de documents qui baisse sans explication ressemble à une perte.
   */
  nbDocumentsAnnulees: number;
  /** Chaînes de signatures stagiaires dont la vérification a relevé une anomalie. */
  nbChainesAnormales: number;
  /**
   * Chaînes de CONTRESIGNATURES formateur anormales (M6). Exposé séparément :
   * une contresignature falsifiée est une signature « modifiée après coup » au
   * même titre qu'une signature stagiaire, et l'UI doit pouvoir déclencher
   * l'alerte ROUGE sur l'un OU l'autre compteur — pas la noyer dans le jaune.
   */
  nbChainesContresignAnormales: number;
  /**
   * Chantier QNC, L11 — pièces REMPLACÉES gardées et jointes, étiquetées, hors
   * voyants. Zéro tant que `qualiopi.dossier_session.actif` est éteint.
   */
  nbDocumentsRemplacees: number;
  /** Le dossier complet (`dossier-complet/`) a-t-il été écrit ? */
  dossierComplet: boolean;
  avertissements: string[];
}

/**
 * Produit le ZIP d'audit d'une session.
 *
 * @param sessionId Session concernée.
 * @param options.lecteur Qui tire le dossier : décide du bloc Adaptation
 *   (référent handicap seul). Absent = lecteur sans droit sur la santé.
 */
export async function genererDossierSessionZip(
  sessionId: string,
  options: { readonly lecteur?: LecteurDossier } = {},
): Promise<DossierSessionResult | null> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return null;
  const lecteur: LecteurDossier = options.lecteur ?? { role: null };

  // Troisième source du besoin déclaré (ind. 10), absente pendant l'heure qui
  // suit une fusion — le dossier se tire quand même, sans elle.
  const colonneDeclaration = await colonneDeclarationDisponible();

  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      numero: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      // Qui paie — donc quelle liste de pièces CONTRACTUELLE s'applique.
      financementType: true,
      // Chantier QNC, L11 — cible de l'interrupteur en position `essai`.
      estTestInterne: true,
      documents: {
        // 🔴 Doctrine d'`audit-dossier.ts` : « une pièce annulée ne se compte
        // NULLE PART ». Sans ce filtre, le ZIP téléchargeait le PDF d'une pièce
        // que l'organisme a lui-même déclarée sans valeur, l'annonçait `[OK]`
        // dans l'index et la comptait dans `nbDocuments` — le dossier affirmait
        // donc qu'elle était valable.
        //
        // ⚠️ Le filtre est posé sur la REQUÊTE, pas dans la boucle : rien
        // d'écrit plus bas ne peut alors atteindre une pièce annulée, même par
        // inadvertance.
        where: { annuleeAt: null },
        // `remplaceeParNumero` : chantier QNC, L11 — un original REMPLACÉ
        // (rectification sans annulation) sort des voyants, interrupteur allumé.
        select: {
          id: true,
          type: true,
          numero: true,
          createdAt: true,
          remplaceeParNumero: true,
          // Chantier QNC — repère les modèles VIERGES (dossier à 100 %).
          metadata: true,
        },
        orderBy: { createdAt: "asc" },
      },
      enrollments: {
        // 🔴 H3 — NE PAS filtrer les inscriptions sous droit à l'effacement.
        // `supprimerStagiaire` ANONYMISE le nom (« [supprime] ») mais CONSERVE
        // délibérément les colonnes de signature (art. 17 §3 b) pour justifier
        // les heures. Les écarter ici rendait ces preuves — intactes et retenues
        // exprès — invisibles et injustifiables : la faille que rgpd-service
        // ferme au niveau colonnes, rouverte au niveau dossier. Le nom étant déjà
        // anonymisé, les inclure ne divulgue aucune PII.
        orderBy: { trainee: { nom: "asc" } },
        select: {
          id: true,
          tauxPresencePct: true,
          // Override du payeur par participant (R-INTER) — lu ici parce que la
          // ligne « contresignature » de l'index en dépend.
          financementType: true,
          // Ind. 10 — la réponse de l'organisme et le BOOLÉEN du besoin déclaré.
          // Le détail chiffré n'est pas chargé. `traineeId` et `reponduAt` DATENT
          // la dernière déclaration (circuit rouvert par une déclaration nouvelle).
          traineeId: true,
          adaptationsRealisees: true,
          // Troisième source du besoin déclaré : un aménagement demandé sans
          // handicap depuis « mon compte ». Absente pendant l'heure qui suit une
          // fusion, le temps que l'entrypoint de l'app migre.
          besoinAdaptationDeclareAt: colonneDeclaration,
          questionnaires: {
            where: { type: "positionnement", reponduAt: { not: null } },
            select: { reponses: true, reponduAt: true },
          },
          trainee: {
            select: { nom: true, prenom: true, deletedAt: true, situationHandicap: true },
          },
          // 🔴 `G-prerequis-02` — PROVENANCE des présences. Sans ces lignes, le
          // rapport ne portait que le taux et le nombre de signatures : un taux
          // de 100 % tapé à la main dans la grille se lisait comme un taux émargé.
          // On lit la valeur qui PROUVE (signature vivante, rattachement à un
          // relevé) ; `source` ne sert qu'à reconnaître une saisie `manuel` sur
          // un créneau importé (seconde revue A09 §6) — cf. `presence/provenance.ts`.
          presences: {
            select: {
              present: true,
              importId: true,
              source: true,
              emargementSignatures: { where: { revokedAt: null }, select: { id: true }, take: 1 },
            },
          },
          // ⚠️ Filtre ET ordre viennent de `lignesDeChaine()` : ce sont les deux
          // conditions pour que `verifierChaine` rende un verdict juste, et
          // elles étaient recopiées à chaque lecture. Le détail du raisonnement
          // (pourquoi jamais `signeAt`) vit dans ce module.
          emargementSignatures: lignesDeChaine(),
        },
      },
      // Contresignatures du formateur — leur chaîne (portée session × formateur)
      // se vérifie comme celle des stagiaires, donc avec le MÊME filtre et le
      // même ordre. C'était la seconde recopie.
      emargementContresignatures: lignesDeChaine(),
    },
  });

  if (session === null) return null;

  // Chantier QNC, L11 — interrupteur `qualiopi.dossier_session.actif`, cible =
  // la SESSION. Éteint : ce ZIP est exactement celui d'avant ce lot.
  const dossierActif = dossierCompletActifPour(await lireEtatDossierSession(), {
    estTestInterne: session.estTestInterne === true,
  });
  // 🔑 Les originaux REMPLACÉS sont gardés au dossier (sous
  // `documents/remplacees/`, étiquetés) mais exclus de TOUS les voyants :
  // compteurs, « [OK] », vérification de chaîne, avertissements.
  const enVigueur = dossierActif
    ? session.documents.filter((d) => remplaceePar(d.remplaceeParNumero) === null)
    : session.documents;

  // 🔴 X-mode-auditeur-05 / G-lieu-05 (2026-09-14) — contrats de travail et
  // autofactures d'honoraires partaient dans le dossier remis à l'auditrice.
  // Ils ne prouvent aucun indicateur : ils restent au registre, pas dans le
  // dossier (RGPD, minimisation). Écartés ICI, avant toute lecture qui suit —
  // téléchargement, vérification de chaîne, journal des envois — et tout ce qui
  // suit lit `documents`, jamais `session.documents`.
  const documents = enVigueur.filter((d) => documentJointAuDossierAudit(d.type));
  const nbDocumentsHorsDossier = enVigueur.length - documents.length;

  const zip = new JSZip();
  const avertissements: string[] = [];
  const index: string[] = [`Dossier d'audit — session ${session.numero}`, session.titreSession, ""];

  // R2 requis dès la vérification d'intégrité (M2 confronte les octets d'image).
  const r2Ok = isR2Configured();

  // ── 1. Vérification d'intégrité des chaînes ──
  const rapports: Array<Record<string, unknown>> = [];
  let nbChainesAnormales = 0;
  let nbEffaces = 0;
  let nbImagesAlterees = 0;
  // Provenance des présences, cumulée sur la session (`G-prerequis-02`).
  let presencesSignees = 0;
  let presencesDeclarees = 0;
  let presencesReleve = 0;
  let inscriptionsAvecDeclaration = 0;

  for (const inscription of session.enrollments) {
    // ⚠️ `verrouColonnes` plutôt qu'un `as unknown as` : la conversion est
    // vérifiée à la compilation, donc retirer une colonne du snapshot casse le
    // build au lieu de produire ici, silencieusement, un rapport d'intégrité faux.
    const res = verifierChaine(
      inscription.emargementSignatures.map((s) => maillonDepuisLigne(verrouColonnes(s))),
    );
    if (!res.valide) nbChainesAnormales += 1;

    const efface = inscription.trainee.deletedAt !== null;
    if (efface) nbEffaces += 1;

    // 🔴 M2 — le chaînage scelle le CONDENSAT de l'image, mais rien ne confrontait
    // ce condensat aux octets réels sur R2 : un objet PNG remplacé sans toucher la
    // colonne `signature_sha256` passait « OK ». On re-télécharge et on re-hache.
    const imagesAlterees: string[] = [];
    if (r2Ok) {
      for (const s of inscription.emargementSignatures) {
        if (s.signatureKey === null || s.signatureSha256 === null) continue;
        const buf = await getObjectBufferR2(s.signatureKey);
        if (buf === null) {
          imagesAlterees.push(`image absente sur R2 : ${s.signatureKey}`);
          nbImagesAlterees += 1;
          continue;
        }
        const shaReel = createHash("sha256").update(buf).digest("hex");
        if (shaReel !== s.signatureSha256) {
          imagesAlterees.push(`condensat divergent : ${s.signatureKey}`);
          nbImagesAlterees += 1;
        }
      }
    }

    const provenance = resumerProvenance(
      inscription.presences.map((p) => ({
        present: p.present,
        importId: p.importId,
        source: p.source,
        signaturesVivantes: p.emargementSignatures.length,
      })),
    );
    presencesSignees += provenance.signees;
    presencesDeclarees += provenance.declarees;
    presencesReleve += provenance.releveConnexion;
    if (provenance.declarees > 0) inscriptionsAvecDeclaration += 1;

    rapports.push({
      // Nom déjà anonymisé (« [supprime] ») pour un effacé ; on l'étiquette
      // explicitement pour que l'auditeur sache pourquoi il est là.
      stagiaire: efface
        ? "[inscription sous droit à l'effacement — signatures conservées, art. 17 §3 b]"
        : `${inscription.trainee.prenom} ${inscription.trainee.nom}`.trim(),
      effaceRgpd: efface,
      tauxPresencePct: inscription.tauxPresencePct,
      // 🔴 `G-prerequis-02` — le taux ci-dessus agrège TOUTES les présences.
      // Ces trois compteurs disent d'où elles viennent : un créneau présent sans
      // signature ni relevé est une déclaration de l'organisme, pas un émargement.
      presencesSignees: provenance.signees,
      presencesDeclareesSansSignature: provenance.declarees,
      presencesReleveConnexion: provenance.releveConnexion,
      nbSignatures: inscription.emargementSignatures.length,
      empreinteTete:
        inscription.emargementSignatures[inscription.emargementSignatures.length - 1]?.selfHash ??
        null,
      integrite: res.valide ? "OK" : "ANOMALIE",
      anomalies: res.anomalies,
      ...(imagesAlterees.length > 0 ? { imagesAlterees } : {}),
    });
  }

  // Chaînes de CONTRESIGNATURES, une par formateur (portée session × formateur).
  // Sans cette vérification, la machinerie anti-fork des contresignatures serait
  // écrite mais jamais contrôlée à l'audit — un registre dont personne ne lit le
  // sceau.
  const parFormateur = new Map<string, typeof session.emargementContresignatures>();
  for (const c of session.emargementContresignatures) {
    const lot = parFormateur.get(c.trainerId) ?? [];
    lot.push(c);
    parFormateur.set(c.trainerId, lot);
  }
  // Ce que le FINANCEUR de cette session attend de la contresignature. Une
  // seule source pour l'écran d'émargement et pour ce dossier.
  //
  // 🔴 Les inscriptions sont lues, pas seulement la session : c'est ICI que la
  // faute coûtait le plus cher. Cette ligne part dans `index.txt`, la pièce que
  // l'organisme dépose chez le financeur ; écrire « aucun financeur tiers ne
  // réclame de pièce » sur une session dont un inscrit relève d'un OPCO n'est
  // pas un silence, c'est une affirmation d'absence, et elle serait fausse.
  const attenteFinanceur = attenteContresignature({
    session: session.financementType as FinancementSession | null,
    parInscription: session.enrollments.map(
      (e) => (e.financementType as FinancementSession | null) ?? null,
    ),
  });

  const rapportsContresignatures: Array<Record<string, unknown>> = [];
  let nbChainesContresignAnormales = 0;
  for (const [trainerId, lignes] of parFormateur) {
    const res = verifierChaine(
      lignes.map((c) => maillonContresignatureDepuisLigne(verrouColonnesContresignature(c))),
    );
    if (!res.valide) nbChainesContresignAnormales += 1;
    rapportsContresignatures.push({
      formateur: lignes[0]?.formateurNom ?? trainerId,
      nbContresignatures: lignes.length,
      empreinteTete: lignes[lignes.length - 1]?.selfHash ?? null,
      integrite: res.valide ? "OK" : "ANOMALIE",
      anomalies: res.anomalies,
    });
  }

  // Chaînes de signatures des PIÈCES CONTRACTUELLES — la troisième famille.
  //
  // 🔴 2026-08-24, cahier D9 — elle manquait, alors que l'en-tête de ce fichier
  // promet « chaque chaîne de signatures ». Une convention signée dont la chaîne
  // aurait été rompue sortait du ZIP avec la mention `[OK]` de son PDF et aucun
  // verdict d'intégrité : le dossier avait l'air complet.
  //
  // ⚠️ Une pièce sans aucune signature rend `null` : ce n'est pas une anomalie,
  // c'est une pièce non signée — et l'index ne doit pas la compter au
  // dénominateur, sous peine de refaire le défaut « 0/0 conformes » corrigé
  // juste en dessous.
  const rapportsPieces: Array<Record<string, unknown>> = [];
  let nbChainesPieceAnormales = 0;
  for (const doc of documents) {
    const res = await verifierChaineDocument(doc.id);
    if (res === null) continue;
    if (!res.valide) nbChainesPieceAnormales += 1;
    rapportsPieces.push({
      piece: doc.numero,
      type: doc.type,
      nbSignatures: res.nbVerifies,
      integrite: res.valide ? "OK" : "ANOMALIE",
      anomalies: res.anomalies,
    });
  }

  zip.file(
    "verification-integrite.json",
    JSON.stringify(
      {
        signatures: rapports,
        contresignatures: rapportsContresignatures,
        piecesContractuelles: rapportsPieces,
      },
      null,
      2,
    ),
  );
  // 🔴 `D3-3-01` (2026-08-20) — « 0/0 conformes » SE LIT « TOUT VA BIEN ».
  //
  // Ces deux lignes rendaient `0/0 conformes` quand il n'y avait aucune
  // signature ou aucune contresignature. Dans un dossier remis au
  // certificateur, un ratio complet est le signe qu'on cherche : personne ne
  // s'arrête sur un dénominateur nul, et l'absence totale de preuve prenait
  // l'apparence d'une conformité parfaite.
  //
  // 🔑 C'est la famille de défaut la plus coûteuse de cet audit — un témoin qui
  // ne vaut que si on a vérifié qu'il DEVRAIT être positif. Ici le témoin était
  // même MEILLEUR quand la situation était pire : zéro anomalie sur zéro chaîne.
  //
  // Le vide est donc désormais NOMMÉ, et il lève un avertissement — pas une
  // erreur : produire le dossier reste possible, c'est l'auditeur qui tranche.
  // Un dossier qu'on ne peut plus générer ferait perdre la pièce ET l'alerte.
  index.push(
    session.enrollments.length === 0
      ? "Intégrité des chaînes de signatures : AUCUNE signature d'émargement au dossier."
      : `Intégrité des chaînes de signatures : ${session.enrollments.length - nbChainesAnormales}/${session.enrollments.length} conformes.`,
  );
  index.push(
    parFormateur.size === 0
      ? "Intégrité des chaînes de contresignatures : AUCUNE contresignature de formateur au dossier."
      : `Intégrité des chaînes de contresignatures : ${parFormateur.size - nbChainesContresignAnormales}/${parFormateur.size} conformes.`,
  );
  // 🔴 La ligne ci-dessus répond au CERTIFICATEUR : les chaînes tiennent-elles ?
  // Celle-ci répond au FINANCEUR : cette pièce conditionne-t-elle le règlement ?
  // Ce sont deux lectures du même dossier, et l'organisme ne découvrait la
  // seconde qu'au refus de paiement.
  //
  // ⚠️ Le libellé vient du module pur — contractuel, variable, à confirmer
  // auprès du financeur. Jamais « obligatoire » : le jour d'un refus, ce mot
  // enverrait chercher un texte de loi qui n'existe pas.
  //
  // ⛔ Et cette ligne n'est qu'une LIGNE : elle n'empêche pas de produire le
  // dossier. La contresignature reste non bloquante (décision du 25/08/2026).
  index.push(`Contresignature du formateur — ${attenteFinanceur.pourquoi}`);
  index.push(
    rapportsPieces.length === 0
      ? "Intégrité des chaînes de signatures de pièces : AUCUNE pièce contractuelle signée au dossier."
      : `Intégrité des chaînes de signatures de pièces : ${rapportsPieces.length - nbChainesPieceAnormales}/${rapportsPieces.length} conformes.`,
  );
  // 🔴 `G-prerequis-02` — la provenance est ÉCRITE dans l'index, pas seulement
  // rangée dans le JSON : c'est l'index que l'auditeur ouvre en premier.
  index.push(
    `Provenance des présences : ${presencesSignees} créneau${presencesSignees > 1 ? "x" : ""} signé${presencesSignees > 1 ? "s" : ""}, ${presencesDeclarees} déclaré${presencesDeclarees > 1 ? "s" : ""} à la main sans signature, ${presencesReleve} issu${presencesReleve > 1 ? "s" : ""} d'un relevé de connexion.`,
  );
  if (presencesDeclarees > 0) {
    // Un avertissement, pas un refus : la présence déclarée est une donnée de
    // l'organisme, légitime à conserver. Ce qui ne l'est pas, c'est qu'elle se
    // confonde avec un émargement dans le paquet remis au certificateur.
    avertissements.push(
      `⚠️ ${presencesDeclarees} présence${presencesDeclarees > 1 ? "s" : ""} déclarée${presencesDeclarees > 1 ? "s" : ""} à la main, SANS signature, pour ${inscriptionsAvecDeclaration} stagiaire${inscriptionsAvecDeclaration > 1 ? "s" : ""} : ce sont des déclarations de l'organisme, pas des émargements. Voir « presencesDeclareesSansSignature » dans verification-integrite.json.`,
    );
  }
  if (session.enrollments.length === 0) {
    avertissements.push(
      "⚠️ Aucune signature d'émargement dans ce dossier. La feuille d'émargement est la pièce que le certificateur demande en premier pour établir la réalité de l'action.",
    );
  }
  if (parFormateur.size === 0) {
    // La contresignature du formateur n'est exigée par aucune garde du dépôt —
    // c'est l'autre moitié de `D3-3-01`. La rendre bloquante changerait un geste
    // quotidien et rendrait des dossiers ingénérables ; on la rend VISIBLE là où
    // elle sera lue, c'est-à-dire dans le dossier lui-même.
    avertissements.push(
      "⚠️ Aucune contresignature de formateur dans ce dossier. L'émargement contresigné par l'intervenant est la pièce qui atteste que la séance a bien été animée — son absence n'est signalée par aucune garde en amont." +
        // 🔴 Une absence sur un dossier financé par un tiers n'est pas du même
        // ordre qu'une absence sur un dossier payé par le client : la première
        // se paie au règlement. L'avertissement le dit, sans devenir un refus.
        (attenteFinanceur.attendue ? ` ${attenteFinanceur.pourquoi}` : ""),
    );
  }
  if (nbChainesAnormales > 0) {
    avertissements.push(
      `⚠️ ${nbChainesAnormales} chaîne${nbChainesAnormales > 1 ? "s" : ""} de signatures présentent une anomalie d'intégrité. Voir verification-integrite.json AVANT de produire ce dossier.`,
    );
  }
  if (nbChainesContresignAnormales > 0) {
    avertissements.push(
      `⚠️ ${nbChainesContresignAnormales} chaîne${nbChainesContresignAnormales > 1 ? "s" : ""} de contresignatures présentent une anomalie d'intégrité. Voir verification-integrite.json AVANT de produire ce dossier.`,
    );
  }
  if (nbChainesPieceAnormales > 0) {
    // 🔴 2026-08-24 — la troisième famille, qui n'était vérifiée par rien. Une
    // convention ou une lettre de mission dont la chaîne de signatures est
    // rompue est plus grave qu'un émargement douteux : c'est l'engagement
    // contractuel lui-même qui n'est plus opposable.
    avertissements.push(
      `⚠️ ${nbChainesPieceAnormales} chaîne${nbChainesPieceAnormales > 1 ? "s" : ""} de signatures de pièces contractuelles présentent une anomalie d'intégrité. Voir verification-integrite.json AVANT de produire ce dossier.`,
    );
  }
  if (nbImagesAlterees > 0) {
    avertissements.push(
      `⚠️ ${nbImagesAlterees} image${nbImagesAlterees > 1 ? "s" : ""} de signature ne correspondent plus à leur condensat scellé (substitution ou absence sur R2). Voir « imagesAlterees » dans verification-integrite.json.`,
    );
  }
  if (nbEffaces > 0) {
    // Informationnel, PAS un avertissement : le dossier est COMPLET justement
    // parce qu'il inclut ces preuves conservées. On le dit à l'auditeur.
    index.push(
      `Dont ${nbEffaces} inscription${nbEffaces > 1 ? "s" : ""} sous droit à l'effacement RGPD — signatures conservées et vérifiées (art. 17 §3 b).`,
    );
  }

  // ── 2. Feuille d'émargement telle qu'elle serait tirée ──
  // `inclureEffaces=true` : le dossier d'audit conserve les inscriptions effacées
  // (nom anonymisé, signatures retenues art. 17 §3 b), cohérent avec la vérif ci-dessus.
  const feuille = await construireFeuillePdf(sessionId, true);
  if (feuille === null || feuille.journees.length === 0) {
    avertissements.push(
      "⚠️ Les journées de cette session ne sont pas déclarées : aucune feuille d'émargement conforme ne peut être produite (horaires réels manquants).",
    );
    index.push("Feuille d'émargement : IMPOSSIBLE — journées non déclarées.");
  } else {
    zip.file("feuille-emargement.json", JSON.stringify(feuille, null, 2));
    index.push(
      `Feuille d'émargement : ${feuille.journees.length} journée${feuille.journees.length > 1 ? "s" : ""}, ${feuille.totalSignatures} signature${feuille.totalSignatures > 1 ? "s" : ""}.`,
    );
  }

  // ── 2 bis. LE JOURNAL DES ENVOIS — la preuve de SOLLICITATION ────────────
  //
  // 🔴 2026-09-07 — elle manquait, et c'est la seule que l'indicateur 30 réclame
  // vraiment.
  //
  // L'indicateur 30 n'exige pas que le stagiaire RÉPONDE — on ne peut pas l'y
  // contraindre. Il exige que l'organisme ait DEMANDÉ, et relancé. Ce que
  // l'auditeur regarde, c'est donc la trace de la sollicitation.
  //
  // Or ce dossier ne portait que les PIÈCES et les signatures. La trace des
  // envois vivait ailleurs, dans un écran qu'il fallait filtrer à la main par
  // adresse — donc absente du paquet qu'on remet au certificateur. Un dossier
  // de preuves auquel il manque la preuve la plus demandée oblige à ouvrir la
  // console en séance, ce qui est exactement ce qu'un dossier doit éviter.
  //
  // ⚠️ Ce journal dit QUI a reçu QUOI et QUAND, jamais le contenu du message
  // (ni sujet, ni corps, ni variables) — l'en-tête du fichier le répète, pour
  // qu'un lecteur n'y cherche pas un archivage qu'il n'est pas.
  //
  // Filtré sur les entités de CETTE session (`entityId`), et non sur les
  // adresses : une même adresse peut servir deux dossiers dans l'année, et
  // mélanger deux sessions dans un dossier de preuves serait pire que ne rien
  // fournir.
  try {
    const idsSession = [
      sessionId,
      ...session.enrollments.map((e) => e.id),
      ...documents.map((d) => d.id),
    ];
    const envois = await prisma.emailLog.findMany({
      where: { entityId: { in: idsSession } },
      orderBy: { createdAt: "asc" },
      select: {
        createdAt: true,
        template: true,
        recipient: true,
        status: true,
        bounceType: true,
        entityType: true,
        entityId: true,
      },
    });

    const enTete = [
      "# Journal des envois — preuve de sollicitation",
      "",
      `Session ${session.numero} — ${session.titreSession}`,
      `Extrait le ${new Date().toLocaleString("fr-FR")}`,
      "",
      "Ce journal enregistre QUI a reçu QUOI et QUAND, ainsi que le résultat.",
      "Il ne contient PAS le contenu des messages : ni sujet, ni texte, ni variables.",
      "",
      "« Envoyé » signifie remis au serveur d'envoi sans erreur — pas nécessairement lu.",
      "",
      "date;gabarit;destinataire;statut;entite",
    ];
    const lignesCsv = envois.map((e) =>
      [
        e.createdAt.toISOString(),
        e.template,
        e.recipient,
        e.status === "bounced" && e.bounceType !== null ? `${e.status}:${e.bounceType}` : e.status,
        `${e.entityType ?? "—"}:${(e.entityId ?? "").slice(0, 8)}`,
      ].join(";"),
    );
    zip.file("journal-envois.csv", [...enTete, ...lignesCsv].join("\n"));
    index.push(
      envois.length === 0
        ? "Journal des envois : AUCUN envoi rattaché à cette session."
        : `Journal des envois : ${envois.length} envoi${envois.length > 1 ? "s" : ""} tracé${envois.length > 1 ? "s" : ""}.`,
    );
    if (envois.length === 0) {
      avertissements.push(
        "⚠️ Aucun envoi n'est rattaché à cette session : la preuve de sollicitation (ind. 30) est absente du dossier.",
      );
    }
  } catch {
    // Fail-soft : un journal illisible ne doit pas priver le certificateur des
    // pièces et des signatures, qui sont l'essentiel du dossier. Mais on le DIT,
    // sinon son absence se confondrait avec « aucun envoi ».
    avertissements.push(
      "⚠️ Le journal des envois n'a pas pu être lu : la preuve de sollicitation est absente de ce dossier, et ce n'est PAS un constat d'absence d'envoi.",
    );
  }

  // ── 2 ter. INDICATEUR 10 — la réponse aux besoins d'adaptation déclarés ──
  //
  // 🔴 2026-09-15 — le dossier ne disait rien, stagiaire par stagiaire, de ce que
  // l'organisme avait répondu à un besoin déclaré, ni quand. Même prédicat que
  // l'écran de session et l'alerte ; date lue au journal de l'unique écrivain.
  // Le détail déclaré (santé) n'est jamais chargé.
  try {
    const section = await sectionIndicateur10Session(session.enrollments, session);
    // Chantier QNC, L11 — donnée de santé : interrupteur allumé, les lignes
    // nominatives ne sont écrites que pour le RÉFÉRENT handicap. Le manque à
    // consigner reste dit (avertissement chiffré, sans nom).
    const lignesAdaptation =
      dossierActif && !lecteurEstReferentHandicap(lecteur.role)
        ? [section.lignes[0] ?? "", `  ${MENTION_RESERVE_REFERENT}`]
        : section.lignes;
    index.push("", ...lignesAdaptation);
    if (section.nbAConsigner > 0) {
      avertissements.push(
        `⚠️ ${section.nbAConsigner} besoin${section.nbAConsigner > 1 ? "s" : ""} d'adaptation déclaré${section.nbAConsigner > 1 ? "s" : ""} sans réponse de l'organisme consignée (indicateur 10). Consignez l'adaptation prévue, ou « aucune adaptation nécessaire » après échange, sur la fiche session.`,
      );
    }
  } catch {
    avertissements.push(
      "⚠️ La réponse aux besoins d'adaptation (indicateur 10) n'a pas pu être lue : elle est absente de ce dossier, et ce n'est PAS un constat d'absence de besoin.",
    );
  }

  // ── 3. Documents générés de la session ── (`r2Ok` déjà calculé plus haut)
  if (!r2Ok) {
    avertissements.push(
      "⚠️ Stockage R2 non configuré : aucun PDF n'est restituable. Le dossier ne contient que les registres.",
    );
  }

  let joints = 0;
  let vierges = 0;
  index.push("", `Documents (${documents.length}) :`);
  for (const doc of documents) {
    // Un modèle VIERGE n'est ni probant ni joint : nommé, jamais supprimé.
    if (dossierActif && motifModeleVierge(doc.type, doc.metadata) !== null) {
      index.push(`  [MODÈLE VIERGE — non joint, non probant] ${doc.type}/${doc.numero}`);
      vierges += 1;
      continue;
    }
    // Clé alignée sur l'écriture (`documents-service.ts` utilise l'année locale
    // au moment de la génération).
    const cle = documentPdfKey(doc);
    const buffer = r2Ok ? await getObjectBufferR2(cle) : null;
    if (buffer === null) {
      index.push(`  [ABSENT] ${doc.type}/${doc.numero}.pdf`);
      continue;
    }
    zip.file(`documents/${doc.type}/${doc.numero}.pdf`, buffer);
    // Une feuille d'émargement du registre est un INSTANTANÉ : l'index le dit à
    // côté de son nom, pour qu'on ne la lise pas comme l'état des signatures.
    // Date en heure de PARIS : en UTC, une pièce émise entre minuit et 2 h
    // reculerait d'un jour — la lecture « antidatée » à éviter.
    const mention =
      doc.type === "emargement"
        ? ` — instantané scellé du ${parisDateISO(doc.createdAt)}, signatures à cette date seulement : voir la feuille à jour`
        : "";
    index.push(`  [OK]     ${doc.type}/${doc.numero}.pdf (${buffer.byteLength} octets)${mention}`);
    joints += 1;
  }

  // ⚠️ La condition porte sur les pièces EN VIGUEUR, et c'est le point : une
  // session dont toutes les pièces sont annulées n'a plus rien à joindre. Faire
  // porter le chapeau au stockage enverrait chercher une panne qui n'existe pas.
  if (documents.length - vierges > 0 && joints === 0) {
    avertissements.push(
      `⚠️ ${documents.length} document${documents.length > 1 ? "s" : ""} en base mais AUCUN PDF joint — vérifiez le stockage R2.`,
    );
  }

  // ── 3 bis. Questionnaires REMPLIS de la session (dossier à 100 %) ──
  // Les PDF remplis (positionnement, satisfaction) de CETTE session seulement.
  if (dossierActif) {
    try {
      // Import tardif : les producteurs chargent le rendu PDF, inutile éteint.
      const [{ produirePiecesPositionnementRempli }, { produirePiecesSatisfactionRemplie }] =
        await Promise.all([
          import("@/server/qualiopi/positionnement/pieces-remplies"),
          import("@/server/qualiopi/satisfaction/pieces-remplies"),
        ]);
      const [positionnements, satisfactions] = await Promise.all([
        produirePiecesPositionnementRempli(sessionId),
        produirePiecesSatisfactionRemplie(sessionId),
      ]);
      const pieces = [...positionnements.pieces, ...satisfactions.pieces];
      index.push("", `Questionnaires remplis (${pieces.length}) :`);
      for (const p of pieces) {
        zip.file(`questionnaires-remplis/${p.chemin}`, p.buffer);
        index.push(
          `  [OK]     questionnaires-remplis/${p.chemin}${p.saisieOrganisme ? " (saisie par l'organisme)" : ""}`,
        );
      }
      for (const e of [...positionnements.echecs, ...satisfactions.echecs]) {
        avertissements.push(
          `⚠️ Questionnaire rempli non rendu (${e.chemin}) : ${e.motif}. Le dossier est incomplet sur ce point.`,
        );
        index.push(`  [ABSENT] questionnaires-remplis/${e.chemin}`);
      }
    } catch {
      avertissements.push(
        "⚠️ Les questionnaires remplis de la session n'ont pas pu être produits : ce n'est PAS un constat d'absence.",
      );
    }
  }

  // ── 3 ter. La feuille d'émargement À JOUR ──
  //
  // 🔴 X-documents-pdf-01 (audit initial 2026-09-14). La feuille du registre est
  // tirée AVANT la session — c'est l'usage : on l'imprime pour la faire signer.
  // Elle porte donc à vie « Signatures enregistrées au tirage : 0 », et c'était
  // la seule feuille en PDF de ce dossier : les signatures réelles n'y figuraient
  // qu'en JSON. L'auditrice ouvrait la pièce et voyait une feuille vierge.
  //
  // ➡️ Le tirage est celui de l'écran « Télécharger la feuille à jour » : même
  // chemin (`rendreTirageEmargementAJour`), même population, même PDF. Il est
  // DÉRIVÉ, jamais persisté ni numéroté, emprunte le numéro de la dernière
  // feuille qui fait foi, et le dit SUR LA PIÈCE : date et heure du tirage,
  // pièce d'origine et sa date d'émission. La pièce scellée reste jointe à côté,
  // intacte — régénérer la pièce aurait créé une seconde feuille concurrente.
  try {
    const tirage = await rendreTirageEmargementAJour(sessionId);
    if (tirage.ok) {
      const cheminTirage =
        tirage.numeroOrigine === null
          ? "emargement/emargement-a-jour.pdf"
          : `emargement/${tirage.numeroOrigine}-a-jour.pdf`;
      zip.file(`documents/${cheminTirage}`, tirage.buffer);
      index.push(
        `  [À JOUR] ${cheminTirage} — ${tirage.mention}. ${tirage.totalSignatures} signature${tirage.totalSignatures > 1 ? "s" : ""} enregistrée${tirage.totalSignatures > 1 ? "s" : ""}.`,
        "           Même rendu que l'écran « Télécharger la feuille à jour » : les inscriptions sous droit à l'effacement n'y figurent pas ; leurs signatures conservées (art. 17 §3 b) sont dans feuille-emargement.json et verification-integrite.json.",
      );
    } else {
      // Seul cas d'échec prévu : journées non déclarées — déjà signalé plus haut.
      index.push(`  [ABSENT] feuille d'émargement à jour — ${tirage.message}`);
    }
  } catch (err) {
    avertissements.push(
      `⚠️ Le tirage à jour de la feuille d'émargement n'a pas pu être produit (${err instanceof Error ? err.message : String(err)}). Une feuille du registre jointe n'est qu'un instantané : elle ne porte que les signatures recueillies à sa date.`,
    );
  }

  if (nbDocumentsHorsDossier > 0) {
    index.push("", lignePiecesHorsDossier(nbDocumentsHorsDossier));
  }

  // ── 3 bis. Pièces ANNULÉES — retirées, mais JAMAIS tues ──
  //
  // 🔴 Le retrait doit rester VISIBLE. Écarter la pièce sans le dire remplacerait
  // un mensonge (« [OK] ») par un silence : l'auditeur qui suit la série des
  // numéros trouverait un trou et n'aurait aucun moyen de savoir s'il s'agit
  // d'une annulation motivée ou d'une pièce escamotée. La trace la disculpe.
  //
  // ⚠️ Le PDF lui-même ne peut PAS porter le signal : il n'existe aucun filigrane
  // « ANNULÉ » dans le dépôt (`base-layout.tsx` ne connaît que COPIE et
  // SPÉCIMEN). Cette section de l'index — et le suffixe du nom de fichier au
  // téléchargement — sont les seuls marquages disponibles.
  const annulees = await prisma.documentGenere.findMany({
    where: { sessionId, annuleeAt: { not: null } },
    select: { id: true, numero: true, type: true, annuleeAt: true, annuleeMotif: true },
    orderBy: { annuleeAt: "asc" },
  });
  if (annulees.length > 0) {
    index.push("", `Pièces annulées, non jointes (${annulees.length}) :`);
    for (const a of annulees) {
      const quand = a.annuleeAt === null ? "date inconnue" : parisDateISO(a.annuleeAt);
      index.push(
        `  ${a.numero} (${a.type}) — ${a.annuleeMotif ?? "motif non renseigné"} — ${quand}`,
      );
    }
  }

  // ── 3 quater. ADR 0060 (D8) — « rien d'invisible » ──────────────────────
  //
  // 🔴 Un dossier clos qu'on a rouvert, corrigé puis refermé ne doit pas
  // ressembler à un dossier jamais touché. L'historique du verrou dit QUI a
  // rouvert, QUAND, POURQUOI, et ce qui a été fait pendant l'ouverture ; les
  // signatures révoquées sont NOMMÉES (elles étaient retirées de la chaîne sans
  // un mot) ; et l'origine de chaque réponse aux questionnaires est dite.
  //
  // ⚠️ Fail-soft, mais jamais muet : une section illisible lève un
  // avertissement qui dit que ce n'est PAS un constat d'absence.
  try {
    const [lu, evenements] = await Promise.all([
      chargerEtatVerrou(sessionId),
      lireEvenementsDossier(sessionId),
    ]);
    if (evenements === null) {
      avertissements.push(
        "⚠️ Le registre des réouvertures du dossier n'a pas pu être lu : ce n'est PAS un constat d'absence de réouverture.",
      );
    } else {
      const maintenant = new Date();
      const premiere = evenements.find((e) => e.type === "reouverture");
      // Le journal est cherché sur TOUS les objets du dossier (créneaux,
      // signatures, évaluations, questionnaires, relevés, incidents…) et sur le
      // marqueur des cibles supprimées — pas seulement session, inscriptions
      // et pièces : sinon une présence corrigée pendant l'ouverture passait
      // pour « aucune action ».
      const journal =
        premiere === undefined
          ? { actions: [], tronque: false }
          : await lireJournalSession({
              sessionId,
              depuis: premiere.createdAt,
              jusqua: maintenant,
            });
      const historique = sectionHistoriqueDossier({
        texteEtat: lu === null ? null : texteEtatVerrou(lu.etat),
        evenements,
        journal: journal.actions,
        journalTronque: journal.tronque,
        maintenant,
      });
      index.push("", ...historique.lignes);
      // 🔑 Un SIGNALEMENT, en tête de l'index — pas un avertissement : une
      // réouverture tracée ne rend pas le dossier incomplet. Versé dans
      // `avertissements`, il faisait afficher « Dossier INCOMPLET » à un
      // dossier rouvert, reclos et complet.
      const signalement = avertissementReouvertures(historique.nbReouvertures);
      if (signalement !== null) index.splice(3, 0, signalement, "");
    }
  } catch {
    avertissements.push(
      "⚠️ L'historique du verrou du dossier n'a pas pu être lu : ce n'est PAS un constat d'absence de réouverture.",
    );
  }

  try {
    const [emargements, contreseings, pieces] = await Promise.all([
      prisma.emargementSignature.findMany({
        where: { enrollment: { sessionId }, revokedAt: { not: null } },
        select: {
          signataireNom: true,
          signeAt: true,
          revokedAt: true,
          revokedMotif: true,
          revokedById: true,
        },
      }),
      prisma.emargementContresignature.findMany({
        where: { sessionId, revokedAt: { not: null } },
        select: {
          formateurNom: true,
          date: true,
          revokedAt: true,
          revokedMotif: true,
          revokedById: true,
        },
      }),
      prisma.documentSignature.findMany({
        where: { documentGenere: { sessionId }, revokedAt: { not: null } },
        select: {
          signataireNom: true,
          revokedAt: true,
          revokedMotif: true,
          revokedBy: { select: { name: true } },
          documentGenere: { select: { numero: true } },
        },
      }),
    ]);
    const idsAuteurs = [
      ...new Set(
        [...emargements, ...contreseings]
          .map((r) => r.revokedById)
          .filter((id): id is string => id !== null),
      ),
    ];
    const auteurs = new Map(
      (idsAuteurs.length === 0
        ? []
        : await prisma.adminUser.findMany({
            where: { id: { in: idsAuteurs } },
            select: { id: true, name: true },
          })
      ).map((a) => [a.id, a.name]),
    );
    const revoquees: SignatureRevoquee[] = [
      ...emargements.map((r) => ({
        famille: "émargement" as const,
        objet: `${r.signataireNom} — signée le ${parisDateISO(r.signeAt)}`,
        revokedAt: r.revokedAt as Date,
        motif: r.revokedMotif,
        auteur: r.revokedById === null ? null : (auteurs.get(r.revokedById) ?? null),
      })),
      ...contreseings.map((r) => ({
        famille: "contreseing formateur" as const,
        objet: `${r.formateurNom} — journée du ${parisDateISO(r.date)}`,
        revokedAt: r.revokedAt as Date,
        motif: r.revokedMotif,
        auteur: r.revokedById === null ? null : (auteurs.get(r.revokedById) ?? null),
      })),
      ...pieces.map((r) => ({
        famille: "pièce" as const,
        objet: `${r.documentGenere.numero} — ${r.signataireNom}`,
        revokedAt: r.revokedAt as Date,
        motif: r.revokedMotif,
        auteur: r.revokedBy?.name ?? null,
      })),
    ];
    index.push("", ...sectionSignaturesRevoquees(revoquees));
  } catch {
    avertissements.push(
      "⚠️ Les signatures révoquées n'ont pas pu être lues : ce n'est PAS un constat d'absence de révocation.",
    );
  }

  try {
    const repondus = await prisma.questionnaire.findMany({
      where: { enrollment: { sessionId }, reponduAt: { not: null } },
      select: { type: true, origineReponse: true },
    });
    index.push(
      "",
      ...sectionOrigineReponses(repondus.map((q) => ({ type: q.type, origine: q.origineReponse }))),
    );
  } catch {
    // Pendant l'heure qui suit la fusion, la colonne peut ne pas exister encore.
    avertissements.push(
      "⚠️ L'origine des réponses aux questionnaires n'a pas pu être lue : ce n'est PAS un constat de réponses du stagiaire.",
    );
  }

  // RGPD — le verrou ne bloque JAMAIS un effacement. Le marqueur d'effacement
  // (`Trainee.deletedAt`) est daté : le dossier le dit, inscription par
  // inscription, à côté des preuves conservées.
  const effaces = session.enrollments.filter((e) => e.trainee.deletedAt !== null);
  if (effaces.length > 0) {
    index.push(
      "",
      ...effaces.map(
        (e) =>
          `Stagiaire anonymisé le ${parisDateISO(e.trainee.deletedAt as Date)} (art. 17 §3 b), preuves conservées.`,
      ),
    );
  }

  // ── 4. CHANTIER QNC, L11 — le DOSSIER COMPLET ─────────────────────────────
  //
  // Tout ce qui concerne la session, rangé par destinataire, canal et date
  // (heure de Paris), avec le contenu des e-mails, les remises et relances,
  // les originaux remplacés étiquetés et les blocs Moyens, Réclamations et
  // Adaptation. Écrit par le MÊME rendu que l'onglet « Dossier » de la fiche
  // session : ce que montre l'écran est ce que contient ce dossier.
  let nbDocumentsRemplacees = 0;
  let dossierComplet = false;
  if (dossierActif) {
    try {
      const modele = await chargerDossierSession(sessionId, lecteur, { copiesEntieres: true });
      if (modele !== null) {
        const ecrit = await ecrireDossierComplet(zip, modele, (cle) =>
          r2Ok ? getObjectBufferR2(cle) : Promise.resolve(null),
        );
        dossierComplet = true;
        nbDocumentsRemplacees = modele.elements.filter(
          (e) => e.nature === "piece" && e.cheminPdf?.startsWith("documents/remplacees/") === true,
        ).length;
        index.push(
          "",
          `Dossier complet : dossier-complet/index.txt — classement par destinataire, canal et date (heure de Paris), contenu des e-mails compris.`,
          ...(nbDocumentsRemplacees > 0
            ? [
                `Pièces remplacées : ${nbDocumentsRemplacees}, gardées sous documents/remplacees/ et étiquetées « remplacée par … » — hors de tout compteur.`,
              ]
            : []),
        );
        avertissements.push(...modele.avertissements);
        if (ecrit.absents.length > 0) {
          avertissements.push(
            `⚠️ ${ecrit.absents.length} fichier${ecrit.absents.length > 1 ? "s" : ""} du dossier complet introuvable${ecrit.absents.length > 1 ? "s" : ""} au stockage : voir la fin de dossier-complet/index.txt.`,
          );
        }
      }
    } catch {
      avertissements.push(
        "⚠️ Le dossier complet (destinataire, canal, date) n'a pas pu être produit : ce n'est PAS un constat d'absence.",
      );
    }
  }

  const incomplet = avertissements.length > 0;
  if (incomplet) {
    index.push("", "AVERTISSEMENTS :", ...avertissements.map((a) => `  ${a}`));
  }
  zip.file("index.txt", index.join("\n"));

  const base64 = await zip.generateAsync({ type: "base64", compression: "DEFLATE" });
  return {
    base64,
    // Le numéro de session dans le nom du fichier : c'est tout l'objet de ce
    // dossier, qu'on puisse le retrouver sans l'ouvrir.
    filename: `dossier-session-${session.numero}`,
    incomplet,
    nbDocuments: enVigueur.length,
    nbDocumentsJoints: joints,
    nbDocumentsHorsDossier,
    nbDocumentsAnnulees: annulees.length,
    nbChainesAnormales,
    nbChainesContresignAnormales,
    nbDocumentsRemplacees,
    dossierComplet,
    avertissements,
  };
}

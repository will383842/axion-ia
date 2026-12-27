/**
 * Réseau d'apporteurs — les DOCUMENTS JOINTS aux e-mails de l'apporteur (2026-11-25).
 *
 * Trois envois portent une pièce :
 *   · l'accusé de signature (« dossier bien reçu ») : le contrat que l'apporteur vient de signer ;
 *   · l'e-mail « contrat signé » (contresignature) et son renvoi : le contrat des deux parties,
 *     plus les documents ANNEXES déclarés ici (quatre aujourd'hui : fiche des commissions, livret,
 *     guide de démarrage, fiche Loi IA).
 *
 * 🔑 Le worker d'e-mails REFUSE d'envoyer quand une pièce EXIGÉE est introuvable sur R2
 * (`resoudrePiecesJointes`, fail-hard, puis nouvelles tentatives). On ne lui demande donc QUE ce
 * qui existe : chaque objet est vérifié (`HEAD`) avant d'être mis dans la liste. Un document
 * absent, vide, trop lourd, ou un stockage en panne : la pièce n'est pas jointe, c'est
 * journalisé, et l'e-mail part quand même. Seul le contrat contresigné reste TOUJOURS exigé :
 * son e-mail dit « en pièce jointe », il ne part pas sans lui.
 *
 * 🔑 Relecture de la PR #2255 (I2) : entre ce `HEAD` et l'envoi il peut se passer des heures
 * (file en pause, e-mail à valider, job rejoué). Les annexes et le contrat de l'accusé sont donc
 * marqués `facultative` : si l'objet a disparu ou grossi entre-temps, le worker envoie sans lui,
 * le journalise et le signale. Un worker plus ancien ignore ce champ et garde son comportement
 * d'avant (il exige toutes les pièces) : rien ne casse dans la fenêtre app/worker.
 *
 * 🔒 La fiche, le livret, le GUIDE DE DÉMARRAGE et la FICHE LOI IA ne sont PAS dans le dépôt
 * (public, ils portent des montants) : ils sont déposés UNE fois sur R2 à la main
 * (`deposer-document-joint.ts`), à la clé déclarée ci-dessous. Absent de R2 : la pièce n'est pas
 * jointe, l'e-mail part sans elle, une alerte est journalisée (console + Sentry). Jamais de dépôt
 * automatique.
 *
 * ⚠️ Aucun `server-only` ici : le script de dépôt (tsx, hors Next) lit ces déclarations.
 * ⚠️ Journaux sans donnée personnelle : jamais la clé d'un contrat (elle porte l'identifiant du
 * dossier), seulement l'identifiant d'un document annexe.
 */

import { enteteObjetR2, isR2Configured } from "@/lib/r2-storage";

import { lireCleVersionnee, versionCourante } from "./annexes-versions";
import {
  CLE_R2_FICHE_COMMISSIONS,
  CLE_R2_FICHE_LOI_IA,
  CLE_R2_GUIDE,
  CLE_R2_LIVRET,
  PREFIXE_DOCUMENTS_APPORTEURS,
} from "./documents-prives";
import { LIBELLES_ANNEXES } from "./documents-annexes-libelles";
import { NOM_FICHIER_GUIDE } from "./guide-demarrage";
import { signalerErreurReseau } from "./signaler";

/** Une pièce jointe telle que la file d'e-mails l'attend : jamais de binaire, la clé R2. */
export interface PieceJointe {
  filename: string;
  r2Key: string;
  contentType: string;
  /** Pièce que l'e-mail ne promet pas : introuvable à l'envoi, il part sans elle (worker). */
  facultative?: true;
}

/** Un document annexe : le même fichier pour tous les apporteurs, à une clé R2 fixe. */
export interface DocumentAnnexe {
  /** Identifiant stable (script de dépôt, journaux). */
  id: string;
  /** Nom du fichier montré au destinataire. */
  nomFichier: string;
  /** Clé R2 fixe : déposer un nouveau fichier à cette clé remplace le document. */
  cleR2: string;
  /** Nom du document dans les messages de la CONSOLE (jamais montré à l'apporteur). */
  libelleConsole: string;
  /**
   * `false` quand le registre des versions (`documents_annexes_versions`) n'accepte pas encore cet
   * identifiant : le document vit alors à sa SEULE clé fixe (déposé, joint, remplacé au même
   * endroit), sans version enregistrée ni remise tracée. `true` : comportement d'origine.
   */
  versionnee: boolean;
}

export { PREFIXE_DOCUMENTS_APPORTEURS };

export const DOCUMENTS_ANNEXES = [
  {
    id: "fiche-commissions",
    nomFichier: "Fiche-des-commissions-Axion-IA.com.pdf",
    cleR2: CLE_R2_FICHE_COMMISSIONS,
    libelleConsole: LIBELLES_ANNEXES["fiche-commissions"],
    versionnee: true,
  },
  {
    id: "livret",
    nomFichier: "Livret-apporteur-Axion-IA.com.pdf",
    cleR2: CLE_R2_LIVRET,
    libelleConsole: LIBELLES_ANNEXES.livret,
    versionnee: true,
  },
  {
    id: "guide-demarrage",
    nomFichier: NOM_FICHIER_GUIDE,
    cleR2: CLE_R2_GUIDE,
    libelleConsole: LIBELLES_ANNEXES["guide-demarrage"],
    versionnee: true,
  },
  {
    id: "fiche-loi-ia",
    nomFichier: "Fiche-Loi-IA-Axion-IA.com.pdf",
    cleR2: CLE_R2_FICHE_LOI_IA,
    libelleConsole: LIBELLES_ANNEXES["fiche-loi-ia"],
    // Versionnée dans les tables `documents_envoyes_*` (migration `20261206110000`), le CHECK figé des
    // tables d'origine ne l'acceptant pas. Tant que la migration n'est pas passée, ou qu'aucune version
    // n'est déposée, l'envoi retombe sur la clé fixe ci-dessus (voir `annexes-versions.ts`).
    // `as boolean` : le type reste large, les lecteurs gardent leur branche « clé fixe seule ».
    versionnee: true as boolean,
  },
] as const satisfies readonly DocumentAnnexe[];

/** Nom du contrat signé des deux parties (e-mail « contrat signé » et son renvoi). */
/**
 * Un nom lu dans le journal des e-mails désigne-t-il ce fichier ? Les envois d'avant gardent
 * l'ancien nom, sans « .com ».
 */
export function memeFichierJoint(nomJournal: string, nomActuel: string): boolean {
  return nomJournal === nomActuel || nomJournal === nomActuel.replace("Axion-IA.com", "Axion-IA");
}

export const NOM_CONTRAT_SIGNE = "Contrat-apporteur-Axion-IA.com.pdf";

/** Nom du contrat signé par l'apporteur seul (accusé de signature), avant contresignature. */
export const NOM_CONTRAT_APPORTEUR = "Contrat-apporteur-Axion-IA.com-signe-par-vous.pdf";

/**
 * Poids cumulé maximal des pièces d'un e-mail, en octets bruts. Doit rester ≤ au plafond du
 * worker (`TAILLE_MAX_PJ_OCTETS`, 10 Mo), qui REFUSE tout l'e-mail au-delà : on garde 2 Mo de
 * marge. Verrouillé par `__tests__/documents-joints.spec.ts`.
 */
export const TAILLE_MAX_PIECES_OCTETS = 8 * 1_048_576;

const PDF = "application/pdf";

/**
 * Délai maximal d'un `HEAD` (relecture de la PR #2255) : le client S3 n'en a pas, et jusqu'à
 * trois `HEAD` précèdent une contresignature. Au-delà, la pièce est traitée comme illisible.
 */
export const DELAI_ENTETE_MS = 5_000;

async function enteteDansLeDelai(cle: string): ReturnType<typeof enteteObjetR2> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      enteteObjetR2(cle),
      new Promise<never>((_, refuser) => {
        minuterie = setTimeout(() => refuser(new Error("délai dépassé")), DELAI_ENTETE_MS);
      }),
    ]);
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Taille de l'objet s'il est joignable, sinon `null`. Ne lève jamais. `libelle` est ce qui
 * s'écrit au journal : jamais une clé de contrat.
 */
async function tailleSiJoignable(
  cle: string,
  libelle: string,
  signalerAbsence = false,
): Promise<number | null> {
  try {
    if (!isR2Configured()) return null;
    const entete = await enteteDansLeDelai(cle);
    if (!entete) {
      console.warn(`[apporteurs-documents] ${libelle} : absent de R2, non joint`);
      if (signalerAbsence) {
        signalerErreurReseau(
          "documents joints : annexe absente de R2",
          new Error(`${libelle} absent du stockage privé, e-mail envoyé sans cette pièce`),
        );
      }
      return null;
    }
    if (entete.taille <= 0) {
      console.warn(`[apporteurs-documents] ${libelle} : fichier vide sur R2, non joint`);
      return null;
    }
    return entete.taille;
  } catch (err) {
    console.warn(`[apporteurs-documents] ${libelle} : R2 indisponible, non joint`);
    signalerErreurReseau(`documents joints : ${libelle} illisible sur R2`, err);
    return null;
  }
}

/** Ce que l'envoi ferait d'une annexe : la joindre, constater son absence, ou la laisser pour le poids. */
export interface EtatAnnexe {
  doc: DocumentAnnexe;
  /** Clé R2 réellement lue (version courante ou clé fixe) : ne quitte JAMAIS le serveur. */
  cleR2: string;
  etat: "presente" | "absente" | "trop_lourde";
  /** Taille en octets quand l'objet existe (présent ou trop lourd), sinon `null`. */
  taille: number | null;
}

/**
 * LA décision de l'envoi, annexe par annexe, dans l'ordre de `DOCUMENTS_ANNEXES` : présente (jointe),
 * absente ou illisible (non jointe), trop lourde pour le poids restant (non jointe). Une seule
 * source : l'envoi réel (`documentsAnnexesAJoindre`) ET l'aperçu de la console la lisent ici.
 * `signalerAbsence: false` pour un aperçu (pas d'alerte Sentry pour une simple consultation).
 *
 * @param octetsDejaPris — poids des pièces déjà dans l'e-mail (le contrat).
 */
export async function etatDesAnnexes(
  octetsDejaPris = 0,
  signalerAbsence = true,
  /**
   * Ne lire que ces documents (ordre de `DOCUMENTS_ANNEXES`). Absent : les quatre, comme avant.
   * Sert à l'e-mail « après notre échange », qui ne joint que la fiche des commissions et la
   * fiche Loi IA : les autres ne comptent ni dans le poids ni en lectures R2.
   */
  ids?: readonly string[],
  /** La fiche des commissions du destinataire (`cleFicheDuDossier`) ; `null` : ne pas la joindre. Absent : la courante. */
  cleFiche?: string | null,
): Promise<EtatAnnexe[]> {
  const etats: EtatAnnexe[] = [];
  let cumul = octetsDejaPris;
  for (const doc of DOCUMENTS_ANNEXES) {
    if (ids && !ids.includes(doc.id)) continue;
    const libelle = `document « ${doc.id} »`;
    // Point 11 : la version courante (clé immuable) ; à défaut, l'ancienne clé fixe. Un document
    // que le registre n'accepte pas n'a QUE sa clé fixe : on n'interroge pas la table pour lui.
    const imposee = doc.id === "fiche-commissions" ? cleFiche : undefined;
    if (imposee === null) {
      etats.push({ doc, cleR2: doc.cleR2, etat: "absente", taille: null });
      continue;
    }
    const cleR2 =
      imposee ??
      (doc.versionnee === false
        ? doc.cleR2
        : ((await versionCourante(doc.id))?.cleR2 ?? doc.cleR2));
    const taille = await tailleSiJoignable(cleR2, libelle, signalerAbsence);
    if (taille === null) {
      etats.push({ doc, cleR2, etat: "absente", taille: null });
      continue;
    }
    if (cumul + taille > TAILLE_MAX_PIECES_OCTETS) {
      console.warn(`[apporteurs-documents] ${libelle} : trop lourd pour cet e-mail, non joint`);
      etats.push({ doc, cleR2, etat: "trop_lourde", taille });
      continue;
    }
    cumul += taille;
    etats.push({ doc, cleR2, etat: "presente", taille });
  }
  return etats;
}

/**
 * Les documents annexes à joindre : seulement ceux qui existent sur R2 et tiennent dans le
 * poids restant. Absence ou panne : liste plus courte (ou vide), jamais d'erreur.
 *
 * @param octetsDejaPris — poids des pièces déjà dans l'e-mail (le contrat).
 */
export async function documentsAnnexesAJoindre(
  octetsDejaPris = 0,
  cleFiche?: string | null,
): Promise<PieceJointe[]> {
  return (await etatDesAnnexes(octetsDejaPris, true, undefined, cleFiche))
    .filter((e) => e.etat === "presente")
    .map((e) => ({
      filename: e.doc.nomFichier,
      r2Key: e.cleR2,
      contentType: PDF,
      facultative: true as const,
    }));
}

/** Taille du contrat signé s'il est lisible sur le stockage, sinon `null`. Ne lève jamais. */
export function tailleDuContratSigne(cleContrat: string): Promise<number | null> {
  return tailleSiJoignable(cleContrat, "contrat signé des deux parties");
}

/**
 * Pièces de l'e-mail « contrat signé » (contresignature et renvoi) : le contrat des deux
 * parties, TOUJOURS, puis les annexes présentes sur R2. Si le contrat lui-même n'est pas
 * lisible à cet instant, il part seul dans la liste : le worker réessaiera, comme avant.
 */
export async function piecesDuContratSigne(
  cleContrat: string,
  cleFiche?: string | null,
): Promise<PieceJointe[]> {
  const contrat: PieceJointe = { filename: NOM_CONTRAT_SIGNE, r2Key: cleContrat, contentType: PDF };
  const taille = await tailleSiJoignable(cleContrat, "contrat signé des deux parties");
  if (taille === null) return [contrat];
  return [contrat, ...(await documentsAnnexesAJoindre(taille, cleFiche))];
}

/**
 * Pièce de l'accusé de signature : le contrat que l'apporteur vient de signer, s'il est lisible
 * sur R2. Sinon liste vide : l'accusé part sans pièce, comme avant. Le texte de l'accusé ne
 * promet aucune pièce : elle est FACULTATIVE, une panne de R2 à l'envoi ne retient pas l'accusé.
 */
export async function pieceContratDeLAccuse(cleContrat: string): Promise<PieceJointe[]> {
  const taille = await tailleSiJoignable(cleContrat, "contrat signé par l'apporteur");
  if (taille === null || taille > TAILLE_MAX_PIECES_OCTETS) return [];
  return [
    { filename: NOM_CONTRAT_APPORTEUR, r2Key: cleContrat, contentType: PDF, facultative: true },
  ];
}

/**
 * Les annexes d'un e-mail qui porte le LIEN du contrat à signer (lien du dossier, rappels,
 * « Retenu »), avant toute signature : il n'y a pas encore de contrat signé à joindre.
 * `payload` est le champ FACULTATIF `annexesJointes` (identifiants des annexes réellement
 * jointes) que le gabarit lit pour écrire sa phrase ; absent si aucune pièce. Un worker plus
 * ancien l'ignore. Ne lève jamais.
 */
export async function annexesDeLEnvoiDuLien(): Promise<{
  attachments: PieceJointe[];
  payload: { annexesJointes?: string[] };
}> {
  const attachments = await documentsAnnexesAJoindre();
  const ids = idsAnnexesJointes(attachments);
  return { attachments, payload: ids.length > 0 ? { annexesJointes: ids } : {} };
}

/** Identifiants (dans l'ordre de `DOCUMENTS_ANNEXES`) des annexes présentes dans ces pièces. */
export function idsAnnexesJointes(pieces: readonly PieceJointe[]): string[] {
  return DOCUMENTS_ANNEXES.filter((d) => pieces.some((p) => estPieceDe(d, p.r2Key))).map(
    (d) => d.id,
  );
}

/** Une pièce est celle d'une annexe si elle porte sa clé fixe OU l'une de ses clés versionnées. */
function estPieceDe(doc: DocumentAnnexe, cle: string): boolean {
  return cle === doc.cleR2 || lireCleVersionnee(cle)?.documentId === doc.id;
}

const enListe = (noms: readonly string[]): string =>
  noms.length <= 1 ? noms.join("") : `${noms.slice(0, -1).join(", ")} et ${noms.at(-1)}`;

/**
 * Ce que la CONSOLE dit des pièces de l'e-mail « contrat signé » au moment de la mise en file
 * (relecture de la PR #2255, I3) : quelles annexes y sont, lesquelles n'y sont pas. Sans cela,
 * « envoyé » se lisait « avec la fiche des commissions » même quand elle manquait. Ce qui est
 * réellement parti se relit ensuite dans « E-mails envoyés » (noms et empreintes des pièces).
 */
export function bilanDesPieces(pieces: readonly PieceJointe[]): string {
  const jointe = (d: DocumentAnnexe) => pieces.some((p) => estPieceDe(d, p.r2Key));
  const jointes = DOCUMENTS_ANNEXES.filter(jointe).map((d) => d.libelleConsole);
  const absentes = DOCUMENTS_ANNEXES.filter((d) => !jointe(d)).map((d) => d.libelleConsole);
  const debut =
    jointes.length === 0
      ? "Pièce jointe : le contrat seul."
      : `Pièces jointes : ${enListe(["le contrat", ...jointes])}.`;
  if (absentes.length === 0) return debut;
  const non =
    absentes.length === 1
      ? "Non joint (absent ou illisible sur le stockage)"
      : "Non joints (absents ou illisibles sur le stockage)";
  return `${debut} ${non} : ${enListe(absentes)}.`;
}

/**
 * Réseau d'apporteurs — l'onglet « Documents envoyés aux apporteurs » de la console : l'état des
 * quatre documents joints aux e-mails (fiche des commissions, livret, guide de démarrage, fiche
 * Loi IA) et leur REMPLACEMENT.
 *
 * 🔑 Aucune logique de dépôt recopiée : remplacer = `deposerVersionAnnexe` (annexes-versions.ts),
 * le mécanisme du script `deposer-document-joint.ts` (nouvelle version à clé immuable, ancienne clé
 * fixe réécrite). La fiche Loi IA, non versionnée, est remplacée à sa clé fixe, l'ancien fichier
 * étant gardé sous `documents-apporteurs/archives/`. Les clés de stockage ne quittent jamais le serveur.
 *
 * ⚠️ Aucun `server-only` : les tests lisent ce module (Prisma et R2 y sont simulés).
 * ⚠️ Journaux sans donnée personnelle : identifiants de document et empreintes seulement.
 */

import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { enteteObjetR2, getObjectBufferR2, isR2Configured, uploadToR2 } from "@/lib/r2-storage";
import { verifierAuDepot } from "@/server/careers/cv-storage";
import { signalerAccepteSansControle } from "@/server/securite/alertes-fichiers";

import {
  deposerVersionAnnexe,
  estDuRegistreEtendu,
  listerVersions,
  type LigneVersion,
} from "./annexes-versions";
import {
  DOCUMENTS_ANNEXES,
  PREFIXE_DOCUMENTS_APPORTEURS,
  TAILLE_MAX_PIECES_OCTETS,
  etatDesAnnexes,
} from "./documents-joints";
import { RESERVE_CONTRAT_OCTETS } from "./pieces-apercu";
import { signalerErreurReseau } from "./signaler";
import { nomComplet } from "./signalements-presentation";

export interface VersionAffichee {
  /** Numéro d'ordre de dépôt : 1 = la plus ancienne. */
  numero: number;
  sha256: string;
  taille: number;
  deposeLe: Date;
  retiree: boolean;
  courante: boolean;
  /** D'où vient le dépôt : la console, le script de dépôt, ou la reprise de l'ancien fichier. */
  origine: "console" | "script" | "reprise";
  /** Les apporteurs à qui cette version a été jointe (un envoi mis en file), du plus récent au plus ancien. */
  recus: RemiseAffichee[];
}

export interface RemiseAffichee {
  apporteurId: string;
  /** « Prénom Nom », pour la console (jamais montré hors console). */
  nom: string;
  dernierEnvoi: Date;
  /** Texte clair : « Contrat signé », « Renvoi du contrat », « Lien du dossier ». */
  quand: string;
}

export interface DocumentAnnexeAffiche {
  id: string;
  /** Nom lisible, pour un dirigeant (« Fiche des commissions »). */
  nom: string;
  nomFichier: string;
  versionne: boolean;
  /** Présent sur le stockage (la version courante, ou le fichier à clé fixe). */
  present: boolean;
  taille: number | null;
  /** Date de dépôt de la version courante ; `null` sans version enregistrée. */
  deposeLe: Date | null;
  /** Numéro de la version courante ; `null` sans version enregistrée. */
  versionCourante: number | null;
  historique: VersionAffichee[];
  /** Le stockage ne répond pas : « présent » est alors inconnu, pas « absent ». */
  stockageIndisponible: boolean;
}

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** Nom lisible d'un document : « la fiche des commissions » → « Fiche des commissions ». */
export function nomDuDocument(libelleConsole: string): string {
  return majuscule(libelleConsole.replace(/^(le|la|les|l')\s*/i, ""));
}

const tableAbsente = (err: unknown): boolean =>
  !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";

async function versionsDe(documentId: string): Promise<LigneVersion[]> {
  try {
    return await listerVersions(documentId);
  } catch (err) {
    if (!tableAbsente(err)) signalerErreurReseau("documents annexes : lecture des versions", err);
    return [];
  }
}

const QUAND: Record<string, string> = {
  contrat_signe: "Contrat signé",
  renvoi_contrat: "Renvoi du contrat",
  lien_dossier: "Lien du dossier",
};

const origineDuDepot = (deposePar: string | null): VersionAffichee["origine"] =>
  deposePar?.startsWith("console:")
    ? "console"
    : deposePar === DEPOSE_PAR_REPRISE
      ? "reprise"
      : "script";

/** Marque du dépôt qui reprend l'ancien fichier à clé fixe comme première version. */
export const DEPOSE_PAR_REPRISE = "reprise-ancien-fichier";

/** Nom en clair pour la console ; une ligne illisible ne vide pas la liste (et rien n'est journalisé). */
function nomLisible(prenom: string, nom: string): string {
  try {
    return nomComplet(prenom, nom);
  } catch {
    return "Nom illisible";
  }
}

/**
 * Qui a reçu quelle version : empreinte de version → apporteurs (un par apporteur, son envoi le plus récent).
 * Ne lève jamais : table absente ou base en panne, personne n'est listé.
 */
async function remisParVersion(documentId: string): Promise<Map<string, RemiseAffichee[]>> {
  const parVersion = new Map<string, RemiseAffichee[]>();
  try {
    const requete = {
      where: { documentId },
      orderBy: { remisAt: "desc" as const },
      take: 2000,
      select: { apporteurId: true, versionSha256: true, contexte: true, remisAt: true },
    };
    const lignes = estDuRegistreEtendu(documentId)
      ? await prisma.documentEnvoyeRemis.findMany(requete)
      : await prisma.apporteurDocumentRemis.findMany(requete);
    if (lignes.length === 0) return parVersion;
    const ids = [...new Set(lignes.map((l) => l.apporteurId))];
    const gens = await prisma.apporteurReseau.findMany({
      where: { id: { in: ids } },
      select: { id: true, prenom: true, nom: true },
    });
    const noms = new Map(gens.map((g) => [g.id, nomLisible(g.prenom, g.nom)]));
    const vus = new Set<string>();
    for (const l of lignes) {
      const cle = `${l.versionSha256}:${l.apporteurId}`;
      if (vus.has(cle)) continue;
      vus.add(cle);
      const liste = parVersion.get(l.versionSha256) ?? [];
      liste.push({
        apporteurId: l.apporteurId,
        nom: noms.get(l.apporteurId) ?? "Apporteur supprimé",
        dernierEnvoi: l.remisAt,
        quand: QUAND[l.contexte] ?? l.contexte,
      });
      parVersion.set(l.versionSha256, liste);
    }
  } catch (err) {
    if (!tableAbsente(err)) signalerErreurReseau("documents annexes : lecture des remises", err);
  }
  return parVersion;
}

/** L'état des quatre documents, tel que la page le montre. Ne lève jamais. */
export async function lireDocumentsAnnexes(): Promise<DocumentAnnexeAffiche[]> {
  const configure = isR2Configured();
  return Promise.all(
    DOCUMENTS_ANNEXES.map(async (doc): Promise<DocumentAnnexeAffiche> => {
      const versions = doc.versionnee ? await versionsDe(doc.id) : [];
      const recus = doc.versionnee
        ? await remisParVersion(doc.id)
        : new Map<string, RemiseAffichee[]>();
      const courante = [...versions].reverse().find((v) => v.retireeAt === null) ?? null;
      const cle = courante?.cleR2 ?? doc.cleR2;
      let taille: number | null = null;
      let indisponible = !configure;
      if (configure) {
        try {
          const entete = await enteteObjetR2(cle);
          taille = entete && entete.taille > 0 ? entete.taille : null;
        } catch {
          indisponible = true;
        }
      }
      return {
        id: doc.id,
        nom: nomDuDocument(doc.libelleConsole),
        nomFichier: doc.nomFichier,
        versionne: doc.versionnee,
        present: taille !== null,
        taille,
        deposeLe: courante?.deposeAt ?? null,
        versionCourante: courante ? versions.indexOf(courante) + 1 : null,
        stockageIndisponible: indisponible,
        historique: versions
          .map((v, i) => ({
            numero: i + 1,
            sha256: v.sha256,
            taille: v.taille,
            deposeLe: v.deposeAt,
            retiree: v.retireeAt !== null,
            courante: v === courante,
            origine: origineDuDepot(v.deposePar),
            recus: recus.get(v.sha256) ?? [],
          }))
          .reverse(),
      };
    }),
  );
}

/**
 * La clé à servir pour « Voir / télécharger » : la version courante (ou une version précise de
 * l'historique, par son empreinte), sinon la clé fixe. `null` : document ou version inconnus.
 */
export async function cleAServir(
  documentId: string,
  sha256?: string | null,
): Promise<{ cle: string; nomFichier: string } | null> {
  const doc = DOCUMENTS_ANNEXES.find((d) => d.id === documentId);
  if (!doc) return null;
  if (sha256) {
    if (!/^[0-9a-f]{64}$/.test(sha256) || !doc.versionnee) return null;
    const v = (await versionsDe(documentId)).find((x) => x.sha256 === sha256);
    return v ? { cle: v.cleR2, nomFichier: doc.nomFichier } : null;
  }
  const courante = doc.versionnee
    ? [...(await versionsDe(documentId))].reverse().find((v) => v.retireeAt === null)
    : undefined;
  return { cle: courante?.cleR2 ?? doc.cleR2, nomFichier: doc.nomFichier };
}

export type ResultatRemplacement = { ok: true; message: string } | { ok: false; message: string };

/** Plafond d'un seul fichier : ce que l'e-mail peut porter, moins la place du contrat. */
export const TAILLE_MAX_DOCUMENT_OCTETS = TAILLE_MAX_PIECES_OCTETS - RESERVE_CONTRAT_OCTETS;

const mo = (n: number): string => `${(n / 1_048_576).toFixed(1).replace(".", ",")} Mo`;

const RIEN_CHANGE = "Rien n'a été changé.";

/**
 * Archive l'ancien contenu de la clé fixe avant qu'elle soit réécrite. Lève si le stockage ne répond
 * pas (hors 404) : l'appelant répond alors « rien n'a été changé ».
 */
async function archiverAvantEcrasement(
  doc: { id: string; cleR2: string; versionnee: boolean },
  nouveau: Buffer,
): Promise<ResultatRemplacement> {
  const entete = await enteteObjetR2(doc.cleR2);
  if (!entete || entete.taille === 0) return { ok: true, message: "" };
  const ancien = await getObjectBufferR2(doc.cleR2);
  if (!ancien || ancien.byteLength !== entete.taille)
    return {
      ok: false,
      message: `L'ancien fichier n'a pas pu être relu pour être gardé. ${RIEN_CHANGE}`,
    };
  const shaAncien = createHash("sha256").update(ancien).digest("hex");
  if (shaAncien === createHash("sha256").update(nouveau).digest("hex"))
    return { ok: true, message: "" };
  if (doc.versionnee && (await versionsDe(doc.id)).some((v) => v.sha256 === shaAncien))
    return { ok: true, message: "" };
  const cleArchive = `${PREFIXE_DOCUMENTS_APPORTEURS}archives/${doc.id}-${new Date().toISOString().replace(/[:.]/g, "-")}-${shaAncien.slice(0, 16)}.pdf`;
  await uploadToR2(cleArchive, ancien, "application/pdf", { sha256: shaAncien });
  const relu = await enteteObjetR2(cleArchive);
  if (!relu || relu.taille !== ancien.byteLength)
    return {
      ok: false,
      message: `L'archive de l'ancien fichier n'a pas pu être vérifiée. ${RIEN_CHANGE}`,
    };
  // Document versionné sans aucune version enregistrée : le fichier qui partait jusqu'ici devient sa
  // première version (téléchargeable et daté dans l'historique), une fois archivé et vérifié.
  if (
    doc.versionnee &&
    ancien.subarray(0, 5).toString("latin1") === "%PDF-" &&
    (await versionsDe(doc.id)).length === 0
  )
    await deposerVersionAnnexe(doc, ancien, { deposePar: DEPOSE_PAR_REPRISE });
  return { ok: true, message: "" };
}

/**
 * Remplace un document par un nouveau PDF (contrôle du type et de la taille, puis le mécanisme de
 * dépôt existant). La garde d'accès est faite par l'appelant (action serveur).
 */
export async function remplacerDocumentAnnexe(input: {
  documentId: string;
  contenu: Buffer;
  type: string;
  nomFichier: string;
  deposePar: string;
}): Promise<ResultatRemplacement> {
  const doc = DOCUMENTS_ANNEXES.find((d) => d.id === input.documentId);
  if (!doc) return { ok: false, message: "Document inconnu." };
  const pdf = input.contenu;
  if (pdf.byteLength === 0) return { ok: false, message: "Le fichier est vide." };
  const nomPdf = /\.pdf$/i.test(input.nomFichier);
  if ((input.type !== "application/pdf" && input.type !== "") || !nomPdf)
    return { ok: false, message: "Seul un fichier PDF est accepté." };
  if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-")
    return { ok: false, message: "Ce fichier n'est pas un vrai PDF : il a été refusé." };
  if (pdf.byteLength > TAILLE_MAX_DOCUMENT_OCTETS)
    return {
      ok: false,
      message: `Ce fichier est trop lourd (${mo(pdf.byteLength)}) : au plus ${mo(TAILLE_MAX_DOCUMENT_OCTETS)}. Allégez le PDF.`,
    };
  if (!isR2Configured())
    return { ok: false, message: "Le stockage n'est pas disponible : réessayez plus tard." };

  try {
    // Le cumul des documents doit tenir dans un seul e-mail (le contrat s'y ajoute).
    const autres = (await etatDesAnnexes(0, false))
      .filter((e) => e.doc.id !== doc.id)
      .reduce((somme, e) => somme + (e.taille ?? 0), 0);
    if (autres + pdf.byteLength + RESERVE_CONTRAT_OCTETS > TAILLE_MAX_PIECES_OCTETS)
      return {
        ok: false,
        message: `Avec les autres documents, ce fichier ferait un e-mail trop lourd (${mo(autres + pdf.byteLength)} de documents, au plus ${mo(TAILLE_MAX_DOCUMENT_OCTETS)}). Allégez le PDF.`,
      };

    // Ce fichier part par e-mail : contrôlé avant que quoi que ce soit ne soit écrit.
    const controle = await verifierAuDepot(pdf, "document joint aux apporteurs");
    if (controle === "infecte")
      return {
        ok: false,
        message: `L'antivirus a refusé ce fichier : il n'a pas été enregistré. ${RIEN_CHANGE}`,
      };

    // Jamais de fichier perdu : le contenu actuel de la clé fixe est archivé, relu et vérifié AVANT
    // d'être réécrit, sauf s'il est déjà conservé (version connue) ou identique au nouveau fichier.
    const garde = await archiverAvantEcrasement(doc, pdf);
    if (!garde.ok) return garde;
    const depot = await deposerVersionAnnexe(doc, pdf, { deposePar: input.deposePar });
    if (depot.dejaDeposee)
      return {
        ok: true,
        message:
          "Ce fichier était déjà enregistré : rien n'a changé. Pour revenir à une ancienne version, demandez son rétablissement.",
      };
    let reserve = "";
    if (controle === "muet") {
      await signalerAccepteSansControle("document joint aux apporteurs", {
        type: "document_annexe",
        id: doc.id,
      });
      reserve =
        " Antivirus sans réponse : fichier accepté sans contrôle, c'est signalé à l'équipe.";
    }
    const fait = doc.versionnee
      ? "nouvelle version enregistrée. Elle partira avec les prochains e-mails."
      : "fichier remplacé. Il partira avec les prochains e-mails.";
    return { ok: true, message: `${nomDuDocument(doc.libelleConsole)} : ${fait}${reserve}` };
  } catch (err) {
    if (tableAbsente(err))
      return {
        ok: false,
        message:
          "Cette fonction est en cours de mise en service (mise à jour du site) : réessayez dans quelques minutes. Rien n'a été changé.",
      };
    signalerErreurReseau(`documents annexes : remplacement de « ${doc.id} »`, err);
    return {
      ok: false,
      message: "Le remplacement n'a pas pu être enregistré. Rien n'a été changé.",
    };
  }
}

export interface DocumentRemisDeLaFiche {
  documentId: string;
  /** Nom lisible (« Guide de démarrage »). */
  nom: string;
  /** Numéro de la version jointe ; `null` si elle n'est plus au registre des versions. */
  versionNumero: number | null;
  sha256: string;
  /** Texte clair du dernier envoi : « Contrat signé », « Renvoi du contrat », « Lien du dossier ». */
  quand: string;
  dernierEnvoi: Date;
  /** Vrai si cette version peut être rouverte (route des documents, `?version=`). */
  versionRetrouvable: boolean;
}

/**
 * « Documents remis » d'UN apporteur : pour chaque document annexe et chaque version jointe à un de
 * ses e-mails, le dernier envoi. Lecture seule. Une panne est DITE (`panne`), jamais rendue comme une
 * liste vide ; une table absente (fenêtre de mise en ligne) est une liste vide.
 */
export async function lireDocumentsRemisDeLApporteur(
  apporteurId: string,
): Promise<{ documents: DocumentRemisDeLaFiche[]; panne: boolean }> {
  try {
    const requete = {
      where: { apporteurId },
      orderBy: { remisAt: "desc" as const },
      take: 500,
      select: { documentId: true, versionSha256: true, contexte: true, remisAt: true },
    };
    type Remise = { documentId: string; versionSha256: string; contexte: string; remisAt: Date };
    const lues = async (lire: () => Promise<Remise[]>): Promise<Remise[]> => {
      try {
        return await lire();
      } catch (err) {
        if (tableAbsente(err)) return [];
        throw err;
      }
    };
    const [anciennes, etendues] = await Promise.all([
      lues(() => prisma.apporteurDocumentRemis.findMany(requete)),
      lues(() => prisma.documentEnvoyeRemis.findMany(requete)),
    ]);
    const lignes = [...anciennes, ...etendues].sort(
      (a, b) => b.remisAt.getTime() - a.remisAt.getTime(),
    );
    const vus = new Set<string>();
    const gardees = lignes.filter((l) => {
      const cle = `${l.documentId}:${l.versionSha256}`;
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    });
    const versions = new Map<string, LigneVersion[]>();
    for (const id of new Set(gardees.map((l) => l.documentId)))
      versions.set(id, await versionsDe(id));
    return {
      documents: gardees.map((l) => {
        const liste = versions.get(l.documentId) ?? [];
        const rang = liste.findIndex((v) => v.sha256 === l.versionSha256);
        const doc = DOCUMENTS_ANNEXES.find((d) => d.id === l.documentId);
        return {
          documentId: l.documentId,
          nom: doc ? nomDuDocument(doc.libelleConsole) : l.documentId,
          versionNumero: rang >= 0 ? rang + 1 : null,
          sha256: l.versionSha256,
          quand: QUAND[l.contexte] ?? l.contexte,
          dernierEnvoi: l.remisAt,
          versionRetrouvable: rang >= 0,
        };
      }),
      panne: false,
    };
  } catch (err) {
    signalerErreurReseau("documents annexes : remises d'un apporteur", err);
    return { documents: [], panne: true };
  }
}

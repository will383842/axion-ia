/**
 * Réseau d'apporteurs — les ANNEXES JOINTES SONT VERSIONNÉES (point 11, #2464 PR C).
 *
 * Avant : la fiche, le livret et le guide vivaient à UNE clé fixe ; déposer un nouveau fichier remplaçait l'ancien,
 * et rien ne prouvait quelle version un apporteur avait reçue. Maintenant chaque fichier est déposé UNE fois à une
 * clé dérivée de son empreinte (`documents-apporteurs/<document>/<sha256>.pdf`), jamais réécrite, et chaque envoi
 * note ce qui a été remis (`apporteur_documents_remis`, ajout seul).
 *
 * 🔑 Fenêtre app/worker : l'ancienne clé fixe continue d'être écrite à chaque dépôt (voir `deposerVersionAnnexe`),
 * et tout lecteur tolère la table absente ou vide en retombant sur elle.
 *
 * ⚠️ Aucun `server-only` : le script de dépôt (tsx, hors Next) et le passage quotidien importent ce module.
 * ⚠️ Journaux sans donnée personnelle : identifiants de document et empreintes seulement.
 */

import { createHash } from "node:crypto";

import { prisma } from "@/lib/prisma";
import { enteteObjetR2, uploadToR2 } from "@/lib/r2-storage";

import { signalerErreurReseau } from "./signaler";

/**
 * Même valeur que `PREFIXE_DOCUMENTS_APPORTEURS` (documents-prives.ts), redéclarée ici : `documents-prives` importe
 * ce module, un import dans l'autre sens ferait un cycle. Verrouillé par `annexes-versionnees.spec.ts`.
 */
const PREFIXE_DOCUMENTS_APPORTEURS = "documents-apporteurs/";

export type ContexteRemise = "contrat_signe" | "renvoi_contrat" | "lien_dossier";

/** Forme d'une clé versionnée : `documents-apporteurs/<document>/<sha256>.pdf`. */
const MOTIF_CLE_VERSIONNEE = new RegExp(
  `^${PREFIXE_DOCUMENTS_APPORTEURS.replace("/", "\\/")}([a-z-]+)\\/([0-9a-f]{64})\\.pdf$`,
);

/** La clé IMMUABLE d'une version : dérivée de l'empreinte, jamais d'une date ni d'un nom libre. */
export function cleVersionnee(documentId: string, sha256: string): string {
  return `${PREFIXE_DOCUMENTS_APPORTEURS}${documentId}/${sha256}.pdf`;
}

/** Document et empreinte portés par une clé versionnée, ou `null` (ancienne clé fixe, contrat…). */
export function lireCleVersionnee(cle: string): { documentId: string; sha256: string } | null {
  const m = MOTIF_CLE_VERSIONNEE.exec(cle);
  return m ? { documentId: m[1] as string, sha256: m[2] as string } : null;
}

const tableAbsente = (err: unknown): boolean =>
  !!err && typeof err === "object" && (err as { code?: unknown }).code === "P2021";

/** Une version déposée, telle que les deux registres la rendent. */
export interface LigneVersion {
  sha256: string;
  cleR2: string;
  taille: number;
  deposeAt: Date;
  deposePar: string | null;
  retireeAt: Date | null;
}

/**
 * Les documents dont l'identifiant n'est PAS accepté par le CHECK figé de `documents_annexes_versions` (migration
 * `20261128110000`) : leurs versions et leurs remises vivent dans les tables NEUVES `documents_envoyes_*`
 * (migration `20261206110000`, additive). Aujourd'hui : la fiche Loi IA. Les trois autres restent où ils sont.
 */
const DOCUMENTS_REGISTRE_ETENDU: ReadonlySet<string> = new Set(["fiche-loi-ia"]);
export const estDuRegistreEtendu = (documentId: string): boolean =>
  DOCUMENTS_REGISTRE_ETENDU.has(documentId);

const SELECT_VERSION = {
  sha256: true,
  cleR2: true,
  taille: true,
  deposeAt: true,
  deposePar: true,
  retireeAt: true,
} as const;

/** Toutes les versions d'un document, de la plus ancienne à la plus récente. Lève (P2021 : table absente). */
export async function listerVersions(documentId: string): Promise<LigneVersion[]> {
  const requete = {
    where: { documentId },
    orderBy: { deposeAt: "asc" as const },
    select: SELECT_VERSION,
  };
  return estDuRegistreEtendu(documentId)
    ? prisma.documentEnvoyeVersion.findMany(requete)
    : prisma.documentAnnexeVersion.findMany(requete);
}

/**
 * La plus récente des versions non retirées d'un document, ou `null` (aucune version, table absente, base en
 * panne) : l'appelant retombe alors sur la clé fixe. Ne lève jamais : un e-mail ne dépend pas de ce registre.
 */
export async function versionCourante(
  documentId: string,
): Promise<{ cleR2: string; sha256: string } | null> {
  try {
    const requete = {
      where: { documentId, retireeAt: null },
      orderBy: { deposeAt: "desc" as const },
      select: { cleR2: true, sha256: true },
    };
    const v = estDuRegistreEtendu(documentId)
      ? await prisma.documentEnvoyeVersion.findFirst(requete)
      : await prisma.documentAnnexeVersion.findFirst(requete);
    return v ? { cleR2: v.cleR2, sha256: v.sha256 } : null;
  } catch (err) {
    // Table absente : repli silencieux sur la clé fixe. Toute autre panne : repli aussi (un e-mail ne dépend pas de
    // ce registre), mais signalé à Sentry (identifiants seuls) ; pas d'alerte par e-mail, qui finirait en boucle.
    if (!tableAbsente(err))
      signalerErreurReseau("annexes versionnées : lecture de la version courante", err);
    return null;
  }
}

/**
 * Note ce qui vient d'être REMIS : une ligne par annexe RÉELLEMENT jointe (pièce à clé versionnée), avec son
 * empreinte. À appeler seulement quand l'e-mail est en file. `skipDuplicates` : un double clic ou un rejeu du même
 * job n'écrit rien de plus. Notée à la MISE EN FILE : une annexe facultative peut ensuite être omise par le worker
 * (introuvable, trop lourde) et rester notée « remise ». Une pièce à l'ancienne clé fixe n'a pas d'empreinte connue : rien à tracer. Table
 * absente : silence. Ne lève jamais.
 */
export async function noterDocumentsRemis<P extends { r2Key: string }>(
  apporteurId: string,
  pieces: readonly P[],
  contexte: ContexteRemise,
  emailJobId: string,
): Promise<void> {
  const data = pieces.flatMap((p) => {
    const v = lireCleVersionnee(p.r2Key);
    return v
      ? [
          {
            apporteurId,
            documentId: v.documentId,
            versionSha256: v.sha256,
            cleR2: p.r2Key,
            contexte,
            emailJobId,
          },
        ]
      : [];
  });
  // Chaque registre est écrit à part : la panne ou l'absence de l'un ne prive pas l'autre de sa trace.
  const etendu = data.filter((d) => estDuRegistreEtendu(d.documentId));
  const origine = data.filter((d) => !estDuRegistreEtendu(d.documentId));
  const ecrire = async (ecriture: () => Promise<unknown>) => {
    try {
      await ecriture();
    } catch (err) {
      if (!tableAbsente(err)) signalerErreurReseau("annexes versionnées : trace de la remise", err);
    }
  };
  if (origine.length > 0)
    await ecrire(() =>
      prisma.apporteurDocumentRemis.createMany({ data: origine, skipDuplicates: true }),
    );
  if (etendu.length > 0)
    await ecrire(() =>
      prisma.documentEnvoyeRemis.createMany({ data: etendu, skipDuplicates: true }),
    );
}

export interface ResultatDepot {
  sha256: string;
  cleR2: string;
  taille: number;
  /** La version existait déjà : rien n'a été écrit. */
  dejaDeposee: boolean;
}

/**
 * Dépose une version d'un document annexe (utilisé par `scripts/apporteurs/deposer-document-joint.ts`).
 *  1. calcule le SHA-256 ; la clé est dérivée de lui ;
 *  2. version déjà connue : rien à faire (jamais un second dépôt) ;
 *  3. `HEAD` avant de déposer : un objet déjà là n'est pas redéposé ;
 *  4. insère la version, puis écrit AUSSI l'ancienne clé fixe.
 *
 * ⚠️ À retirer après une version : l'écriture de l'ancienne clé fixe (`doc.cleR2`) ne sert qu'à la fenêtre
 * app/worker, tant qu'un lecteur plus ancien lit encore cette clé.
 */
export async function deposerVersionAnnexe(
  doc: { id: string; cleR2: string; versionnee?: boolean },
  pdf: Buffer,
  options: { deposePar: string | null },
): Promise<ResultatDepot> {
  if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new Error("Ce fichier n'est pas un PDF (il ne commence pas par « %PDF- ») : refusé.");
  }
  const sha256 = createHash("sha256").update(pdf).digest("hex");
  const taille = pdf.byteLength;
  // Compatibilité : un appelant qui déclare `versionnee: false` garde le dépôt à la seule clé fixe (aucune version).
  if (doc.versionnee === false) {
    await uploadToR2(doc.cleR2, pdf, "application/pdf", { sha256 });
    return { sha256, cleR2: doc.cleR2, taille, dejaDeposee: false };
  }
  const cleR2 = cleVersionnee(doc.id, sha256);

  const etendu = estDuRegistreEtendu(doc.id);
  const cle = { documentId_sha256: { documentId: doc.id, sha256 } };
  const connue = etendu
    ? await prisma.documentEnvoyeVersion.findUnique({ where: cle, select: { retireeAt: true } })
    : await prisma.documentAnnexeVersion.findUnique({ where: cle, select: { retireeAt: true } });
  if (connue) {
    if (connue.retireeAt) {
      throw new Error(
        "Cette version a été retirée : elle ne peut pas être redéposée telle quelle.",
      );
    }
    return { sha256, cleR2, taille, dejaDeposee: true };
  }

  if (!(await enteteObjetR2(cleR2))) {
    await uploadToR2(cleR2, pdf, "application/pdf", { sha256 });
    const relu = await enteteObjetR2(cleR2);
    if (!relu || relu.taille !== taille) {
      throw new Error("Dépôt non confirmé : l'objet relu n'a pas la taille attendue.");
    }
  }
  const ligne = {
    where: cle,
    create: { documentId: doc.id, sha256, cleR2, taille, deposePar: options.deposePar },
    update: {},
  };
  if (etendu) await prisma.documentEnvoyeVersion.upsert(ligne);
  else await prisma.documentAnnexeVersion.upsert(ligne);
  // À retirer après une version (fenêtre app/worker) : l'ancienne clé fixe reste écrite.
  await uploadToR2(doc.cleR2, pdf, "application/pdf", { sha256 });
  return { sha256, cleR2, taille, dejaDeposee: false };
}

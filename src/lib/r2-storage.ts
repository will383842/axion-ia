// Cloudflare R2 storage helper (Sprint B — Booking V1).
//
// R2 = S3-compatible object storage (Cloudflare). Utilisé pour archiver
// les PDFs factures + devis + contrats signés (10 ans légal RGPD art. 28
// + CGI 242 nonies A FR).
//
// Configuration env :
//   R2_ACCOUNT_ID         (Cloudflare account id — sert d'endpoint hostname)
//   R2_ACCESS_KEY_ID      (S3 access key)
//   R2_SECRET_ACCESS_KEY  (S3 secret)
//   R2_BUCKET_NAME        (nom du bucket — défaut "axion-ia-backups")
//   R2_PUBLIC_BASE_URL    (optionnel — URL custom public si activée)
//
// Doctrine
//   - PDF persistant dans bucket avec clé `invoices/2026/AXION-2026-NNNN.pdf`
//   - URL signée 90 jours pour distribution client (revue chaque accès admin)
//   - Hash SHA-256 stocké en DB pour intégrité — vérifié re-download
//   - Mode dégradé : si R2 non configuré → upload no-op, retourne null
//     (le route handler /pdf continue à générer à la volée)

import {
  S3Client,
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  CopyObjectCommand,
  ListObjectsV2Command,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  ListPartsCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { enTeteContentDisposition, type DispositionFichier } from "./content-disposition";

// ====================================================================
// Configuration & gate
// ====================================================================

export function isR2Configured(): boolean {
  return Boolean(
    process.env["R2_ACCOUNT_ID"] &&
    process.env["R2_ACCESS_KEY_ID"] &&
    process.env["R2_SECRET_ACCESS_KEY"] &&
    process.env["R2_BUCKET_NAME"],
  );
}

function getR2Endpoint(): string {
  const accountId = process.env["R2_ACCOUNT_ID"];
  if (!accountId) throw new Error("R2_ACCOUNT_ID missing");
  // R2 S3 endpoint : https://<account-id>.r2.cloudflarestorage.com
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

function getBucketName(): string {
  const bucket = process.env["R2_BUCKET_NAME"];
  if (!bucket) throw new Error("R2_BUCKET_NAME missing");
  return bucket;
}

// Singleton client (réutilise la connexion HTTPS).
let _client: S3Client | null = null;

function getClient(): S3Client {
  if (_client) return _client;
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"];
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY missing");
  }
  _client = new S3Client({
    region: "auto", // R2 ignore la region mais le SDK l'exige
    endpoint: getR2Endpoint(),
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
    // R2 requiert le path-style sur l'endpoint historique account-id.r2.cloudflarestorage.com
    forcePathStyle: false,
  });
  return _client;
}

// ====================================================================
// API publique
// ====================================================================

export interface UploadResult {
  /** Clé objet R2 (à stocker dans `Invoice.pdfUrl` après transform en URL signée). */
  key: string;
  /** ETag retourné par R2 (utile pour cache-busting). */
  etag: string | null;
  /** Taille uploadée bytes. */
  sizeBytes: number;
}

/**
 * Upload un buffer (typiquement un PDF) dans R2 avec clé déterministe.
 *
 * @param key — clé d'objet (ex: `invoices/2026/AXION-2026-0042.pdf`)
 * @param buffer — contenu binaire
 * @param contentType — mime type (default `application/pdf`)
 * @param metadata — métadata custom (ex: hashSha256, invoiceId)
 *
 * Idempotent : si la clé existe déjà avec le même contenu, l'upload écrase
 * mais le résultat reste identique côté DB grâce au hash.
 */
export async function uploadToR2(
  key: string,
  buffer: Buffer | Uint8Array,
  contentType: string = "application/pdf",
  metadata?: Record<string, string>,
): Promise<UploadResult> {
  const client = getClient();
  const Body = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const result = await client.send(
    new PutObjectCommand({
      Bucket: getBucketName(),
      Key: key,
      Body,
      ContentType: contentType,
      ...(metadata ? { Metadata: metadata } : {}),
    }),
  );
  return {
    key,
    etag: result.ETag ?? null,
    sizeBytes: Body.byteLength,
  };
}

/**
 * Génère une URL signée temporaire (download direct par le client) pour un
 * objet R2.
 *
 * 🔴 2026-08-19 (`D4-4-C`) — la durée de vie était OPTIONNELLE, et son défaut
 * valait **90 jours**. Une URL pré-signée ne traverse aucune session, aucun
 * jeton, aucun contrôle de rôle : qui la détient lit le fichier. Un appelant
 * qui omettait la durée publiait donc un droit de lecture anonyme d'un
 * trimestre, sans rien voir passer.
 *
 * Ce n'est pas resté théorique : `api/admin/invoices/[id]/pdf` omettait
 * l'argument et PERSISTE le résultat dans `Invoice.pdfUrl` — un lien porteur de
 * 90 jours rangé dans une colonne.
 *
 * Le paramètre est donc obligatoire. Une durée d'URL pré-signée est une durée
 * d'EXPOSITION : elle se décide, elle ne s'hérite pas.
 */
export async function getSignedUrlR2(
  key: string,
  expiresInSeconds: number,
  options?: {
    /**
     * Comment le navigateur doit traiter l'objet, et sous quel nom.
     *
     * 🔴 Cette option s'appelait `downloadFilename` et forçait
     * `Content-Disposition: attachment` EN DUR. Le NOM mentait sur son effet :
     * on croyait ne choisir qu'un nom de fichier, on imposait aussi un
     * comportement — et personne ne relit une option dont le nom paraît anodin.
     * À l'audit blanc Qualiopi, l'auditrice n'a pu ouvrir AUCUNE pièce.
     *
     * ⚠️ La disposition d'une pièce servie par REDIRECTION ne peut PAS être
     * posée en en-tête par la route : la route répond 302, c'est R2 qui répond
     * au navigateur, et R2 n'obéit qu'au paramètre SIGNÉ dans l'URL. Elle doit
     * donc être décidée ICI. Un correctif qui poserait un en-tête sur la
     * redirection n'aurait aucun effet — et passerait pour fait.
     *
     * ⚠️ ASCII uniquement — le nom part tel quel dans un en-tête HTTP.
     */
    fichier?: { nom: string; disposition: DispositionFichier };
    /** `Cache-Control` de la réponse de R2 ; signé, pour la même raison que la disposition. */
    cacheControl?: string;
  },
): Promise<string> {
  const client = getClient();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: getBucketName(),
      Key: key,
      ...(options?.fichier
        ? {
            ResponseContentDisposition: enTeteContentDisposition(
              options.fichier.disposition,
              options.fichier.nom,
            ),
          }
        : {}),
      ...(options?.cacheControl ? { ResponseCacheControl: options.cacheControl } : {}),
    }),
    { expiresIn: expiresInSeconds },
  );
}

/**
 * Génère une URL signée temporaire pour un UPLOAD direct navigateur → R2
 * (HTTP PUT). Permet de déposer de gros fichiers (.pptx 30-50 Mo) sans les
 * faire transiter par le serveur Next (limite bodySizeLimit). Le navigateur
 * fait `fetch(url, { method: "PUT", body: file })`.
 *
 * ⚠️ Côté plateforme : le bucket R2 doit autoriser le CORS PUT depuis l'origine
 * admin (AllowedMethods PUT, AllowedHeaders content-type, AllowedOrigins).
 *
 * @param key — clé d'objet R2 (ex: `interventions/ia-express/livret_apprenant/v2/source.docx`)
 * @param contentType — mime type exact que le client enverra (doit matcher le PUT)
 * @param expiresInSeconds — TTL de l'URL signée (défaut 15 min)
 */
export async function getSignedUploadUrlR2(
  key: string,
  contentType: string,
  expiresInSeconds: number = 15 * 60,
): Promise<string> {
  const client = getClient();
  return getSignedUrl(
    client,
    new PutObjectCommand({ Bucket: getBucketName(), Key: key, ContentType: contentType }),
    { expiresIn: expiresInSeconds },
  );
}

/** True si l'objet existe (utilisé pour idempotence upload). */
export async function existsInR2(key: string): Promise<boolean> {
  try {
    await getClient().send(new HeadObjectCommand({ Bucket: getBucketName(), Key: key }));
    return true;
  } catch (err) {
    if ((err as { name?: string })?.name === "NotFound") return false;
    if ((err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404)
      return false;
    throw err;
  }
}

/** Supprime un objet (V1.5+ — archivage 10 ans atteint, purge légale). */
export async function deleteFromR2(key: string): Promise<void> {
  await getClient().send(new DeleteObjectCommand({ Bucket: getBucketName(), Key: key }));
}

/**
 * Construit la clé canonique pour un PDF facture :
 *   `invoices/<year>/<invoice-number>.pdf`
 *
 * Permet partition par année dans R2 (facilite lifecycle rules + analytics).
 */
export function invoicePdfKey(invoiceNumber: string, issuedAt: Date): string {
  const year = issuedAt.getUTCFullYear();
  return `invoices/${year}/${invoiceNumber}.pdf`;
}

/**
 * Durée de vie d'une URL de lecture sur une pièce NOMINATIVE.
 *
 * Ces URL sont rendues au moment où quelqu'un regarde déjà la page : elles
 * n'ont besoin que de survivre au clic. Elles atterrissent ensuite dans
 * l'historique du navigateur, les en-têtes `Referer`, les journaux de proxy
 * d'entreprise, et les transferts que fait le destinataire lui-même.
 *
 * ⚠️ Constante partagée — et non recopiée sur chaque surface. Une valeur
 * dupliquée avec la meilleure intention ne signale jamais qu'elle a divergé.
 */
export const TTL_LECTURE_NOMINATIVE_S = 15 * 60;

/**
 * Construit la clé canonique du PDF d'un `DocumentGenere` :
 *   `documents/<année>/<type>/<numéro>.pdf`
 *
 * 🔴 Pourquoi une fonction, pour un gabarit d'une ligne.
 *
 * Cette clé était recopiée à la main dans SEPT fichiers. `getSignedUrlR2(key)`
 * prend une `string`, `pdfUrl` EST une string — et `portail/signer/[token]`
 * appelait donc `getSignedUrlR2(piece.pdfUrl, 900)`, c'est-à-dire signait un
 * objet dont la clé était l'URL pré-signée elle-même. Le typecheck passait, la
 * pré-signature est un calcul hors-ligne qui ne lève jamais (le `try/catch`
 * autour ne se déclenchait pas), l'URL produite était bien formée — et
 * renvoyait `NoSuchKey` au clic. Le signataire ne pouvait pas lire la pièce
 * avant de signer, alors que la mention qu'il accepte affirme le contraire.
 *
 * En prenant le DOCUMENT et non une chaîne, cette signature rend l'erreur
 * inexprimable : on ne peut plus passer une URL là où une clé est attendue.
 *
 * ⚠️ `getFullYear()` (local), PAS `getUTCFullYear()` comme `invoicePdfKey` :
 * l'écriture (`documents-service.ts`) partitionne sur l'année LOCALE. Lire en
 * UTC désignerait un autre dossier pour toute pièce émise le 31 décembre au
 * soir. La règle est de lire exactement comme on a écrit.
 */
export function documentPdfKey(doc: { type: string; numero: string; createdAt: Date }): string {
  return `documents/${doc.createdAt.getFullYear()}/${doc.type}/${doc.numero}.pdf`;
}

/**
 * URL de lecture fraîche pour le PDF d'un `DocumentGenere`.
 *
 * `DocumentGenere.pdfUrl` n'est pas une adresse : c'est une URL pré-signée
 * `X-Amz-Expires=900` figée en base à la génération, donc morte quinze minutes
 * plus tard. Toute surface qui affiche un lien de lecture doit re-signer ICI,
 * au rendu, plutôt que servir la valeur stockée.
 *
 * Fail-soft : `null` si R2 n'est pas configuré. L'appelant décide s'il retombe
 * sur `pdfUrl` (mieux que rien pour une pièce récente) ou s'il masque le lien.
 *
 * @param ttlSeconds — durée de vie. Court pour une pièce contractuelle exposée
 *   publiquement (lecture avant signature), plus long pour un espace authentifié.
 */
export async function signedDocumentPdfUrl(
  doc: { type: string; numero: string; createdAt: Date },
  ttlSeconds: number,
): Promise<string | null> {
  if (!isR2Configured()) return null;
  return getSignedUrlR2(documentPdfKey(doc), ttlSeconds);
}

/**
 * Télécharge un objet R2 et retourne son contenu sous forme de Buffer.
 *
 * Fail-soft : retourne `null` si R2 n'est pas configuré, si l'objet est
 * absent (404) ou si une erreur survient (réseau, permissions…).
 * Ne throw jamais — utilisé dans des pipelines de génération de ZIP où un
 * PDF manquant ne doit pas bloquer l'ensemble du dossier.
 *
 * @param key — clé d'objet R2 (ex: `documents/2026/attestation/AXI-ATT-2026-0042.pdf`)
 */
export async function getObjectBufferR2(key: string): Promise<Buffer | null> {
  if (!isR2Configured()) return null;
  try {
    const client = getClient();
    const response = await client.send(new GetObjectCommand({ Bucket: getBucketName(), Key: key }));
    const body = response.Body;
    if (!body) return null;

    // Le SDK AWS retourne un ReadableStream (Node.js Readable) — on le consomme
    // en accumulant les chunks dans un Buffer.
    const chunks: Uint8Array[] = [];
    // `body` implémente AsyncIterable<Uint8Array> dans le SDK v3 Node.js
    for await (const chunk of body as AsyncIterable<Uint8Array>) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch {
    // Absorbe les erreurs (404, réseau, permissions) — fail-soft intentionnel.
    return null;
  }
}

// ====================================================================
// Envoi PAR MORCEAUX vers un compartiment désigné (Candidatures unifiées L4,
// ADR 0065, 2026-10-07) — AJOUT SEUL, rien de ce qui précède ne change.
// ====================================================================
//
// Les fonctions ci-dessus visent le compartiment GÉNÉRAL (`R2_BUCKET_NAME`).
// La bibliothèque de fichiers partagés vit dans un compartiment DÉDIÉ, avec
// éventuellement son propre jeton : ces fonctions reçoivent donc leur cible.
// Le navigateur n'a aucun SDK : il envoie chaque morceau en `PUT` sur une URL
// signée, et R2 rend l'`ETag` (CORS `ExposeHeaders: ETag`). Le serveur, lui,
// ne fait jamais confiance aux ETag du navigateur : il relit `ListParts`.

export interface CibleR2 {
  readonly accountId: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
}

export interface MorceauR2 {
  readonly numero: number;
  readonly etag: string;
  readonly taille: number;
}

const _clientsCibles = new Map<string, S3Client>();

/** Un client par (compte, clé) — réutilise la connexion HTTPS. */
export function clientR2Cible(cible: CibleR2): S3Client {
  const cle = `${cible.accountId}:${cible.accessKeyId}`;
  const existant = _clientsCibles.get(cle);
  if (existant) return existant;
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${cible.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: cible.accessKeyId, secretAccessKey: cible.secretAccessKey },
    forcePathStyle: false,
  });
  _clientsCibles.set(cle, client);
  return client;
}

/** Ouvre un envoi par morceaux ; rend son identifiant R2. */
export async function ouvrirEnvoiMorceauxR2(
  cible: CibleR2,
  key: string,
  contentType: string,
): Promise<string> {
  const r = await clientR2Cible(cible).send(
    new CreateMultipartUploadCommand({ Bucket: cible.bucket, Key: key, ContentType: contentType }),
  );
  if (!r.UploadId) throw new Error("R2 n'a pas rendu d'identifiant d'envoi");
  return r.UploadId;
}

/** Plus gros morceau qu'accepte un envoi S3/R2 (5 Gio). */
const TAILLE_MAX_MORCEAU_R2 = 5 * 1024 ** 3;

/**
 * URL signée d'envoi d'UN morceau (`PUT`, corps brut).
 *
 * 🔒 La signature porte la longueur EXACTE du morceau (`content-length` dans
 * `X-Amz-SignedHeaders`) : R2 refuse un `PUT` d'une autre longueur. Sans elle,
 * une adresse signée laisserait pousser n'importe quel volume sur un numéro de
 * morceau (relecture sécurité, 2026-10-08, ADR 0065). Une taille invalide est
 * refusée avant toute signature.
 */
export async function signerMorceauR2(
  cible: CibleR2,
  key: string,
  uploadId: string,
  numero: number,
  taille: number,
  expiresInSeconds: number,
): Promise<string> {
  if (!Number.isSafeInteger(taille) || taille < 1 || taille > TAILLE_MAX_MORCEAU_R2) {
    throw new Error(`taille de morceau invalide : ${taille}`);
  }
  return getSignedUrl(
    clientR2Cible(cible),
    new UploadPartCommand({
      Bucket: cible.bucket,
      Key: key,
      UploadId: uploadId,
      PartNumber: numero,
      ContentLength: taille,
    }),
    { expiresIn: expiresInSeconds, signableHeaders: new Set(["content-length"]) },
  );
}

/** Les morceaux déjà reçus par R2 (toutes les pages). */
export async function listerMorceauxR2(
  cible: CibleR2,
  key: string,
  uploadId: string,
): Promise<MorceauR2[]> {
  const out: MorceauR2[] = [];
  let marqueur: string | undefined;
  for (let page = 0; page < 20; page++) {
    const r = await clientR2Cible(cible).send(
      new ListPartsCommand({
        Bucket: cible.bucket,
        Key: key,
        UploadId: uploadId,
        ...(marqueur ? { PartNumberMarker: marqueur } : {}),
      }),
    );
    for (const p of r.Parts ?? []) {
      if (p.PartNumber && p.ETag) {
        out.push({ numero: p.PartNumber, etag: p.ETag, taille: Number(p.Size ?? 0) });
      }
    }
    if (!r.IsTruncated || !r.NextPartNumberMarker) break;
    marqueur = String(r.NextPartNumberMarker);
  }
  return out;
}

/** Assemble les morceaux (ordre croissant). */
export async function assemblerEnvoiR2(
  cible: CibleR2,
  key: string,
  uploadId: string,
  morceaux: ReadonlyArray<MorceauR2>,
): Promise<void> {
  const tries = [...morceaux].sort((a, b) => a.numero - b.numero);
  await clientR2Cible(cible).send(
    new CompleteMultipartUploadCommand({
      Bucket: cible.bucket,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: tries.map((m) => ({ PartNumber: m.numero, ETag: m.etag })) },
    }),
  );
}

/**
 * Arrête un envoi non terminé : R2 libère les morceaux REÇUS d'un fichier qui
 * n'a jamais existé en entier. N'efface aucun objet.
 */
export async function arreterEnvoiR2(cible: CibleR2, key: string, uploadId: string): Promise<void> {
  await clientR2Cible(cible).send(
    new AbortMultipartUploadCommand({ Bucket: cible.bucket, Key: key, UploadId: uploadId }),
  );
}

/** Taille de l'objet assemblé, ou `null` s'il n'existe pas. */
export async function tailleObjetR2(cible: CibleR2, key: string): Promise<number | null> {
  try {
    const r = await clientR2Cible(cible).send(
      new HeadObjectCommand({ Bucket: cible.bucket, Key: key }),
    );
    return Number(r.ContentLength ?? 0);
  } catch (err) {
    if ((err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode === 404)
      return null;
    if ((err as { name?: string })?.name === "NotFound") return null;
    throw err;
  }
}

/** URL de lecture signée sur le compartiment désigné (nom ASCII, disposition signée). */
export async function signerLectureR2(
  cible: CibleR2,
  key: string,
  expiresInSeconds: number,
  fichier: { nom: string; disposition: DispositionFichier },
): Promise<string> {
  return getSignedUrl(
    clientR2Cible(cible),
    new GetObjectCommand({
      Bucket: cible.bucket,
      Key: key,
      ResponseContentDisposition: enTeteContentDisposition(fichier.disposition, fichier.nom),
    }),
    { expiresIn: expiresInSeconds },
  );
}

/** Le flux d'un objet (antivirus) — sans rien poser sur le disque. */
export async function fluxObjetR2(
  cible: CibleR2,
  key: string,
): Promise<AsyncIterable<Uint8Array> | null> {
  const r = await clientR2Cible(cible).send(
    new GetObjectCommand({ Bucket: cible.bucket, Key: key }),
  );
  return (r.Body as AsyncIterable<Uint8Array> | undefined) ?? null;
}

// ====================================================================
// Envoi DIRECT navigateur → compartiment GÉNÉRAL, puis contrôle par
// morceaux (pièces jointes du formulaire de contact, 2026-10-15) — AJOUT SEUL.
// ====================================================================
//
// Le fichier ne traverse jamais le serveur Next : le navigateur le pose par
// `PUT` sur une URL signée, et le serveur le relit ENSUITE par plages
// (`Range`), sans jamais le charger entier en mémoire. Chaque lecture porte
// l'`ETag` relevé au premier `HEAD` (`If-Match`) : un objet remplacé entre deux
// lectures fait échouer la suivante, au lieu d'être accepté sur la foi d'une
// vérification faite sur un autre contenu.

/** L'objet n'est plus celui qu'on a relevé (`If-Match` refusé). */
export class ObjetR2Modifie extends Error {
  constructor(key: string) {
    super(`objet R2 modifié depuis son relevé : ${key}`);
    this.name = "ObjetR2Modifie";
  }
}

function codeHttp(err: unknown): number | undefined {
  return (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
}

function relancerSiModifie(err: unknown, key: string): never {
  if (codeHttp(err) === 412 || (err as { name?: string })?.name === "PreconditionFailed") {
    throw new ObjetR2Modifie(key);
  }
  throw err;
}

/**
 * Client de SIGNATURE des envois directs. 🔴 Mesuré le 2026-10-15 : avec le
 * réglage par défaut du SDK (`requestChecksumCalculation: "WHEN_SUPPORTED"`),
 * l'URL pré-signée d'un `PutObject` embarque `x-amz-checksum-crc32` calculé
 * sur un corps VIDE — le `PUT` du vrai fichier ne correspondrait jamais.
 * `WHEN_REQUIRED` le retire ; la longueur, elle, reste signée.
 */
let _clientEnvoiDirect: S3Client | null = null;

function getClientEnvoiDirect(): S3Client {
  if (_clientEnvoiDirect) return _clientEnvoiDirect;
  const accessKeyId = process.env["R2_ACCESS_KEY_ID"];
  const secretAccessKey = process.env["R2_SECRET_ACCESS_KEY"];
  if (!accessKeyId || !secretAccessKey) {
    throw new Error("R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY missing");
  }
  _clientEnvoiDirect = new S3Client({
    region: "auto",
    endpoint: getR2Endpoint(),
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: false,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  return _clientEnvoiDirect;
}

/**
 * URL signée d'envoi DIRECT d'un objet (`PUT`, corps brut).
 *
 * 🔒 La signature porte la longueur EXACTE (`content-length` dans
 * `X-Amz-SignedHeaders`) et le type : R2 refuse un `PUT` d'une autre longueur
 * ou d'un autre type. Même raison que `signerMorceauR2` : sans elle, l'adresse
 * laisserait pousser n'importe quel volume.
 */
export async function signerEnvoiDirectR2(
  key: string,
  taille: number,
  contentType: string,
  expiresInSeconds: number,
): Promise<string> {
  if (!Number.isSafeInteger(taille) || taille < 1 || taille > TAILLE_MAX_MORCEAU_R2) {
    throw new Error(`taille d'envoi invalide : ${taille}`);
  }
  return getSignedUrl(
    getClientEnvoiDirect(),
    new PutObjectCommand({
      Bucket: getBucketName(),
      Key: key,
      ContentLength: taille,
      ContentType: contentType,
    }),
    { expiresIn: expiresInSeconds, signableHeaders: new Set(["content-length", "content-type"]) },
  );
}

/** Taille réelle et `ETag` d'un objet, ou `null` s'il n'existe pas. */
export async function enteteObjetR2(key: string): Promise<{ taille: number; etag: string } | null> {
  try {
    const r = await getClient().send(new HeadObjectCommand({ Bucket: getBucketName(), Key: key }));
    return { taille: Number(r.ContentLength ?? 0), etag: r.ETag ?? "" };
  } catch (err) {
    if (codeHttp(err) === 404 || (err as { name?: string })?.name === "NotFound") return null;
    throw err;
  }
}

/**
 * Une PLAGE d'un objet (`bytes=0-8191`, ou `bytes=-65557` pour la fin), à
 * condition qu'il soit toujours celui de l'`ETag` relevé.
 */
export async function lirePlageObjetR2(
  key: string,
  plage: string,
  etag: string,
): Promise<Uint8Array> {
  try {
    const r = await getClient().send(
      new GetObjectCommand({ Bucket: getBucketName(), Key: key, Range: plage, IfMatch: etag }),
    );
    if (!r.Body) return new Uint8Array(0);
    const morceaux: Uint8Array[] = [];
    for await (const m of r.Body as AsyncIterable<Uint8Array>) morceaux.push(m);
    return new Uint8Array(Buffer.concat(morceaux));
  } catch (err) {
    relancerSiModifie(err, key);
  }
}

/** Le flux complet d'un objet du compartiment général, à `ETag` constant. */
export async function fluxObjetGeneralR2(
  key: string,
  etag: string,
): Promise<AsyncIterable<Uint8Array>> {
  try {
    const r = await getClient().send(
      new GetObjectCommand({ Bucket: getBucketName(), Key: key, IfMatch: etag }),
    );
    return (r.Body as AsyncIterable<Uint8Array> | undefined) ?? (async function* () {})();
  } catch (err) {
    relancerSiModifie(err, key);
  }
}

/**
 * Copie `source` vers `destination` dans le compartiment général, à condition
 * que la source soit toujours celle de l'`ETag` contrôlé ; le type est
 * REMPLACÉ par celui qu'a reconnu le contrôle, jamais celui du navigateur.
 */
export async function copierObjetR2(
  source: string,
  destination: string,
  etag: string,
  contentType: string,
): Promise<void> {
  const bucket = getBucketName();
  try {
    await getClient().send(
      new CopyObjectCommand({
        Bucket: bucket,
        Key: destination,
        CopySource: `${bucket}/${source.split("/").map(encodeURIComponent).join("/")}`,
        CopySourceIfMatch: etag,
        MetadataDirective: "REPLACE",
        ContentType: contentType,
      }),
    );
  } catch (err) {
    relancerSiModifie(err, source);
  }
}

/** Une page d'objets sous un préfixe (clé et date d'écriture). */
export async function listerObjetsR2(
  prefixe: string,
  suite?: string,
): Promise<{
  objets: Array<{ cle: string; modifieLe: Date | null; taille: number; etag: string }>;
  suite: string | null;
}> {
  const r = await getClient().send(
    new ListObjectsV2Command({
      Bucket: getBucketName(),
      Prefix: prefixe,
      ...(suite ? { ContinuationToken: suite } : {}),
    }),
  );
  // Sans jeton, la suite est inatteignable : ne jamais rendre cette page comme la dernière.
  if (r.IsTruncated && !r.NextContinuationToken)
    throw new Error("liste R2 tronquée sans jeton de suite");
  return {
    objets: (r.Contents ?? [])
      .filter((o): o is typeof o & { Key: string } => typeof o.Key === "string")
      .map((o) => ({
        cle: o.Key,
        modifieLe: o.LastModified ?? null,
        taille: Number(o.Size ?? 0),
        etag: o.ETag ?? "",
      })),
    suite: r.IsTruncated ? (r.NextContinuationToken as string) : null,
  };
}

/**
 * Le contenu d'un objet du compartiment général en FLUX web, pour le servir
 * sans le charger en mémoire (pièce jointe de 25 Mo). `null` s'il n'existe pas.
 */
export async function fluxTelechargementR2(key: string): Promise<ReadableStream | null> {
  try {
    const r = await getClient().send(new GetObjectCommand({ Bucket: getBucketName(), Key: key }));
    return r.Body ? r.Body.transformToWebStream() : null;
  } catch (err) {
    if (codeHttp(err) === 404 || (err as { name?: string })?.name === "NoSuchKey") return null;
    throw err;
  }
}

/**
 * Réécrit un objet du compartiment général SEULEMENT s'il porte encore cet `ETag` (`If-Match`, évalué par R2).
 * `false` : objet changé (412) ou disparu (404), rien n'est écrit ni recréé. Toute autre erreur remonte.
 * Rotation de la clé PII (`scripts/securite/rotation-cle-r2.ts`).
 */
export async function remplacerObjetR2SiInchange(
  key: string,
  octets: Buffer,
  etag: string,
  contentType: string,
): Promise<boolean> {
  // Sans etag, l'en-tête ne partirait pas et l'écriture serait inconditionnelle.
  if (!etag) throw new Error(`écriture conditionnelle sans ETag : ${key}`);
  try {
    await getClient().send(
      new PutObjectCommand({
        Bucket: getBucketName(),
        Key: key,
        Body: octets,
        ContentType: contentType,
        IfMatch: etag,
      }),
    );
    return true;
  } catch (err) {
    if (codeHttp(err) === 412 || codeHttp(err) === 404) return false;
    throw err;
  }
}

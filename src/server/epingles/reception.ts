/**
 * RÉCEPTION DES ÉPINGLES DU STUDIO (lot S-2, plan § 2.2 à 2.5).
 *
 * ⛔ SEUL ÉCRIVAIN de `EpingleSurPage` (verrouillé par
 * `tests/unit/epingles/aucun-ecrivain-epingle-hors-reception.spec.ts`).
 *
 * ⛔ N'importe NI `@/server/queue` NI `image-bank.service` : on appelle `imageImportService`
 * directement et on écrit `ImageAsset` en direct, car `imageBankService.create` met en file
 * l'enrichissement IA, qui réécrirait l'alt du Studio. Aucune tâche BullMQ, aucune migration.
 *
 * Ordre : (2) nonce → (3) schéma → (4) anglais, URL → (5) stockage → (6) ligne existante →
 * (7) semaphore → (8) téléchargement et contrôle → (9) import puis écriture sous verrou.
 */
import { access, constants as fsConstants, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../prisma/generated/client";
import { phraseEstAnglaise } from "@/lib/image-alt-fr";
import { SITE_URL } from "@/lib/site-url";
import { imageImportService } from "@/server/image-bank/services/image-import.service";
import {
  getStorageBasePath,
  MARQUEUR_EPINGLE,
  versionedImageUrl,
} from "@/server/image-bank/utils/paths";
import { refus, reponseJson } from "@/server/videos/reponse";
import type { EntreeSignee } from "@/server/videos/entree";
import type { EffetEpingle, ImageARetirer } from "./apres-reception";
import { CorpsEpingleSchema, CorpsRetraitSchema, type CorpsEpingle } from "./contrat";
import { licenceDe } from "./licence";
import { nomParlantDe } from "./nom-parlant";
import { descriptionSure, telechargerImage } from "./telechargement";
import { verifierImage } from "./verifier-image";
import { xmpCredit } from "./xmp";

export interface Reception {
  readonly reponse: Response;
  readonly effet: EffetEpingle | null;
}
const sansEffet = (reponse: Response): Reception => ({ reponse, effet: null });

const estUniciteViolee = (e: unknown): boolean =>
  typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002";

const journal = (donnees: Record<string, unknown>, niveau: "info" | "warn" = "info"): void =>
  console[niveau](JSON.stringify(donnees));

// ─── Semaphore : un import à la fois (Sharp + AVIF sont lourds) ───────────────────────────────
export const semaphoreImport = {
  occupe: false,
  tenter(): boolean {
    if (this.occupe) return false;
    this.occupe = true;
    return true;
  },
  relacher(): void {
    this.occupe = false;
  },
};

// ─── Gardes de forme ──────────────────────────────────────────────────────────────────────────
const RE_CHEMIN_IMAGE = /^\/api\/medias-publics\/[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\/image\.(png|jpg)$/;
const EXTENSION_DU_MIME: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg" };

/** URL du relais : hôte figé, sans port, identifiants, requête ni ancre, extension = mime. */
export function urlImageValide(c: CorpsEpingle): boolean {
  const brut = c.image.url;
  if (brut.includes("?") || brut.includes("#") || brut.includes("\\")) return false;
  let u: URL;
  try {
    u = new URL(brut);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.hostname !== "studio.axion-ia.com") return false;
  if (u.port || u.username || u.password || u.search || u.hash) return false;
  const m = RE_CHEMIN_IMAGE.exec(u.pathname);
  return !!m && m[1] === EXTENSION_DU_MIME[c.image.mime];
}

/** Alt de traduction : 255 caractères au plus, coupé au dernier mot. */
export function couperAlt(texte: string, max = 255): string {
  if (texte.length <= max) return texte;
  const tranche = texte.slice(0, max);
  const dernier = tranche.lastIndexOf(" ");
  return (dernier > 0 ? tranche.slice(0, dernier) : tranche).replace(/[\s,;:.\-–—]+$/, "");
}

const versImageARetirer = (a: {
  id: string;
  slug: string;
  fileHash: string | null;
}): ImageARetirer => ({
  id: a.id,
  slug: a.slug,
  fileHash: a.fileHash,
});

const nomVariante = (filePath: string): string => filePath.split("/").pop() ?? "";

async function fichierPresent(id: string, filePath: string): Promise<boolean> {
  try {
    await stat(join(getStorageBasePath(), id, nomVariante(filePath)));
    return true;
  } catch {
    return false;
  }
}

/** URL rendue : toujours bâtie sur le slug STOCKÉ, jamais sur le `nomFichier` du dernier envoi. */
function urlPubliqueDe(asset: {
  id: string;
  slug: string;
  filePath: string;
  fileHash: string | null;
}): string {
  const variante = /image-(sm|md|lg|xl)\.webp$/.exec(asset.filePath)?.[1] ?? "md";
  return versionedImageUrl(
    SITE_URL.replace(/\/+$/, ""),
    `/image-bank/${asset.id}/${nomParlantDe(asset.slug)}-${variante}.webp`,
    { fileHash: asset.fileHash },
  );
}

async function verrouiller(tx: Prisma.TransactionClient, visuelId: string, index: number) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"epingle:" + visuelId + ":" + index}))`;
}

async function consommerNonce(e: EntreeSignee): Promise<Response | null> {
  try {
    await prisma.epingleReception.create({ data: { nonce: e.nonce } });
    return null;
  } catch (err) {
    if (estUniciteViolee(err)) return refus(401, "nonce_deja_vu");
    throw err;
  }
}

function corpsJson(e: EntreeSignee): unknown {
  try {
    return JSON.parse(e.corps.toString("utf8"));
  } catch {
    return undefined;
  }
}

function champsDesErreurs(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>) {
  return issues.map((i) => ({ champ: i.path.join("."), message: i.message }));
}

// ─── Ligne existante ──────────────────────────────────────────────────────────────────────────
interface AssetLu {
  id: string;
  slug: string;
  translations?: ReadonlyArray<{ title: string }>;
  filePath: string;
  fileHash: string | null;
  isActive: boolean;
  licenseType: string;
  copyrightHolder: string;
  photographerName: string | null;
  photographerUrl: string | null;
  sourceUrl: string | null;
}
interface LigneLue {
  id: string;
  imageAssetId: string;
  chemin: string;
  lienZernio: string | null;
  sha256: string;
  texteAlt: string;
  legende: string;
  texteInfographie: string | null;
  personne: string;
  retireeLe: Date | null;
  imageAsset: AssetLu | null;
}

function memeSource(a: AssetLu, c: CorpsEpingle): boolean {
  const l = licenceDe(c.source, c.personne);
  return (
    a.licenseType === l.licenseType &&
    a.copyrightHolder === l.copyrightHolder &&
    a.photographerName === l.photographerName &&
    a.photographerUrl === l.photographerUrl &&
    a.sourceUrl === l.sourceUrl
  );
}

function memeContenu(l: LigneLue, c: CorpsEpingle): boolean {
  return (
    l.chemin === c.chemin &&
    // Le titre vit dans la traduction fr de l'asset : sans lui, un titre changé resterait ignoré.
    (l.imageAsset?.translations?.[0]?.title ?? null) === c.titre &&
    l.lienZernio === c.lienZernio &&
    l.texteAlt === c.texteAlternatif &&
    l.legende === c.legende &&
    (l.texteInfographie ?? null) === (c.texteInfographie ?? null)
  );
}

const donneesLigne = (c: CorpsEpingle) => ({
  type: c.type,
  chemin: c.chemin,
  lienZernio: c.lienZernio,
  texteAlt: c.texteAlternatif,
  legende: c.legende,
  texteInfographie: c.texteInfographie ?? null,
  personne: c.personne,
});

// ─── POST ─────────────────────────────────────────────────────────────────────────────────────
export interface DepsReception {
  telecharger?: typeof telechargerImage;
}

export async function recevoirEpingle(
  e: EntreeSignee,
  deps: DepsReception = {},
): Promise<Reception> {
  const t0 = Date.now();
  // (2) nonce, avant tout le reste.
  const rejeu = await consommerNonce(e);
  if (rejeu) return sansEffet(rejeu);

  // (3) schéma.
  const brut = corpsJson(e);
  const parse = CorpsEpingleSchema.safeParse(brut);
  if (!parse.success) {
    const champs = champsDesErreurs(parse.error.issues);
    if (champs.some((c) => c.message === "page sans emplacement")) {
      const chemin =
        typeof (brut as { chemin?: unknown } | null)?.chemin === "string"
          ? (brut as { chemin: string }).chemin
          : null;
      journal({ event: "epingle_page_sans_emplacement", chemin }, "warn");
    }
    return sansEffet(refus(422, "schema_invalide", { champs }));
  }
  const c = parse.data;

  // (4) anglais, URL de l'image. La photo de Williams n'a pas de contrôle de page propre : la
  // liste fermée du contrat S-1 (a-propos, equipe/williams, pages visées) est déjà appliquée.
  const enAnglais = (
    [
      ["texteAlternatif", c.texteAlternatif],
      ["legende", c.legende],
      ["texteInfographie", c.texteInfographie],
    ] as const
  ).filter(([, v]) => v && phraseEstAnglaise(v));
  if (enAnglais.length > 0) {
    return sansEffet(refus(422, "texte_anglais", { champs: enAnglais.map(([n]) => n) }));
  }
  if (!urlImageValide(c)) return sansEffet(refus(422, "url_image_invalide"));

  // (5) le stockage doit être inscriptible.
  const racine = getStorageBasePath();
  try {
    await access(racine, fsConstants.W_OK);
  } catch {
    return sansEffet(refus(503, "stockage_indisponible"));
  }

  // (6) ligne existante.
  const existante = (await prisma.epingleSurPage.findUnique({
    where: { visuelId_index: { visuelId: c.visuelId, index: c.index } },
    include: {
      imageAsset: {
        select: {
          id: true,
          slug: true,
          translations: { where: { languageCode: "fr" }, select: { title: true }, take: 1 },
          filePath: true,
          fileHash: true,
          isActive: true,
          licenseType: true,
          copyrightHolder: true,
          photographerName: true,
          photographerUrl: true,
          sourceUrl: true,
        },
      },
    },
  })) as LigneLue | null;

  if (
    existante?.imageAsset &&
    existante.sha256 === c.image.sha256 &&
    existante.personne === c.personne &&
    memeSource(existante.imageAsset, c) &&
    (await fichierPresent(existante.imageAsset.id, existante.imageAsset.filePath))
  ) {
    const actif = existante.retireeLe === null && existante.imageAsset.isActive;
    if (actif && memeContenu(existante, c)) {
      return sansEffet(
        reponseJson(200, {
          ok: true,
          etat: "deja-recu",
          url: urlPubliqueDe(existante.imageAsset),
          chemin: existante.chemin,
        }),
      );
    }
    const maj = await miseAJour(c, existante, t0);
    if (maj) return maj;
    // Une autre image a pris la clé entre notre lecture et le verrou : chemin normal.
  }

  // (7) un import à la fois.
  if (!semaphoreImport.tenter()) {
    return sansEffet(
      reponseJson(503, { ok: false, erreur: "import_en_cours" }, { "retry-after": "60" }),
    );
  }
  try {
    // (8) téléchargement, puis contrôle de l'image. Jamais `req.signal`.
    const tDebut = Date.now();
    const dl = await (deps.telecharger ?? telechargerImage)({
      url: c.image.url,
      mime: c.image.mime,
      taille: c.image.taille,
      sha256: c.image.sha256,
    });
    if (!dl.ok) {
      journal(
        {
          event: "epingle_telechargement_echec",
          visuelId: c.visuelId,
          source: descriptionSure(c.image.url),
          motif: dl.motif,
        },
        "warn",
      );
      return sansEffet(refus(502, "image_non_recuperee", { motif: dl.motif }));
    }
    let controle;
    try {
      controle = await verifierImage(dl.octets, {
        mime: c.image.mime,
        largeur: c.image.largeur,
        hauteur: c.image.hauteur,
      });
    } catch (err) {
      journal(
        {
          event: "epingle_verification_echec",
          visuelId: c.visuelId,
          erreur: err instanceof Error ? err.message : String(err),
        },
        "warn",
      );
      return sansEffet(refus(502, "import_echoue"));
    }
    if (!controle.ok) return sansEffet(refus(422, "image_invalide", { motif: controle.motif }));
    const telechargementMs = Date.now() - tDebut;

    // (9) import (hors transaction : fichiers), puis écriture sous verrou.
    const tImport = Date.now();
    let import_;
    try {
      import_ = await imageImportService.importImage({
        buffer: dl.octets,
        mimetype: c.image.mime,
        originalFilename: `${c.nomFichier}.${EXTENSION_DU_MIME[c.image.mime]}`,
        xmp: xmpCredit(c.source, c.personne),
        profil: "epingle",
      });
    } catch (err) {
      journal(
        {
          event: "epingle_import_echec",
          visuelId: c.visuelId,
          erreur: err instanceof Error ? err.message : String(err),
        },
        "warn",
      );
      return sansEffet(refus(502, "import_echoue"));
    }
    // Marqueur « image d'épingle » : c'est lui qui fait vérifier `isActive` par la route d'images.
    try {
      await writeFile(join(getStorageBasePath(), import_.uuid, MARQUEUR_EPINGLE), "");
    } catch (err) {
      journal(
        {
          event: "epingle_marqueur_echec",
          visuelId: c.visuelId,
          erreur: err instanceof Error ? err.message : String(err),
        },
        "warn",
      );
      return sansEffet(refus(502, "import_echoue"));
    }
    const importMs = Date.now() - tImport;

    const tEcriture = Date.now();
    const lic = licenceDe(c.source, c.personne);
    const id = import_.uuid;
    const resultat = await prisma.$transaction(
      async (tx) => {
        await verrouiller(tx, c.visuelId, c.index);
        const courante = (await tx.epingleSurPage.findUnique({
          where: { visuelId_index: { visuelId: c.visuelId, index: c.index } },
          include: {
            imageAsset: { select: { id: true, slug: true, filePath: true, fileHash: true } },
          },
        })) as LigneLue | null;

        // Retrait survenu PENDANT la réception : on ne ressuscite pas la ligne. Notre dossier est
        // orphelin (S-7 le listera, jamais de suppression ici).
        if (courante?.retireeLe && courante.retireeLe.getTime() > t0) {
          journal({ event: "epingle_orphelin_retiree", visuelId: c.visuelId, dossier: id });
          return { etat: "retiree" as const };
        }

        // Concurrent = une AUTRE image (même empreinte) est apparue depuis notre lecture (6).
        // Un réimport voulu (fichier manquant, source changée) garde le même asset : on continue.
        if (
          courante &&
          courante.sha256 === c.image.sha256 &&
          courante.retireeLe === null &&
          courante.imageAssetId !== (existante?.imageAssetId ?? null)
        ) {
          // Un envoi concurrent a gagné : notre dossier est orphelin (S-7 le listera, jamais de
          // suppression ici).
          journal({ event: "epingle_orphelin_concurrent", visuelId: c.visuelId, dossier: id });
          return { etat: "deja-recu" as const, ligne: courante, chemins: [courante.chemin] };
        }

        await tx.imageAsset.create({
          data: {
            id,
            filePath: import_.filePath,
            thumbnailPath: import_.thumbnailPath,
            avifPath: import_.avifPath,
            lqipDataUri: import_.lqipDataUri,
            fileFormat: import_.fileFormat,
            fileSize: import_.fileSize,
            width: import_.width,
            height: import_.height,
            orientation: import_.orientation,
            aspectRatio: import_.aspectRatio,
            srcset: import_.srcset,
            fileHash: import_.fileHash,
            slug: `${c.nomFichier}-${id.slice(0, 8)}`,
            sourceType: "epingle",
            isAiGenerated: false,
            isActive: true,
            publishedAt: null,
            targetLanguages: ["fr"],
            licenseType: lic.licenseType,
            licenseUrl: lic.licenseUrl,
            copyrightHolder: lic.copyrightHolder,
            photographerName: lic.photographerName,
            photographerUrl: lic.photographerUrl,
            sourceUrl: lic.sourceUrl,
          },
        });
        await tx.imageAssetTranslation.create({
          data: {
            imageId: id,
            languageCode: "fr",
            title: c.titre,
            slug: `epingle-${id}`,
            alt: couperAlt(c.texteAlternatif),
            caption: c.legende,
            isPublished: false,
          },
        });
        const ligne = await tx.epingleSurPage.upsert({
          where: { visuelId_index: { visuelId: c.visuelId, index: c.index } },
          create: {
            visuelId: c.visuelId,
            index: c.index,
            imageAssetId: id,
            sha256: c.image.sha256,
            ...donneesLigne(c),
          },
          update: { imageAssetId: id, sha256: c.image.sha256, retireeLe: null, ...donneesLigne(c) },
        });
        // L'ancien asset n'est désactivé qu'APRÈS l'écriture du nouveau. Aucun fichier supprimé.
        const ancienId = courante?.imageAssetId;
        const remplacees: ImageARetirer[] = [];
        if (ancienId && ancienId !== id) {
          const ancien = await tx.imageAsset.update({
            where: { id: ancienId },
            data: { isActive: false },
          });
          remplacees.push(versImageARetirer(ancien));
        }
        return {
          etat: "publie" as const,
          ligne,
          remplacees,
          chemins: [
            c.chemin,
            ...(courante && courante.chemin !== c.chemin ? [courante.chemin] : []),
          ],
        };
      },
      { timeout: 20_000 },
    );
    if (resultat.etat === "retiree") {
      return sansEffet(refus(409, "retiree_pendant_import"));
    }
    const ecritureMs = Date.now() - tEcriture;
    journal({
      event: "epingle_reception",
      visuelId: c.visuelId,
      etat: resultat.etat,
      telechargement_ms: telechargementMs,
      import_ms: importMs,
      ecriture_ms: ecritureMs,
      total_ms: Date.now() - t0,
    });

    if (resultat.etat === "deja-recu") {
      const a = (resultat.ligne as { imageAsset?: AssetLu | null }).imageAsset;
      return sansEffet(
        reponseJson(200, {
          ok: true,
          etat: "deja-recu",
          url: a ? urlPubliqueDe(a) : null,
          chemin: resultat.chemins[0],
        }),
      );
    }
    return {
      reponse: reponseJson(201, {
        ok: true,
        etat: "publie",
        url: urlPubliqueDe({
          id,
          slug: `${c.nomFichier}-${id.slice(0, 8)}`,
          filePath: import_.filePath,
          fileHash: import_.fileHash,
        }),
        chemin: c.chemin,
      }),
      effet: {
        type: "publication",
        visuelId: c.visuelId,
        chemins: resultat.chemins,
        imagesARetirer: resultat.remplacees,
      },
    };
  } finally {
    semaphoreImport.relacher();
  }
}

/**
 * Mêmes octets (sha, source, personne, fichier présent) : textes, chemin ou retour, sans télécharger.
 * Relit la ligne SOUS verrou : si l'image ou le sha ont changé, rend `null` et l'appelant retombe sur
 * le chemin normal ; si la ligne a été retirée depuis le début de la réception, 409.
 */
async function miseAJour(
  c: CorpsEpingle,
  existante: LigneLue,
  debut: number,
): Promise<Reception | null> {
  const resultat = await prisma.$transaction(
    async (tx) => {
      await verrouiller(tx, c.visuelId, c.index);
      const courante = (await tx.epingleSurPage.findUnique({
        where: { visuelId_index: { visuelId: c.visuelId, index: c.index } },
        include: {
          imageAsset: { select: { id: true, slug: true, filePath: true, fileHash: true } },
        },
      })) as LigneLue | null;
      if (
        !courante?.imageAsset ||
        courante.sha256 !== existante.sha256 ||
        courante.imageAssetId !== existante.imageAssetId
      ) {
        return { etat: "change" as const };
      }
      if (courante.retireeLe && courante.retireeLe.getTime() > debut) {
        return { etat: "retiree" as const };
      }
      await tx.epingleSurPage.update({
        where: { visuelId_index: { visuelId: c.visuelId, index: c.index } },
        data: { ...donneesLigne(c), retireeLe: null },
      });
      await tx.imageAsset.update({
        where: { id: courante.imageAsset.id },
        data: { isActive: true },
      });
      await tx.imageAssetTranslation.updateMany({
        where: { imageId: courante.imageAsset.id, languageCode: "fr" },
        data: { title: c.titre, alt: couperAlt(c.texteAlternatif), caption: c.legende },
      });
      return { etat: "ok" as const, asset: courante.imageAsset, ancienChemin: courante.chemin };
    },
    { timeout: 20_000 },
  );
  if (resultat.etat === "change") return null;
  if (resultat.etat === "retiree") return sansEffet(refus(409, "retiree_pendant_import"));
  journal({ event: "epingle_reception", visuelId: c.visuelId, etat: "mis-a-jour" });
  return {
    reponse: reponseJson(200, {
      ok: true,
      etat: "mis-a-jour",
      url: urlPubliqueDe(resultat.asset),
      chemin: c.chemin,
    }),
    effet: {
      type: "mise-a-jour",
      visuelId: c.visuelId,
      chemins: [...new Set([c.chemin, resultat.ancienChemin])],
    },
  };
}

// ─── DELETE ───────────────────────────────────────────────────────────────────────────────────
export async function retirerEpingle(e: EntreeSignee): Promise<Reception> {
  const rejeu = await consommerNonce(e);
  if (rejeu) return sansEffet(rejeu);
  const parse = CorpsRetraitSchema.safeParse(corpsJson(e));
  if (!parse.success) {
    return sansEffet(
      refus(422, "schema_invalide", { champs: champsDesErreurs(parse.error.issues) }),
    );
  }
  const { visuelId, index } = parse.data;
  // Première lecture : seulement pour connaître les index. Tout le reste est relu sous verrou.
  const lues = (await prisma.epingleSurPage.findMany({
    where: { visuelId, ...(index === undefined ? {} : { index }) },
  })) as unknown as Array<{ index: number }>;
  if (lues.length === 0) {
    return sansEffet(reponseJson(200, { ok: true, etat: "absente" }));
  }
  // Verrous par index CROISSANT : deux retraits concurrents ne peuvent pas s'interbloquer.
  const indices = [...new Set(lues.map((l) => l.index))].sort((a, b) => a - b);
  const chemins = new Set<string>();
  const imagesARetirer: ImageARetirer[] = [];
  await prisma.$transaction(
    async (tx) => {
      for (const i of indices) {
        await verrouiller(tx, visuelId, i);
        // `imageAssetId` relu APRÈS le verrou : un remplacement a pu passer entre-temps.
        const l = (await tx.epingleSurPage.findUnique({
          where: { visuelId_index: { visuelId, index: i } },
        })) as LigneLue | null;
        if (!l || l.retireeLe !== null) continue;
        await tx.epingleSurPage.update({
          where: { visuelId_index: { visuelId, index: i } },
          data: { retireeLe: new Date() },
        });
        const desactive = await tx.imageAsset.update({
          where: { id: l.imageAssetId },
          data: { isActive: false },
        });
        chemins.add(l.chemin);
        imagesARetirer.push(versImageARetirer(desactive));
      }
    },
    { timeout: 20_000 },
  );
  const reponse = reponseJson(200, { ok: true, etat: "retiree" });
  return chemins.size === 0
    ? sansEffet(reponse)
    : {
        reponse,
        effet: {
          type: "retrait",
          visuelId,
          chemins: [...chemins],
          imagesARetirer,
        },
      };
}

// ─── GET état ─────────────────────────────────────────────────────────────────────────────────
const MAX_LIGNES_ETAT = 5000;
const PARALLELE_STAT = 8;

export async function etatEpingles(e: EntreeSignee): Promise<Response> {
  const rejeu = await consommerNonce(e);
  if (rejeu) return rejeu;
  const lignes = (await prisma.epingleSurPage.findMany({
    where: { retireeLe: null },
    orderBy: [{ visuelId: "asc" }, { index: "asc" }],
    take: MAX_LIGNES_ETAT,
    include: { imageAsset: { select: { id: true, filePath: true } } },
  })) as unknown as Array<LigneLue & { visuelId: string; index: number }>;
  const images: Array<Record<string, unknown>> = [];
  for (let i = 0; i < lignes.length; i += PARALLELE_STAT) {
    const lot = lignes.slice(i, i + PARALLELE_STAT);
    const presents = await Promise.all(
      lot.map((l) =>
        l.imageAsset ? fichierPresent(l.imageAsset.id, l.imageAsset.filePath) : false,
      ),
    );
    lot.forEach((l, k) =>
      images.push({
        visuelId: l.visuelId,
        index: l.index,
        sha256: l.sha256,
        chemin: l.chemin,
        fichierPresent: presents[k],
      }),
    );
  }
  return reponseJson(200, { ok: true, images });
}

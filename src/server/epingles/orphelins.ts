/**
 * ÉPINGLES — retrait des ORPHELINS (lot S-7, plan § 2.3).
 *
 * Deux sortes d'orphelins, et rien d'autre :
 *   1. les `ImageAsset` `sourceType = "epingle"` DÉSACTIVÉS depuis plus de 30 jours (la réception
 *      désactive l'ancien asset quand une épingle est remplacée) ;
 *   2. les dossiers du volume `/var/data/image-bank/<uuid>` qui portent le marqueur d'épingle et
 *      n'ont AUCUNE ligne `ImageAsset`.
 *
 * ⛔ Règles (règle disque du VPS, AGENTS.md) :
 *   - jamais automatique : aucun appelant n'est une tâche du worker ; seule l'action admin l'appelle ;
 *   - ESSAI par défaut : sans `essai: false` explicite, rien n'est écrit (ni base, ni journal, ni disque) ;
 *   - jamais un fichier référencé : une ligne `EpingleSurPage` ACTIVE (`retireeLe = null`) bloque ;
 *   - jamais une image d'une autre source : `sourceType` et marqueur `.epingle` exigés ;
 *   - les lignes `EpingleSurPage` (FK Restrict) sont retirées AVANT l'`ImageAsset`, dans la même
 *     transaction ; les fichiers ne sont retirés qu'après le commit (un échec disque laisse un
 *     dossier orphelin, retrouvé au passage suivant, jamais une ligne sans fichier) ;
 *   - chemins construits d'un UUID validé, confinés sous la racine, liens symboliques jamais suivis.
 */
import { lstat, readdir, rm } from "node:fs/promises";
import { join, resolve, sep } from "node:path";

import { prisma } from "@/lib/prisma";
import { getStorageBasePath, MARQUEUR_EPINGLE } from "@/server/image-bank/utils/paths";

export const DELAI_DESACTIVATION_MS = 30 * 86_400_000;
/** Un dossier sans ligne plus récent que ça peut être un import en cours : on n'y touche pas. */
export const DELAI_DOSSIER_MS = 86_400_000;
export const ACTION_JOURNAL_ORPHELINS = "image_bank.epingles.orphelins_retires";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Surface Prisma utilisée (permet un faux en test). */
export interface ClientOrphelins {
  imageAsset: {
    findMany(a: unknown): Promise<Array<{ id: string }>>;
    deleteMany(a: unknown): Promise<{ count: number }>;
  };
  epingleSurPage: {
    count(a: unknown): Promise<number>;
    findMany(a: unknown): Promise<Array<{ visuelId: string; index: number }>>;
    deleteMany(a: unknown): Promise<{ count: number }>;
  };
  activityLog: { create(a: unknown): Promise<unknown> };
  $executeRaw(strings: TemplateStringsArray, ...valeurs: unknown[]): Promise<number>;
  $transaction<T>(fn: (tx: ClientOrphelins) => Promise<T>): Promise<T>;
}

export interface RapportOrphelins {
  essai: boolean;
  assets: Array<{ id: string }>;
  dossiers: string[];
  ignores: Array<{ cible: string; motif: string }>;
  retires: { assets: number; lignes: number; dossiers: number };
}

export interface OptionsOrphelins {
  /** Défaut `true` : seul `false` explicite retire quelque chose. */
  essai?: boolean;
  client?: ClientOrphelins;
  racine?: string;
  maintenant?: Date;
  adminUserId?: string | null;
  /** Retrait d'un dossier (défaut : `rm` récursif) ; injectable pour simuler une panne disque. */
  supprimerDossier?: (chemin: string) => Promise<void>;
}

/** Chemin du dossier d'un UUID, ou `null` s'il sortirait de la racine. */
function cheminSur(racine: string, id: string): string | null {
  if (!UUID.test(id)) return null;
  const base = resolve(racine);
  const p = resolve(base, id);
  return p.startsWith(base + sep) && p !== base ? p : null;
}

async function estDossierReel(p: string): Promise<boolean> {
  try {
    const s = await lstat(p);
    return s.isDirectory() && !s.isSymbolicLink();
  } catch {
    return false;
  }
}

async function aLeMarqueur(dossier: string): Promise<boolean> {
  try {
    return (await lstat(join(dossier, MARQUEUR_EPINGLE))).isFile();
  } catch {
    return false;
  }
}

class ErreurRetraitAnnule extends Error {
  constructor(id: string) {
    super(`image ${id} réactivée ou absente : retrait annulé`);
  }
}

export async function retirerOrphelins(options: OptionsOrphelins = {}): Promise<RapportOrphelins> {
  const essai = options.essai !== false;
  const client = options.client ?? (prisma as unknown as ClientOrphelins);
  const racine = options.racine ?? getStorageBasePath();
  const maintenant = options.maintenant ?? new Date();
  const rapport: RapportOrphelins = {
    essai,
    assets: [],
    dossiers: [],
    ignores: [],
    retires: { assets: 0, lignes: 0, dossiers: 0 },
  };

  // 1. ImageAsset d'épingle désactivés depuis plus de 30 jours.
  const candidats = await client.imageAsset.findMany({
    where: {
      sourceType: "epingle",
      isActive: false,
      updatedAt: { lt: new Date(maintenant.getTime() - DELAI_DESACTIVATION_MS) },
    },
    select: { id: true },
  });
  const aRetirer: string[] = [];
  for (const { id } of candidats) {
    if (cheminSur(racine, id) === null) {
      rapport.ignores.push({ cible: id, motif: "identifiant non conforme" });
      continue;
    }
    const actives = await client.epingleSurPage.count({
      where: { imageAssetId: id, retireeLe: null },
    });
    if (actives > 0) {
      rapport.ignores.push({ cible: id, motif: "référencé par une épingle active" });
      continue;
    }
    rapport.assets.push({ id });
    aRetirer.push(id);
  }

  // 2. Dossiers du volume sans ligne en base (marqueur d'épingle exigé, jamais un lien, pas récent).
  let noms: string[] = [];
  try {
    noms = await readdir(racine);
  } catch {
    noms = [];
  }
  const candidatsDossiers: string[] = [];
  const limite = maintenant.getTime() - DELAI_DOSSIER_MS;
  for (const nom of noms) {
    const p = cheminSur(racine, nom);
    if (p === null || !(await estDossierReel(p)) || !(await aLeMarqueur(p))) continue;
    if ((await lstat(p)).mtime.getTime() > limite) continue;
    candidatsDossiers.push(nom);
  }
  if (candidatsDossiers.length > 0) {
    const connus = new Set(
      (
        await client.imageAsset.findMany({
          where: { id: { in: candidatsDossiers } },
          select: { id: true },
        })
      ).map((a) => a.id),
    );
    rapport.dossiers = candidatsDossiers.filter((n) => !connus.has(n)).sort();
  }

  if (essai) return rapport;

  // 3. Retrait réel : base d'abord (lignes d'épingle, puis asset), fichiers après le commit.
  //    Chaque asset (transaction) et chaque `rm` est isolé : un échec est noté dans `ignores` et le
  //    reste continue. Le journal est écrit dans un `finally` : il dit ce qui a VRAIMENT été retiré,
  //    même si une étape lève.
  const supprimer =
    options.supprimerDossier ?? ((p: string) => rm(p, { recursive: true, force: false }));
  const dossiersARetirer = new Set<string>(rapport.dossiers);
  const dossiersRetires: string[] = [];
  const assetsRetires: string[] = [];
  try {
    for (const id of aRetirer) {
      try {
        const ok = await client.$transaction(async (tx) => {
          // Même verrou que la réception (`verrouiller(visuelId, index)`, reception.ts).
          const lignes = await tx.epingleSurPage.findMany({
            where: { imageAssetId: id },
            select: { visuelId: true, index: true },
          });
          const cles = lignes.map((l) => `epingle:${l.visuelId}:${l.index}`).sort();
          for (const cle of cles) {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${cle}))`;
          }
          // Relecture SOUS verrou : une épingle réactivée entre-temps bloque le retrait.
          const actives = await tx.epingleSurPage.count({
            where: { imageAssetId: id, retireeLe: null },
          });
          if (actives > 0) return null;
          // Seulement les lignes retirées ; l'image seulement si elle est toujours désactivée.
          const { count } = await tx.epingleSurPage.deleteMany({
            where: { imageAssetId: id, retireeLe: { not: null } },
          });
          const image = await tx.imageAsset.deleteMany({ where: { id, isActive: false } });
          if (image.count !== 1) throw new ErreurRetraitAnnule(id);
          // Journal DANS la transaction : écrit si et seulement si la suppression est validée.
          await tx.activityLog.create({
            data: {
              adminUserId: options.adminUserId ?? null,
              action: ACTION_JOURNAL_ORPHELINS,
              targetType: "image_bank",
              targetId: id,
              changes: { asset: id, lignes: count },
            },
          });
          return count;
        });
        if (ok === null) {
          rapport.ignores.push({ cible: id, motif: "référencé par une épingle active" });
          continue;
        }
        rapport.retires.assets += 1;
        rapport.retires.lignes += ok;
        assetsRetires.push(id);
        dossiersARetirer.add(id);
      } catch (err) {
        rapport.ignores.push({
          cible: id,
          motif: `échec du retrait en base : ${messageErreur(err)}`,
        });
      }
    }

    for (const id of dossiersARetirer) {
      const p = cheminSur(racine, id);
      if (p === null || !(await estDossierReel(p))) continue;
      try {
        await supprimer(p);
        rapport.retires.dossiers += 1;
        dossiersRetires.push(id);
      } catch (err) {
        rapport.ignores.push({
          cible: id,
          motif: `échec du retrait du dossier : ${messageErreur(err)}`,
        });
      }
    }
  } finally {
    if (
      rapport.retires.assets + rapport.retires.dossiers + rapport.retires.lignes > 0 ||
      rapport.ignores.length > 0
    ) {
      await client.activityLog.create({
        data: {
          adminUserId: options.adminUserId ?? null,
          action: ACTION_JOURNAL_ORPHELINS,
          targetType: "image_bank",
          changes: {
            assets: assetsRetires,
            dossiers: dossiersRetires,
            ignores: rapport.ignores,
            retires: rapport.retires,
          },
        },
      });
    }
  }
  return rapport;
}

function messageErreur(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

import "server-only";

import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ReactElement } from "react";
import satori from "satori";
import sharp from "sharp";
import { jetonsFiche } from "@/lib/equipe/palette";
import { visuelExigeVraiePhoto } from "../../kit-reseaux-photo";
import { specVisuel } from "../zones";
import { OCTETS_MIN_GOOGLE } from "../zones";
import type { CleReseau, FichierKit, PersonneKit, SpecVisuel } from "../types";
import { LARGEUR_RENDU_APERCU_KIT } from "../../miniatures";
import { GABARITS } from "./registre";
import { logoOfficiel } from "./logo";
import { photoPng } from "./photo";
import { mesureurTtf, type Mesureur } from "./mesure";
import { chargerPolices } from "./polices";

const couleursDe = (p: PersonneKit) => {
  const c = p.couleurs ?? p.palette;
  return c === "defaut" ? null : c;
};

/** Monte à CHAQUE changement visuel d'un gabarit : invalide le cache mémoire. */
export const VERSION_GABARITS = 3;

export interface OptionsRendu {
  format?: "png" | "svg";
}

/**
 * Monte à CHAQUE changement du rendu réduit des aperçus (taille, qualité, méthode) : invalide les caches des
 * aperçus, mémoire et disque. Le téléchargement n'en dépend pas.
 */
export const VERSION_APERCUS = 1;

const CACHE_MAX = 24;
/** LRU en mémoire : le plus récent en dernier. Un tableau (pas de `.delete`, compté par le cliquet RGPD). */
let cache: [string, FichierKit][] = [];

/**
 * Rendus EN COURS, par clé : une seconde demande du même visuel (l'aperçu puis le téléchargement, deux onglets)
 * attend le rendu en vol au lieu d'en relancer un.
 */
let enVol: [string, Promise<FichierKit | null>][] = [];

/**
 * Au plus UN aperçu rastérisé à la fois. Mesuré le 2026-12-12 : la rastérisation d'un visuel (librsvg, ombres
 * floues sur de grandes zones) prend 2,5 à 5 s d'un fil du pool libuv (4 fils), et une page « Mon kit réseaux »
 * en demande ~19 d'un coup (~28 s de calcul). Sans file, ces rendus occupaient tout le pool : la navigation
 * suivante et les téléchargements attendaient derrière (Gate B, PR #3585 : clic et PNG expirés à 15 s). Les
 * téléchargements ne passent PAS par cette file : ils ne font jamais la queue derrière des aperçus.
 */
const APERCUS_SIMULTANES = 1;
let apercusEnCours = 0;
const fileApercus: (() => void)[] = [];

function prendreTourApercu(): Promise<void> {
  if (apercusEnCours < APERCUS_SIMULTANES) {
    apercusEnCours++;
    return Promise.resolve();
  }
  return new Promise((suite) => {
    fileApercus.push(suite);
  });
}

function rendreTourApercu(): void {
  const suivant = fileApercus.shift();
  // Le tour passe directement au suivant (le compte ne bouge pas) ; sinon il se libère.
  if (suivant) suivant();
  else apercusEnCours--;
}

function lireCache(k: string): FichierKit | undefined {
  const deja = cache.find(([c]) => c === k)?.[1];
  if (deja) cache = [...cache.filter(([c]) => c !== k), [k, deja]];
  return deja;
}

function cle(p: PersonneKit, reseau: CleReseau, id: string, o: OptionsRendu): string {
  const trie = JSON.stringify(
    Object.fromEntries(Object.entries(p).sort(([a], [b]) => a.localeCompare(b))),
  );
  return createHash("sha256")
    .update(`${VERSION_GABARITS}|${reseau}|${id}|${o.format ?? "png"}|${trie}`)
    .digest("hex");
}

/**
 * Ce visuel exige-t-il la VRAIE photo de la personne ? Seuls ceux dont la photo est tout le visuel (Google :
 * couverture et photo d'équipe). Les autres montrent, sans photo, le monogramme de l'initiale du prénom.
 */
export function exigePhoto(spec: SpecVisuel): boolean {
  return visuelExigeVraiePhoto(spec.gabarit);
}

let mesureurs: Promise<Record<700 | 800, Mesureur>> | null = null;
export function mesureursManrope(): Promise<Record<700 | 800, Mesureur>> {
  mesureurs ??= chargerPolices().then((polices) => {
    const de = (poids: 700 | 800) =>
      mesureurTtf(polices.find((f) => f.name === "Manrope" && f.weight === poids)!.data);
    return { 700: de(700), 800: de(800) };
  });
  return mesureurs;
}

/** L'arbre JSX d'un visuel (avant satori) ; `null` si le gabarit n'est pas écrit ou la photo manque. */
export async function construireArbre(
  p: PersonneKit,
  spec: SpecVisuel,
): Promise<ReactElement | null> {
  const gabarit = GABARITS[spec.gabarit];
  if (!gabarit) return null;
  // Sans page : le monogramme remplace la photo (sauf si la fiche en porte une, envoyée et acceptée), sauf là où la
  // photo réelle est tout le visuel (Google) : alors seulement avec elle.
  if (p.sansPage && !p.jetonPhoto && visuelExigeVraiePhoto(spec.gabarit)) return null;
  if (exigePhoto(spec) && !p.sansPage && !p.jetonPhoto) return null;
  const photo = await photoPng(p.jetonPhoto);
  if (exigePhoto(spec) && !p.sansPage && !photo) return null;
  if (p.sansPage && p.jetonPhoto && !photo && visuelExigeVraiePhoto(spec.gabarit)) return null;
  const m = await mesureursManrope();
  return await gabarit({
    p,
    spec,
    jetons: jetonsFiche(couleursDe(p)),
    logo: await logoOfficiel(),
    photo,
    polices: await chargerPolices(),
    mesurer: (poids) => m[poids],
  });
}

/**
 * Rend un visuel du kit. `null` = visuel inconnu, gabarit absent ou photo manquante (la route répond 404).
 * Lève si le fichier rendu ne respecte pas la spécification : jamais de fichier faux.
 */
export async function rendreVisuel(
  p: PersonneKit,
  reseau: CleReseau,
  idVisuel: string,
  opts: OptionsRendu = {},
): Promise<FichierKit | null> {
  const spec = specVisuel(reseau, idVisuel);
  if (!spec) return null;
  const k = cle(p, reseau, idVisuel, opts);
  const deja = lireCache(k);
  if (deja) return deja;
  return rendreUneFois(k, p, spec, reseau, idVisuel, opts);
}

/** Un seul rendu par clé à la fois : une demande pendant le rendu reçoit le même résultat. */
function rendreUneFois(
  k: string,
  p: PersonneKit,
  spec: SpecVisuel,
  reseau: CleReseau,
  idVisuel: string,
  opts: OptionsRendu,
): Promise<FichierKit | null> {
  const vol = enVol.find(([c]) => c === k)?.[1];
  if (vol) return vol;
  const promesse = produire(k, p, spec, reseau, idVisuel, opts);
  enVol = [...enVol, [k, promesse]];
  void promesse
    .finally(() => {
      enVol = enVol.filter(([c]) => c !== k);
    })
    .catch(() => undefined);
  return promesse;
}

async function produire(
  k: string,
  p: PersonneKit,
  spec: SpecVisuel,
  reseau: CleReseau,
  idVisuel: string,
  opts: OptionsRendu,
): Promise<FichierKit | null> {
  const arbre = await construireArbre(p, spec);
  if (!arbre) return null;
  const svg = await satori(arbre, {
    width: spec.largeur,
    height: spec.hauteur,
    fonts: await chargerPolices(),
  });

  let fichier: FichierKit;
  if (opts.format === "svg") {
    fichier = {
      octets: Buffer.from(svg),
      type: "image/svg+xml",
      nomFichier: spec.nomFichier(p.nom).replace(/\.png$/, ".svg"),
      largeur: spec.largeur,
      hauteur: spec.hauteur,
    };
  } else {
    const png = await sharp(Buffer.from(svg), { density: 72 })
      .resize(spec.largeur, spec.hauteur, { fit: "fill" })
      .toColourspace("srgb")
      .png({ compressionLevel: 9, adaptiveFiltering: true })
      .toBuffer();
    const meta = await sharp(png).metadata();
    if (meta.width !== spec.largeur || meta.height !== spec.hauteur) {
      throw new Error(
        `visuel ${reseau}/${idVisuel} : dimensions ${meta.width}×${meta.height} au lieu de ${spec.largeur}×${spec.hauteur}`,
      );
    }
    if (png.length > spec.octetsMax) {
      throw new Error(
        `visuel ${reseau}/${idVisuel} : ${png.length} octets, plafond ${spec.octetsMax}`,
      );
    }
    if (spec.nature === "photo-activite" && png.length < OCTETS_MIN_GOOGLE) {
      throw new Error(
        `visuel ${reseau}/${idVisuel} : ${png.length} octets, plancher Google ${OCTETS_MIN_GOOGLE}`,
      );
    }
    fichier = {
      octets: png,
      type: "image/png",
      nomFichier: spec.nomFichier(p.nom),
      largeur: spec.largeur,
      hauteur: spec.hauteur,
    };
  }
  cache = [...cache, [k, fichier] as [string, FichierKit]].slice(-CACHE_MAX);
  return fichier;
}

/** Un aperçu réduit : WebP à la taille d'affichage, jamais un fichier à télécharger. */
export interface ApercuKit {
  octets: Buffer;
  type: "image/webp";
  largeur: number;
  hauteur: number;
}

const APERCUS_EN_MEMOIRE_MAX = 64;
let cacheApercus: [string, ApercuKit][] = [];
let apercusEnVol: [string, Promise<ApercuKit | null>][] = [];

/** Dossier d'aperçus du CONTENEUR (disque temporaire, perdu au redémarrage : seulement un accélérateur). */
export function dossierApercusDisque(): string {
  return process.env["KIT_APERCUS_DIR"] ?? join(tmpdir(), "axion-kit-apercus");
}

/**
 * Clé d'un aperçu : visuel + empreinte de TOUTES les données de la personne (prénom, couleurs, photo…) + version
 * du gabarit + version du rendu réduit. Une donnée change : une autre clé, jamais un aperçu périmé.
 */
export function cleApercu(p: PersonneKit, reseau: CleReseau, id: string): string {
  const trie = JSON.stringify(
    Object.fromEntries(Object.entries(p).sort(([a], [b]) => a.localeCompare(b))),
  );
  return createHash("sha256")
    .update(`apercu|${VERSION_GABARITS}|${VERSION_APERCUS}|${reseau}|${id}|${trie}`)
    .digest("hex");
}

function lireApercuMemoire(k: string): ApercuKit | undefined {
  const deja = cacheApercus.find(([c]) => c === k)?.[1];
  if (deja) cacheApercus = [...cacheApercus.filter(([c]) => c !== k), [k, deja]];
  return deja;
}

function memoriserApercu(k: string, a: ApercuKit): void {
  cacheApercus = [...cacheApercus.filter(([c]) => c !== k), [k, a] as [string, ApercuKit]].slice(
    -APERCUS_EN_MEMOIRE_MAX,
  );
}

/** L'aperçu du disque : `null` s'il manque ou s'il est abîmé (on le rend de nouveau). Ne lève jamais. */
async function lireApercuDisque(k: string, spec: SpecVisuel): Promise<ApercuKit | null> {
  try {
    const octets = await readFile(join(dossierApercusDisque(), `${k}.webp`));
    const m = await sharp(octets).metadata();
    const d = dimensionsReduites(spec);
    if (m.format !== "webp" || m.width !== d.largeur || m.height !== d.hauteur) return null;
    return { octets, type: "image/webp", largeur: d.largeur, hauteur: d.hauteur };
  } catch {
    return null;
  }
}

/** Âge maximal d'un aperçu sur disque, et délai minimal entre deux ménages. */
const AGE_MAX_APERCU_DISQUE_MS = 7 * 24 * 3600 * 1000;
const DELAI_MENAGE_MS = 3600 * 1000;
let dernierMenage = 0;

/** Retire du disque les aperçus de plus de 7 jours (au plus une fois par heure). Ne lève jamais. */
async function menagerApercusDisque(dossier: string): Promise<void> {
  const maintenant = Date.now();
  if (maintenant - dernierMenage < DELAI_MENAGE_MS) return;
  dernierMenage = maintenant;
  try {
    for (const nom of await readdir(dossier)) {
      if (!nom.endsWith(".webp") && !nom.endsWith(".tmp")) continue;
      const chemin = join(dossier, nom);
      const { mtimeMs } = await stat(chemin);
      if (maintenant - mtimeMs > AGE_MAX_APERCU_DISQUE_MS)
        await unlink(chemin).catch(() => undefined);
    }
  } catch {
    // Dossier absent ou illisible : rien à ménager.
  }
}

/** Écriture atomique (fichier temporaire puis renommage), droits du propriétaire seul. Ne lève jamais. */
async function ecrireApercuDisque(k: string, octets: Buffer): Promise<void> {
  try {
    const dossier = dossierApercusDisque();
    await mkdir(dossier, { recursive: true, mode: 0o700 });
    const tmp = join(dossier, `${k}.${process.pid}.${Date.now()}.tmp`);
    await writeFile(tmp, octets, { mode: 0o600 });
    await rename(tmp, join(dossier, `${k}.webp`));
    await menagerApercusDisque(dossier);
  } catch {
    // Disque plein ou en lecture seule : l'aperçu reste servi depuis la mémoire.
  }
}

/** Les dimensions de l'aperçu réduit : même rapport que le visuel, jamais agrandi. */
export function dimensionsReduites(spec: SpecVisuel): { largeur: number; hauteur: number } {
  const l = Math.min(spec.largeur, LARGEUR_RENDU_APERCU_KIT);
  return { largeur: l, hauteur: Math.round((spec.hauteur * l) / spec.largeur) };
}

/**
 * L'APERÇU d'un visuel (WebP réduit), pour l'espace et la console : rastérisé DIRECTEMENT à la taille d'affichage
 * (le SVG de satori est vectoriel : librsvg dessine moins de pixels, donc ses masques et ses flous coûtent
 * d'autant moins), au lieu de rastériser la taille exacte du réseau puis de la réduire. Caches : mémoire, puis
 * disque du conteneur. Il attend son tour dans la file des aperçus. `null` = visuel inconnu, gabarit absent, photo
 * manquante, ou demande abandonnée. Le téléchargement (`rendreVisuel`) est inchangé.
 */
export async function rendreApercuReduit(
  p: PersonneKit,
  reseau: CleReseau,
  idVisuel: string,
  opts: { signal?: AbortSignal } = {},
): Promise<ApercuKit | null> {
  const spec = specVisuel(reseau, idVisuel);
  if (!spec) return null;
  const k = cleApercu(p, reseau, idVisuel);
  const enMemoire = lireApercuMemoire(k);
  if (enMemoire) return enMemoire;
  const surDisque = await lireApercuDisque(k, spec);
  if (surDisque) {
    memoriserApercu(k, surDisque);
    return surDisque;
  }
  // Chaque appelant attend SON tour et teste SON signal : un appelant abandonné ne prive jamais les suivants.
  await prendreTourApercu();
  try {
    // Le signal d'abord : un appelant abandonné reçoit `null` même si le rendu d'un autre vient de finir.
    if (opts.signal?.aborted) return null;
    const pendantLAttente = lireApercuMemoire(k);
    if (pendantLAttente) return pendantLAttente;
    // Le dédoublonnage ne couvre que le rendu lui-même.
    const vol = apercusEnVol.find(([c]) => c === k)?.[1];
    if (vol) return await vol;
    const promesse = produireApercu(k, p, spec);
    apercusEnVol = [...apercusEnVol, [k, promesse]];
    try {
      return await promesse;
    } finally {
      apercusEnVol = apercusEnVol.filter(([c]) => c !== k);
    }
  } finally {
    rendreTourApercu();
  }
}

async function produireApercu(
  k: string,
  p: PersonneKit,
  spec: SpecVisuel,
): Promise<ApercuKit | null> {
  const arbre = await construireArbre(p, spec);
  if (!arbre) return null;
  const svg = await satori(arbre, {
    width: spec.largeur,
    height: spec.hauteur,
    fonts: await chargerPolices(),
  });
  const d = dimensionsReduites(spec);
  const octets = await sharp(Buffer.from(svg), { density: (72 * d.largeur) / spec.largeur })
    .resize(d.largeur, d.hauteur, { fit: "fill" })
    .toColourspace("srgb")
    .webp({ quality: 74 })
    .toBuffer();
  const apercu: ApercuKit = { octets, type: "image/webp", largeur: d.largeur, hauteur: d.hauteur };
  memoriserApercu(k, apercu);
  await ecrireApercuDisque(k, octets);
  return apercu;
}

/** Vide le cache (tests). */
export function viderCacheRendu(): void {
  cache = [];
  enVol = [];
  cacheApercus = [];
  apercusEnVol = [];
  dernierMenage = 0;
}

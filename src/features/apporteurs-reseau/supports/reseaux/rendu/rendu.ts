import "server-only";

import { createHash } from "node:crypto";
import type { ReactElement } from "react";
import satori from "satori";
import sharp from "sharp";
import { jetonsFiche } from "@/lib/equipe/palette";
import { visuelExigeVraiePhoto } from "../../kit-reseaux-photo";
import { specVisuel } from "../zones";
import { OCTETS_MIN_GOOGLE } from "../zones";
import type { CleReseau, FichierKit, PersonneKit, SpecVisuel } from "../types";
import { GABARITS } from "./registre";
import { logoOfficiel } from "./logo";
import { photoPng } from "./photo";
import { mesureurTtf, type Mesureur } from "./mesure";
import { chargerPolices } from "./polices";

/** Monte à CHAQUE changement visuel d'un gabarit : invalide le cache mémoire. */
export const VERSION_GABARITS = 2;

export interface OptionsRendu {
  format?: "png" | "svg";
  /**
   * Rendu demandé pour un APERÇU affiché dans l'espace ou la console (pas un téléchargement) : il attend son tour
   * dans la file des aperçus (`APERCUS_SIMULTANES`). Le fichier rendu est le même (même clé de cache).
   */
  apercu?: boolean;
  /** Demande abandonnée (page fermée) : un aperçu encore en file n'est pas rendu, il rend `null`. */
  signal?: AbortSignal;
}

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
    jetons: jetonsFiche(p.palette === "defaut" ? null : p.palette),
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
  if (!opts.apercu) return rendreUneFois(k, p, spec, reseau, idVisuel, opts);
  await prendreTourApercu();
  try {
    // Le visuel a pu être rendu pendant l'attente (téléchargement, autre aperçu).
    const pendantLAttente = lireCache(k);
    if (pendantLAttente) return pendantLAttente;
    // Personne n'attend plus cet aperçu : ne pas occuper le tour pour rien.
    if (opts.signal?.aborted) return null;
    return await rendreUneFois(k, p, spec, reseau, idVisuel, opts);
  } finally {
    rendreTourApercu();
  }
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

/** Vide le cache (tests). */
export function viderCacheRendu(): void {
  cache = [];
  enVol = [];
}

/**
 * Listes de cas : la carte (seuls champs qu'une liste reçoit), les filtres, l'ordre sans voisins côte à côte, la
 * pagination et les adresses de liste. Module PUR (aucun accès au catalogue) : les pages lui passent les cas publics.
 */
import {
  FACETTES_GAIN,
  FACETTES_TAILLE,
  FAMILLES_FONCTION,
  FAMILLES_SECTEUR,
  NOM_GAIN,
  fonctionsDuCas,
  secteursDuCas,
  taillesDuCas,
  type TailleFiltrable,
} from "./facettes";
import { sceneDuDecor, type Scene } from "./decors";
import type { CasConcret, Gain } from "./types";

/** Ce qu'une carte de liste affiche. Le hub ne reçoit QUE cela d'un cas (jamais la fiche entière). */
export interface CarteCas {
  slug: string;
  titre: string;
  resume: string;
  gain: Gain;
  nomGain: string;
  scene: Scene;
  decor: string;
}

export function versCarte(cas: CasConcret): CarteCas {
  return {
    slug: cas.slug,
    titre: cas.titre,
    resume: cas.resume_court,
    gain: cas.gain_principal,
    nomGain: NOM_GAIN[cas.gain_principal],
    scene: sceneDuDecor(cas.decor),
    decor: cas.decor,
  };
}

export interface Filtres {
  gain?: Gain;
  secteur?: string;
  fonction?: string;
  taille?: TailleFiltrable;
}

export function filtrer<T extends CasConcret>(cas: ReadonlyArray<T>, f: Filtres): T[] {
  return cas.filter(
    (c) =>
      (!f.gain || c.gain_principal === f.gain) &&
      (!f.secteur || secteursDuCas(c).includes(f.secteur)) &&
      (!f.fonction || fonctionsDuCas(c).includes(f.fonction)) &&
      (!f.taille || taillesDuCas(c).includes(f.taille)),
  );
}

type AvecVoisins = Pick<CasConcret, "id" | "cas_voisins">;

/** Deux cas sont voisins si l'un cite l'autre dans `cas_voisins` (relation rendue symétrique). */
export function sontVoisins(a: AvecVoisins, b: AvecVoisins): boolean {
  return a.cas_voisins.includes(b.id) || b.cas_voisins.includes(a.id);
}

/**
 * Range une liste pour que deux cas voisins ne soient JAMAIS l'un après l'autre. L'ordre d'entrée est gardé autant
 * que possible. Quand aucun rangement n'existe (ex. une liste de deux cas voisins), un intercalaire `null` les
 * sépare : la page y pose une carte qui n'est pas un cas.
 */
export function ordonnerSansVoisins<T extends AvecVoisins>(cas: ReadonlyArray<T>): Array<T | null> {
  const reste = [...cas];
  const rang: Array<T | null> = [];
  const libreEntre = (c: T, avant: T | null | undefined, apres: T | null | undefined) =>
    (!avant || !sontVoisins(avant, c)) && (!apres || !sontVoisins(apres, c));
  while (reste.length > 0) {
    const dernier = rang[rang.length - 1];
    const i = reste.findIndex((c) => !dernier || !sontVoisins(dernier, c));
    if (i !== -1) {
      rang.push(...reste.splice(i, 1));
      continue;
    }
    // Tous les cas restants sont voisins du dernier : on cherche une place plus haut dans la liste.
    const c = reste.shift() as T;
    let place = -1;
    for (let j = 0; j < rang.length; j++) {
      if (libreEntre(c, j > 0 ? rang[j - 1] : null, rang[j])) {
        place = j;
        break;
      }
    }
    if (place === -1) rang.push(null, c);
    else rang.splice(place, 0, c);
  }
  return rang;
}

/** Vrai si la liste (intercalaires compris) ne pose nulle part deux voisins côte à côte. */
export function aucunVoisinCoteACote<T extends AvecVoisins>(
  rang: ReadonlyArray<T | null>,
): boolean {
  for (let i = 1; i < rang.length; i++) {
    const a = rang[i - 1];
    const b = rang[i];
    if (a && b && sontVoisins(a, b)) return false;
  }
  return true;
}

export const CAS_PAR_PAGE = 12;

export interface Page<T> {
  elements: T[];
  page: number;
  pages: number;
  total: number;
}

/** Découpe une liste en pages. `page` hors bornes : `null` (la route répond 404). */
export function paginer<T>(
  elements: ReadonlyArray<T>,
  page: number,
  parPage: number = CAS_PAR_PAGE,
): Page<T> | null {
  const pages = Math.max(1, Math.ceil(elements.length / parPage));
  if (!Number.isInteger(page) || page < 1 || page > pages) return null;
  return {
    elements: elements.slice((page - 1) * parPage, page * parPage),
    page,
    pages,
    total: elements.length,
  };
}

/* ── Adresses ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

export const CHEMIN_HUB = "/cas-concrets";
export const CHEMIN_LISTE = `${CHEMIN_HUB}/liste`;

/**
 * Adresse d'une liste (sans le préfixe `/fr`). Sans filtre et page 1 : le hub. Sinon des segments dans un ordre
 * FIXE : gain, secteur, fonction, taille, page. Une seule adresse par vue : aucun doublon d'URL.
 */
export function adresseListe(f: Filtres, page = 1): string {
  const segments: string[] = [];
  const gain = FACETTES_GAIN.find((x) => x.cle === f.gain);
  const secteur = FAMILLES_SECTEUR.find((x) => x.cle === f.secteur);
  const fonction = FAMILLES_FONCTION.find((x) => x.cle === f.fonction);
  const taille = FACETTES_TAILLE.find((x) => x.cle === f.taille);
  if (gain) segments.push(`gain-${gain.url}`);
  if (secteur) segments.push(`secteur-${secteur.url}`);
  if (fonction) segments.push(`fonction-${fonction.url}`);
  if (taille) segments.push(`taille-${taille.url}`);
  if (page > 1) segments.push(`page-${page}`);
  return segments.length === 0 ? CHEMIN_HUB : `${CHEMIN_LISTE}/${segments.join("/")}`;
}

const ORDRE = ["gain", "secteur", "fonction", "taille", "page"] as const;

/**
 * Lit les segments d'une adresse de liste. `null` si l'adresse n'est pas la forme canonique (segment inconnu, ordre
 * différent, doublon, `page-1`, liste vide) : la route répond alors 404, jamais une deuxième adresse pour la même vue.
 */
export function lireSegments(
  segments: ReadonlyArray<string>,
): { filtres: Filtres; page: number } | null {
  if (segments.length === 0) return null;
  const filtres: Filtres = {};
  let page = 1;
  let rang = -1;
  for (const s of segments) {
    const coupe = s.indexOf("-");
    if (coupe < 1) return null;
    const type = s.slice(0, coupe) as (typeof ORDRE)[number];
    const valeur = s.slice(coupe + 1);
    const r = ORDRE.indexOf(type);
    if (r === -1 || r <= rang) return null;
    rang = r;
    if (type === "gain") {
      const x = FACETTES_GAIN.find((g) => g.url === valeur);
      if (!x) return null;
      filtres.gain = x.cle;
    } else if (type === "secteur") {
      const x = FAMILLES_SECTEUR.find((g) => g.url === valeur);
      if (!x) return null;
      filtres.secteur = x.cle;
    } else if (type === "fonction") {
      const x = FAMILLES_FONCTION.find((g) => g.url === valeur);
      if (!x) return null;
      filtres.fonction = x.cle;
    } else if (type === "taille") {
      const x = FACETTES_TAILLE.find((g) => g.url === valeur);
      if (!x) return null;
      filtres.taille = x.cle;
    } else {
      if (!/^[1-9]\d{0,3}$/.test(valeur)) return null;
      page = Number(valeur);
      if (page < 2) return null;
    }
  }
  return { filtres, page };
}

/** Nombre de filtres posés. */
export function nombreDeFiltres(f: Filtres): number {
  return [f.gain, f.secteur, f.fonction, f.taille].filter(Boolean).length;
}

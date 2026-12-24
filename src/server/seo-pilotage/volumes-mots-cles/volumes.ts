/**
 * F158 — volumes de recherche gratuits : logique PURE (aucun Prisma, aucun réseau).
 *
 * Le « volume » est un INDICE de classement relatif : la demande Bing du marché (impressions
 * hebdomadaires, ≈ 5 % du marché français) fusionnée avec un plancher Google (impressions de NOS
 * pages en Search Console). Il ne s'affiche jamais comme « recherches Google par mois » et ne crée
 * aucun sujet : il trie seulement ceux qui existent.
 */
import { normaliserRequete } from "../adaptateur/axion-server-content-gen-strategie-carte-requetes";

export const VERSION = 1;
/** Clé de `content_gen_config` qui porte la carte complète. */
export const CLE_CARTE_VOLUMES = "seo_volumes_mots_cles_v1";
/** Un mot mesuré depuis moins de ce nombre de jours n'est pas relu chez Bing. */
export const JOURS_AVANT_REMESURE = 90;
/** Un sujet du plan 365 dont le jour cible tombe dans cette fenêtre passe avant les autres. */
export const JOURS_PLAN_PROCHE = 60;
export const POSITION_PLACE_MAX = 20;
export const SEMAINES_BING_MAX = 12;
export const SEMAINES_BING_MIN = 4;

export { normaliserRequete };

export type Place = boolean | "bing";

export interface EntreeVolume {
  /** Volume mensuel indice ; `null` si aucune source n'a répondu. */
  v: number | null;
  /** Demande Bing mensuelle ; `null` = pas mesurée. */
  bing: number | null;
  /** Impressions Google de nos pages sur 13 semaines. */
  gsc: number;
  place: Place;
  /** Position moyenne Google (13 semaines) ; `null` si aucune impression. */
  pos: number | null;
  /** Date de la dernière mesure Bing, AAAA-MM-JJ ; chaîne vide = jamais mesuré chez Bing. */
  le: string;
  /** Terme d'origine (lisible). */
  ex: string;
}

export type CarteVolumes = Record<string, EntreeVolume>;

export interface Candidat {
  /** Clé normalisée (`normaliserRequete`). */
  readonly cle: string;
  readonly terme: string;
  readonly source: "campagne" | "plan365";
  /** Plan 365 / titres 2027 seulement. */
  readonly jourCible?: string;
  readonly prioritaire?: boolean;
}

export interface MesureGsc {
  readonly impressions: number;
  /** Position moyenne pondérée par les impressions. */
  readonly position: number | null;
}

const MS_JOUR = 86_400_000;

function jourIso(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function joursEntre(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / MS_JOUR);
}

/** Demande mensuelle Bing : moyenne hebdomadaire des 12 dernières semaines × 52/12. `null` si < 4 semaines. */
export function volumeMensuelBing(
  semaines: ReadonlyArray<{ readonly semaine: Date; readonly impressions: number }>,
): number | null {
  const parSemaine = new Map<string, number>();
  for (const s of semaines) {
    if (Number.isNaN(s.semaine.getTime()) || !Number.isFinite(s.impressions)) continue;
    const k = jourIso(s.semaine);
    parSemaine.set(k, (parSemaine.get(k) ?? 0) + Math.max(0, s.impressions));
  }
  const dernieres = [...parSemaine.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .slice(-SEMAINES_BING_MAX);
  if (dernieres.length < SEMAINES_BING_MIN) return null;
  const somme = dernieres.reduce((t, [, n]) => t + n, 0);
  return Math.round(((somme / dernieres.length) * 52) / 12);
}

/** `max(bingMensuel ?? 0, round(gsc13sem / 3))` ; `null` si aucune source ne répond. */
export function fusionnerVolume(x: { bing: number | null; gsc: number }): number | null {
  if (x.bing === null && x.gsc <= 0) return null;
  return Math.max(x.bing ?? 0, Math.round(Math.max(0, x.gsc) / 3));
}

export function estPlace(x: { gsc: number; pos: number | null; placeBing: boolean }): Place {
  if (x.gsc >= 1 && x.pos !== null && x.pos <= POSITION_PLACE_MAX) return true;
  return x.placeBing ? "bing" : false;
}

/** Candidats à mesurer chez Bing, dans l'ordre, bornés à `max`. Une clé normalisée compte une fois. */
export function choisirLot(
  candidats: ReadonlyArray<Candidat>,
  carte: Readonly<CarteVolumes>,
  maintenant: Date,
  max: number,
): Candidat[] {
  const aujourdhui = jourIso(maintenant);
  const vus = new Set<string>();
  const jamais: Array<{ c: Candidat; rang: number }> = [];
  const anciens: Array<{ c: Candidat; le: string }> = [];
  for (const c of candidats) {
    if (!c.cle || vus.has(c.cle)) continue;
    vus.add(c.cle);
    const e = carte[c.cle];
    if (!e || !e.le) {
      let rang = 3;
      if (c.source === "plan365") {
        const j = c.jourCible ? joursEntre(aujourdhui, c.jourCible) : null;
        if (c.prioritaire === true) rang = 0;
        else if (j !== null && j <= JOURS_PLAN_PROCHE) rang = 1;
        else rang = 2;
      }
      jamais.push({ c, rang });
    } else if (joursEntre(e.le, aujourdhui) > JOURS_AVANT_REMESURE) {
      anciens.push({ c, le: e.le });
    }
  }
  jamais.sort((a, b) => a.rang - b.rang || (a.c.cle < b.c.cle ? -1 : a.c.cle > b.c.cle ? 1 : 0));
  anciens.sort((a, b) => (a.le < b.le ? -1 : a.le > b.le ? 1 : a.c.cle < b.c.cle ? -1 : 1));
  return [...jamais.map((x) => x.c), ...anciens.map((x) => x.c)].slice(0, Math.max(0, max));
}

export interface LigneClassee extends EntreeVolume {
  readonly cle: string;
  readonly terme: string;
  readonly source: Candidat["source"];
}

const RANG_PLACE = (p: Place): number => (p === false ? 0 : p === "bing" ? 1 : 2);

/** Vue triée : volume décroissant (sans volume en dernier), puis « non placé » d'abord, puis clé. */
export function classerMotsCles(
  carte: Readonly<CarteVolumes>,
  candidats: ReadonlyArray<Candidat>,
): LigneClassee[] {
  const vus = new Set<string>();
  const lignes: LigneClassee[] = [];
  for (const c of candidats) {
    if (!c.cle || vus.has(c.cle)) continue;
    vus.add(c.cle);
    const e = carte[c.cle] ?? {
      v: null,
      bing: null,
      gsc: 0,
      place: false as Place,
      pos: null,
      le: "",
      ex: c.terme,
    };
    lignes.push({ ...e, cle: c.cle, terme: c.terme, source: c.source });
  }
  return lignes.sort((a, b) => {
    const va = a.v ?? -1;
    const vb = b.v ?? -1;
    if (va !== vb) return vb - va;
    const pa = RANG_PLACE(a.place);
    const pb = RANG_PLACE(b.place);
    if (pa !== pb) return pa - pb;
    return a.cle < b.cle ? -1 : a.cle > b.cle ? 1 : 0;
  });
}

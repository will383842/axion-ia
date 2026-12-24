/**
 * Plans du site (P-sitemap-1) : mesure PURE de chaque plan contre les limites de Google et nos limites
 * internes, paliers d'alerte (60 % puis 80 %) et estimation de la date où un plan atteindra 80 %.
 * Aucun accès base, réseau ni variable d'environnement. Des nombres et des chemins de plans publics seulement.
 */

export type SourceLimite = "google" | "interne";
export type IdLimite = "urls" | "octets" | "images";

export interface Limite {
  readonly id: IdLimite;
  readonly source: SourceLimite;
  readonly max: number;
  readonly libelle: string;
}

/** Limites de Google pour un plan : 50 000 adresses, 50 Mo (non compressé), 1 000 images par page. */
export const LIMITES_GOOGLE: ReadonlyArray<Limite> = [
  { id: "urls", source: "google", max: 50_000, libelle: "adresses (limite Google : 50 000)" },
  {
    id: "octets",
    source: "google",
    max: 50 * 1024 * 1024,
    libelle: "poids (limite Google : 50 Mo)",
  },
  {
    id: "images",
    source: "google",
    max: 1_000,
    libelle: "images par page (limite Google : 1 000)",
  },
];
/**
 * Nos plafonds internes : ceux du CODE des plans, qui coupent en silence (les adresses en trop sortent du
 * plan sans erreur). Valeurs recopiées des routes ; `plans-du-site.spec.ts` rougit si l'une d'elles change
 * sans que cette table la suive. Les plans découpés automatiquement (villes) n'y figurent pas : un morceau
 * plein y est normal.
 */
export const PLAFONDS_INTERNES: Readonly<Record<string, number>> = {
  "/sitemap-images-blog.xml": 1_000,
  "/sitemaps/images-fr.xml": 1_000,
  "/sitemap-news-evergreen.xml": 1_000,
  "/sitemap-news.xml": 1_000,
  "/sitemap-blog.xml": 45_000,
  "/sitemap-knowledge.xml": 45_000,
};

/** Les limites qui s'appliquent à un plan : celles de Google, plus son plafond interne s'il en a un. */
export function limitesDe(chemin: string, decoupe = false): ReadonlyArray<Limite> {
  // Plan découpé (P-sitemap-5, l'index liste sa page 2) : une page pleine est normale.
  const max = decoupe ? undefined : PLAFONDS_INTERNES[chemin];
  if (max === undefined) return LIMITES_GOOGLE;
  return [
    {
      id: "urls",
      source: "interne",
      max,
      libelle: `adresses (plafond interne : ${max.toLocaleString("fr-FR")}, au-delà le plan est coupé)`,
    },
    ...LIMITES_GOOGLE,
  ];
}

export const PALIER_ATTENTION = 0.6;
export const PALIER_URGENT = 0.8;
export const HISTORIQUE_JOURS = 60;
/** Pas moins de ce nombre de relevés pour estimer une date (sinon : pas d'estimation). */
export const RELEVES_MIN_ESTIMATION = 5;
/** Au-delà de ce nombre de jours, la date estimée n'est pas annoncée. */
export const HORIZON_JOURS = 730;

export interface MesurePlan {
  readonly urls: number;
  readonly octets: number;
  /** Plus grand nombre d'images déclarées pour une même page du plan. */
  readonly imagesMax: number;
}

export type Palier = "ok" | "attention" | "urgent";

export interface Evaluation {
  /** Plus forte part d'une limite atteinte (1 = limite atteinte). */
  readonly part: number;
  readonly limite: Limite;
  readonly palier: Palier;
}

function valeur(m: MesurePlan, id: IdLimite): number {
  return id === "urls" ? m.urls : id === "octets" ? m.octets : m.imagesMax;
}

export function palierDe(part: number): Palier {
  return part >= PALIER_URGENT ? "urgent" : part >= PALIER_ATTENTION ? "attention" : "ok";
}

/** La limite la plus proche d'être atteinte (Google, ou plafond interne du plan `chemin`). */
export function evaluer(m: MesurePlan, chemin = "", decoupe = false): Evaluation {
  let pire: Evaluation | null = null;
  for (const l of limitesDe(chemin, decoupe)) {
    const part = valeur(m, l.id) / l.max;
    if (pire === null || part > pire.part) pire = { part, limite: l, palier: palierDe(part) };
  }
  // Les limites de Google ne sont jamais vides.
  return pire as Evaluation;
}

/** `/sitemap-images-blog.xml` est découpé si l'index liste `/sitemaps/images-blog/2.xml`. */
export function estDecoupe(chemin: string, chemins: ReadonlySet<string>): boolean {
  const nom = /^\/(?:sitemap-|sitemaps\/)([a-z-]+)\.xml$/.exec(chemin)?.[1];
  return nom !== undefined && chemins.has(`/sitemaps/${nom}/2.xml`);
}

export interface Releve {
  /** Jour AAAA-MM-JJ. */
  readonly jour: string;
  readonly part: number;
}

const MS_JOUR = 86_400_000;
const jourEnMs = (j: string): number => Date.parse(`${j}T00:00:00Z`);

/**
 * Date estimée (AAAA-MM-JJ) où la part atteindra 80 %, par droite des moindres carrés sur l'historique.
 * `null` : pas assez de relevés, déjà au palier, plan stable ou en baisse, ou date au-delà de l'horizon.
 */
export function dateAvant80(releves: ReadonlyArray<Releve>): string | null {
  const pts = releves
    .filter((r) => Number.isFinite(r.part) && !Number.isNaN(jourEnMs(r.jour)))
    .map((r) => ({ x: jourEnMs(r.jour) / MS_JOUR, y: r.part }))
    .sort((a, b) => a.x - b.x);
  if (pts.length < RELEVES_MIN_ESTIMATION) return null;
  const dernier = pts[pts.length - 1]!;
  if (dernier.y >= PALIER_URGENT) return null;
  const n = pts.length;
  const mx = pts.reduce((s, p) => s + p.x, 0) / n;
  const my = pts.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of pts) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
  }
  if (sxx === 0) return null;
  const pente = sxy / sxx;
  if (pente <= 1e-9) return null;
  const origine = my - pente * mx;
  const xCible = (PALIER_URGENT - origine) / pente;
  const jours = xCible - dernier.x;
  if (!Number.isFinite(jours) || jours > HORIZON_JOURS) return null;
  return new Date(Math.max(xCible, dernier.x) * MS_JOUR).toISOString().slice(0, 10);
}

export interface MesureTexte {
  readonly urls: number;
  readonly imagesMax: number;
}

/** Compte les `<url>` et le plus grand nombre de `<image:image>` par `<url>` d'un plan XML. */
export function compterPlan(xml: string): MesureTexte {
  let urls = 0;
  let imagesMax = 0;
  for (const m of xml.matchAll(/<url\b[\s\S]*?<\/url>/gi)) {
    urls += 1;
    const images = (m[0].match(/<image:image\b/gi) ?? []).length;
    if (images > imagesMax) imagesMax = images;
  }
  return { urls, imagesMax };
}

/** Nombre d'octets d'un texte XML en UTF-8 (le poids non compressé que Google plafonne). */
export function octetsDe(texte: string): number {
  return Buffer.byteLength(texte, "utf8");
}

export function pourcent(part: number): string {
  return `${Math.round(part * 100)} %`;
}

/** Les deux alertes (60 %, 80 %) ont chacune leur clé : un plan qui monte alerte une fois par palier. */
export function messagePalier(
  plan: string,
  e: Evaluation,
  date: string | null,
): { titre: string; detail: string } {
  const urgent = e.palier === "urgent";
  const fin = date
    ? ` Au rythme actuel, 80 % seraient atteints vers le ${date}.`
    : urgent
      ? ""
      : " Pas assez de recul (ou pas de croissance) pour estimer la date des 80 %.";
  const coupe =
    e.limite.source === "interne" && e.part >= 1
      ? " Le plafond est atteint : des adresses sont probablement absentes du plan."
      : "";
  return {
    titre: `${urgent ? "Plan du site proche de sa limite" : "Plan du site qui se remplit"} : ${plan} à ${pourcent(e.part)}`,
    detail: `Le plan ${plan} utilise ${pourcent(e.part)} de sa limite « ${e.limite.libelle} ».${coupe}${fin} Prévoir de le découper en plusieurs plans avant d'atteindre la limite.`,
  };
}

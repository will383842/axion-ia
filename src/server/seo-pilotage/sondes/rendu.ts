/**
 * Ce que voient les robots (R13) : HTML brut, SANS JavaScript, d'un petit échantillon de nos pages,
 * demandé en mobile et en ordinateur. Contrôle le contenu présent (H1, texte, liens, JSON-LD,
 * viewport), la parité des deux versions et les ressources interdites à Googlebot par robots.txt.
 */
import { TEMOINS, type Temoin } from "../donnees-structurees/temoins";
import { analyserRobots, estAutorise, type GroupeRobots } from "../hote/robots-txt";
import { requeteBornee, texteBorne, type Fetcher } from "./http";

export const RENDU_PAGES_MAX = 6;
/** Sous ce nombre de mots sans JavaScript, la page est quasi vide pour un robot. */
export const RENDU_MOTS_MIN = 200;

const UA_MOBILE =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Mobile Safari/537.36 AxionSondeRobots";
const UA_BUREAU = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 AxionSondeRobots";

export interface PageGabarit {
  readonly gabarit: string;
  readonly chemin: string;
}

/** Dernier relevé d'un gabarit ; gardé d'une semaine sur l'autre. */
export interface ReleveGabarit {
  readonly chemin: string;
  readonly releveLe: string;
  readonly motifs: ReadonlyArray<MotifRendu>;
}

/**
 * Six gabarits par semaine (R13), à tour de rôle. Un gabarit à motif prend la première adresse du
 * plan qui lui correspond ; sans adresse, il reste « pas encore mesuré ».
 */
export function gabaritsDeLaSemaine(
  jour: Date,
  cheminsDuPlan: Iterable<string>,
  temoins: ReadonlyArray<Temoin> = TEMOINS,
): PageGabarit[] {
  const tries = [...cheminsDuPlan].sort();
  const semaine = Math.floor(jour.getTime() / (7 * 86_400_000));
  const debut = (semaine * RENDU_PAGES_MAX) % Math.max(1, temoins.length);
  const pages: PageGabarit[] = [];
  for (let i = 0; i < Math.min(RENDU_PAGES_MAX, temoins.length); i += 1) {
    const t = temoins[(debut + i) % temoins.length]!;
    const chemin = t.chemin ?? tries.find((c) => t.motif?.test(c));
    if (chemin) pages.push({ gabarit: t.gabarit, chemin });
  }
  return pages;
}

export type MotifRendu =
  | "illisible"
  | "h1_absent"
  | "texte_court"
  | "liens_absents"
  | "jsonld_invalide"
  | "viewport_absent"
  | "parite_titre"
  | "parite_h1"
  | "parite_canonique"
  | "parite_jsonld"
  | "parite_liens"
  | "ressource_bloquee";

export interface RenduResultat {
  readonly statut: "ok" | "signale" | "indisponible";
  readonly pages: number;
  /** `null` = robots.txt illisible : les ressources ne sont pas jugées. */
  readonly ressourcesBloquees: number | null;
  readonly defauts: ReadonlyArray<{ readonly chemin: string; readonly motifs: MotifRendu[] }>;
  readonly parGabarit?: Readonly<Record<string, ReleveGabarit>>;
}

interface Vue {
  readonly titre: string;
  readonly h1: string;
  readonly mots: number;
  readonly liens: number;
  readonly canonique: string;
  readonly jsonld: string;
  readonly jsonldInvalide: boolean;
  readonly viewport: boolean;
  readonly ressources: string[];
}

const texte = (html: string): string =>
  html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function attribut(balise: string, nom: string): string | null {
  return new RegExp(`\\s${nom}\\s*=\\s*["']([^"']*)["']`, "i").exec(balise)?.[1] ?? null;
}

export function analyserVue(html: string, base: string): Vue {
  const types: string[] = [];
  let jsonldInvalide = false;
  for (const m of html.matchAll(
    /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const visiter = (x: unknown): void => {
        if (Array.isArray(x)) return x.forEach(visiter);
        if (typeof x !== "object" || x === null) return;
        const o = x as Record<string, unknown>;
        if (o["@type"] !== undefined) types.push(String(o["@type"]));
        visiter(o["@graph"]);
      };
      visiter(JSON.parse(m[1] ?? ""));
    } catch {
      jsonldInvalide = true;
    }
  }
  const sansScript = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template)\b[^>]*>[\s\S]*?<\/\1>/gi, " ");
  const corps = /<body\b[\s\S]*/i.exec(sansScript)?.[0] ?? sansScript;
  const hote = new URL(base).hostname;
  const locales = (url: string | null): string | null => {
    if (!url) return null;
    try {
      const u = new URL(url.replace(/&amp;/g, "&"), base);
      return u.hostname === hote ? `${u.pathname}${u.search}` : null;
    } catch {
      return null;
    }
  };
  const balises = (re: RegExp): string[] => [...html.matchAll(re)].map((m) => m[0]);
  const liensBalises = balises(/<link\b[^>]*>/gi);
  const ressources = [
    ...balises(/<(?:script|img)\b[^>]*>/gi).map((b) => attribut(b, "src")),
    ...liensBalises
      .filter((b) => /stylesheet/i.test(attribut(b, "rel") ?? ""))
      .map((b) => attribut(b, "href")),
  ].flatMap((u) => locales(u) ?? []);
  const canonique = liensBalises.find((b) => attribut(b, "rel")?.toLowerCase() === "canonical");
  return {
    titre: texte(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? ""),
    h1: texte(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(sansScript)?.[1] ?? ""),
    mots: texte(corps).split(" ").filter(Boolean).length,
    liens: new Set(
      [...corps.matchAll(/<a\b[^>]*>/gi)].flatMap((m) => locales(attribut(m[0], "href")) ?? []),
    ).size,
    canonique: canonique ? (attribut(canonique, "href") ?? "") : "",
    jsonld: types.sort().join(","),
    jsonldInvalide,
    viewport: /<meta\b[^>]*name=["']viewport["']/i.test(html),
    ressources: [...new Set(ressources)],
  };
}

function motifs(mobile: Vue, bureau: Vue): MotifRendu[] {
  const m: MotifRendu[] = [];
  // Google indexe la version mobile : c'est elle qu'on juge.
  if (!mobile.h1) m.push("h1_absent");
  if (mobile.mots < RENDU_MOTS_MIN) m.push("texte_court");
  if (mobile.liens === 0) m.push("liens_absents");
  if (mobile.jsonldInvalide) m.push("jsonld_invalide");
  if (!mobile.viewport) m.push("viewport_absent");
  if (mobile.titre !== bureau.titre) m.push("parite_titre");
  if (mobile.h1 !== bureau.h1) m.push("parite_h1");
  if (mobile.canonique !== bureau.canonique) m.push("parite_canonique");
  if (mobile.jsonld !== bureau.jsonld) m.push("parite_jsonld");
  if (Math.abs(mobile.liens - bureau.liens) > Math.max(mobile.liens, bureau.liens) * 0.1) {
    m.push("parite_liens");
  }
  return m;
}

export async function sondeRendu(d: {
  readonly fetcher: Fetcher;
  readonly hote: string;
  readonly chemins: ReadonlyArray<string>;
}): Promise<RenduResultat> {
  const lire = async (chemin: string, ua: string): Promise<string | null> => {
    const r = await requeteBornee(d.fetcher, `https://${d.hote}${chemin}`, {
      headers: { "User-Agent": ua },
    });
    return r.ok && r.res.ok ? await texteBorne(r.res) : null;
  };
  const fichier = await lire("/robots.txt", UA_BUREAU);
  const groupes: GroupeRobots[] | null = fichier === null ? null : analyserRobots(fichier).groupes;
  const chemins = d.chemins.slice(0, RENDU_PAGES_MAX);
  const defauts: Array<{ chemin: string; motifs: MotifRendu[] }> = [];
  const bloquees = new Set<string>();
  let lues = 0;
  for (const chemin of chemins) {
    const [hm, hb] = [await lire(chemin, UA_MOBILE), await lire(chemin, UA_BUREAU)];
    if (hm === null || hb === null) {
      defauts.push({ chemin, motifs: ["illisible"] });
      continue;
    }
    lues += 1;
    const base = `https://${d.hote}${chemin}`;
    const mobile = analyserVue(hm, base);
    const m = motifs(mobile, analyserVue(hb, base));
    const interdites = groupes
      ? mobile.ressources.filter((r) => !estAutorise(groupes, "Googlebot", r))
      : [];
    interdites.forEach((r) => bloquees.add(r));
    if (interdites.length > 0) m.push("ressource_bloquee");
    if (m.length > 0) defauts.push({ chemin, motifs: m });
  }
  return {
    statut: lues === 0 ? "indisponible" : defauts.length > 0 ? "signale" : "ok",
    pages: lues,
    ressourcesBloquees: groupes ? bloquees.size : null,
    defauts,
  };
}

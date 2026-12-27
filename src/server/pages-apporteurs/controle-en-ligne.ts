/**
 * Contrôle en ligne des pages d'apporteurs. Module PUR : ni Prisma, ni `server-only` (le worker tourne sous `tsx`),
 * aucun import du site ; `fetch` et l'horloge sont injectés. Lecture seule : uniquement des GET.
 * En cas de doute, le résultat est ROUGE : un contrôle rouge n'ouvre rien et ne ferme rien.
 */
import { PREFIXE_GUIDE } from "@/features/pages-apporteurs/liens";
import {
  DEFAUTS_MAX,
  DELAI_MS,
  MOTIF_404,
  REQUETES_EN_PARALLELE,
  type Defaut,
  type ResultatControle,
} from "@/server/cas-concrets/controle-en-ligne";

export const CHEMIN_PLAN = "/sitemap-recrutement.xml";
export const MOTIF_VISIBLE = "page fermée visible";

export interface PageAControler {
  url: string;
  slug: string;
  vague: string;
}

export interface EntreeControle {
  /** Origine du site interrogé, ex. `https://axion-ia.com`. */
  base: string;
  ouvertes: ReadonlyArray<PageAControler>;
  /** Adresses qui doivent répondre 404 et n'apparaître nulle part. */
  fermees: ReadonlyArray<string>;
  fetch: typeof fetch;
  maintenant: () => Date;
  delaiMs?: number;
}

type Lecture =
  | { ok: true; code: number; vers: string; robots: string; texte: string }
  | { ok: false; motif: string };

const decoder = (s: string): string => s.replace(/&quot;/g, '"').replace(/&amp;/g, "&");

/** Le HTML sans scripts, styles ni commentaires : ce qui est réellement balisé. */
const sansScripts = (html: string): string =>
  html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");

const attribut = (balise: string, nom: string): string | null => {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? decoder(m[1] ?? m[2] ?? "") : null;
};

const balises = (html: string, nom: string): string[] =>
  html.match(new RegExp(`<${nom}\\b[^>]*>`, "gi")) ?? [];

/** Défauts du HTML d'une page ouverte qui répond 200. */
export function defautsHtml(
  html: string,
  robots: string,
  canonique: string,
  ouvertes: ReadonlySet<string>,
): string[] {
  const d: string[] = [];
  const balisage = sansScripts(html);

  const h1 = balisage.match(/<h1[\s>/]/gi)?.length ?? 0;
  if (h1 === 0) d.push("aucun titre principal (h1)");
  if (h1 > 1) d.push(`${h1} titres principaux (h1) au lieu d'un`);

  const metaNoindex = balises(balisage, "meta").some(
    (m) =>
      /^(robots|googlebot)$/i.test(attribut(m, "name") ?? "") &&
      /\b(noindex|none)\b/i.test(attribut(m, "content") ?? ""),
  );
  if (metaNoindex || /\b(noindex|none)\b/i.test(robots))
    d.push("interdite aux moteurs de recherche (noindex)");

  const canoniques = balises(balisage, "link")
    .filter((l) => (attribut(l, "rel") ?? "").toLowerCase() === "canonical")
    .map((l) => attribut(l, "href") ?? "");
  if (canoniques.length === 0) d.push("adresse canonique absente");
  else if (canoniques.length > 1) d.push("plusieurs adresses canoniques");
  else if (canoniques[0] !== canonique) d.push(`adresse canonique fausse : ${canoniques[0]}`);

  const blocs = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)].filter((m) =>
    /type\s*=\s*["']application\/ld\+json["']/i.test(m[1] ?? ""),
  );
  if (blocs.length === 0) d.push("aucune donnée structurée (JSON-LD)");
  for (const b of blocs) {
    try {
      JSON.parse(b[2] ?? "");
    } catch {
      d.push("donnée structurée (JSON-LD) illisible");
      break;
    }
  }

  for (const a of balises(balisage, "a")) {
    const href = attribut(a, "href");
    if (!href) continue;
    let cible: string;
    try {
      cible = new URL(href, canonique).pathname;
    } catch {
      continue;
    }
    if (cible.startsWith(`${PREFIXE_GUIDE}/`) && !ouvertes.has(cible)) {
      d.push(`lien vers une page fermée : ${cible}`);
      break;
    }
  }
  return d;
}

async function enParallele<T>(elements: ReadonlyArray<T>, faire: (e: T) => Promise<void>) {
  let suivant = 0;
  await Promise.all(
    Array.from({ length: Math.min(REQUETES_EN_PARALLELE, elements.length) }, async () => {
      while (suivant < elements.length) await faire(elements[suivant++]!);
    }),
  );
}

export async function controlerEnLigne(entree: EntreeControle): Promise<ResultatControle> {
  const { base, ouvertes, fermees, maintenant } = entree;
  const origine = base.replace(/\/$/, "");
  const delai = entree.delaiMs ?? DELAI_MS;
  const debut = maintenant().toISOString();
  const versions = new Set<string>();
  const chemin = (url: string): string => new URL(url, base).pathname;

  async function lire(url: string): Promise<Lecture> {
    try {
      const r = await entree.fetch(new URL(url, base).href, {
        redirect: "manual",
        headers: { "user-agent": "Mozilla/5.0 (controle)" },
        signal: AbortSignal.timeout(delai),
      });
      const sha = r.headers.get("x-axion-build-sha");
      if (sha) versions.add(sha);
      let texte = "";
      if (r.status === 200) texte = await r.text();
      else await r.body?.cancel().catch(() => undefined);
      return {
        ok: true,
        code: r.status,
        vers: r.headers.get("location") ?? "",
        robots: r.headers.get("x-robots-tag") ?? "",
        texte,
      };
    } catch {
      return { ok: false, motif: "erreur réseau ou pas de réponse, page non lue" };
    }
  }

  const refus = (l: Lecture): string | null => {
    if (!l.ok) return l.motif;
    if (l.code === 200) return null;
    if (l.code >= 300 && l.code < 400) return `redirection (${l.code}) vers ${l.vers || "?"}`;
    return l.code === 404 ? MOTIF_404 : `répond ${l.code} au lieu de 200`;
  };

  const generaux: Defaut[] = [];
  const plan = await lire(CHEMIN_PLAN);
  const motifPlan = refus(plan);
  if (motifPlan) generaux.push({ url: CHEMIN_PLAN, motif: `plan du site : ${motifPlan}` });
  const auPlan =
    !motifPlan && plan.ok
      ? new Set([...plan.texte.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => decoder(m[1]!.trim())))
      : null;

  const chemins = new Set(ouvertes.map((p) => chemin(p.url)));
  const parPage: Defaut[][] = ouvertes.map(() => []);
  let lues = 0;
  await enParallele(
    ouvertes.map((p, i) => ({ p, i })),
    async ({ p, i }) => {
      const u = chemin(p.url);
      const canonique = `${origine}${u}`;
      const l = await lire(u);
      const motif = refus(l);
      const motifs: string[] = [];
      if (motif || !l.ok) motifs.push(motif ?? "page non lue");
      else {
        lues++;
        motifs.push(...defautsHtml(l.texte, l.robots, canonique, chemins));
      }
      if (auPlan && !auPlan.has(canonique)) motifs.push("absente du plan du site");
      parPage[i] = motifs.map((m) => ({ url: u, motif: m }));
    },
  );

  const parFermee: Defaut[][] = fermees.map(() => []);
  await enParallele(
    fermees.map((url, i) => ({ url, i })),
    async ({ url, i }) => {
      const u = chemin(url);
      const l = await lire(u);
      const motifs: string[] = [];
      if (!l.ok) motifs.push(`page fermée non vérifiée : ${l.motif}`);
      else if (l.code === 200) motifs.push(`${MOTIF_VISIBLE} : répond 200 au lieu de 404`);
      else if (l.code !== 404) motifs.push(`page fermée : répond ${l.code} au lieu de 404`);
      if (auPlan?.has(`${origine}${u}`)) motifs.push(`${MOTIF_VISIBLE} : présente au plan du site`);
      parFermee[i] = motifs.map((m) => ({ url: u, motif: m }));
    },
  );

  if (lues === 0) generaux.push({ url: base, motif: "aucune page ouverte lue" });

  const numero = (nom: string): number => Number(/(\d+)$/.exec(nom)?.[1] ?? 1);
  const derniereVague =
    ouvertes.map((p) => p.vague).sort((a, b) => numero(a) - numero(b))[ouvertes.length - 1] ??
    "aucune";

  const annule = versions.size > 1;
  const defauts = annule
    ? [{ url: base, motif: "version du site changée pendant le contrôle : résultat annulé" }]
    : // Les pages fermées d'abord : la limite ne doit jamais cacher une page interdite ouverte.
      [...generaux, ...parFermee.flat(), ...parPage.flat()].slice(0, DEFAUTS_MAX);

  return {
    debut,
    fin: maintenant().toISOString(),
    sha: annule ? null : ([...versions][0] ?? "inconnue"),
    vert: defauts.length === 0,
    derniereVague,
    pages: lues,
    defauts,
    ...(annule ? { annule: true as const } : {}),
  };
}

/** Les pages fermées réellement visibles (servies, ou présentes au plan du site). */
export const pagesFermeesVisibles = (defauts: ReadonlyArray<Defaut>): string[] => [
  ...new Set(defauts.filter((d) => d.motif.startsWith(MOTIF_VISIBLE)).map((d) => d.url)),
];

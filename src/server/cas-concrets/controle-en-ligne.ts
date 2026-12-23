/**
 * Contrôle en ligne des pages de cas concrets (plan « ouverture automatique », PR 3 étapes 4 et 5).
 *
 * Module PUR : ni Prisma, ni `server-only` (le worker tourne sous `tsx`), aucun import du site. `fetch` et
 * l'horloge sont injectés. Lecture seule : uniquement des GET.
 *
 * Le balisage attendu est celui des pages réelles (`PageCas`, `PageSituation`, `Hub`) ; les mentions sont
 * recopiées ici et comparées aux textes du site par les tests.
 *
 * En cas de doute, le résultat est ROUGE : un contrôle rouge n'ouvre rien et ne ferme rien.
 */

export type TypePage = "cas" | "situation";

export interface PageOuverte {
  /** Chemin (`/fr/cas-concrets/…`) ou adresse complète. */
  url: string;
  /** `vague-N`. */
  vague: string;
  type: TypePage;
}

export interface Defaut {
  url: string;
  motif: string;
}

export interface ResultatControle {
  debut: string;
  fin: string;
  /** `null` seulement si le contrôle est annulé ; « inconnue » si aucune réponse ne porte de version. */
  sha: string | null;
  vert: boolean;
  /** « aucune » si aucune page n'est ouverte. */
  derniereVague: string;
  /** Nombre de pages ouvertes réellement lues (réponse 200, contenu reçu). */
  pages: number;
  defauts: Defaut[];
  /** La version du site a changé pendant le contrôle : résultat à jeter (ni écrit, ni compté). */
  annule?: true;
}

export interface EntreeControle {
  /** Origine du site interrogé, ex. `https://axion-ia.com`. */
  base: string;
  ouvertes: ReadonlyArray<PageOuverte>;
  /** Adresses qui doivent répondre 404 et n'apparaître nulle part. */
  fermees: ReadonlyArray<string>;
  fetch: typeof fetch;
  maintenant: () => Date;
  /** Origine écrite dans les canoniques et le plan du site, si elle diffère de `base` (répétition locale). */
  baseCanonique?: string;
  delaiMs?: number;
}

export const DEFAUTS_MAX = 50;
export const REQUETES_EN_PARALLELE = 4;
export const DELAI_MS = 30_000;
/** Nombre de passages consécutifs avant qu'un défaut soit retenu. */
export const PASSAGES_AVANT_ALERTE = 3;
export const CHEMIN_PLAN = "/sitemap-cas-concrets.xml";
export const CHEMIN_HUB = "/fr/cas-concrets";
export const MOTIF_404 = "répond 404 au lieu de 200";

export const MENTIONS: Readonly<Record<TypePage, string>> = {
  cas: "Exemple type, non tiré d'un client réel",
  situation: "Exemples types, non tirés de clients réels",
};

/** Nœud JSON-LD propre à la page : sa présence prouve que ce n'est pas seulement celui du gabarit général. */
const NOEUD: Readonly<Record<TypePage, string>> = { cas: "#webpage", situation: "#collectionpage" };

const PAGES_DE_LISTE_MAX = 100;
const LISTE_PAGINEE = /^\/fr\/cas-concrets\/liste\/page-\d+$/;

type Lecture =
  | { ok: true; code: number; vers: string; robots: string; texte: string }
  | { ok: false; motif: string };

const decoder = (s: string): string =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");

/** Le HTML sans scripts (charge RSC, JSON-LD), styles ni commentaires : ce qui est réellement balisé. */
const sansScripts = (html: string): string =>
  html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");

const texteVisible = (html: string): string =>
  decoder(html.replace(/<[^>]*>/g, ""))
    .replace(/\u00a0/g, " ")
    .replace(/’/g, "'");

const attribut = (balise: string, nom: string): string | null => {
  const m = new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(balise);
  return m ? decoder(m[1] ?? m[2] ?? "") : null;
};

const balises = (html: string, nom: string): string[] =>
  html.match(new RegExp(`<${nom}\\b[^>]*>`, "gi")) ?? [];

/** Chemins visés par les liens `<a href>` (sans ancre ni paramètres). */
function liens(html: string, base: string): string[] {
  const vus: string[] = [];
  for (const a of balises(sansScripts(html), "a")) {
    const href = attribut(a, "href");
    if (!href) continue;
    try {
      vus.push(new URL(href, base).pathname);
    } catch {
      // lien illisible : ignoré, la page attendue manquera et sera signalée
    }
  }
  return vus;
}

/** Vrai si un nœud du JSON-LD porte cet `@id`. */
function contientId(valeur: unknown, id: string): boolean {
  if (Array.isArray(valeur)) return valeur.some((v) => contientId(v, id));
  if (typeof valeur !== "object" || valeur === null) return false;
  const objet = valeur as Record<string, unknown>;
  // Une simple référence `{ "@id": … }` ne compte pas : il faut le nœud lui-même.
  if (objet["@id"] === id && "@type" in objet) return true;
  return Object.values(objet).some((v) => contientId(v, id));
}

/** Défauts du HTML d'une page ouverte qui répond 200. */
export function defautsHtml(
  html: string,
  robots: string,
  canonique: string,
  type: TypePage,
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
  else {
    const lus: unknown[] = [];
    let illisible = false;
    for (const b of blocs) {
      try {
        lus.push(JSON.parse(b[2] ?? ""));
      } catch {
        illisible = true;
      }
    }
    if (illisible) d.push("donnée structurée (JSON-LD) illisible");
    else if (!contientId(lus, `${canonique}${NOEUD[type]}`))
      d.push("donnée structurée (JSON-LD) de la page absente");
  }

  if (!texteVisible(balisage).includes(MENTIONS[type]))
    d.push(`mention « ${MENTIONS[type]} » absente`);
  return d;
}

const numeroDeVague = (nom: string): number => Number(/(\d+)$/.exec(nom)?.[1] ?? 0);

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
  const origine = (entree.baseCanonique ?? base).replace(/\/$/, "");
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
    } catch (e) {
      const nom = (e as { name?: string } | null)?.name;
      return {
        ok: false,
        motif:
          nom === "TimeoutError" || nom === "AbortError"
            ? `pas de réponse en ${Math.round(delai / 1000)} s`
            : "erreur réseau, page non lue",
      };
    }
  }

  /** Motif si la réponse n'est pas un 200. */
  const refus = (l: Lecture): string | null => {
    if (!l.ok) return l.motif;
    if (l.code === 200) return null;
    if (l.code >= 300 && l.code < 400) return `redirection (${l.code}) vers ${l.vers || "?"}`;
    return l.code === 404 ? MOTIF_404 : `répond ${l.code} au lieu de 200`;
  };

  const generaux: Defaut[] = [];

  // Plan du site.
  const plan = await lire(CHEMIN_PLAN);
  const motifPlan = refus(plan);
  if (motifPlan) generaux.push({ url: CHEMIN_PLAN, motif: `plan du site : ${motifPlan}` });
  const auPlan =
    !motifPlan && plan.ok
      ? new Set([...plan.texte.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => decoder(m[1]!.trim())))
      : null;

  // Hub et pages de la liste entière : tous les liens qu'ils portent.
  const lies = new Set<string>();
  let listesCompletes = true;
  let tropDeListes = false;
  const aLire = [CHEMIN_HUB];
  const prevues = new Set(aLire);
  while (aLire.length > 0) {
    const lot = aLire.splice(0, REQUETES_EN_PARALLELE);
    await enParallele(lot, async (u) => {
      const l = await lire(u);
      const motif = refus(l);
      if (motif || !l.ok) {
        listesCompletes = false;
        generaux.push({ url: u, motif: `${u === CHEMIN_HUB ? "hub" : "liste"} : ${motif}` });
        return;
      }
      for (const cible of liens(l.texte, base)) {
        lies.add(cible);
        if (LISTE_PAGINEE.test(cible) && !prevues.has(cible)) {
          if (prevues.size > PAGES_DE_LISTE_MAX) {
            // Dit une seule fois : sans ce défaut, les liens ne seraient plus vérifiés en silence.
            if (!tropDeListes)
              generaux.push({
                url: CHEMIN_HUB,
                motif: "trop de pages de liste : liens non vérifiés",
              });
            tropDeListes = true;
            listesCompletes = false;
          } else {
            prevues.add(cible);
            aLire.push(cible);
          }
        }
      }
    });
  }

  // Pages ouvertes.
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
        motifs.push(...defautsHtml(l.texte, l.robots, canonique, p.type));
      }
      if (auPlan && !auPlan.has(canonique)) motifs.push("absente du plan du site");
      // Listes illisibles : déjà signalé une fois, on n'accuse pas chaque page.
      if (listesCompletes && !lies.has(u)) motifs.push("aucun lien depuis le hub ou ses listes");
      parPage[i] = motifs.map((m) => ({ url: u, motif: m }));
    },
  );

  // Pages fermées.
  const parFermee: Defaut[][] = fermees.map(() => []);
  await enParallele(
    fermees.map((url, i) => ({ url, i })),
    async ({ url, i }) => {
      const u = chemin(url);
      const l = await lire(u);
      const motifs: string[] = [];
      if (!l.ok) motifs.push(`page fermée non vérifiée : ${l.motif}`);
      else if (l.code !== 404) motifs.push(`page fermée : répond ${l.code} au lieu de 404`);
      if (auPlan?.has(`${origine}${u}`)) motifs.push("page fermée présente dans le plan du site");
      if (lies.has(u)) motifs.push("page fermée liée depuis le hub ou ses listes");
      parFermee[i] = motifs.map((m) => ({ url: u, motif: m }));
    },
  );

  if (lues === 0) generaux.push({ url: base, motif: "aucune page ouverte lue" });

  const derniereVague =
    ouvertes.map((p) => p.vague).sort((a, b) => numeroDeVague(a) - numeroDeVague(b))[
      ouvertes.length - 1
    ] ?? "aucune";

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

/** Pages ouvertes qui répondent 404 : au premier, réconcilier puis refaire le contrôle. */
export const pagesOuvertesEn404 = (r: ResultatControle): string[] =>
  r.defauts.filter((d) => d.motif === MOTIF_404).map((d) => d.url);

/**
 * Un défaut n'est retenu (alerte) qu'après trois passages consécutifs sur la même adresse.
 * `compteurs` vient du passage précédent ; un contrôle annulé ne compte pas et n'efface rien.
 * La couleur `vert` d'un passage, elle, reste stricte : au moindre défaut, rien ne s'ouvre.
 */
export function confirmerDefauts(
  compteurs: Readonly<Record<string, number>>,
  r: ResultatControle,
): { compteurs: Record<string, number>; confirmes: Defaut[] } {
  if (r.annule) return { compteurs: { ...compteurs }, confirmes: [] };
  const suivants: Record<string, number> = {};
  for (const { url } of r.defauts) suivants[url] = (compteurs[url] ?? 0) + 1;
  return {
    compteurs: suivants,
    confirmes: r.defauts.filter((d) => suivants[d.url]! >= PASSAGES_AVANT_ALERTE),
  };
}

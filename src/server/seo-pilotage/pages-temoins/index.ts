/**
 * G6 · 200 pages témoins comparées à chaque mise en ligne. ÉTEINT PAR DÉFAUT : sans
 * `SEO_PAGES_TEMOINS_ENABLED="true"` EXACT (lu dans le worker, à l'exécution), la tâche saute avant
 * toute lecture. MESURE seulement : aucune écriture sur le site, aucune migration (deux lignes
 * `ContentGenConfig`).
 *
 * Principe : toutes les 20 minutes la tâche lit la version servie (en-tête `x-axion-build-sha`). Même
 * version que le dernier relevé : elle s'arrête là (une seule requête). Version nouvelle : elle lit
 * `NB_TEMOINS` pages choisies dans les plans du site, relève statut, titre, canonique, robots et types
 * JSON-LD, les compare à la version précédente, garde le relevé et alerte (Telegram, une fois par
 * version) à partir de `SEUIL_ALERTE` pages en régression. Un relevé illisible n'alerte jamais.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { HOTE_SITE } from "../citabilite/score";
import { decoderEntitesHtml, normaliserUrl } from "../controle-publication/analyse";
import { comparer, releverPage } from "./analyse";
import { choisirTemoins } from "./echantillon";
import {
  CLE_RELEVE_TEMOINS,
  CLE_VERIF_TEMOINS,
  NB_TEMOINS,
  SEUIL_ALERTE,
  type PageTemoin,
  type ReleveTemoins,
  type VerifTemoins,
} from "./types";

export * from "./types";
export { comparer, releverPage, extraireTitre, extraireTypesJsonLd } from "./analyse";
export { choisirTemoins } from "./echantillon";

const DELAI_PAGE_MS = 15_000;
const TAILLE_MAX = 6_000_000;
const PARALLELE = 4;
/** Budget d'un passage : au-delà, on garde ce qui est lu (les pages non lues sont absentes du relevé). */
const BUDGET_MS = 8 * 60_000;
const PLANS_MAX = 60;
const UA = "AxionIA-PagesTemoins/1.0";
const SHA = /^[0-9a-f]{7,64}$/;

export function pagesTemoinsActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_PAGES_TEMOINS_ENABLED"] === "true";
}

export interface ReponseTemoin {
  readonly statut: number;
  readonly enTeteRobots: string | null;
  readonly corps: string;
}

export interface DepsPagesTemoins {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  /** Version servie (en-tête `x-axion-build-sha`) ; `null` si illisible. */
  readonly lireSha?: () => Promise<string | null>;
  /** Lit une page de l'hôte du site ; `null` si illisible. */
  readonly lire?: (url: string) => Promise<ReponseTemoin | null>;
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

async function lireShaServi(): Promise<string | null> {
  try {
    const r = await fetch(`https://${HOTE_SITE}/fr`, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(DELAI_PAGE_MS),
      headers: { "user-agent": UA, "cache-control": "no-cache" },
    });
    const v = r.headers.get("x-axion-build-sha")?.trim().toLowerCase() ?? "";
    return SHA.test(v) ? v : null;
  } catch {
    return null;
  }
}

async function lirePage(url: string): Promise<ReponseTemoin | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(DELAI_PAGE_MS),
      headers: { "user-agent": UA, "cache-control": "no-cache" },
    });
    const t = r.status === 200 ? await r.text() : "";
    return {
      statut: r.status,
      enTeteRobots: r.headers.get("x-robots-tag"),
      corps: t.length > TAILLE_MAX ? "" : t,
    };
  } catch {
    return null;
  }
}

const adressesDe = (xml: string): string[] =>
  [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((m) => decoderEntitesHtml(m[1] ?? ""));

/** Adresses des plans de PAGES (hors images) de `sitemap-index.xml`, puis leurs pages. `null` si l'index est illisible. */
export async function lirePlansDePages(
  lire: (u: string) => Promise<ReponseTemoin | null>,
): Promise<Map<string, string[]> | null> {
  const idx = await lire(`https://${HOTE_SITE}/sitemap-index.xml`);
  if (!idx || idx.statut !== 200) return null;
  const plans: string[] = [];
  for (const loc of adressesDe(idx.corps)) {
    try {
      const u = new URL(loc);
      if (u.protocol !== "https:" || u.hostname !== HOTE_SITE) continue;
      if (/\/(?:sitemaps\/images-[^/]+|sitemap-images-[^/]+)\.xml$/.test(u.pathname)) continue;
      plans.push(u.pathname + u.search);
    } catch {
      /* loc illisible : ignorée */
    }
  }
  const out = new Map<string, string[]>();
  for (const p of plans.slice(0, PLANS_MAX)) {
    const r = await lire(`https://${HOTE_SITE}${p}`);
    if (!r || r.statut !== 200) continue;
    const pages: string[] = [];
    for (const a of adressesDe(r.corps)) {
      try {
        const u = new URL(a);
        // Seules les pages HTML du site : jamais un autre hôte, une autre extension ou une adresse à paramètres.
        if (
          u.protocol === "https:" &&
          u.hostname === HOTE_SITE &&
          u.search === "" &&
          !/\.[a-z0-9]{2,5}$/i.test(u.pathname)
        ) {
          pages.push(normaliserUrl(a) ?? a);
        }
      } catch {
        /* adresse illisible : ignorée */
      }
    }
    if (pages.length > 0) out.set(p, pages);
  }
  return out.size > 0 ? out : null;
}

export type IssuePagesTemoins =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly amorcage: boolean;
      readonly lues: number;
      readonly regressions: number;
      readonly alerte: boolean;
    };

async function lireJson<T>(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  key: string,
): Promise<T | null> {
  const l = await prisma.contentGenConfig.findUnique({ where: { key }, select: { value: true } });
  return (l?.value as T | null | undefined) ?? null;
}

async function ecrire(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  key: string,
  valeur: unknown,
  description: string,
): Promise<void> {
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key },
    update: { value: json },
    create: { key, value: json, description },
  });
}

export async function tachePagesTemoins(deps: DepsPagesTemoins): Promise<IssuePagesTemoins> {
  if (!pagesTemoinsActives(deps.env)) return { issue: "saute", motif: "pages_temoins_eteintes" };
  const { prisma } = deps;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const lire = deps.lire ?? lirePage;
  const marquer = (sha: string | null, motif: string) =>
    ecrire(
      prisma,
      CLE_VERIF_TEMOINS,
      { verifieLe: maintenant.toISOString(), sha, motif } satisfies VerifTemoins,
      "Dernier passage des pages témoins (G6)",
    );

  const sha = await (deps.lireSha ?? lireShaServi)();
  if (sha === null) {
    await marquer(null, "sha_illisible");
    return { issue: "saute", motif: "sha_illisible" };
  }
  const precedent = await lireJson<ReleveTemoins>(prisma, CLE_RELEVE_TEMOINS);
  if (precedent && precedent.sha === sha) {
    await marquer(sha, "meme_version");
    return { issue: "saute", motif: "meme_version" };
  }

  const plans = await lirePlansDePages(lire);
  if (plans === null) {
    // Jamais de relevé ni d'alerte sur une source illisible ; le prochain passage réessaie.
    await marquer(sha, "plans_illisibles");
    return { issue: "saute", motif: "plans_illisibles" };
  }
  const temoins = choisirTemoins(plans, NB_TEMOINS);

  const pages: Record<string, PageTemoin> = {};
  const debut = Date.now();
  let suivant = 0;
  const ouvrier = async (): Promise<void> => {
    while (suivant < temoins.length && Date.now() - debut < BUDGET_MS) {
      const url = temoins[suivant++]!;
      let chemin: string;
      try {
        chemin = new URL(url).pathname;
      } catch {
        continue;
      }
      pages[chemin] = releverPage(await lire(url));
    }
  };
  await Promise.all(Array.from({ length: PARALLELE }, ouvrier));
  const lues = Object.keys(pages).length;
  if (lues === 0) {
    await marquer(sha, "aucune_page_lue");
    return { issue: "saute", motif: "aucune_page_lue" };
  }

  const comparaison = precedent ? comparer(precedent.pages, pages) : null;
  // Pages illisibles EN MASSE (rendu bloqué, conteneur muet alors que le HEAD du sha passe) : ni
  // « régression » ni « rien à signaler ». On ne marque PAS le relevé fait pour ce sha (le passage
  // suivant, 20 min plus tard, relit la version) et on alerte à part, une fois par version.
  if (comparaison !== null && (comparaison.illisibles ?? 0) >= SEUIL_ALERTE) {
    const illisibles = comparaison.illisibles ?? 0;
    await marquer(sha, "pages_illisibles_en_masse");
    if (deps.alerter) {
      await deps
        .alerter({
          titre: "Pages témoins : pages illisibles en masse après la mise en ligne",
          detail:
            `Version ${sha.slice(0, 8)} : ${illisibles} pages sur ${comparaison.comparees + illisibles} ` +
            `ne répondent pas (délai ou erreur réseau). Aucun relevé enregistré pour cette version : ` +
            `elle sera relue au prochain passage. Si cela dure, le site ne répond plus.`,
          cle: `seo-pages-temoins-illisibles:${sha.slice(0, 12)}`,
        })
        .catch(() => false);
    }
    return { issue: "saute", motif: "pages_illisibles_en_masse" };
  }
  // Une page illisible ce soir garde sa référence précédente : la prochaine version se compare à ce
  // qu'on a VU, pas à un trou (sinon trois délais dépassés effaceraient trois références).
  const pagesRetenues: Record<string, PageTemoin> = { ...pages };
  if (precedent) {
    for (const [chemin, p] of Object.entries(pages)) {
      const ancienne = precedent.pages[chemin];
      if (p.s === null && ancienne && ancienne.s !== null) pagesRetenues[chemin] = ancienne;
    }
  }
  const alerte = comparaison !== null && comparaison.regressions >= SEUIL_ALERTE;
  const releve: ReleveTemoins = {
    sha,
    releveLe: maintenant.toISOString(),
    pages: pagesRetenues,
    dernier: precedent && comparaison ? { precedentSha: precedent.sha, comparaison, alerte } : null,
  };
  await ecrire(
    prisma,
    CLE_RELEVE_TEMOINS,
    releve,
    "200 pages témoins relevées à la dernière mise en ligne (G6)",
  );
  await marquer(sha, "releve_fait");

  if (alerte && comparaison && deps.alerter) {
    const g = comparaison.parGenre;
    await deps
      .alerter({
        titre: "Pages témoins : régression après la mise en ligne",
        detail:
          `Version ${sha.slice(0, 8)} : ${comparaison.regressions} pages sur ${comparaison.comparees} en régression ` +
          `(statut ${g.statut}, robots ${g.robots}, canonique ${g.canonique}, données structurées ${g.jsonld}, titre vide ${g.titre_vide}). ` +
          `Exemples : ${comparaison.exemples
            .slice(0, 5)
            .map((e) => `${e.chemin} (${e.genre})`)
            .join(", ")}.`,
        cle: `seo-pages-temoins:${sha.slice(0, 12)}`,
      })
      .catch(() => false);
  }
  return {
    issue: "fait",
    amorcage: precedent === null,
    lues,
    regressions: comparaison?.regressions ?? 0,
    alerte,
  };
}

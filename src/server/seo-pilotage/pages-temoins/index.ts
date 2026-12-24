/**
 * G6 · Pages témoins comparées à chaque mise en ligne. ÉTEINT PAR DÉFAUT : sans
 * `SEO_PAGES_TEMOINS_ENABLED="true"` EXACT, la tâche saute avant toute lecture. MESURE seulement :
 * rien n'est écrit sur le site, rien ne bloque une mise en ligne, aucune migration (deux lignes
 * `ContentGenConfig`).
 *
 * Témoins : ceux du validateur JSON-LD (un par gabarit) et les pages stratégiques. Toutes les 20 min,
 * la tâche lit la version servie (`x-axion-build-sha`) ; inchangée, elle s'arrête là. Nouvelle : elle
 * relève statut, titre, canonique, robots et types JSON-LD, relit une fois les pages en régression,
 * et alerte (une fois par version) si la régression se confirme.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { resoudrePrefixes } from "../donnees-structurees/tache";
import { TEMOINS } from "../donnees-structurees/temoins";
import { PAGES_STRATEGIQUES } from "../inspection/priorites";
import { HOTE_PAR_DEFAUT, requeteBornee, texteBorne } from "../sondes/http";
import { comparer, releverPage, type ReponseTemoin } from "./analyse";
import {
  CLE_RELEVE_TEMOINS,
  CLE_VERIF_TEMOINS,
  ESSAIS_MAX,
  PART_ILLISIBLES,
  PLANCHER_ILLISIBLES,
  type PageTemoin,
  type ReleveTemoins,
  type VerifTemoins,
} from "./types";

export * from "./types";
export { comparer, releverPage, ecartsDePage } from "./analyse";

const BASE = `https://${HOTE_PAR_DEFAUT}`;
const PAUSE_MS = 300;
/** Attente avant de relire les pages en régression (fin de bascule, purge en cours). */
const PAUSE_RELECTURE_MS = 10_000;
const UA = "AxionIA-PagesTemoins/1.0";
const SHA = /^[0-9a-f]{7,64}$/;

export function pagesTemoinsActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_PAGES_TEMOINS_ENABLED"] === "true";
}

export interface DepsPagesTemoins {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetchImpl?: typeof fetch;
  readonly maintenant?: () => Date;
  readonly pause?: (ms: number) => Promise<void>;
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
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

const INIT: RequestInit = {
  redirect: "manual",
  headers: { "user-agent": UA, "cache-control": "no-cache" },
};

function shaDe(res: Response): string | null {
  const v = res.headers.get("x-axion-build-sha")?.trim().toLowerCase() ?? "";
  return SHA.test(v) ? v : null;
}

async function lireSha(f: typeof fetch): Promise<string | null> {
  const r = await requeteBornee(f, `${BASE}/fr`, { ...INIT, method: "HEAD" });
  return r.ok ? shaDe(r.res) : null;
}

/**
 * `autre_version` : la page vient encore d'une autre version (cache Cloudflare pas purgé, bascule de
 * conteneur). La comparer ferait passer l'ancienne page pour la nouvelle et masquerait une régression.
 */
async function lirePage(
  f: typeof fetch,
  url: string,
  sha: string,
): Promise<ReponseTemoin | null | "autre_version"> {
  const r = await requeteBornee(f, url, INIT);
  if (!r.ok) return null;
  const servie = shaDe(r.res);
  if (servie !== null && servie !== sha) return "autre_version";
  return {
    statut: r.res.status,
    enTeteRobots: r.res.headers.get("x-robots-tag"),
    corps: r.res.status === 200 ? await texteBorne(r.res, 3_000_000) : "",
  };
}

async function lireJson<T>(prisma: DepsPagesTemoins["prisma"], key: string): Promise<T | null> {
  const l = await prisma.contentGenConfig.findUnique({ where: { key }, select: { value: true } });
  return (l?.value as T | null | undefined) ?? null;
}

async function ecrire(
  prisma: DepsPagesTemoins["prisma"],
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

/**
 * Chemins à relever. Un gabarit à motif garde la page de la version précédente tant qu'elle répondait
 * 200 (sinon un nouvel article en tête du plan changerait le témoin et masquerait une panne).
 */
async function choisirChemins(
  f: typeof fetch,
  precedent: ReleveTemoins | null,
  pause: (ms: number) => Promise<void>,
): Promise<{ chemins: string[]; motifs: Record<string, string> }> {
  const motifs: Record<string, string> = {};
  const aResoudre = new Map<string, RegExp>();
  for (const t of TEMOINS) {
    if (t.chemin || !t.motif) continue;
    const avant = precedent?.motifs[t.gabarit];
    if (avant && precedent.pages[avant]?.s === 200) motifs[t.gabarit] = avant;
    else aResoudre.set(t.gabarit, t.motif);
  }
  const { trouves } = await resoudrePrefixes(f, BASE, aResoudre, pause);
  for (const [g, c] of trouves) motifs[g] = c;
  const fixes = TEMOINS.flatMap((t) => (t.chemin ? [t.chemin] : []));
  return {
    chemins: [...new Set([...fixes, ...PAGES_STRATEGIQUES, ...Object.values(motifs)])],
    motifs,
  };
}

export async function tachePagesTemoins(deps: DepsPagesTemoins): Promise<IssuePagesTemoins> {
  if (!pagesTemoinsActives(deps.env)) return { issue: "saute", motif: "pages_temoins_eteintes" };
  const { prisma } = deps;
  const f = deps.fetchImpl ?? fetch;
  const pause = deps.pause ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const marquer = (sha: string | null, motif: string, essais?: number) =>
    ecrire(
      prisma,
      CLE_VERIF_TEMOINS,
      {
        verifieLe: maintenant.toISOString(),
        sha,
        motif,
        ...(essais ? { essais } : {}),
      } satisfies VerifTemoins,
      "Dernier passage des pages témoins (G6)",
    );

  const sha = await lireSha(f);
  if (sha === null) {
    await marquer(null, "sha_illisible");
    return { issue: "saute", motif: "sha_illisible" };
  }
  const precedent = await lireJson<ReleveTemoins>(prisma, CLE_RELEVE_TEMOINS);
  if (precedent && precedent.sha === sha) {
    await marquer(sha, "meme_version");
    return { issue: "saute", motif: "meme_version" };
  }
  const verif = await lireJson<VerifTemoins>(prisma, CLE_VERIF_TEMOINS);
  const essais = (verif?.sha === sha ? (verif.essais ?? 0) : 0) + 1;

  const { chemins, motifs } = await choisirChemins(f, precedent, pause);
  // Vrai si la DERNIÈRE lecture de la page venait d'une autre version (une seconde lecture corrige).
  const autreVersion = new Map<string, boolean>();
  const relever = async (chemin: string): Promise<PageTemoin> => {
    const lue = await lirePage(f, `${BASE}${chemin}`, sha);
    autreVersion.set(chemin, lue === "autre_version");
    const page = releverPage(lue === "autre_version" ? null : lue, `${BASE}${chemin}`);
    await pause(PAUSE_MS);
    return page;
  };
  const pages: Record<string, PageTemoin> = {};
  for (const chemin of chemins) pages[chemin] = await relever(chemin);

  let comparaison = precedent ? comparer(precedent.pages, pages) : null;
  if (precedent && comparaison && comparaison.regressions > 0) {
    await pause(PAUSE_RELECTURE_MS);
    for (const chemin of comparaison.touchees) pages[chemin] = await relever(chemin);
    comparaison = comparer(precedent.pages, pages);
  }

  // Mise en ligne pas finie : on repasse dans 20 min, sans alerte. Au dernier essai, on fait avec.
  if ([...autreVersion.values()].includes(true) && essais < ESSAIS_MAX) {
    await marquer(sha, "bascule_en_cours", essais);
    return { issue: "saute", motif: "bascule_en_cours" };
  }

  const illisibles = Object.values(pages).filter((p) => p.s === null).length;
  const seuil = Math.max(PLANCHER_ILLISIBLES, Math.ceil(chemins.length * PART_ILLISIBLES));
  if (illisibles >= seuil && essais < ESSAIS_MAX) {
    await marquer(sha, "pages_illisibles_en_masse", essais);
    if (essais === 1) {
      await deps
        .alerter?.({
          titre: "Pages témoins : pages illisibles en masse après la mise en ligne",
          detail:
            `Version ${sha.slice(0, 8)} : ${illisibles} pages sur ${chemins.length} ne répondent pas. ` +
            `Elle sera relue aux prochains passages.`,
          cle: `seo-pages-temoins-illisibles:${sha.slice(0, 12)}`,
        })
        .catch(() => false);
    }
    return { issue: "saute", motif: "pages_illisibles_en_masse" };
  }

  // Une page illisible garde sa référence précédente : on compare à ce qu'on a VU, pas à un trou.
  const retenues: Record<string, PageTemoin> = { ...pages };
  for (const [chemin, p] of Object.entries(pages)) {
    const ancienne = precedent?.pages[chemin];
    if (p.s === null && ancienne && ancienne.s !== null) retenues[chemin] = ancienne;
  }
  const alerte = comparaison !== null && comparaison.regressions > 0;
  await ecrire(
    prisma,
    CLE_RELEVE_TEMOINS,
    {
      sha,
      releveLe: maintenant.toISOString(),
      pages: retenues,
      motifs,
      dernier:
        precedent && comparaison
          ? { precedentSha: precedent.sha, comparaison, illisibles, alerte }
          : null,
    } satisfies ReleveTemoins,
    "Pages témoins relevées à la dernière mise en ligne (G6)",
  );
  await marquer(sha, "releve_fait");

  if (alerte && comparaison) {
    const g = comparaison.parGenre;
    const envoyee = await deps
      .alerter?.({
        titre: "Pages témoins : régression après la mise en ligne",
        detail:
          `Version ${sha.slice(0, 8)} : ${comparaison.regressions} page(s) sur ${comparaison.comparees} en régression ` +
          `(statut ${g.statut}, robots ${g.robots}, canonique ${g.canonique}, données structurées ${g.jsonld}, titre vide ${g.titre_vide}). ` +
          `Exemples : ${comparaison.exemples
            .slice(0, 5)
            .map((e) => `${e.chemin} (${e.genre})`)
            .join(", ")}.`,
        cle: `seo-pages-temoins:${sha.slice(0, 12)}`,
      })
      .catch(() => false);
    // Jamais répétée : le relevé est déjà écrit. L'écran « Santé » garde la régression.
    if (envoyee === false) console.warn("[pages-temoins] alerte de régression non envoyée");
  }
  return {
    issue: "fait",
    amorcage: precedent === null,
    lues: chemins.length - illisibles,
    regressions: comparaison?.regressions ?? 0,
    alerte,
  };
}

/**
 * Tâche hebdomadaire « citabilite » (lot 9 SEO-GSC, P12 planifié).
 *
 * Lit le HTML PUBLIC de chaque page indexable (`SiteRoute`, vue par un visiteur : aucun JS exécuté),
 * applique le calcul P12 existant (`calculerCitabilite`, pur) et enregistre une note par page.
 *
 * ÉTEINTE PAR DÉFAUT : sans `CITABILITE_ENABLED="true"` exact, la tâche saute AVANT toute lecture
 * de base et tout appel réseau (en plus de l'interrupteur `CONTENT_PILOTAGE_SEO`, vérifié par le
 * worker). Elle n'agit sur rien : aucune page n'est modifiée, la note sert à prioriser.
 *
 * Stockage : AUCUNE migration. Un seul JSON dans `ContentGenConfig`, clé `seo_citabilite`,
 * REMPLACÉ à chaque passage réussi. Une page illisible n'obtient jamais 0 : elle est comptée en
 * échec et absente des notes ; si aucune page n'a pu être lue, les notes précédentes sont gardées.
 *
 * Confidentialité : seuls des chemins publics, des notes et des codes de pénalité sont écrits.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import { normaliserChemin } from "../donnees/chemins";
import { enJour } from "../ingestion/dates";
import { etalonner, FENETRE_JOURS, historiser, type Etalonnage } from "./etalonnage";
import { calculerCitabilite, HOTE_SITE, TAILLE_HTML_MAX } from "./score";

export const CLE_CONFIG_CITABILITE = "seo_citabilite";
/** Plafond de pages lues par passage (les plus affichées d'abord). */
export const PAGES_MAX = 500;
const TIMEOUT_MS = 10_000;
const PAUSE_MS = 250;
/** Pages « fortes » visées par le critère de liens internes (grille P12). */
const PAGES_FORTES = ["/fr/journee-ia", "/fr/tarifs", "/fr/a-propos"] as const;

export interface NoteCitabilite {
  readonly chemin: string;
  readonly score: number;
  readonly penalites: readonly string[];
  /** Codes des règles « formulation interdite » touchées (absent sur les notes anciennes). */
  readonly interdits?: readonly string[];
  /** Critères remplis (absent sur les notes anciennes). */
  readonly criteres?: readonly string[];
}

export interface NotesCitabilite {
  /** Lundi de la semaine du calcul, `AAAA-MM-JJ`. */
  readonly semaine: string;
  readonly calculeLe: string;
  readonly pages: readonly NoteCitabilite[];
  /** Moyenne arrondie des notes ; `null` s'il n'y a aucune note. */
  readonly moyenne: number | null;
  /** Critères comparés aux citations du panel ; absent si le panel n'a pas pu être lu. */
  readonly etalonnage?: Etalonnage;
}

export type IssueCitabilite =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly pages: number;
      readonly notees: number;
      readonly echecs: number;
    };

export interface DepsCitabilite {
  readonly prisma: Pick<PrismaClient, "siteRoute" | "contentGenConfig" | "geoPanelReponse">;
  /** HTML public d'une URL, ou `null` si illisible. Défaut : lecture réelle du site. */
  readonly lireHtml?: (url: string) => Promise<string | null>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly attendre?: (ms: number) => Promise<void>;
}

export function citabiliteActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["CITABILITE_ENABLED"] === "true";
}

/** Lecture réelle : 200 en HTML seulement, sans suivre de redirection, taille bornée. */
export async function lireHtmlPublic(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-Citabilite/1.0", accept: "text/html" },
    });
    if (r.status !== 200) return null;
    if (!(r.headers.get("content-type") ?? "").toLowerCase().includes("text/html")) return null;
    const html = await r.text();
    return html.length > TAILLE_HTML_MAX ? html.slice(0, TAILLE_HTML_MAX) : html;
  } catch {
    return null;
  }
}

/**
 * Statut réel (3xx et 4xx rendus tels quels, redirection non suivie) et HTML des seules réponses 200
 * en HTML ; `null` si la page est illisible (réseau, délai). Sert la rotation du maillage.
 */
export async function lireStatutEtHtmlPublic(
  url: string,
): Promise<{ status: number; html: string | null } | null> {
  try {
    const r = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "user-agent": "AxionIA-Maillage/1.0", accept: "text/html" },
    });
    if (r.status !== 200) return { status: r.status, html: null };
    if (!(r.headers.get("content-type") ?? "").toLowerCase().includes("text/html")) {
      return { status: 200, html: null };
    }
    const html = await r.text();
    return {
      status: 200,
      html: html.length > TAILLE_HTML_MAX ? html.slice(0, TAILLE_HTML_MAX) : html,
    };
  } catch {
    return null;
  }
}

/**
 * Route publique citable : `/fr/…` mais aussi les sections hors locale (ex. `/tour-france-ia`).
 * `/en` (redirigé en 301 vers le FR), `/api`, `/_next` et toute requête restent exclus.
 */
export function cheminCitable(chemin: string): boolean {
  if (!/^\/[^?#\s]*$/.test(chemin)) return false;
  return !/^\/(en|api|_next)(\/|$)/.test(chemin);
}

function lundiDe(jour: string): string {
  const d = new Date(`${jour}T00:00:00Z`);
  const decalage = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - decalage * 86_400_000).toISOString().slice(0, 10);
}

export async function tacheCitabilite(deps: DepsCitabilite): Promise<IssueCitabilite> {
  if (!citabiliteActive(deps.env ?? process.env)) {
    return { issue: "saute", motif: "citabilite_eteinte" };
  }
  const { prisma } = deps;
  const lireHtml = deps.lireHtml ?? lireHtmlPublic;
  const attendre = deps.attendre ?? ((ms) => new Promise<void>((r) => setTimeout(r, ms)));
  const maintenant = (deps.maintenant ?? (() => new Date()))();

  const routes = await prisma.siteRoute.findMany({
    where: {
      isIndexable: true,
      status: "live",
      visibility: "public",
      removedAt: null,
    },
    select: { pathRendered: true },
    orderBy: { gscImpressions: { sort: "desc", nulls: "last" } },
    take: PAGES_MAX,
  });
  const chemins = [
    ...new Set(
      routes
        .map((r) => r.pathRendered)
        .filter((p): p is string => typeof p === "string" && cheminCitable(p)),
    ),
  ];
  if (chemins.length === 0) return { issue: "saute", motif: "aucune_page" };

  const notes: NoteCitabilite[] = [];
  let echecs = 0;
  for (const chemin of chemins) {
    const url = `https://${HOTE_SITE}${chemin}`;
    const html = await lireHtml(url);
    if (html === null) {
      echecs += 1;
    } else {
      // Les routes sont déjà « indexables » côté code (`SiteRoute.isIndexable`) : donc au sitemap.
      const r = calculerCitabilite({
        html,
        url,
        dansSitemap: true,
        pagesFortes: PAGES_FORTES,
        maintenant,
      });
      notes.push({
        chemin,
        score: r.score,
        penalites: r.penalites.map((p) => p.code),
        ...(r.interdits.length > 0 ? { interdits: r.interdits.map((i) => i.code) } : {}),
        criteres: r.criteres.filter((c) => c.ok).map((c) => c.id),
      });
    }
    await attendre(PAUSE_MS);
  }
  if (notes.length === 0) return { issue: "saute", motif: "aucune_page_lue" };

  const moyenne = Math.round(notes.reduce((s, n) => s + n.score, 0) / notes.length);
  // Le bloc précédent porte l'historique : un panel illisible ou trop maigre ne l'efface pas.
  // Base illisible : on lève (rien n'est écrit) plutôt que d'écraser l'historique.
  const precedent = (await lireNotesCitabilite(prisma))?.etalonnage;
  const courant = await lireEtalonnageCitations(prisma, notes, maintenant);
  const etalonnage = courant
    ? historiser(courant, precedent, enJour(maintenant).slice(0, 7))
    : precedent;
  const valeur: NotesCitabilite = {
    semaine: lundiDe(enJour(maintenant)),
    calculeLe: maintenant.toISOString(),
    pages: notes,
    moyenne,
    ...(etalonnage ? { etalonnage } : {}),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_CONFIG_CITABILITE },
    update: { value: json },
    create: {
      key: CLE_CONFIG_CITABILITE,
      value: json,
      description: "Notes de citabilité par page (lot 9, recalculées chaque semaine)",
    },
  });
  return { issue: "fait", pages: chemins.length, notees: notes.length, echecs };
}

/** Panel illisible : pas de bloc d'étalonnage, les notes sont enregistrées quand même. */
async function lireEtalonnageCitations(
  prisma: DepsCitabilite["prisma"],
  notes: readonly NoteCitabilite[],
  maintenant: Date,
): Promise<Etalonnage | null> {
  try {
    const reponses = await prisma.geoPanelReponse.findMany({
      where: { date: { gte: new Date(maintenant.getTime() - FENETRE_JOURS * 86_400_000) } },
      select: { urlsCitees: true },
    });
    const urls = reponses.flatMap((r) =>
      Array.isArray(r.urlsCitees)
        ? r.urlsCitees.filter((u): u is string => typeof u === "string")
        : [],
    );
    return etalonner(notes, urls);
  } catch {
    return null;
  }
}

/** Lecture tolérante pour l'écran : toute valeur illisible rend `null` (jamais un zéro). */
export async function lireNotesCitabilite(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<NotesCitabilite | null> {
  const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_CONFIG_CITABILITE } });
  const v = ligne?.value;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o["pages"]) || typeof o["semaine"] !== "string") return null;
  const pages: NoteCitabilite[] = [];
  for (const p of o["pages"] as unknown[]) {
    if (typeof p !== "object" || p === null) continue;
    const q = p as Record<string, unknown>;
    if (typeof q["chemin"] !== "string" || typeof q["score"] !== "number") continue;
    if (!Number.isFinite(q["score"])) continue;
    pages.push({
      chemin: q["chemin"],
      score: q["score"],
      penalites: Array.isArray(q["penalites"])
        ? q["penalites"].filter((x): x is string => typeof x === "string")
        : [],
      ...(Array.isArray(q["interdits"])
        ? { interdits: q["interdits"].filter((x): x is string => typeof x === "string") }
        : {}),
      ...(Array.isArray(q["criteres"])
        ? { criteres: q["criteres"].filter((x): x is string => typeof x === "string") }
        : {}),
    });
  }
  const moyenne = pages.length
    ? Math.round(pages.reduce((s, n) => s + n.score, 0) / pages.length)
    : null;
  return {
    semaine: o["semaine"],
    calculeLe: typeof o["calculeLe"] === "string" ? o["calculeLe"] : "",
    pages,
    moyenne,
    ...(estEtalonnage(o["etalonnage"]) ? { etalonnage: o["etalonnage"] } : {}),
  };
}

/** Notes rangées par chemin NORMALISÉ (celui des chiffres de Google), pour la liste des pages. */
export interface NotesParPage {
  /** Jour du calcul (`AAAA-MM-JJ`) ; `null` = inconnu. */
  readonly calculeLe: string | null;
  readonly notes: ReadonlyMap<string, number>;
}

/** UNE lecture pour toute la liste. `null` = jamais calculé ; « illisible » = panne de lecture. */
export async function lireNotesParPage(
  prisma: Pick<PrismaClient, "contentGenConfig">,
): Promise<NotesParPage | "illisible" | null> {
  try {
    const n = await lireNotesCitabilite(prisma);
    if (n === null) return null;
    const notes = new Map<string, number>();
    for (const p of n.pages) {
      const c = normaliserChemin(p.chemin);
      if (c !== null && !notes.has(c)) notes.set(c, p.score);
    }
    return { calculeLe: /^\d{4}-\d{2}-\d{2}/.exec(n.calculeLe)?.[0] ?? null, notes };
  } catch {
    return "illisible";
  }
}

function estEtalonnage(v: unknown): v is Etalonnage {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    (o["etat"] === "insuffisant" || o["etat"] === "calcule") &&
    typeof o["pages"] === "number" &&
    typeof o["pagesCitees"] === "number" &&
    Array.isArray(o["criteres"])
  );
}

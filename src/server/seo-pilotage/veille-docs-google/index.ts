/**
 * Veille documentaire de Google (G2-2) : une fois par mois, lecture SEULE des deux pages publiques où Google
 * annonce ses changements (journal « search/updates » et changelog « crawling »). Pour chaque entrée NOUVELLE,
 * on note si elle touche nos tables de référence (types de données structurées, plafonds des plans du site) ;
 * si oui, un ticket « à relire » est posé et une alerte part.
 *
 * - P-gsc-2-veille : le même passage lit le document de découverte de l'API Search Console (lisible par
 *   une machine). Ce qui est déjà connu (dont `scope`, branché par P-gsc-2) n'alerte pas ; seul un champ
 *   ou une valeur NOUVELLE de la demande Search Analytics pose un ticket.
 * - L'alerte n'est jamais perdue : les tickets restent « à alerter » tant que l'envoi n'a pas réussi ; le
 *   passage quotidien de la veille relance l'attente.
 * - JAMAIS de modification automatique d'une table : un humain relit et décide.
 * - Aucune donnée du site n'est envoyée ; aucune clé. Stockage : `ContentGenConfig`, clé
 *   `seo:veille-docs-google` (aucune migration). Empreinte de page : une page inchangée ne relit rien.
 * - ÉTEINTE PAR DÉFAUT : sans `SEO_VEILLE_GOOGLE_ENABLED="true"` exact, elle saute AVANT tout appel réseau.
 *   Format inconnu, réponse illisible ou panne : saut avec motif, jamais d'exception.
 */
import { createHash } from "node:crypto";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { requeteBornee, texteBorne, type Fetcher } from "../sondes/http";
import { veilleGoogleActive } from "../incidents-google";

export const SOURCES_VEILLE_DOCS = [
  { id: "updates", url: "https://developers.google.com/search/updates" },
  { id: "crawling", url: "https://developers.google.com/crawling/docs/changelog" },
] as const;
export type IdSourceVeille = (typeof SOURCES_VEILLE_DOCS)[number]["id"];

/** Document de découverte de l'API Search Console : la liste exacte de ce que l'API accepte. */
export const URL_DECOUVERTE_API = "https://searchconsole.googleapis.com/$discovery/rest?version=v1";
const PREFIXE_TICKET_API = "api:";

/** Demande Search Analytics connue au 23/12/2026 (document de découverte, révision 20261216). */
const CHAMPS_CONNUS = new Set([
  "startDate",
  "endDate",
  "dimensions",
  "searchType",
  "type",
  "dimensionFilterGroups",
  "aggregationType",
  "rowLimit",
  "startRow",
  "dataState",
  "scope",
]);
const VALEURS_CONNUES: Readonly<Record<string, ReadonlyArray<string>>> = {
  scope: ["SCOPE_UNSPECIFIED", "OVERALL", "GENERATIVE_AI"],
  dimensions: [
    "DATE",
    "QUERY",
    "PAGE",
    "COUNTRY",
    "DEVICE",
    "SEARCH_APPEARANCE",
    "HOUR",
    "BRANDED_CLASSIFICATION",
  ],
  type: ["WEB", "IMAGE", "VIDEO", "NEWS", "DISCOVER", "GOOGLE_NEWS", "WEB_MULTIMODAL"],
};

export const CLE_VEILLE_DOCS_GOOGLE = "seo:veille-docs-google";
export const TICKETS_MAX = 200;
export const VUS_MAX = 600;
const TEXTE_MAX = 4_000;

export type TableTouchee = "types-google" | "plafonds-plans" | "api-search-console";

/**
 * `true` : Search Analytics propose le périmètre IA générative ; `false` : non ; `null` : document
 * illisible ou de forme inconnue (on ne conclut jamais « absente » par défaut). Fonction PURE.
 */
export function apiIaGenerativeDisponible(corps: string): boolean | null {
  try {
    const d = JSON.parse(corps) as {
      schemas?: { SearchAnalyticsQueryRequest?: { properties?: Record<string, unknown> } };
    };
    const p = d.schemas?.SearchAnalyticsQueryRequest?.properties;
    return p ? /GENERATIVE_?AI/i.test(JSON.stringify(p)) : null;
  } catch {
    return null;
  }
}

/** Champs et valeurs de la demande Search Analytics que nous ne connaissons pas encore. Fonction PURE. */
export function ajoutsApi(corps: string): string[] {
  type Prop = { enum?: string[]; items?: { enum?: string[] } };
  let p: Record<string, Prop> | undefined;
  try {
    p = (
      JSON.parse(corps) as {
        schemas?: { SearchAnalyticsQueryRequest?: { properties?: Record<string, Prop> } };
      }
    ).schemas?.SearchAnalyticsQueryRequest?.properties;
  } catch {
    return [];
  }
  return Object.entries(p ?? {}).flatMap(([champ, v]) => {
    if (!CHAMPS_CONNUS.has(champ)) return [`champ ${champ.slice(0, 60)}`];
    const connues = VALEURS_CONNUES[champ];
    const valeurs = v.enum ?? v.items?.enum ?? [];
    return connues
      ? valeurs.filter((x) => !connues.includes(x)).map((x) => `${champ} ${x.slice(0, 60)}`)
      : [];
  });
}

export type EtatApiIa = "publiee" | "absente" | "illisible" | "indisponible";

async function lireApi(fetcher: Fetcher): Promise<{ etat: EtatApiIa; ajouts: string[] }> {
  const r = await requeteBornee(fetcher, URL_DECOUVERTE_API);
  if (!r.ok || !r.res.ok) return { etat: "indisponible", ajouts: [] };
  try {
    const corps = await texteBorne(r.res, 2_000_000);
    const dispo = apiIaGenerativeDisponible(corps);
    return {
      etat: dispo === null ? "illisible" : dispo ? "publiee" : "absente",
      ajouts: ajoutsApi(corps),
    };
  } catch {
    return { etat: "indisponible", ajouts: [] };
  }
}

export interface EntreeDocs {
  /** Date lue dans le titre de l'entrée (ISO jour), ou `null` si le titre n'en porte pas. */
  readonly date: string | null;
  readonly titre: string;
  readonly texte: string;
}

export interface TicketDocs {
  readonly cle: string;
  readonly source: IdSourceVeille | "api";
  readonly date: string | null;
  readonly titre: string;
  readonly tables: ReadonlyArray<TableTouchee>;
  readonly releveLe: string;
}

const MOIS: Readonly<Record<string, number>> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

/** Termes qui font toucher la table `types-google.ts` (types de données structurées et résultats enrichis). */
const TERMES_TYPES = [
  "structured data",
  "rich result",
  "faqpage",
  "howto",
  "course",
  "speakable",
  "claimreview",
  "specialannouncement",
  "itemlist",
  "carousel",
  "breadcrumb",
  "organization markup",
  "json-ld",
];
/** Termes qui font toucher la table des plafonds des plans du site (taille, nombre d'adresses, formats). */
const TERMES_PLAFONDS = [
  "sitemap",
  "50,000",
  "50 000",
  "50mb",
  "50 mb",
  "file size limit",
  "urls per",
  "images per",
];

export function tablesTouchees(e: Pick<EntreeDocs, "titre" | "texte">): TableTouchee[] {
  const t = `${e.titre} ${e.texte}`.toLowerCase();
  const out: TableTouchee[] = [];
  if (TERMES_TYPES.some((m) => t.includes(m))) out.push("types-google");
  if (TERMES_PLAFONDS.some((m) => t.includes(m))) out.push("plafonds-plans");
  return out;
}

function nettoyer(s: string): string {
  return s
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Date d'un titre : « December 8, 2026 », « 8 December 2026 » ou « 2026-12-08 » ; mois seul → premier du mois. */
export function dateDuTitre(titre: string): string | null {
  const iso = /(\d{4})-(\d{2})-(\d{2})/.exec(titre);
  if (iso) return iso[0];
  const t = titre.toLowerCase();
  const a = /([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})/.exec(t);
  const b = /(\d{1,2})\s+([a-z]+)\s+(\d{4})/.exec(t);
  const c = /([a-z]+)\s+(\d{4})/.exec(t);
  const [m, j, y] = a
    ? [MOIS[a[1]!], Number(a[2]), Number(a[3])]
    : b
      ? [MOIS[b[2]!], Number(b[1]), Number(b[3])]
      : c
        ? [MOIS[c[1]!], 1, Number(c[2])]
        : [undefined, 0, 0];
  if (!m || !y || j < 1 || j > 31) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
}

/**
 * Entrées d'une page : chaque titre `h2`/`h3` portant une date, avec le texte qui suit jusqu'au titre DATÉ
 * suivant (les sous-titres sans date en font partie) ou jusqu'à la fin du contenu (pied de page exclu).
 * `null` si la page non vide ne contient aucune entrée datée (format inconnu). Fonction PURE.
 */
export function lireEntreesDocs(html: string): EntreeDocs[] | null {
  const reperes = [...html.matchAll(/<h([23])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].flatMap((m) => {
    const titre = nettoyer(m[2]!);
    const date = dateDuTitre(titre);
    return !titre || date === null
      ? []
      : [{ titre, date, debut: m.index, fin: m.index + m[0].length }];
  });
  const out: EntreeDocs[] = reperes.map((r, i) => {
    let suite = html.slice(r.fin, reperes[i + 1]?.debut ?? html.length);
    const coupe = suite.search(/<\/article>|<\/main>|<footer\b/i);
    if (coupe >= 0) suite = suite.slice(0, coupe);
    return {
      date: r.date,
      titre: r.titre.slice(0, 200),
      texte: nettoyer(suite).slice(0, TEXTE_MAX),
    };
  });
  if (out.length === 0) return html.trim().length === 0 ? [] : null;
  return out;
}

/**
 * Premier jour (AAAA-MM-JJ, UTC) de la fenêtre lue : le mois PRÉCÉDENT celui de `maintenant`. La tâche passe le 1er :
 * elle lit le mois écoulé et le début du mois courant, jamais l'historique entier de la page (sinon le premier passage
 * signalerait des années d'entrées, et une clé sortie de `vus` reviendrait comme « nouvelle »).
 */
export function debutFenetre(maintenant: Date): string {
  const d = new Date(Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth() - 1, 1));
  return d.toISOString().slice(0, 10);
}

export function cleEntree(source: IdSourceVeille, e: EntreeDocs): string {
  return createHash("sha1")
    .update(`${source}\n${e.date}\n${e.titre}\n${e.texte}`)
    .digest("hex")
    .slice(0, 16);
}

interface EtatVeille {
  readonly releveLe: string;
  readonly empreintes: Readonly<Record<string, string>>;
  readonly vus: ReadonlyArray<string>;
  readonly tickets: ReadonlyArray<TicketDocs>;
  /** Clés des tickets dont l'alerte n'est pas encore partie. */
  readonly aAlerter: ReadonlyArray<string>;
}

function lireEtat(v: unknown): EtatVeille {
  const o = (typeof v === "object" && v !== null ? v : {}) as Partial<EtatVeille>;
  return {
    releveLe: typeof o.releveLe === "string" ? o.releveLe : "",
    empreintes:
      typeof o.empreintes === "object" && o.empreintes !== null ? (o.empreintes as never) : {},
    vus: Array.isArray(o.vus) ? o.vus.filter((x): x is string => typeof x === "string") : [],
    tickets: Array.isArray(o.tickets) ? (o.tickets as TicketDocs[]) : [],
    aAlerter: Array.isArray(o.aAlerter)
      ? o.aAlerter.filter((x): x is string => typeof x === "string")
      : [],
  };
}

export type IssueVeilleDocs =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly entrees: number;
      readonly nouvelles: number;
      readonly touchent: number;
      /** Sources lues mais dont la forme n'est plus reconnue (à signaler : la veille y est aveugle). */
      readonly formatsInconnus: number;
      /** API Search Console « IA générative », d'après le document de découverte. */
      readonly apiIaGenerative: EtatApiIa;
    };

export interface DepsVeilleDocs {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly alerter?: (a: { titre: string; detail: string; cle: string }) => Promise<boolean>;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly maintenant?: () => Date;
}

async function ecrireEtat(prisma: DepsVeilleDocs["prisma"], valeur: EtatVeille): Promise<void> {
  const v = valeur as never;
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_VEILLE_DOCS_GOOGLE },
    create: { key: CLE_VEILLE_DOCS_GOOGLE, value: v, updatedBy: "seo-veille-docs" },
    update: { value: v, updatedBy: "seo-veille-docs" },
  });
}

/**
 * Envoie l'alerte des tickets en attente, puis seulement vide l'attente. `true` : partie à ce passage.
 * Jamais d'exception : un échec laisse l'attente intacte.
 */
async function alerterAttente(deps: DepsVeilleDocs, etat: EtatVeille): Promise<boolean> {
  if (!deps.alerter || etat.aAlerter.length === 0) return false;
  const attente = etat.tickets.filter((t) => etat.aAlerter.includes(t.cle));
  if (attente.length === 0) return false;
  const empreinte = createHash("sha1")
    .update(attente.map((t) => t.cle).join("\n"))
    .digest("hex")
    .slice(0, 16);
  try {
    const parti = await deps.alerter({
      titre: `Veille Google : ${attente.length} entrée(s) à relire`,
      detail:
        `${attente.length} entrée(s) nouvelle(s) touchent nos tables de référence (types de données structurées, plafonds des plans, API Search Console). ` +
        `À relire par une personne : ${attente
          .slice(0, 5)
          .map((t) => `${t.date ?? "?"} ${t.titre}`)
          .join(" ; ")}. Aucune table n'est modifiée automatiquement.`,
      cle: `seo-veille-docs:${empreinte}`,
    });
    if (!parti) return false;
    await ecrireEtat(deps.prisma, { ...etat, aAlerter: [] });
    return true;
  } catch {
    return false;
  }
}

/** Relance seule de l'alerte en attente (passage quotidien) : une lecture de base, aucun appel réseau. */
export async function relancerAlerteVeilleDocs(deps: DepsVeilleDocs): Promise<boolean> {
  const env = deps.env ?? process.env;
  if (!veilleGoogleActive(env) || env["DATABASE_URL"]?.includes("stub.invalid")) return false;
  try {
    const l = await deps.prisma.contentGenConfig.findUnique({
      where: { key: CLE_VEILLE_DOCS_GOOGLE },
      select: { value: true },
    });
    return await alerterAttente(deps, lireEtat(l?.value));
  } catch {
    return false;
  }
}

export async function tacheVeilleDocsGoogle(deps: DepsVeilleDocs): Promise<IssueVeilleDocs> {
  const env = deps.env ?? process.env;
  if (!veilleGoogleActive(env)) return { issue: "saute", motif: "eteint" };
  if (env["DATABASE_URL"]?.includes("stub.invalid")) return { issue: "saute", motif: "build_stub" };
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fenetre = debutFenetre(maintenant);

  let etat: EtatVeille;
  try {
    const l = await deps.prisma.contentGenConfig.findUnique({
      where: { key: CLE_VEILLE_DOCS_GOOGLE },
      select: { value: true },
    });
    etat = lireEtat(l?.value);
  } catch {
    return { issue: "saute", motif: "lecture_impossible" };
  }

  const vus = new Set(etat.vus);
  const empreintes: Record<string, string> = { ...etat.empreintes };
  const nouveaux: TicketDocs[] = [];
  let entrees = 0;
  let nouvelles = 0;
  let lues = 0;
  let formatsInconnus = 0;
  for (const s of SOURCES_VEILLE_DOCS) {
    const r = await requeteBornee(deps.fetcher ?? fetch, s.url);
    if (!r.ok || !r.res.ok) continue; // un doute se tait : la source est relue le mois suivant
    let html: string;
    try {
      html = await texteBorne(r.res, 5_000_000);
    } catch {
      continue;
    }
    const empreinte = createHash("sha256").update(html).digest("hex");
    lues += 1;
    if (empreintes[s.id] === empreinte) continue; // page inchangée : rien de neuf
    const toutes = lireEntreesDocs(html);
    if (toutes === null) {
      formatsInconnus += 1; // format inconnu : on garde l'ancienne empreinte, jamais d'exception
      continue;
    }
    empreintes[s.id] = empreinte;
    const liste = toutes.filter((e) => e.date !== null && e.date >= fenetre);
    entrees += liste.length;
    for (const e of liste) {
      const cle = cleEntree(s.id, e);
      if (vus.has(cle)) continue;
      vus.add(cle);
      nouvelles += 1;
      const tables = tablesTouchees(e);
      if (tables.length > 0) {
        nouveaux.push({
          cle,
          source: s.id,
          date: e.date,
          titre: e.titre,
          tables,
          releveLe: maintenant.toISOString(),
        });
      }
    }
  }
  const { etat: apiIaGenerative, ajouts } = await lireApi(deps.fetcher ?? fetch);
  for (const ajout of ajouts) {
    const cle = `${PREFIXE_TICKET_API}${ajout}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    nouveaux.push({
      cle,
      source: "api",
      date: maintenant.toISOString().slice(0, 10),
      titre: `API Search Console : nouveauté (${ajout}), à regarder`,
      tables: ["api-search-console"],
      releveLe: maintenant.toISOString(),
    });
  }
  // Aucune source comprise : la veille serait aveugle en silence. Saut avec motif, l'état n'est pas réécrit,
  // même si le document de l'API a été lu ; seul un ticket neuf (API publiée) passe outre.
  if (nouveaux.length === 0) {
    if (lues === 0 || formatsInconnus === lues) await alerterAttente(deps, etat);
    if (lues === 0) return { issue: "saute", motif: "sources_illisibles" };
    if (formatsInconnus === lues) return { issue: "saute", motif: "format_inconnu" };
  }

  const tickets = [...nouveaux, ...etat.tickets].slice(0, TICKETS_MAX);
  // Les clés des tickets « API » sont toujours gardées : sorties de la liste bornée, elles reviendraient.
  const api = [...vus].filter((c) => c.startsWith(PREFIXE_TICKET_API));
  const gardes = [...vus]
    .filter((c) => !c.startsWith(PREFIXE_TICKET_API))
    .slice(-(VUS_MAX - api.length));
  const valeur: EtatVeille = {
    releveLe: maintenant.toISOString(),
    empreintes,
    vus: [...gardes, ...api],
    tickets,
    // Écrit AVANT l'envoi : quoi qu'il arrive ensuite, l'alerte reste due.
    aAlerter: deps.alerter ? [...etat.aAlerter, ...nouveaux.map((n) => n.cle)] : [],
  };
  try {
    await ecrireEtat(deps.prisma, valeur);
  } catch {
    return { issue: "saute", motif: "ecriture_impossible" };
  }
  await alerterAttente(deps, valeur);
  return {
    issue: "fait",
    entrees,
    nouvelles,
    touchent: nouveaux.length,
    formatsInconnus,
    apiIaGenerative,
  };
}

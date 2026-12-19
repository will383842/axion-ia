/**
 * F135 — Correction ciblée d'un article : règles PURES (aucune base, aucune file, aucun appel).
 *
 * Une demande de modifications d'un relecteur humain ne réécrit plus l'article : le modèle rend une
 * liste de remplacements `{ cherche, remplace }` que ce module vérifie puis applique sur l'ancien
 * HTML, passage par passage. Tout ce qui n'est pas visé reste identique, octet pour octet.
 */
import { z } from "zod";
import { parseLlmJsonSafe } from "../shared/parse-llm-json";
import { ajouterVersion, creerVersion, lireVersions } from "./versions";
import type { ColonnesVersion, VersionPrecedente } from "./versions";

/** Types dont la note se calcule avec la même formule (blog-from-title / -keywords / blog-article). */
export const TYPES_CORRIGEABLES: ReadonlySet<string> = new Set([
  "blog_from_title",
  "blog_from_keywords",
  "blog_article",
]);

/** Choix de conception, pas une mesure. */
export const LONGUEUR_MIN_CHERCHE = 15;
export const ETENDUE_MAX = 0.5;

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const texteNonVide = (v: unknown): boolean => typeof v === "string" && v.trim().length > 0;

/** Type de la liste ET `title` + `bodyHtml` non vides dans la sortie précédente. */
export function sortieCorrigeable(contentType: string, prev: unknown): boolean {
  return (
    TYPES_CORRIGEABLES.has(contentType) &&
    estObjet(prev) &&
    texteNonVide(prev["title"]) &&
    texteNonVide(prev["bodyHtml"])
  );
}

// ─── Réponse du modèle ───────────────────────────────────────────────────────────────────────

const SchemaReponse = z.object({
  remplacements: z
    .array(z.object({ cherche: z.string(), remplace: z.string() }))
    .optional()
    .default([]),
  champs: z
    .object({
      title: z.string().optional(),
      metaTitle: z.string().optional(),
      metaDescription: z.string().optional(),
      directAnswer: z.string().optional(),
      keyTakeaway: z.string().optional(),
      faq: z.array(z.object({ question: z.string(), answer: z.string() })).optional(),
    })
    .optional()
    .default({}),
  sourcesARetirer: z.array(z.string()).optional().default([]),
  nonTraites: z.array(z.string()).optional().default([]),
});

export type ReponseCorrection = z.infer<typeof SchemaReponse>;

/** Réponse lisible du modèle, ou `null` (JSON illisible ou forme inattendue). */
export function lireReponseCorrection(raw: string): ReponseCorrection | null {
  const json = parseLlmJsonSafe<unknown>(raw);
  if (!estObjet(json)) return null;
  const r = SchemaReponse.safeParse(json);
  return r.success ? r.data : null;
}

// ─── Prompt ──────────────────────────────────────────────────────────────────────────────────

export interface RemplacementRefuse {
  readonly cherche: string;
  readonly motif: string;
}

export interface EntreePromptCorrection {
  readonly consigne: string;
  readonly prev: Record<string, unknown>;
  /** Refus de la première passe : le modèle les corrige dans l'unique relance. */
  readonly refuses?: ReadonlyArray<RemplacementRefuse>;
}

const delimiter = (nom: string, contenu: string): string =>
  `<<<${nom}>>>\n${contenu}\n<<<FIN ${nom}>>>`;

/** Prompts de la correction. Le mot « json » y figure (format de réponse JSON imposé). */
export function promptCorrection(e: EntreePromptCorrection): {
  systemPrompt: string;
  userPrompt: string;
} {
  const str = (k: string): string => (typeof e.prev[k] === "string" ? (e.prev[k] as string) : "");
  const systemPrompt = [
    "Tu corrects un article de blog français déjà écrit, à la demande d'un relecteur humain.",
    "Tu ne le réécris PAS : tu ne touches qu'aux points demandés, le reste de l'article doit rester identique.",
    "Règles :",
    '- Chaque modification est un remplacement { "cherche", "remplace" }. "cherche" est recopié MOT POUR MOT depuis le corps HTML, d\'un seul tenant (au moins 15 caractères), et n\'apparaît qu\'UNE fois dans le corps : ajoute assez de contexte pour qu\'il soit unique.',
    "- N'invente aucun chiffre, aucune date, aucune citation et aucune URL. N'ajoute jamais de mention « (source : Axion-IA… ) ».",
    "- N'écris aucun jeton {{price:…}} nouveau et ne change aucun jeton existant en montant.",
    "- Garde le vouvoiement, le ton et la structure des titres (H2/H3).",
    '- Une source (lien) à retirer va dans "sourcesARetirer" (son URL exacte).',
    '- Si un point demandé est impossible ou ne peut pas se faire sans inventer, ne le fais pas : décris-le dans "nonTraites".',
    '- Titre, métas, réponse directe, point clé et FAQ : dans "champs", seulement s\'ils sont à changer.',
    "Réponds UNIQUEMENT par un objet json de cette forme :",
    '{ "remplacements": [{ "cherche": "...", "remplace": "..." }], "champs": { "title"?, "metaTitle"?, "metaDescription"?, "directAnswer"?, "keyTakeaway"?, "faq"?: [{ "question", "answer" }] }, "sourcesARetirer": ["https://..."], "nonTraites": ["..."] }',
  ].join("\n");

  const refus =
    e.refuses && e.refuses.length > 0
      ? "\n\n## Remplacements refusés à corriger (une seule relance)\n" +
        e.refuses.map((r) => `- « ${r.cherche.slice(0, 160)} » : ${r.motif}`).join("\n") +
        "\nRends la liste complète corrigée."
      : "";

  const userPrompt =
    `## Demande du relecteur\n${e.consigne.trim()}\n\n` +
    `## Article actuel\n` +
    `Titre : ${str("title")}\nmetaTitle : ${str("metaTitle")}\nmetaDescription : ${str("metaDescription")}\n` +
    `Réponse directe : ${str("directAnswer")}\nPoint clé : ${str("keyTakeaway")}\n` +
    `FAQ : ${JSON.stringify(Array.isArray(e.prev["faq"]) ? e.prev["faq"] : [])}\n\n` +
    `${delimiter("CORPS HTML", str("bodyHtml"))}${refus}\n\nRéponds en json.`;
  return { systemPrompt, userPrompt };
}

// ─── Remplacements ───────────────────────────────────────────────────────────────────────────

export interface Remplacement {
  readonly cherche: string;
  readonly remplace: string;
}

export interface ResultatRemplacements {
  readonly html: string;
  readonly appliques: number;
  readonly refuses: RemplacementRefuse[];
  /** Nombre de caractères de l'original couverts par les remplacements appliqués. */
  readonly couvert: number;
}

export interface OptionsRemplacements {
  /** Textes dont les URL externes sont acceptées (consigne du relecteur). */
  readonly urlsAutoriseesDans?: string;
}

const ESPACE = "(?:\\s|\\u00a0|&nbsp;)+";
const echapperRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Positions de `cherche` dans `html` : essai exact, puis espaces / insécables / `&nbsp;` équivalents. */
function trouver(html: string, cherche: string): { debut: number; fin: number }[] {
  const exact: { debut: number; fin: number }[] = [];
  for (let i = html.indexOf(cherche); i !== -1; i = html.indexOf(cherche, i + 1)) {
    exact.push({ debut: i, fin: i + cherche.length });
  }
  if (exact.length > 0) return exact;
  const morceaux = cherche.trim().split(/(?:\s|\u00a0|&nbsp;)+/);
  if (morceaux.length < 2) return [];
  const re = new RegExp(morceaux.map(echapperRegex).join(ESPACE), "g");
  const trouves: { debut: number; fin: number }[] = [];
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    trouves.push({ debut: m.index, fin: m.index + m[0].length });
    if (m[0].length === 0) re.lastIndex++;
  }
  return trouves;
}

const URL_EXTERNE = /https?:\/\/[^\s"'<>)\]]+/gi;
const JETON_PRIX = /\{\{\s*price:[^}]*\}\}/gi;

const urlsDe = (t: string): string[] => (t.match(URL_EXTERNE) ?? []).map(normaliserUrl);
const jetonsDe = (t: string): string[] =>
  (t.match(JETON_PRIX) ?? []).map((j) => j.replace(/\s+/g, "")).sort();

export function normaliserUrl(url: string): string {
  return url
    .trim()
    .replace(/&amp;/gi, "&")
    .replace(/[.,;]+$/, "")
    .replace(/\/+$/, "");
}

function motifInterdit(
  r: Remplacement,
  html: string,
  autorisees: ReadonlySet<string>,
): string | null {
  const anciennes = new Set(urlsDe(html));
  for (const u of urlsDe(r.remplace)) {
    if (!anciennes.has(u) && !autorisees.has(u)) return "URL absente de l'article et de la demande";
  }
  const avant = jetonsDe(r.cherche).join("|");
  const apres = jetonsDe(r.remplace).join("|");
  if (avant !== apres) return "jeton de prix créé, retiré ou changé";
  if (/\(\s*source\s*:/i.test(r.remplace) && !/\(\s*source\s*:/i.test(r.cherche)) {
    return "mention « (source : … ) » interdite";
  }
  return null;
}

/**
 * Applique les remplacements sur l'ORIGINAL : positions calculées une fois, appliquées de la fin
 * vers le début par `slice` (jamais `String.replace` avec une chaîne : piège `$&`).
 */
export function appliquerRemplacements(
  html: string,
  liste: ReadonlyArray<Remplacement>,
  options: OptionsRemplacements = {},
): ResultatRemplacements {
  const autorisees = new Set(urlsDe(options.urlsAutoriseesDans ?? ""));
  const refuses: RemplacementRefuse[] = [];
  const retenus: { debut: number; fin: number; remplace: string }[] = [];

  for (const r of liste) {
    if (r.cherche.trim().length < LONGUEUR_MIN_CHERCHE) {
      refuses.push({
        cherche: r.cherche,
        motif: `trop court (moins de ${LONGUEUR_MIN_CHERCHE} caractères)`,
      });
      continue;
    }
    const interdit = motifInterdit(r, html, autorisees);
    if (interdit) {
      refuses.push({ cherche: r.cherche, motif: interdit });
      continue;
    }
    const positions = trouver(html, r.cherche);
    if (positions.length === 0) {
      refuses.push({ cherche: r.cherche, motif: "introuvable dans le corps" });
      continue;
    }
    if (positions.length > 1) {
      refuses.push({ cherche: r.cherche, motif: "ambigu : présent plusieurs fois" });
      continue;
    }
    const p = positions[0]!;
    if (retenus.some((x) => p.debut < x.fin && x.debut < p.fin)) {
      refuses.push({ cherche: r.cherche, motif: "chevauche un autre remplacement" });
      continue;
    }
    retenus.push({ debut: p.debut, fin: p.fin, remplace: r.remplace });
  }

  let sortie = html;
  for (const x of [...retenus].sort((a, b) => b.debut - a.debut)) {
    sortie = sortie.slice(0, x.debut) + x.remplace + sortie.slice(x.fin);
  }
  const couvert = retenus.reduce((n, x) => n + (x.fin - x.debut), 0);
  return { html: sortie, appliques: retenus.length, refuses, couvert };
}

/** Part de l'original couverte par les passages à remplacer (0 à 1). */
export function partCouverte(html: string, couvert: number): number {
  return html.length === 0 ? 0 : couvert / html.length;
}

// ─── Sources ─────────────────────────────────────────────────────────────────────────────────

/**
 * Retire les liens vers `urls` : le lien disparaît mais son texte reste ; l'élément `<li>` de la
 * section Sources qui le portait est retiré en entier (et la liste, si elle devient vide).
 */
export function retirerSources(html: string, urls: ReadonlyArray<string>): string {
  const cibles = new Set(urls.map(normaliserUrl).filter(Boolean));
  if (cibles.size === 0) return html;
  const cible = (href: string): boolean => cibles.has(normaliserUrl(href));

  // 1. <li> qui contiennent un lien visé, dans la section Sources (après son titre).
  const titre = html.search(/<h2\b[^>]*>\s*Sources?\b/i);
  let sortie = html;
  if (titre !== -1) {
    const tete = html.slice(0, titre);
    let queue = html.slice(titre);
    queue = queue.replace(/<li\b[^>]*>[\s\S]*?<\/li>/gi, (li) => {
      const liens = [...li.matchAll(/<a\b[^>]*\bhref\s*=\s*"([^"]*)"/gi)];
      return liens.some((m) => cible(m[1] ?? "")) ? "" : li;
    });
    queue = queue.replace(/<ul\b[^>]*>\s*<\/ul>/gi, "");
    sortie = tete + queue;
  }
  // 2. Tout autre lien visé : on garde le texte.
  sortie = sortie.replace(
    /<a\b[^>]*\bhref\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    (tout, href: string, texte: string) => (cible(href) ? texte : tout),
  );
  return sortie;
}

// ─── Versions (contrat versions.ts) ──────────────────────────────────────────────────────────

/**
 * Versions à porter par la nouvelle sortie. `ajouter` = demande humaine : le texte d'avant devient
 * une version ; sinon (génération, passe automatique) les versions existantes sont simplement
 * héritées.
 */
export function versionsPourSortie(
  prev: unknown,
  colonnes: ColonnesVersion,
  options: { ajouter: boolean; maintenant: Date },
): VersionPrecedente[] {
  const existantes = lireVersions(prev);
  if (!options.ajouter || !estObjet(prev)) return existantes;
  return ajouterVersion(
    existantes,
    creerVersion(prev, colonnes, "demande_modifications", options.maintenant),
  );
}

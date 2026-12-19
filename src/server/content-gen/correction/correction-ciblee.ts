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
      faqSupprimees: z.array(z.string()).optional(),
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
    '- Titre, métas, réponse directe, point clé : dans "champs", seulement s\'ils sont à changer.',
    '- FAQ : "champs.faq" ne contient QUE les questions modifiées ou ajoutées (la question recopiée à l\'identique + la nouvelle réponse) ; les autres questions sont conservées telles quelles. Pour supprimer une question, ne l\'omets pas : écris sa question exacte dans "champs.faqSupprimees".',
    "Réponds UNIQUEMENT par un objet json de cette forme :",
    '{ "remplacements": [{ "cherche": "...", "remplace": "..." }], "champs": { "title"?, "metaTitle"?, "metaDescription"?, "directAnswer"?, "keyTakeaway"?, "faq"?: [{ "question", "answer" }], "faqSupprimees"?: ["question exacte"] }, "sourcesARetirer": ["https://..."], "nonTraites": ["..."] }',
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
  /** Zones remplacées dans l'original (pour vérifier que le reste est resté identique). */
  readonly segments: ReadonlyArray<SegmentApplique>;
}

export interface OptionsRemplacements {
  /** Textes dont les URL externes sont acceptées (consigne du relecteur). */
  readonly urlsAutoriseesDans?: string;
}

// `\s` couvre déjà \u00a0 : le répéter dans l'alternation ferait exploser le retour arrière.
const ESPACE = "(?:\\s|&nbsp;)+";
const echapperRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Positions de `cherche` dans `html` : essai exact, puis espaces / insécables / `&nbsp;` équivalents. */
function trouver(html: string, cherche: string): { debut: number; fin: number }[] {
  const exact: { debut: number; fin: number }[] = [];
  for (let i = html.indexOf(cherche); i !== -1; i = html.indexOf(cherche, i + 1)) {
    exact.push({ debut: i, fin: i + cherche.length });
  }
  if (exact.length > 0) return exact;
  const morceaux = cherche.trim().split(/(?:\s|&nbsp;)+/);
  if (morceaux.length < 2) return [];
  const re = new RegExp(morceaux.map(echapperRegex).join(ESPACE), "g");
  const trouves: { debut: number; fin: number }[] = [];
  for (let m = re.exec(html); m !== null; m = re.exec(html)) {
    trouves.push({ debut: m.index, fin: m.index + m[0].length });
    if (m[0].length === 0) re.lastIndex++;
  }
  return trouves;
}

// http(s)://hote ET //hote (lien relatif au protocole, traité comme https).
const URL_EXTERNE = /(?<![\w:/.-])(?:https?:)?\/\/[^\s"'<>)\]]+/gi;
const JETON_PRIX = /\{\{\s*price:[^}]*\}\}/gi;

export const urlsDe = (t: string): string[] => (t.match(URL_EXTERNE) ?? []).map(normaliserUrl);
const jetonsDe = (t: string): string[] =>
  (t.match(JETON_PRIX) ?? []).map((j) => j.replace(/\s+/g, "")).sort();

/** Montants écrits en chiffres (« 990 € », « 1 490 euros »), espaces normalisés. */
const MONTANT_CHIFFRES = /\d[\d\s.,\u00a0\u202f]*(?:€|euros?\b|eur\b)/gi;
const montantsDe = (t: string): string[] =>
  (t.match(MONTANT_CHIFFRES) ?? []).map((m) => m.replace(/[\s\u00a0\u202f]+/g, "").toLowerCase());

function compter(l: ReadonlyArray<string>): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of l) m.set(x, (m.get(x) ?? 0) + 1);
  return m;
}

/**
 * Jetons de prix : RETIRER est permis (une phrase, un tableau, un paragraphe qui en portent un).
 * Interdit : un jeton ajouté, modifié ou coupé (accolades déséquilibrées, vérifié avant), et un
 * montant écrit en chiffres à la place d'un jeton retiré.
 */
function motifJetons(cherche: string, remplace: string): string | null {
  const avant = compter(jetonsDe(cherche));
  const apres = compter(jetonsDe(remplace));
  let retire = false;
  for (const [j, n] of apres) {
    if ((avant.get(j) ?? 0) < n) return "jeton de prix créé ou changé";
  }
  for (const [j, n] of avant) if ((apres.get(j) ?? 0) < n) retire = true;
  if (retire) {
    const anciens = compter(montantsDe(cherche));
    for (const [m, n] of compter(montantsDe(remplace))) {
      if ((anciens.get(m) ?? 0) < n)
        return "montant en chiffres à la place d'un jeton de prix retiré";
    }
  }
  return null;
}

export function normaliserUrl(url: string): string {
  return url
    .trim()
    .replace(/^\/\//, "https://")
    .replace(/&amp;/gi, "&")
    .replace(/[.,;]+$/, "")
    .replace(/\/+$/, "");
}

/** Accolades `{{ }}` : chaque ouverture se ferme, jamais de fermeture orpheline. */
export function accoladesEquilibrees(t: string): boolean {
  let profondeur = 0;
  for (const m of t.matchAll(/\{\{|\}\}/g)) {
    profondeur += m[0] === "{{" ? 1 : -1;
    if (profondeur < 0) return false;
  }
  return profondeur === 0;
}

/**
 * Motif de refus d'un remplacement (ou d'un champ : `cherche` = ancienne valeur, `html` = ce
 * qui existait déjà), `null` si accepté.
 */
export function motifInterdit(
  r: Remplacement,
  html: string,
  autorisees: ReadonlySet<string>,
): string | null {
  if (!accoladesEquilibrees(r.cherche) || !accoladesEquilibrees(r.remplace)) {
    return "accolades {{ }} déséquilibrées";
  }
  const anciennes = new Set(urlsDe(html));
  for (const u of urlsDe(r.remplace)) {
    if (!anciennes.has(u) && !autorisees.has(u)) return "URL absente de l'article et de la demande";
  }
  const motifJeton = motifJetons(r.cherche, r.remplace);
  if (motifJeton) return motifJeton;
  if (/\(\s*source\s*:/i.test(r.remplace) && !/\(\s*source\s*:/i.test(r.cherche)) {
    return "mention « (source : … ) » interdite";
  }
  return null;
}

export interface SegmentApplique {
  /** Positions dans l'ORIGINAL (balises vides englobantes comprises). */
  readonly debut: number;
  readonly fin: number;
  readonly remplace: string;
}

export const INSERTION_MIN_PERMISE = 4000;

/** Balise ouvrante (p, li ou mise en forme) collée à la fin du texte qui précède. */
const BALISE_OUVRANTE_FIN = /<(p|li|strong|em|b|i|u|mark|small|span|a)\b[^>]*>\s*$/i;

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
  const retenus: { debut: number; fin: number; remplace: string; cherche: string }[] = [];
  const plafondInsere = Math.max(INSERTION_MIN_PERMISE, Math.floor(html.length * ETENDUE_MAX));
  let insere = 0;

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
    if (insere + r.remplace.length > plafondInsere) {
      refuses.push({
        cherche: r.cherche,
        motif: `texte inséré trop long (plus de ${plafondInsere} caractères au total)`,
      });
      continue;
    }
    insere += r.remplace.length;
    retenus.push({ debut: p.debut, fin: p.fin, remplace: r.remplace, cherche: r.cherche });
  }

  // Un remplacement vide qui vide un <p>, un <li> ou une balise de mise en forme emporte aussi ses
  // balises, de l'intérieur vers l'extérieur (`<p><strong></strong></p>`). Celles d'avant, déjà
  // vides, ne sont jamais touchées : seules les balises qui ENTOURENT directement notre segment
  // (donc non vides avant la suppression) sont étendues.
  const segments: SegmentApplique[] = retenus.map((x) => ({
    debut: x.debut,
    fin: x.fin,
    remplace: x.remplace,
  }));
  segments.forEach((seg, i) => {
    if (seg.remplace.trim() !== "") return;
    let debut = seg.debut;
    let fin = seg.fin;
    for (;;) {
      const avant = BALISE_OUVRANTE_FIN.exec(html.slice(0, debut));
      if (!avant) break;
      const apres = new RegExp(`^\\s*</${avant[1]!}>`, "i").exec(html.slice(fin));
      if (!apres) break;
      debut -= avant[0].length;
      fin += apres[0].length;
    }
    if (debut === seg.debut && fin === seg.fin) return;
    if (segments.some((x, j) => j !== i && debut < x.fin && x.debut < fin)) return;
    segments[i] = { debut, fin, remplace: "" };
  });

  let sortie = html;
  for (const x of [...segments].sort((a, b) => b.debut - a.debut)) {
    sortie = sortie.slice(0, x.debut) + x.remplace + sortie.slice(x.fin);
  }
  const couvert = retenus.reduce((n, x) => n + (x.fin - x.debut), 0);
  // Un remplacement identique au passage trouvé ne change rien : il ne compte pas.
  const effectifs = retenus.filter((x) => html.slice(x.debut, x.fin) !== x.remplace).length;
  return { html: sortie, appliques: effectifs, refuses, couvert, segments };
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

  // 1. <li> qui contiennent un lien visé, dans la VRAIE section Sources seulement.
  const zone = zoneSources(html);
  let sortie = html;
  if (zone) {
    let milieu = html.slice(zone.debut, zone.fin);
    milieu = milieu.replace(/<li\b[^>]*>[\s\S]*?<\/li>/gi, (li) => {
      const liens = [...li.matchAll(/<a\b[^>]*\bhref\s*=\s*"([^"]*)"/gi)];
      return liens.some((m) => cible(m[1] ?? "")) ? "" : li;
    });
    milieu = milieu.replace(/<ul\b[^>]*>\s*<\/ul>/gi, "");
    sortie = html.slice(0, zone.debut) + milieu + html.slice(zone.fin);
  }
  // 2. Tout autre lien visé : on garde le texte.
  sortie = sortie.replace(
    /<a\b[^>]*\bhref\s*=\s*"([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi,
    (tout, href: string, texte: string) => (cible(href) ? texte : tout),
  );
  return sortie;
}

/** `section#sources-axion`, sinon le DERNIER H2 dont le texte est exactement « Source(s) ». */
function zoneSources(html: string): { debut: number; fin: number } | null {
  const sec = /<section\b[^>]*\bid\s*=\s*["']sources-axion["'][^>]*>/i.exec(html);
  if (sec) {
    const fermeture = html.indexOf("</section>", sec.index);
    return { debut: sec.index, fin: fermeture === -1 ? html.length : fermeture + 10 };
  }
  let dernier: { debut: number; fin: number } | null = null;
  const titres = [...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)];
  for (const m of titres) {
    const texte = (m[1] ?? "")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (/^sources?$/i.test(texte)) {
      const suivant = html.slice(m.index + m[0].length).search(/<h2\b/i);
      dernier = {
        debut: m.index,
        fin: suivant === -1 ? html.length : m.index + m[0].length + suivant,
      };
    }
  }
  return dernier;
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

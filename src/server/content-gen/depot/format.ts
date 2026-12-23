/**
 * Dépôt d'un article rédigé hors de l'application — lecture du format markdown.
 *
 * PUR : aucun accès base, aucun réseau. Le format est documenté dans `README.md`.
 * Rien ici n'appelle un fournisseur payant ni ne lit un jeton d'abonnement.
 */

import { retirerMarqueursApport } from "../porte-qualite/apports";
import { sanitizeContentGenHtml } from "../shared/html-sanitizer";

export interface FaqDepot {
  readonly question: string;
  readonly answer: string;
}

export interface LienSourceDepot {
  readonly url: string;
  readonly title: string;
}

export interface ArticleDepose {
  readonly titre: string;
  readonly slug: string;
  readonly metaDescription: string;
  readonly motCle: string;
  readonly metaTitre: string | null;
  readonly tags: ReadonlyArray<string>;
  readonly reponseDirecte: string;
  readonly pointCle: string | null;
  /** Texte de l'avis d'expert ; la signature est celle de la marque (jamais une personne). */
  readonly avisExpert: string | null;
  /** HTML du corps SANS la réponse directe, la FAQ ni les sources. */
  readonly corpsHtml: string;
  readonly faq: ReadonlyArray<FaqDepot>;
  readonly sources: ReadonlyArray<LienSourceDepot>;
}

export type LectureDepot =
  | { readonly ok: true; readonly article: ArticleDepose; readonly avertissements: string[] }
  | { readonly ok: false; readonly erreurs: string[] };

export const TAILLE_MAX_DEPOT = 400_000;

const CLES_CONNUES = new Set([
  "titre",
  "slug",
  "meta_description",
  "mot_cle",
  "meta_titre",
  "tags",
  "reponse_directe",
  "point_cle",
  "avis_expert",
]);

function normaliserCle(brut: string): string {
  return brut
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function echapper(t: string): string {
  return t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function urlAutorisee(u: string): boolean {
  return /^https?:\/\/[^\s"'<>]+$/i.test(u) || /^\/[^\s"'<>]*$/.test(u);
}

/**
 * Marqueurs d'apport original (`<!--apport:B-->…<!--/apport-->`, critère B07 de la porte qualité).
 * Même grammaire que `retirerMarqueursApport` (casse et espaces libres) : seuls ces commentaires
 * traversent l'échappement, tout autre HTML brut reste échappé. Ils restent dans le HTML que lit la
 * porte et sont retirés avant tout stockage ou rendu (cf. `depot.ts`).
 */
const RE_MARQUEUR_APPORT = /<!--\s*\/?\s*apport(?![a-z])[^>\n]*?--!?>/gi;
const RE_LIGNE_MARQUEURS = /^\s*(?:<!--\s*\/?\s*apport(?![a-z])[^>\n]*?--!?>\s*)+$/i;
const JETON = "\uE000";

/** Inline : texte échappé d'abord, puis gras, italique, code, liens (http(s) et chemins `/…` seulement). */
export function inlineVersHtml(t: string): string {
  const marqueurs: string[] = [];
  const protege = t.replace(RE_MARQUEUR_APPORT, (m) => {
    marqueurs.push(m);
    return `${JETON}${marqueurs.length - 1}${JETON}`;
  });
  let s = echapper(protege);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt: string, url: string) => {
    const u = url.replace(/&amp;/g, "&");
    if (!urlAutorisee(u)) return txt;
    const ext = /^https?:/i.test(u);
    return `<a href="${echapper(u).replace(/"/g, "&quot;")}"${ext ? ' rel="noopener noreferrer"' : ""}>${txt}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  return s.replace(
    new RegExp(`${JETON}(\\d+)${JETON}`, "g"),
    (_m, i: string) => marqueurs[+i] ?? "",
  );
}

/** Cellules d'une ligne de tableau markdown (`| a | b |`) ; `\|` reste un caractère. */
function cellulesDe(ligne: string): string[] {
  const nu = ligne
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "");
  return nu.split(/(?<!\\)\|/).map((c) => c.replace(/\\\|/g, "|").trim());
}

/** Ligne de séparation `| --- | :-: |` : lue cellule par cellule (aucune regex à `\s*` enchaînés). */
const estSeparateurTableau = (l: string): boolean => {
  if (l.length > 2000 || !l.includes("|") || !l.includes("-")) return false;
  const cellules = cellulesDe(l);
  return cellules.length > 0 && cellules.every((c) => /^:?-+:?$/.test(c));
};

const estEnTeteTableau = (l: string, suivante: string | undefined): boolean =>
  suivante !== undefined &&
  l.length <= 2000 &&
  l.includes("|") &&
  estSeparateurTableau(suivante) &&
  cellulesDe(l).length === cellulesDe(suivante).length;

/** Tableau markdown (en-tête, séparateur, lignes) → `<table>` ; l'alignement est ignoré (pas de style). */
function tableauVersHtml(lignes: string[]): string {
  const entete = cellulesDe(lignes[0]!);
  const n = entete.length;
  const corps = lignes.slice(2).map((l) => {
    const c = cellulesDe(l).slice(0, n);
    while (c.length < n) c.push("");
    return c;
  });
  const th = entete.map((c) => `<th>${inlineVersHtml(c)}</th>`).join("");
  const lignesHtml = corps
    .map((c) => `<tr>${c.map((x) => `<td>${inlineVersHtml(x)}</td>`).join("")}</tr>`)
    .join("");
  return `<table><thead><tr>${th}</tr></thead>${lignesHtml ? `<tbody>${lignesHtml}</tbody>` : ""}</table>`;
}

/**
 * Encadrés `> [!retenir]`, `> [!bref]`, `> [!exemple]` → même balisage qu'un article généré
 * (`ENCADRES_LISIBILITE`, brand/consigne-lisibilite.ts) : `aside.callout.ax-encadre`, que lit la
 * barrière de lisibilité (`mesurerLisibiliteV2`) et que l'assainissement laisse intact (aside,
 * p, class). Le contenu de l'encadré (paragraphes, listes) suit les mêmes règles que le corps.
 */
export const ENCADRES_DEPOT = {
  retenir: { classes: "callout callout-info ax-encadre ax-retenir", libelle: "À retenir" },
  bref: { classes: "callout callout-note ax-encadre ax-bref", libelle: "En bref" },
  exemple: {
    classes: "callout callout-note ax-encadre ax-exemple",
    libelle: "Exemple illustratif",
  },
} as const;

const RE_ENCADRE = /^\s*>\s*\[!(retenir|bref|exemple)\][ \t]*(.*)$/i;

function encadreVersHtml(bloc: string[]): string | null {
  const m = RE_ENCADRE.exec(bloc[0]!);
  if (!m || !bloc.every((l) => /^\s*>/.test(l))) return null;
  const type = m[1]!.toLowerCase() as keyof typeof ENCADRES_DEPOT;
  const reste = [m[2]!, ...bloc.slice(1).map((l) => l.replace(/^\s*>[ \t]?/, ""))];
  const interieur = markdownVersHtml(reste.join("\n"));
  if (!interieur.trim()) return null;
  const { classes, libelle } = ENCADRES_DEPOT[type];
  return `<aside class="${classes}"><p class="callout-label">${libelle}</p>${interieur}</aside>`;
}

function blocsDe(lignes: string[]): string[][] {
  const blocs: string[][] = [];
  let cur: string[] = [];
  for (const l of lignes) {
    if (l.trim() === "") {
      if (cur.length) blocs.push(cur);
      cur = [];
    } else cur.push(l);
  }
  if (cur.length) blocs.push(cur);
  return blocs;
}

/** Blocs markdown (titres h2-h4, listes, citations, paragraphes) → HTML. Tout HTML brut est échappé. */
export function markdownVersHtml(md: string): string {
  const out: string[] = [];
  for (const bloc of blocsDe(md.replace(/\r\n?/g, "\n").split("\n"))) {
    const premiere = bloc[0]!;
    // Bloc fait uniquement de marqueurs d'apport : posés tels quels, sans `<p>` vide autour.
    if (bloc.every((l) => RE_LIGNE_MARQUEURS.test(l))) {
      out.push(bloc.map((l) => l.trim()).join("\n"));
      continue;
    }
    // Tableau (éventuellement précédé de lignes de texte dans le même bloc).
    const debutTableau = bloc.findIndex((l, i) => estEnTeteTableau(l, bloc[i + 1]));
    if (debutTableau >= 0) {
      if (debutTableau > 0) out.push(markdownVersHtml(bloc.slice(0, debutTableau).join("\n")));
      let fin = debutTableau + 2;
      while (fin < bloc.length && bloc[fin]!.includes("|")) fin++;
      out.push(tableauVersHtml(bloc.slice(debutTableau, fin)));
      if (fin < bloc.length) out.push(markdownVersHtml(bloc.slice(fin).join("\n")));
      continue;
    }
    const titre = /^(#{2,4})\s+(.+?)\s*#*$/.exec(premiere);
    if (titre && bloc.length === 1) {
      const n = titre[1]!.length;
      out.push(`<h${n}>${inlineVersHtml(titre[2]!)}</h${n}>`);
      continue;
    }
    if (bloc.every((l) => /^\s*[-*+]\s+/.test(l))) {
      out.push(
        `<ul>${bloc.map((l) => `<li>${inlineVersHtml(l.replace(/^\s*[-*+]\s+/, ""))}</li>`).join("")}</ul>`,
      );
      continue;
    }
    if (bloc.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
      out.push(
        `<ol>${bloc.map((l) => `<li>${inlineVersHtml(l.replace(/^\s*\d+[.)]\s+/, ""))}</li>`).join("")}</ol>`,
      );
      continue;
    }
    const encadre = encadreVersHtml(bloc);
    if (encadre) {
      out.push(encadre);
      continue;
    }
    if (bloc.every((l) => /^\s*>/.test(l))) {
      const txt = bloc.map((l) => l.replace(/^\s*>\s?/, "")).join(" ");
      out.push(`<blockquote><p>${inlineVersHtml(txt)}</p></blockquote>`);
      continue;
    }
    // Un titre collé à un paragraphe : on le sépare plutôt que de le perdre.
    let reste = bloc;
    while (reste.length && /^#{2,4}\s+/.test(reste[0]!)) {
      const t = /^(#{2,4})\s+(.+?)\s*#*$/.exec(reste[0]!)!;
      out.push(`<h${t[1]!.length}>${inlineVersHtml(t[2]!)}</h${t[1]!.length}>`);
      reste = reste.slice(1);
    }
    if (reste.length) out.push(`<p>${inlineVersHtml(reste.join(" ").trim())}</p>`);
  }
  return out.join("\n");
}

export function texteBrut(html: string): string {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function separerEnTete(texte: string): {
  entete: Record<string, string>;
  corps: string;
  erreurs: string[];
} {
  const lignes = texte.replace(/^﻿/, "").replace(/\r\n?/g, "\n").split("\n");
  const erreurs: string[] = [];
  let i = 0;
  while (i < lignes.length && lignes[i]!.trim() === "") i++;
  if (lignes[i]?.trim() !== "---") {
    return {
      entete: {},
      corps: texte,
      erreurs: ["en-tête absent : le fichier doit commencer par `---`"],
    };
  }
  const entete: Record<string, string> = {};
  let j = i + 1;
  let ferme = false;
  for (; j < lignes.length; j++) {
    const l = lignes[j]!;
    if (l.trim() === "---") {
      ferme = true;
      break;
    }
    if (l.trim() === "") continue;
    const m = /^([^:]+):\s*(.*)$/.exec(l);
    if (!m) {
      erreurs.push(`ligne d'en-tête illisible : « ${l.slice(0, 60)} »`);
      continue;
    }
    const cle = normaliserCle(m[1]!);
    if (!CLES_CONNUES.has(cle)) {
      erreurs.push(`clé d'en-tête inconnue : « ${m[1]!.trim()} »`);
      continue;
    }
    entete[cle] = m[2]!.trim().replace(/^(["'])(.*)\1$/, "$2");
  }
  if (!ferme) erreurs.push("en-tête non refermé : il manque le second `---`");
  return { entete, corps: lignes.slice(j + 1).join("\n"), erreurs };
}

const estFaq = (t: string): boolean => /^(faq|questions? fr[eé]quentes?)$/i.test(t.trim());
const estSources = (t: string): boolean => /^sources?$/i.test(t.trim());

/** Découpe le corps en sections `## …` : intro, sections de l'article, FAQ, sources. */
function decouper(corps: string): {
  intro: string[];
  article: string[];
  faq: string[];
  sources: string[];
} {
  const res = {
    intro: [] as string[],
    article: [] as string[],
    faq: [] as string[],
    sources: [] as string[],
  };
  let cible: keyof typeof res = "intro";
  for (const l of corps.replace(/\r\n?/g, "\n").split("\n")) {
    const h2 = /^##\s+(.+?)\s*#*$/.exec(l);
    if (h2) {
      if (estFaq(h2[1]!)) {
        cible = "faq";
        continue;
      }
      if (estSources(h2[1]!)) {
        cible = "sources";
        continue;
      }
      cible = "article";
    }
    res[cible].push(l);
  }
  return res;
}

function lireFaq(lignes: string[]): FaqDepot[] {
  const faq: FaqDepot[] = [];
  let q: string | null = null;
  let r: string[] = [];
  const clore = () => {
    if (q !== null) {
      const answer = texteBrut(markdownVersHtml(r.join("\n")));
      if (q.trim() && answer) faq.push({ question: q.trim(), answer });
    }
    q = null;
    r = [];
  };
  for (const l of lignes) {
    const m = /^###\s+(.+?)\s*#*$/.exec(l);
    if (m) {
      clore();
      q = texteBrut(inlineVersHtml(m[1]!));
    } else if (q !== null) r.push(l);
  }
  clore();
  return faq;
}

function lireSources(lignes: string[]): LienSourceDepot[] {
  const liens: LienSourceDepot[] = [];
  for (const l of lignes) {
    const md = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/.exec(l);
    const nu = /(https?:\/\/[^\s)]+)/.exec(l);
    const url = md ? md[2]! : nu ? nu[1]! : "";
    // L'URL part telle quelle dans un attribut `href` : tout ce qui sort du cadre est refusé.
    if (!url || !/^https?:\/\/[^\s"'<>`\\]+$/i.test(url)) continue;
    const titre = md ? md[1]!.trim() : url;
    liens.push({ title: echapper(texteBrut(titre)), url: url.replace(/&/g, "&amp;") });
  }
  return liens.filter((l, i, a) => a.findIndex((x) => x.url === l.url) === i);
}

export function lireDepotMarkdown(texte: string): LectureDepot {
  if (texte.length > TAILLE_MAX_DEPOT) {
    return { ok: false, erreurs: [`fichier trop long (> ${TAILLE_MAX_DEPOT} caractères)`] };
  }
  const { entete, corps, erreurs } = separerEnTete(texte);
  const avertissements: string[] = [];
  for (const cle of ["titre", "slug", "meta_description", "mot_cle"]) {
    if (!entete[cle]) erreurs.push(`en-tête obligatoire manquant : ${cle}`);
  }
  const slug = entete.slug ?? "";
  if (slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    erreurs.push("slug invalide : minuscules, chiffres et tirets seulement (ex. former-equipe-ia)");
  }
  if (slug.length > 100) erreurs.push("slug trop long (> 100 caractères)");

  const parts = decouper(corps);
  // Réponse directe : en-tête, sinon premier paragraphe avant le premier `##`.
  let reponse = retirerMarqueursApport(entete.reponse_directe ?? "");
  let introHtml = markdownVersHtml(parts.intro.join("\n"));
  if (!reponse) {
    // Premier paragraphe de l'intro ; des encadrés (`> [!bref]`) peuvent le précéder.
    const blocs = blocsDe(parts.intro).map((b) => markdownVersHtml(b.join("\n")));
    const i = blocs.findIndex((h) => !h.startsWith("<aside"));
    const m = i >= 0 ? /^<p>([\s\S]*)<\/p>$/.exec(blocs[i]!) : null;
    if (m && !m[1]!.includes("</p>")) {
      reponse = texteBrut(m[1]!);
      introHtml = blocs.filter((_, k) => k !== i).join("\n");
    }
  }
  if (!reponse)
    erreurs.push("réponse directe absente (en-tête `reponse_directe` ou 1er paragraphe)");

  const corpsHtml = [introHtml, markdownVersHtml(parts.article.join("\n"))]
    .filter((x) => x.trim())
    .join("\n");
  if (!/<h2\b/i.test(corpsHtml)) erreurs.push("aucune section `## …` dans le corps");

  const faq = lireFaq(parts.faq);
  const sources = lireSources(parts.sources);
  if (faq.length === 0) avertissements.push("aucune FAQ (`## FAQ` puis `### Question ?`)");
  else if (faq.length < 4)
    avertissements.push(`FAQ courte : ${faq.length} question(s), 4 et plus conseillées`);
  if (sources.length === 0)
    avertissements.push("aucune source (`## Sources` puis `- [Titre](https://…)`)");
  const md = entete.meta_description ?? "";
  if (md && (md.length < 140 || md.length > 160)) {
    avertissements.push(`méta description de ${md.length} caractères (140 à 160 conseillés)`);
  }
  const mots = reponse.split(/\s+/).filter(Boolean).length;
  if (reponse && (mots < 40 || mots > 80)) {
    avertissements.push(`réponse directe de ${mots} mots (40 à 80 conseillés)`);
  }
  if (erreurs.length > 0) return { ok: false, erreurs };

  return {
    ok: true,
    avertissements,
    article: {
      titre: entete.titre!,
      slug,
      metaDescription: md,
      motCle: entete.mot_cle!,
      metaTitre: entete.meta_titre || null,
      tags: (entete.tags ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      reponseDirecte: reponse,
      pointCle: retirerMarqueursApport(entete.point_cle ?? "") || null,
      avisExpert: retirerMarqueursApport(entete.avis_expert ?? "") || null,
      corpsHtml,
      faq,
      sources,
    },
  };
}

/**
 * Assainit comme toute sortie du générateur, mais garde les marqueurs d'apport (DOMPurify retire
 * tous les commentaires) : ils sont mis à l'abri sous forme de jetons, puis rétablis.
 */
export function assainirEnGardantApports(html: string): string {
  const marqueurs: string[] = [];
  const protege = html.replace(RE_MARQUEUR_APPORT, (m) => {
    marqueurs.push(m);
    return `${JETON}${marqueurs.length - 1}${JETON}`;
  });
  return sanitizeContentGenHtml(protege).replace(
    new RegExp(`${JETON}(\\d+)${JETON}`, "g"),
    (_m, i: string) => marqueurs[+i] ?? "",
  );
}

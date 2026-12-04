/**
 * Gabarit « Guide pratique » (M-G2) : fonctions pures, côté serveur, sur le HTML déjà
 * assaini de l'article. Aucune donnée n'est inventée : les étapes sont les `<h2>` du corps
 * écrits « Étape n : … », la check-list « Avant de commencer » et le récapitulatif final sont
 * les listes du corps, les encadrés sont les callouts du corps, la durée est lue dans le texte.
 *
 * Tout opère sur la chaîne, sans dépendance au DOM (mêmes conventions que `analyse.ts` /
 * `selection.ts` / `comparatif.ts`) : HTML malformé laissé tel quel, jamais d'exception.
 */

import { slugifyHeading } from "@/lib/knowledge/article-enrich";

function echapper(texte: string): string {
  return texte
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function texteBrut(html: string): string {
  return html
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lit la valeur d'un attribut (même lecture que `transformations.ts`). */
function lireAttribut(attrs: string, nom: string): string | null {
  for (const m of attrs.matchAll(/([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    if ((m[1] ?? "").toLowerCase() === nom) return m[2] ?? m[3] ?? m[4] ?? "";
  }
  return null;
}

function idsPresents(html: string): Set<string> {
  const ids = new Set<string>();
  for (const m of html.matchAll(/(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const id = m[1] ?? m[2];
    if (id) ids.add(id);
  }
  return ids;
}

/** Identifiant unique dérivé d'un titre (mêmes règles que `buildToc`, via `slugifyHeading`). */
function idUnique(utilises: Set<string>, texte: string): string {
  const base = slugifyHeading(texte) || "etape";
  let id = base;
  let n = 2;
  while (utilises.has(id)) id = `${base}-${n++}`;
  utilises.add(id);
  return id;
}

interface H2Trouve {
  readonly debut: number;
  readonly fin: number;
  readonly attrs: string;
  readonly inner: string;
  readonly id: string | null;
  readonly texte: string;
}

const RE_H2 = /<h2\b((?:\s[^>]*)?)>([\s\S]*?)<\/h2>/gi;

function listerH2(html: string): H2Trouve[] {
  const out: H2Trouve[] = [];
  for (const m of html.matchAll(RE_H2)) {
    const attrs = m[1] ?? "";
    const inner = m[2] ?? "";
    out.push({
      debut: m.index ?? 0,
      fin: (m.index ?? 0) + m[0].length,
      attrs,
      inner,
      id: lireAttribut(attrs, "id"),
      texte: texteBrut(inner),
    });
  }
  return out;
}

/** Un `<h2>` d'étape commence par « Étape n » / « Step n » (ou porte l'ancre `step-n`). */
const RE_TITRE_ETAPE = /^(?:Étape|Step)\s+\d+\b/i;
const RE_ANCRE_ETAPE = /^step-\d+$/i;

function estEtape(h: H2Trouve): boolean {
  return RE_TITRE_ETAPE.test(h.texte) || (h.id !== null && RE_ANCRE_ETAPE.test(h.id));
}

/** Titre d'étape pour le sommaire : la mention « Étape n : » est retirée, le verbe reste. */
function titrePourSommaire(inner: string): string {
  const brut = texteBrut(inner);
  const net = brut.replace(/^(?:Étape|Step)\s+\d+\s*[:.\-–—]\s*/i, "").trim();
  return net || brut;
}

/** Durée lisible d'un texte : « ≈ 5 min », « 1 h », « 10 minutes »… sinon `null`. */
const RE_DUREE =
  /(?:≈|~|environ\s+|env\.\s*)?\s*\d+(?:[.,]\d+)?\s*(?:h\b(?:\s*\d+)?|heures?|heure|min(?:utes?)?|mn)\b/i;

export function dureeDansTexte(texte: string): string | null {
  const m = texte.match(RE_DUREE);
  return m ? m[0].replace(/\s+/g, " ").trim() : null;
}

/**
 * Encadrés du corps : les `<aside class="callout …">` produits par le générateur deviennent des
 * `<section class="encadre encadre--attention|bon">` du socle. `callout-warning`/`callout-danger`
 * → « Attention » ; les autres (`callout-info`/`callout-note`) → « À savoir ». Le libellé texte
 * (`callout-label`) reste dans le DOM : le type n'est jamais porté par la couleur seule.
 */
const RE_ASIDE = /<aside\b([^>]*)>([\s\S]*?)<\/aside>/gi;
const RE_LABEL = /<p\b[^>]*\bclass\s*=\s*["'][^"']*\bcallout-label\b[^"']*["'][^>]*>/i;

export function marquerEncadres(html: string): string {
  if (!html) return html;
  const utilises = idsPresents(html);
  let n = 0;
  return html.replace(RE_ASIDE, (tout, attrs: string, contenu: string) => {
    if (!/\bcallout\b/.test(attrs)) return tout;
    const type = /\bcallout-(?:warning|danger)\b/i.test(attrs) ? "attention" : "bon";
    let id = "";
    do {
      id = `guide-encadre-${++n}`;
    } while (utilises.has(id));
    utilises.add(id);
    const attrsNus = attrs.replace(/\sclass\s*=\s*("[^"]*"|'[^']*')/i, "");
    const label = RE_LABEL.exec(contenu);
    let interieur = contenu;
    let aria = "";
    if (label) {
      interieur =
        contenu.slice(0, label.index) +
        `<p id="${id}" class="encadre__titre">` +
        contenu.slice(label.index + label[0].length);
      aria = ` aria-labelledby="${id}"`;
    }
    return `<section class="encadre encadre--${type}"${aria}${attrsNus}>${interieur}</section>`;
  });
}

/** Section « Avant de commencer » (ou équivalente) : sa première liste devient la check-list. */
const RE_AVANT =
  /avant de commencer|besoin avant de (?:commencer|d[ée]marrer)|pr[ée]requis|avant de d[ée]marrer|avant de vous lancer/i;

export function marquerAvant(
  html: string,
  params: { readonly titre: string; readonly intro: string },
): string {
  if (!html) return html;
  const h2s = listerH2(html);
  // Un titre d'étape peut contenir « Prérequis » : on ne le traite jamais comme une section.
  const index = h2s.findIndex((h) => !estEtape(h) && RE_AVANT.test(h.texte));
  if (index < 0) return html;
  const h = h2s[index]!;
  const fin = h2s[index + 1]?.debut ?? html.length;
  const section = html.slice(h.debut, fin);
  const liste = /<([uo]l)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(section);
  if (!liste) return html;
  const cases = [...(liste[2] ?? "").matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((m) => `<li><span>${m[1]}</span></li>`)
    .join("");
  const bloc =
    `<div class="avant">` +
    `<p class="encadre__titre">${echapper(params.titre)}</p>` +
    `<p class="avant__intro">${echapper(params.intro)}</p>` +
    `<ul class="cases">${cases}</ul>` +
    `</div>`;
  const nouvelle =
    section.slice(0, liste.index) + bloc + section.slice(liste.index + liste[0].length);
  return html.slice(0, h.debut) + nouvelle + html.slice(fin);
}

/** Section « Vous avez terminé si… » / « Ce qu'il faut retenir » : sa liste devient le récap. */
const RE_RECAP =
  /vous avez termin[ée]|ce qu[’']il faut retenir|\bà retenir\b|en r[ée]sum[ée]|pour r[ée]sumer/i;

export function marquerRecap(
  html: string,
  params: { readonly titreDebut: string; readonly titreEm: string },
): string {
  if (!html) return html;
  const h2s = listerH2(html);
  // Un titre d'étape peut se terminer par « à retenir » : on ne le traite jamais comme un récap.
  const index = h2s.findIndex((h) => !estEtape(h) && RE_RECAP.test(h.texte));
  if (index < 0) return html;
  const h = h2s[index]!;
  const fin = h2s[index + 1]?.debut ?? html.length;
  const section = html.slice(h.debut, fin);
  const liste = /<([uo]l)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(section);
  if (!liste) return html;
  const points = [...(liste[2] ?? "").matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)]
    .map((m) => `<li><span>${m[1]}</span></li>`)
    .join("");
  const id = h.id ?? idUnique(idsPresents(html), h.texte);
  const entete =
    `<section class="resume" aria-labelledby="${id}" data-aeo="key-point">` +
    `<h2 class="resume__titre" id="${id}">${echapper(params.titreDebut)} <em>${echapper(params.titreEm)}</em></h2>`;
  // Seul le titre et la première liste sont relus : les paragraphes avant/après la liste,
  // une éventuelle deuxième liste et le contenu final (sources, appel à l'action) restent en place.
  const nouveau =
    entete +
    section.slice(h.fin - h.debut, liste.index) +
    `<ul class="checklist">${points}</ul>` +
    `</section>` +
    section.slice(liste.index + liste[0].length);
  return html.slice(0, h.debut) + nouveau + html.slice(fin);
}

/** HTML de chaque étape (après son `<h2>`, jusqu'au `<h2>` suivant), dans l'ordre. */
export function sectionsDesEtapes(html: string): string[] {
  const h2s = listerH2(html);
  return h2s.flatMap((h, i) =>
    estEtape(h) ? [html.slice(h.fin, h2s[i + 1]?.debut ?? html.length)] : [],
  );
}

export interface EtapeGuide {
  /** Ancre du `<h2>` (celle de `buildToc`, jamais modifiée). */
  readonly anchor: string;
  /** Titre pour le sommaire, sans la mention « Étape n : ». */
  readonly titre: string;
  readonly duree: string | null;
}

export interface ParamsMarquerEtapes {
  /** Libellé complet du repère, déjà traduit : « Étape 1 sur 6 ». */
  readonly libelleEtape: (numero: number, total: number) => string;
}

/**
 * Enveloppe chaque section d'étape dans `.etape` (pastille géante, « Étape n sur N », jauge),
 * sans jamais modifier l'ancre ni le texte du `<h2>` (liens profonds stables). Sous deux étapes,
 * rien n'est touché : le gabarit retombe sur la mise en page Analyse.
 */
export function marquerEtapes(
  html: string,
  params: ParamsMarquerEtapes,
): { html: string; etapes: EtapeGuide[]; total: number } {
  if (!html) return { html, etapes: [], total: 0 };
  const h2s = listerH2(html);
  const positions = h2s.map((h, i) => (estEtape(h) ? i : -1)).filter((i) => i >= 0);
  if (positions.length < 2) return { html, etapes: [], total: 0 };

  const total = positions.length;
  const utilises = idsPresents(html);
  let sortie = "";
  let curseur = 0;
  let numero = 0;
  const etapes: EtapeGuide[] = [];

  h2s.forEach((h, i) => {
    const finSection = h2s[i + 1]?.debut ?? html.length;
    if (!estEtape(h)) {
      sortie += html.slice(curseur, finSection);
      curseur = finSection;
      return;
    }
    numero += 1;
    const id = h.id ?? idUnique(utilises, h.texte);
    const attrs = h.id ? h.attrs : `${h.attrs} id="${id}"`;
    const duree = dureeDansTexte(h.texte);
    const dureeHtml = duree ? `<span class="etape__duree">${echapper(duree)}</span>` : "";
    const rang = `<p class="etape__rang">${echapper(params.libelleEtape(numero, total))}${dureeHtml}</p>`;
    etapes.push({ anchor: id, titre: titrePourSommaire(h.inner), duree });
    const classe = numero === total ? "etape etape--derniere" : "etape";
    const bloc =
      `<section class="${classe}" style="--n: ${numero}; --total: ${total}" aria-labelledby="${id}">` +
      `<div class="etape__tete">` +
      `<span class="etape__num" aria-hidden="true">${numero}</span>` +
      rang +
      `<h2${attrs}>${h.inner}</h2>` +
      `<div class="etape__jauge" aria-hidden="true"></div>` +
      `</div>` +
      `<div class="etape__corps">${html.slice(h.fin, finSection)}</div>` +
      `</section>`;
    sortie += html.slice(curseur, h.debut) + bloc;
    curseur = finSection;
  });
  sortie += html.slice(curseur);
  return { html: sortie, etapes, total };
}

/**
 * Temps estimé total, seulement s'il est annoncé explicitement dans le premier paragraphe ou
 * une section dédiée : « temps total », « durée totale » ou « au total », suivi d'une durée.
 * Une phrase comme « les équipes perdent environ 2 heures par jour » ne donne aucun temps estimé.
 */
const RE_TEMPS_TOTAL =
  /(?:temps\s+total|dur[ée]e\s+totale|au\s+total)[^.!?]{0,80}?((?:≈|~|environ\s+)?\s*\d+(?:[.,]\d+)?\s*(?:h\b(?:\s*\d+)?|heures?|heure|min(?:utes?)?|mn)\b)/i;

/** Section dédiée à la durée : « Combien de temps prévoir ? », « Temps total »… */
const RE_SECTION_DUREE = /\b(?:temps|dur[ée]e)\b/i;

export function extraireTempsEstime(html: string): string | null {
  if (!html) return null;
  const h2s = listerH2(html);
  const zones: string[] = [];

  // Le premier paragraphe de l'article (avant le premier <h2>).
  const intro = html.slice(0, h2s[0]?.debut ?? html.length);
  const premierP = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(intro);
  if (premierP) zones.push(premierP[1] ?? "");

  // Les sections dont le titre porte sur la durée.
  for (const [i, h] of h2s.entries()) {
    if (!RE_SECTION_DUREE.test(h.texte)) continue;
    zones.push(`${h.texte} ${html.slice(h.fin, h2s[i + 1]?.debut ?? html.length)}`);
  }

  for (const zone of zones) {
    const m = RE_TEMPS_TOTAL.exec(texteBrut(zone));
    if (m?.[1]) return m[1].replace(/\s+/g, " ").trim();
  }
  return null;
}

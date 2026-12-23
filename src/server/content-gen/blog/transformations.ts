/**
 * Transformations de contenu des articles de blog (gabarits V2, PR S3).
 *
 * Fonctions PURES, côté serveur, appliquées sur le HTML déjà passé par le
 * sanitizer (et, pour `ancrerSousTitres`, après `buildToc`). Aucune dépendance
 * au DOM : tout se fait sur la chaîne, de façon tolérante (HTML malformé
 * laissé tel quel, jamais d'exception).
 *
 * Ordre recommandé : sanitizer → buildToc → abaisserH1 → envelopperTableaux →
 * marquerLiensExternes → ancrerSousTitres. Toutes sont idempotentes.
 *
 * Limites connues (sanitizer gelé) : `sanitizeContentGenHtml` retire `<caption>`
 * et `<h1>` (la branche « caption existante » et `abaisserH1` n'agissent donc
 * pas sur le blog actuel ; elles servent si la liste blanche évolue ou pour
 * d'autres chemins). Un h1 abaissé après `buildToc` reste hors sommaire et sans
 * `data-speakable`. Les tableaux imbriqués : seul le tableau externe est enveloppé.
 *
 * ⚠️ `buildToc` reste gelé : ses `id` de `<h2>` ne sont jamais modifiés ici.
 */

import { slugifyHeading } from "@/lib/knowledge/article-enrich";
import { altEstAnglais } from "@/lib/image-alt-fr";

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

/** Attributs d'une balise : tolère `>` dans une valeur entre guillemets. */
const ATTRS = `(?:"[^"]*"|'[^']*'|[^'">])*`;

/** Lit la valeur d'un attribut en parcourant les paires nom=valeur (pas de faux positif dans une valeur). */
function lireAttribut(attrs: string, nom: string): string | null {
  for (const m of attrs.matchAll(/([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
    if ((m[1] ?? "").toLowerCase() === nom) return m[2] ?? m[3] ?? m[4] ?? "";
  }
  return null;
}

function lireId(attrs: string): string | null {
  return lireAttribut(attrs, "id");
}

function idsPresents(html: string): Set<string> {
  const ids = new Set<string>();
  for (const m of html.matchAll(/(?:^|\s)id\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const id = m[1] ?? m[2];
    if (id) ids.add(id);
  }
  return ids;
}

/**
 * Enveloppe chaque `<table>` dans une région défilante focusable et nommée.
 * Le nom vient de la `<caption>` (un `id` lui est posé au besoin) ; sinon une
 * `<caption class="sr-only">` portant `libelleNeutre` (déjà traduit) est insérée.
 * `prefixeId` (facultatif) préfixe les `id` générés : à fournir quand une page rend plusieurs corps.
 */
export function envelopperTableaux(
  html: string,
  libelleNeutre: string,
  options: { readonly prefixeId?: string } = {},
): string {
  if (!html) return html;
  const pris = idsPresents(html);
  let n = 0;
  const prefixe = options.prefixeId ?? "";
  const prochainId = (): string => {
    do n += 1;
    while (pris.has(`${prefixe}cap-${n}`));
    pris.add(`${prefixe}cap-${n}`);
    return `${prefixe}cap-${n}`;
  };
  const ouvrante = new RegExp(`^<table(?=[\\s>/])${ATTRS}>`, "i");
  const balises = /<(\/?)table(?=[\s>/])/gi;
  const dejaEnveloppe = new RegExp(
    `<div(?=[\\s])${ATTRS}\\bclass\\s*=\\s*["'][^"']*\\btable-scroll\\b[^"']*["']${ATTRS}>\\s*$`,
    "i",
  );

  let sortie = "";
  let curseur = 0;
  let debut = -1;
  let profondeur = 0;
  let tag: RegExpExecArray | null;
  while ((tag = balises.exec(html)) !== null) {
    if (tag[1] === "") {
      if (profondeur === 0) debut = tag.index;
      profondeur += 1;
    } else if (profondeur > 0) {
      profondeur -= 1;
      if (profondeur > 0) continue;
      const fin = html.indexOf(">", tag.index) + 1;
      if (fin === 0) break;
      const bloc = html.slice(debut, fin);
      const ouv = ouvrante.exec(bloc);
      const avant = html.slice(Math.max(0, debut - 600), debut);
      if (!ouv || dejaEnveloppe.test(avant)) continue;
      const finInterieur = bloc.length - "</table>".length;
      let corps = bloc.slice(ouv[0].length, finInterieur);
      const sousTableau = corps.search(/<table(?=[\s>/])/i);
      const zone = sousTableau === -1 ? corps : corps.slice(0, sousTableau);
      const cap = new RegExp(`<caption(?=[\\s>/])(${ATTRS})>`, "i").exec(zone);
      let idNom: string;
      if (cap) {
        const existant = lireId(cap[1] ?? "");
        if (existant) {
          idNom = existant;
        } else {
          idNom = prochainId();
          corps =
            corps.slice(0, cap.index) +
            `<caption id="${idNom}"${cap[1] ?? ""}>` +
            corps.slice(cap.index + cap[0].length);
        }
      } else {
        idNom = prochainId();
        corps = `<caption class="sr-only" id="${idNom}">${echapper(libelleNeutre)}</caption>${corps}`;
      }
      sortie += html.slice(curseur, debut);
      sortie += `<div class="table-scroll" role="region" tabindex="0" aria-labelledby="${idNom.replace(/"/g, "&quot;")}">${ouv[0]}${corps}${bloc.slice(finInterieur)}</div>`;
      curseur = fin;
    }
  }
  return sortie + html.slice(curseur);
}

/** Transforme chaque `<h1>` du corps en `<h2>` (le h1 de la page est celui de l'en-tête). */
export function abaisserH1(html: string): string {
  if (!html) return html;
  return html.replace(/<(\/?)h1(?=[\s>/])/gi, "<$1h2");
}

export interface ProblemeTitre {
  readonly type: "saut" | "h1";
  readonly niveau: number;
  readonly niveauPrecedent: number;
  readonly texte: string;
}

/**
 * Liste les anomalies de hiérarchie de titres sans réécrire le HTML. Le niveau
 * de départ est 1 (h1 de l'en-tête) : un corps qui débute par un h3 est un saut.
 */
export function controlerTitres(html: string): ReadonlyArray<ProblemeTitre> {
  if (!html) return [];
  const problemes: ProblemeTitre[] = [];
  let precedent = 1;
  for (const m of html.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
    const niveau = Number(m[1]);
    const texte = texteBrut(m[2] ?? "");
    if (niveau === 1) {
      problemes.push({ type: "h1", niveau, niveauPrecedent: precedent, texte });
    } else if (niveau > precedent + 1) {
      problemes.push({ type: "saut", niveau, niveauPrecedent: precedent, texte });
    }
    precedent = niveau;
  }
  return problemes;
}

/**
 * Produit un `id` unique à partir d'un libellé (mêmes règles que `buildToc`) et
 * l'ajoute à `utilises`. Sert aux h3, questions de FAQ et étapes.
 */
export function idUniqueDepuis(texte: string, utilises: Set<string>): string {
  const base = slugifyHeading(texte);
  let id = base;
  let n = 2;
  while (utilises.has(id)) id = `${base}-${n++}`;
  utilises.add(id);
  return id;
}

/**
 * Pose un `id` stable sur les `<h3>` (et sur un `<h2>` qui n'en a pas, ex. un
 * h1 abaissé). Un `id` déjà présent n'est JAMAIS modifié, donc ceux des `<h2>`
 * de `buildToc` restent intacts. Si `buildToc` n'a rien posé (moins de 3 h2),
 * tous les h2 sans id reçoivent un id ici. `idsExistants` : ids déjà pris ailleurs.
 */
export function ancrerSousTitres(html: string, idsExistants: Iterable<string> = []): string {
  if (!html) return html;
  const utilises = idsPresents(html);
  for (const id of idsExistants) utilises.add(id);
  return html.replace(
    new RegExp(`<(h[23])(?=[\\s>/])(${ATTRS})>([\\s\\S]*?)<\\/\\1>`, "gi"),
    (complet: string, balise: string, attrs: string, interieur: string) => {
      if (lireId(attrs) !== null) return complet;
      const texte = texteBrut(interieur);
      if (!texte) return complet;
      return `<${balise} id="${idUniqueDepuis(texte, utilises)}"${attrs}>${interieur}</${balise}>`;
    },
  );
}

/**
 * Ajoute, aux liens `target="_blank"`, une mention masquée visuellement
 * (lecteurs d'écran). `libelle` est fourni déjà traduit, ex. « (nouvelle fenêtre) ».
 */
export function marquerLiensExternes(html: string, libelle: string): string {
  if (!html) return html;
  const mention = `<span class="sr-only" data-nouvelle-fenetre=""> ${echapper(libelle)}</span>`;
  return html.replace(
    new RegExp(`<a(?=[\\s>/])(${ATTRS})>([\\s\\S]*?)<\\/a>`, "gi"),
    (complet: string, attrs: string, interieur: string) => {
      if ((lireAttribut(attrs, "target") ?? "").toLowerCase() !== "_blank") return complet;
      if (interieur.includes("data-nouvelle-fenetre")) return complet;
      return `<a${attrs}>${interieur}${mention}</a>`;
    },
  );
}

const ENTITES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decoderEntites(texte: string): string {
  return texte.replace(
    /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([a-zA-Z]{2,6}));/g,
    (m, d, h, n) => {
      if (n) return ENTITES[n.toLowerCase()] ?? m;
      const code = d ? Number(d) : parseInt(h as string, 16);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    },
  );
}

/**
 * Corps d'article affiché en français : l'alt anglais d'une `<img>` devient
 * « Illustration : <texte du H2 qui précède> » (sans H2 : « Illustration : <titreRepli> », et
 * sans titre de repli l'alt reste tel quel). Seul l'attribut `alt` est réécrit ; le reste du HTML
 * est conservé à l'octet près. Deux images d'un article n'ont jamais le même alt de
 * remplacement : les suivantes portent un numéro (« Illustration 2 : <H2> »). Un alt vide (image décorative) est conservé. Idempotente.
 * Un seul balayage, sans retour arrière coûteux.
 */
export function franciserAlts(html: string, titreRepli?: string): string {
  if (!html || !/<img(?=[\s>/])/i.test(html)) return html;
  const balises = new RegExp(`<(h2|img)(?=[\\s>/])(${ATTRS})>`, "gi");
  const fermeH2 = /<\/h2\s*>/gi;
  let sortie = "";
  let curseur = 0;
  let dernierH2 = "";
  const dejaVus = new Set<string>();
  const prochainNumero = new Map<string, number>();
  let plusDeFermeture = false;
  let tag: RegExpExecArray | null;
  while ((tag = balises.exec(html)) !== null) {
    const nom = (tag[1] ?? "").toLowerCase();
    if (nom === "h2") {
      if (plusDeFermeture) continue;
      fermeH2.lastIndex = balises.lastIndex;
      const f = fermeH2.exec(html);
      if (!f) {
        plusDeFermeture = true;
        continue;
      }
      dernierH2 = texteBrut(
        decoderEntites(html.slice(balises.lastIndex, f.index).replace(/<[^>]*>/g, "")),
      );
      balises.lastIndex = f.index;
      continue;
    }
    const attrs = tag[2] ?? "";
    let cible: RegExpMatchArray | null = null;
    for (const m of attrs.matchAll(/([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      if ((m[1] ?? "").toLowerCase() === "alt") {
        cible = m;
        break;
      }
    }
    if (!cible) continue;
    const alt = decoderEntites(cible[2] ?? cible[3] ?? cible[4] ?? "").trim();
    if (!alt) continue;
    if (!altEstAnglais(alt)) {
      dejaVus.add(alt);
      continue;
    }
    const texte = dernierH2 || (titreRepli ?? "").trim();
    if (!texte) continue;
    let remplacement = `Illustration : ${texte}`;
    let n = prochainNumero.get(texte) ?? 2;
    while (dejaVus.has(remplacement)) remplacement = `Illustration ${n++} : ${texte}`;
    prochainNumero.set(texte, n);
    dejaVus.add(remplacement);
    const debutAttr = tag.index + 1 + nom.length + (cible.index ?? 0);
    sortie += html.slice(curseur, debutAttr) + `alt="${echapper(remplacement)}"`;
    curseur = debutAttr + cible[0].length;
  }
  return sortie + html.slice(curseur);
}

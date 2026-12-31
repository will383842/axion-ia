/**
 * Place des encarts de parrainage dans le corps d’un article. Fonction pure : ni DOM, ni React.
 * Le HTML n’est jamais réécrit : il est seulement coupé en segments, `segments.join("") === html`.
 *
 * Vocabulaire : le HTML est coupé avant chaque `<h2>` de premier niveau ; `segments[0]` est ce qui précède le
 * premier titre (l’introduction, juste après « L’essentiel »), `segments[k]` la k-ième section. Un encart « après k »
 * s’insère juste après `segments[k]`.
 */
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";

/** Écart minimal, en px estimés, entre Systeme.io et les autres encarts (Finom, carte de fin). Estimation, à étalonner. */
export const ECART_MIN_SYSTEME_PX = 900;

const VIDES = new Set([
  "img",
  "br",
  "hr",
  "input",
  "meta",
  "link",
  "source",
  "use",
  "path",
  "rect",
  "circle",
  "col",
  "wbr",
  "area",
  "base",
  "embed",
  "track",
]);
const IGNORES = new Set(["pre", "code", "details", "table"]);
// Les attributs entre guillemets peuvent contenir « > » ; une balise n'est close que par un « > » hors guillemets.
const BALISE =
  /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
/** `<p>` et `<li>` n'ont pas besoin de balise fermante : ces ouvertures les referment. */
const FERMENT_P = new Set([
  "p",
  "li",
  "ul",
  "ol",
  "dl",
  "div",
  "section",
  "article",
  "aside",
  "header",
  "footer",
  "nav",
  "blockquote",
  "figure",
  "table",
  "pre",
  "hr",
  "form",
  "fieldset",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
]);

/** Positions de coupure : début de chaque `<h2` de premier niveau, hors pre/code/details/table, sans couper un bloc ouvert. */
function pointsDeCoupe(html: string): number[] {
  const pile: Array<{ nom: string; debut: number; vuApres: boolean }> = [];
  let ignores = 0;
  const points: number[] = [];
  BALISE.lastIndex = 0;
  for (let m = BALISE.exec(html); m; m = BALISE.exec(html)) {
    if (!m[2]) continue; // commentaire
    const nom = m[2].toLowerCase();
    const fermante = m[1] === "/";
    if (!fermante) {
      for (;;) {
        const haut = pile[pile.length - 1]?.nom;
        if ((haut === "p" && FERMENT_P.has(nom)) || (haut === "li" && nom === "li")) pile.pop();
        else break;
      }
      if (nom === "h2" && ignores === 0) {
        if (pile.length === 0) points.push(m.index);
        else if (pile.length === 1 && pile[0]!.nom === "section" && !pile[0]!.vuApres)
          points.push(pile[0]!.debut);
      }
      if (pile.length > 0) pile[pile.length - 1]!.vuApres = true;
      if (VIDES.has(nom) || m[4] === "/") continue;
      if (IGNORES.has(nom)) ignores += 1;
      pile.push({ nom, debut: m.index, vuApres: false });
    } else {
      const i = pile.map((p) => p.nom).lastIndexOf(nom);
      if (i === -1) continue;
      while (pile.length > i) {
        const sorti = pile.pop()!;
        if (IGNORES.has(sorti.nom)) ignores -= 1;
      }
    }
  }
  return [...new Set(points)].sort((a, b) => a - b);
}

export type MorceauCorps =
  /** Une section : son `<h2>` de premier niveau et ce qui le suit. */
  | { type: "section"; html: string }
  /** Un bloc complet (`section`, `nav`, `aside`) qui porte son propre `<h2>`. */
  | { type: "encadre"; html: string }
  /** Tout le reste (introduction, texte qui suit un encadré). */
  | { type: "flux"; html: string };

const ENCADRES = new Set(["section", "nav", "aside"]);

/**
 * Découpe un corps en morceaux de premier niveau, sans jamais couper un bloc ouvert ni réécrire le HTML :
 * la concaténation des morceaux est le HTML d'entrée. Un bloc jamais refermé reste dans le morceau courant.
 */
export function morceauxDuCorps(html: string): MorceauCorps[] {
  const pile: Array<{ nom: string; debut: number; h2: boolean }> = [];
  let ignores = 0;
  const reperes: Array<{ pos: number; type: MorceauCorps["type"] }> = [{ pos: 0, type: "flux" }];
  BALISE.lastIndex = 0;
  for (let m = BALISE.exec(html); m; m = BALISE.exec(html)) {
    if (!m[2]) continue;
    const nom = m[2].toLowerCase();
    if (m[1] !== "/") {
      for (;;) {
        const haut = pile[pile.length - 1]?.nom;
        if ((haut === "p" && FERMENT_P.has(nom)) || (haut === "li" && nom === "li")) pile.pop();
        else break;
      }
      if (nom === "h2" && ignores === 0) {
        if (pile.length === 0) reperes.push({ pos: m.index, type: "section" });
        else pile[0]!.h2 = true;
      }
      if (VIDES.has(nom) || m[4] === "/") continue;
      if (IGNORES.has(nom)) ignores += 1;
      pile.push({ nom, debut: m.index, h2: false });
    } else {
      const i = pile.map((p) => p.nom).lastIndexOf(nom);
      if (i === -1) continue;
      const base = pile[0]!;
      while (pile.length > i) {
        const sorti = pile.pop()!;
        if (IGNORES.has(sorti.nom)) ignores -= 1;
      }
      if (pile.length === 0 && base.h2 && ENCADRES.has(base.nom)) {
        reperes.push({ pos: base.debut, type: "encadre" });
        reperes.push({ pos: m.index + m[0].length, type: "flux" });
      }
    }
  }
  return reperes
    .map((r, i) => ({ type: r.type, html: html.slice(r.pos, reperes[i + 1]?.pos ?? html.length) }))
    .filter((r) => r.html.trim() !== "");
}

/** Coupe avant le n-ième `<h2` de premier niveau (n ≥ 1) ; moins de n titres → `[html, ""]`. */
export function decouperAvantTitre(html: string, n: number): [string, string] {
  const points = pointsDeCoupe(html);
  const p = points[n - 1];
  if (n < 1 || p === undefined) return [html, ""];
  return [html.slice(0, p), html.slice(p)];
}

/** Hauteur de lecture estimée, en px, volontairement prudente (plutôt trop haute que trop basse). */
export function hauteurEstimee(html: string): number {
  let reste = html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  const figures = (reste.match(/<figure\b/gi) ?? []).length;
  reste = reste.replace(/<figure\b[\s\S]*?<\/figure>/gi, "");
  const images = (reste.match(/<img\b/gi) ?? []).length;
  const lignes = (reste.match(/<tr\b/gi) ?? []).length;
  const puces = (reste.match(/<li\b/gi) ?? []).length;
  const texte = reste
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return Math.ceil(
    (texte.length / 2300) * 900 + lignes * 60 + (figures + images) * 400 + puces * 30,
  );
}

export interface PlacementEncarts {
  segments: string[];
  /** Encart Finom du corps (visible sous 1200 px) : après `segments[finomApres]`, ou `null`. */
  finomApres: number | null;
  /** Encart Systeme.io : après `segments[systemeApres]`, ou `null`. */
  systemeApres: number | null;
  /** Vrai quand aucun encart de corps n’existe : la carte de fin porte alors l’ancre « offres-parrainage ». */
  finCible: boolean;
}

/** En dessous de cette hauteur, un encart de corps ferait doublon avec la carte de fin. */
const HAUTEUR_MIN_CORPS_PX = 900;

export function placerEncarts(p: {
  html: string;
  gabarit: GabaritArticle;
  pointImpose?: number;
  systemeInterdit?: boolean;
}): PlacementEncarts {
  const points = pointsDeCoupe(p.html);
  const segments: string[] = [];
  let debut = 0;
  for (const pt of points) {
    segments.push(p.html.slice(debut, pt));
    debut = pt;
  }
  segments.push(p.html.slice(debut));
  return placerDansSegments({
    segments: segments.map((html) => ({ html, titre: true, coupable: true })),
    gabarit: p.gabarit,
    ...(p.pointImpose === undefined ? {} : { pointImpose: p.pointImpose }),
    ...(p.systemeInterdit === undefined ? {} : { systemeInterdit: p.systemeInterdit }),
  });
}

/** Un morceau du corps déjà découpé (gabarits 2027 : le corps mêle HTML et blocs React). */
export interface SegmentCorps {
  /** HTML du morceau, ou son équivalent pour un bloc React : sert à estimer la hauteur. */
  html: string;
  /** Vrai si le morceau est une section titrée (compte dans « après la 2e section »). */
  titre: boolean;
  /** Faux si aucun encart ne peut suivre ce morceau (un titre seul, séparé de son contenu). */
  coupable: boolean;
}

/** Mêmes règles que `placerEncarts`, sur un corps déjà découpé ; `segments[0]` est l'introduction. */
export function placerDansSegments(p: {
  segments: ReadonlyArray<SegmentCorps>;
  gabarit: GabaritArticle;
  /** Indice du morceau APRÈS lequel s'insère l'encart du milieu. */
  pointImpose?: number;
  systemeInterdit?: boolean;
  /** Indice du premier morceau de la FAQ : Systeme.io ne s'insère qu'avant lui. */
  systemeAvant?: number;
  /** Introduction vide : la place 0 serait avant le début du texte, elle est exclue pour Systeme.io. */
  pasDeSystemeEnTete?: boolean;
}): PlacementEncarts {
  const segments = p.segments.map((s) => s.html);
  const n = segments.length - 1; // sections : segments[1..n]
  const coupable = (i: number): boolean => p.segments[i]?.coupable !== false;
  const titres = p.segments.flatMap((s, i) => (i > 0 && s.titre ? [i] : []));

  let finomApres: number | null = null;
  if (hauteurEstimee(segments.join("")) >= HAUTEUR_MIN_CORPS_PX) {
    if (p.pointImpose !== undefined) {
      finomApres = Math.min(Math.max(Math.trunc(p.pointImpose), 0), n);
    } else {
      finomApres = titres.length < 3 ? 0 : (titres[1] ?? 0);
      while (finomApres < n && !coupable(finomApres)) finomApres += 1;
    }
  }

  const hauteurEntre = (de: number, a: number): number =>
    hauteurEstimee(segments.slice(de + 1, a + 1).join(""));
  let systemeApres: number | null = null;
  const interdit =
    p.systemeInterdit === true || p.gabarit === "selection" || p.gabarit === "comparatif";
  if (!interdit) {
    // Ordre d'essai : d'abord juste après « L'essentiel » (i = 0), puis la place la plus tardive en repli.
    // Chaque place doit être à ECART_MIN_SYSTEME_PX au moins de la carte de fin (qui suit segments[n]).
    const ordre = [0, ...Array.from({ length: Math.max(n - 1, 0) }, (_, k) => n - 1 - k)];
    const places = ordre.filter(
      (i) =>
        i < (p.systemeAvant ?? Infinity) &&
        !(i === 0 && p.pasDeSystemeEnTete === true && (segments[0] ?? "").trim() === "") &&
        coupable(i) &&
        hauteurEntre(i, n) >= ECART_MIN_SYSTEME_PX,
    );
    const loinDeFinom = (i: number): boolean => {
      if (finomApres === null) return true;
      const [haut, bas] = i > finomApres ? [finomApres, i] : [i, finomApres];
      return hauteurEntre(haut, bas) >= ECART_MIN_SYSTEME_PX;
    };
    const choisie = places.find(loinDeFinom);
    if (choisie !== undefined) systemeApres = choisie;
    else if (places.length > 0) {
      // Aucune place ne tient les 900 px avec Finom : l'encart Finom du milieu est retiré.
      finomApres = null;
      systemeApres = places[0] ?? null;
    }
  }

  return { segments, finomApres, systemeApres, finCible: finomApres === null };
}

/**
 * Place de Systeme.io dans une actualité : indice du segment APRÈS lequel l'insérer, toujours juste avant
 * une section, avec au moins une section lue avant et `ECART_MIN_SYSTEME_PX` avant la carte de fin.
 * `pris` : places des encarts d'action, qu'il ne doit pas suivre directement. `null` : aucune place dans
 * le texte (la page le pose alors après « À lire aussi »). Segments : `segments[0]` est l'introduction.
 */
export function placerEncartsActualite(
  segments: ReadonlyArray<SegmentCorps>,
  pris: ReadonlyArray<number> = [],
): number | null {
  for (let i = 1; i < segments.length - 1; i += 1) {
    if (!segments[i]!.coupable || !segments[i + 1]!.titre || pris.includes(i)) continue;
    if (!segments.slice(1, i + 1).some((s) => s.titre)) continue;
    const reste = segments
      .slice(i + 1)
      .map((s) => s.html)
      .join("");
    if (hauteurEstimee(reste) >= ECART_MIN_SYSTEME_PX) return i;
  }
  return null;
}

/**
 * Coupe un corps HTML d'un seul tenant pour poser Systeme.io (fiches de connaissance) : `[avant, après]`, avec les
 * règles de `placerEncartsActualite`. `null` : page trop courte, la carte de fin suffit. Le HTML n'est pas réécrit.
 */
export function couperPourSysteme(html: string): [string, string] | null {
  const segments: SegmentCorps[] = morceauxDuCorps(html).map((m) => ({
    html: m.html,
    titre: m.type !== "flux",
    coupable: true,
  }));
  // `segments[0]` est l'introduction, même vide.
  if (segments[0]?.titre !== false) segments.unshift({ html: "", titre: false, coupable: true });
  const i = placerEncartsActualite(segments);
  if (i === null) return null;
  const joindre = (s: ReadonlyArray<SegmentCorps>): string => s.map((x) => x.html).join("");
  return [joindre(segments.slice(0, i + 1)), joindre(segments.slice(i + 1))];
}

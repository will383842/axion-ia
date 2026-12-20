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
const BALISE = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g;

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
      if (nom === "h2" && ignores === 0) {
        if (pile.length === 0) points.push(m.index);
        else if (pile.length === 1 && pile[0]!.nom === "section" && !pile[0]!.vuApres)
          points.push(pile[0]!.debut);
      }
      if (pile.length > 0) pile[pile.length - 1]!.vuApres = true;
      if (VIDES.has(nom) || m[3] === "/") continue;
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
const HAUTEUR_MIN_CORPS_PX = 400;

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
  const n = points.length; // sections : segments[1..n]

  let finomApres: number | null = null;
  if (hauteurEstimee(p.html) >= HAUTEUR_MIN_CORPS_PX) {
    finomApres =
      p.pointImpose !== undefined
        ? Math.min(Math.max(Math.trunc(p.pointImpose), 0), n)
        : n < 3
          ? 0
          : 2;
  }

  const hauteurEntre = (de: number, a: number): number =>
    hauteurEstimee(segments.slice(de + 1, a + 1).join(""));
  let systemeApres: number | null = null;
  const interdit =
    p.systemeInterdit === true || p.gabarit === "selection" || p.gabarit === "comparatif";
  if (!interdit) {
    // Le plus tard possible, mais à ECART_MIN_SYSTEME_PX au moins de la carte de fin (qui suit segments[n])
    // et, quand il existe, de l’encart Finom, avec au moins une section entre les deux.
    for (let i = n - 1; i >= 1; i -= 1) {
      if (hauteurEntre(i, n) < ECART_MIN_SYSTEME_PX) continue;
      if (finomApres !== null) {
        if (Math.abs(i - finomApres) < 2) continue;
        const [haut, bas] = i > finomApres ? [finomApres, i] : [i, finomApres];
        if (hauteurEntre(haut, bas) < ECART_MIN_SYSTEME_PX) continue;
      }
      systemeApres = i;
      break;
    }
  }

  return { segments, finomApres, systemeApres, finCible: finomApres === null };
}

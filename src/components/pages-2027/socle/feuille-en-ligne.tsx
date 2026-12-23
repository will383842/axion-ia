import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Feuille v2027 ÉCRITE DANS LE HTML (`<style>`), à la place d'un `<link rel="stylesheet">` vers `public/refonte/`.
 *
 * 🔑 VITESSE (2026-12-20, refonte-vitesse-accueil). Mesuré sur le build de 12613b71 (lhci mobile, devtools, HTML
 * compressé en brotli comme en production) : FCP = LCP 2,25 s contre 1,65 s avant l'allumage. Cause : `inlineCss`
 * écrit ~311 Ko de CSS Tailwind dans `<head>`, et React range les `<link rel="stylesheet" precedence>` APRÈS ce
 * `<style>`. Le navigateur ne découvrait donc nav-2027 (40 Ko), socle-2027 (7 Ko) et accueil (57 Ko), BLOQUANTES pour
 * le rendu, qu'à l'octet 311 000 du HTML, puis payait un aller-retour de plus. Essayés et écartés (mesurés) :
 * `preload()` de react-dom (React le supprime ou le range après les feuilles) ; un en-tête `Link: rel=preload`
 * (FCP 1,95 s). Inlinée : FCP 1,5 s, soit mieux qu'avant l'allumage.
 *
 * Même règle qu'avant : la balise n'existe que si la page v2027 est rendue (aucun octet pour les autres pages).
 * `href` + `precedence` : React 19 remonte le `<style>` dans `<head>`, dans le même groupe et le même ordre que les
 * `<link>` d'origine (la cascade ne change pas), et dédoublonne par `href` (en-tête + pied = un seul).
 * Lecture du fichier au rendu, une fois par processus. Si la lecture échoue : repli sur la balise `<link>` d'origine.
 *
 * 🔑 FUITE ENTRE PAGES (2026-12-22). Un `<style href precedence>` remonté dans `<head>` n'est JAMAIS retiré par
 * React : après une navigation côté client, la feuille de la page quittée reste active sur la page suivante. Toutes
 * les feuilles de page sont sous le même préfixe `.p27`, donc elles se recouvrent : `.p27 .band{background:…}` de
 * mise-en-place.css, arrivée après, écrasait `.p27 .bras-v` de accueil.css (section « Bras droit IA » blanche sur
 * blanc en revenant de /fr/implementation). D'où le mode `remontee={false}`, pour les feuilles de PAGE : un `<style>`
 * ordinaire, sans `href` ni `precedence`. React ne le remonte pas : il reste là où il est rendu, monté et démonté
 * avec la page. Conséquences à connaître :
 * - il doit être rendu AVANT le contenu qu'il habille (sinon le contenu s'affiche un instant sans style) ;
 * - plus de dédoublonnage : une feuille rendue deux fois est écrite deux fois (sans effet sur le rendu) ;
 * - il vient après tout `<head>` dans la cascade, donc après les feuilles remontées (socle, nav, carte) ;
 * - `data-feuille` (le chemin du fichier) sert au repérage, dans les tests notamment.
 * Le socle et la nav restent remontés : ils valent pour toutes les pages v2027 et ne se recouvrent pas.
 */
const MEMO = new Map<string, string | null>();

function lire(chemin: string): string | null {
  if (MEMO.has(chemin)) return MEMO.get(chemin) ?? null;
  let css: string | null = null;
  try {
    css = readFileSync(join(process.cwd(), "public", chemin), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\s*\n\s*/g, " ")
      .trim();
  } catch {
    css = null;
  }
  MEMO.set(chemin, css);
  return css;
}

export function FeuilleEnLigne({
  chemin,
  versionnee,
  remontee = true,
}: {
  chemin: string;
  versionnee: string;
  /** `false` : `<style>` ordinaire, laissé à sa place et démonté avec la page (feuilles de page). */
  remontee?: boolean;
}) {
  const css = lire(chemin);
  if (css === null || css === "")
    return <link rel="stylesheet" href={versionnee} precedence="default" />;
  if (!remontee) return <style data-feuille={chemin}>{css}</style>;
  return (
    <style href={chemin} precedence="default">
      {css}
    </style>
  );
}

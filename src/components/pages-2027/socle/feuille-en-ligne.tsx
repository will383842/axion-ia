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

export function FeuilleEnLigne({ chemin, versionnee }: { chemin: string; versionnee: string }) {
  const css = lire(chemin);
  if (css === null || css === "")
    return <link rel="stylesheet" href={versionnee} precedence="default" />;
  return (
    <style href={chemin} precedence="default">
      {css}
    </style>
  );
}

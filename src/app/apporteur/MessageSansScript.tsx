"use client"; // use-client: useServerInsertedHTML, seul moyen d'écrire dans le document d'erreur

// N2 : quand une page de l'espace appelle `notFound()`, Next répond 404 avec un document au corps
// VIDE, rempli ensuite par JavaScript. Sans JavaScript : page blanche. Ce composant ajoute à la tête
// du document une règle <noscript> qui n'agit QUE sur ce document-là (`__next_error__` marqué par
// `not-found.tsx`). Une page normale, ou avec JavaScript, ne change pas. Statut et cas inchangés.

import { useServerInsertedHTML } from "next/navigation";
import { useRef } from "react";

/** Le repère posé par un `not-found.tsx` dans la tête du document : une panne (500) ne le porte pas. */
const cible = (repere: string) => `html#__next_error__:has(meta[name="${repere}"]) body`;

const enCss = (t: string) => t.replace(/[\\"<>\n]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);

export function regleSansScript(
  titre: string,
  texte: string,
  repere = "axion-lien-introuvable",
): string {
  const CIBLE = cible(repere);
  const commun =
    "display:block;padding:0 16px;overflow-wrap:anywhere;font-family:system-ui,sans-serif";
  return (
    `${CIBLE}{margin:0 auto;max-width:36rem}` +
    `${CIBLE}::before{content:"${enCss(titre)}";${commun};margin-top:48px;font-size:28px;font-weight:700}` +
    `${CIBLE}::after{content:"${enCss(texte)}";${commun};margin-top:16px;font-size:18px;line-height:1.6;white-space:pre-line}`
  );
}

export function MessageSansScript({
  titre,
  texte,
  repere,
}: {
  titre: string;
  texte: string;
  repere?: string;
}) {
  // Next rappelle cette fonction à chaque envoi d'un morceau de page : on n'écrit qu'une fois. Le
  // document d'erreur est un autre rendu, avec son propre repère.
  const ecrit = useRef(false);
  useServerInsertedHTML(() => {
    if (ecrit.current) return null;
    ecrit.current = true;
    return (
      <noscript>
        {/* Le document d'erreur de Next n'a pas de `lang` : sans lui, lecture dans la mauvaise voix. */}
        <meta httpEquiv="content-language" content="fr" />
        <style>{regleSansScript(titre, texte, repere)}</style>
      </noscript>
    );
  });
  return null;
}

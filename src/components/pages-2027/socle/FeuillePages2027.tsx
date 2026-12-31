import { preload } from "react-dom";

import { FeuilleEnLigne } from "./feuille-en-ligne";

/**
 * Feuilles de style des pages v2027, servies comme FICHIERS STATIQUES (`public/refonte/`), jamais importées :
 * un CSS importé par un composant serveur part chez tout le monde, même interrupteur éteint (leçon de la PR 3845).
 * La balise n'existe que si une page v2027 est rendue. Socle : `precedence`, React 19 la remonte dans `<head>` et
 * dédoublonne. Feuille de page : jamais remontée (voir `FeuillePage2027`).
 * `?v=` : SHA du build (le fichier public n'est pas empreinté par Next) ; « dev » hors build de production.
 */
const VERSION = (process.env["BUILD_SHA"] ?? "dev").slice(0, 12);

export const FEUILLE_SOCLE_2027 = `/refonte/socle-2027.css?v=${VERSION}`;
export const feuillePage2027 = (cle: string): string => `/refonte/pages/${cle}.css?v=${VERSION}`;

/** « Manrope 2027 » (`@font-face` de `socle-2027.css`, `tarifs.css`, `journee-ia.css`). */
export const POLICE_2027 = "/refonte/polices/manrope-latin-var.woff2";

export function FeuillePages2027() {
  // La police n'est découverte qu'avec la feuille : sans ce préchargement elle arrive après le premier affichage et le
  // texte glisse au changement de police. React dédoublonne (une page qui précharge aussi n'écrit qu'une balise).
  preload(POLICE_2027, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  // Écrite dans le HTML (cf. feuille-en-ligne.tsx : la balise <link> n'était demandée qu'après 311 Ko de HTML).
  return <FeuilleEnLigne chemin="/refonte/socle-2027.css" versionnee={FEUILLE_SOCLE_2027} />;
}

/**
 * Feuille propre à une page ou famille : `public/refonte/pages/<cle>.css`.
 * NON remontée dans `<head>` (cf. feuille-en-ligne.tsx) : elle est démontée avec la page, donc elle ne déborde plus
 * sur la page suivante après une navigation côté client. À rendre AVANT le contenu qu'elle habille.
 */
export function FeuillePage2027({ cle }: { cle: string }) {
  return (
    <FeuilleEnLigne
      chemin={`/refonte/pages/${cle}.css`}
      versionnee={feuillePage2027(cle)}
      remontee={false}
    />
  );
}

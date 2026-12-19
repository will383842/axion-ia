/**
 * Feuilles de style des pages v2027, servies comme FICHIERS STATIQUES (`public/refonte/`), jamais importées :
 * un CSS importé par un composant serveur part chez tout le monde, même interrupteur éteint (leçon de la PR 3845).
 * La balise n'existe que si une page v2027 est rendue. `precedence` : React 19 la remonte dans `<head>` et dédoublonne.
 * `?v=` : SHA du build (le fichier public n'est pas empreinté par Next) ; « dev » hors build de production.
 */
const VERSION = (process.env["BUILD_SHA"] ?? "dev").slice(0, 12);

export const FEUILLE_SOCLE_2027 = `/refonte/socle-2027.css?v=${VERSION}`;
export const feuillePage2027 = (cle: string): string => `/refonte/pages/${cle}.css?v=${VERSION}`;

export function FeuillePages2027() {
  return <link rel="stylesheet" href={FEUILLE_SOCLE_2027} precedence="default" />;
}

/** Feuille propre à une page ou famille : `public/refonte/pages/<cle>.css`. */
export function FeuillePage2027({ cle }: { cle: string }) {
  return <link rel="stylesheet" href={feuillePage2027(cle)} precedence="default" />;
}

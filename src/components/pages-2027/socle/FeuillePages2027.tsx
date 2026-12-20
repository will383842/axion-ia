import { FeuilleEnLigne } from "./feuille-en-ligne";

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
  // Écrite dans le HTML (cf. feuille-en-ligne.tsx : la balise <link> n'était demandée qu'après 311 Ko de HTML).
  return <FeuilleEnLigne chemin="/refonte/socle-2027.css" versionnee={FEUILLE_SOCLE_2027} />;
}

/** Feuille propre à une page ou famille : `public/refonte/pages/<cle>.css`. */
export function FeuillePage2027({ cle, enLigne = true }: { cle: string; enLigne?: boolean }) {
  // `enLigne={false}` : balise <link> d'origine, pour une page longue dont l'ordre du balisage est gardé (journee-ia).
  if (!enLigne) return <link rel="stylesheet" href={feuillePage2027(cle)} precedence="default" />;
  return <FeuilleEnLigne chemin={`/refonte/pages/${cle}.css`} versionnee={feuillePage2027(cle)} />;
}

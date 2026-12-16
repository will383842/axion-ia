/**
 * Feuille de style de l'en-tête et du pied v2027, servie comme FICHIER STATIQUE (`public/refonte/nav-2027.css`).
 *
 * Pourquoi pas un import CSS direct dans le composant : Next rattache tout CSS importé par un composant serveur à la
 * mise en page, qu'il soit rendu ou non. Avec l'interrupteur « ancienne », le visiteur chargerait donc ~6 Ko gzip
 * de CSS sans jamais voir l'en-tête v2027. Ici, la balise n'existe que si l'un des deux composants est rendu
 * (aperçu admin, ou interrupteur « nouvelle »). `precedence` : React 19 la remonte dans `<head>` et dédoublonne
 * (en-tête + pied = une seule balise).
 *
 * `?v=` : à changer quand la feuille change (le fichier public n'est pas empreinté).
 */
export const FEUILLE_NAV_2027 = "/refonte/nav-2027.css?v=1";

export function FeuilleNav2027() {
  return <link rel="stylesheet" href={FEUILLE_NAV_2027} precedence="default" />;
}

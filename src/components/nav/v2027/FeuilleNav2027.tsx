import { FeuilleEnLigne } from "@/components/pages-2027/socle/feuille-en-ligne";

/**
 * Feuille de style de l'en-tête et du pied v2027, servie comme FICHIER STATIQUE (`public/refonte/nav-2027.css`).
 *
 * Pourquoi pas un import CSS direct dans le composant : Next rattache tout CSS importé par un composant serveur à la
 * mise en page, qu'il soit rendu ou non. Avec l'interrupteur « ancienne », le visiteur chargerait donc ~6 Ko gzip
 * de CSS sans jamais voir l'en-tête v2027. Ici, la balise n'existe que si l'un des deux composants est rendu
 * (aperçu admin, ou interrupteur « nouvelle »). `precedence` : React 19 la remonte dans `<head>` et dédoublonne
 * (en-tête + pied = une seule balise).
 *
 * `?v=` : le SHA du build (`BUILD_SHA`, injecté par le Dockerfile), donc recalculé à chaque mise en ligne ;
 * « dev » hors build de production. Le fichier public n'est pas empreinté par Next.
 */
const VERSION = (process.env["BUILD_SHA"] ?? "dev").slice(0, 12);
export const FEUILLE_NAV_2027 = `/refonte/nav-2027.css?v=${VERSION}`;

export function FeuilleNav2027() {
  // Écrite dans le HTML (cf. feuille-en-ligne.tsx : la balise <link> n'était demandée qu'après 311 Ko de HTML).
  return <FeuilleEnLigne chemin="/refonte/nav-2027.css" versionnee={FEUILLE_NAV_2027} />;
}

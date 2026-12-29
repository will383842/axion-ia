// Le cadre V10 des pages de l'espace : `CadreBase` avec la feuille « Plus » (composant client). Les dernières pages
// prennent `CadreBase` seul, sans script, pour ne pas alourdir le navigateur.
import { CadreBase, type PropsCadre } from "./CadreBase";
import { PlusFeuille } from "./PlusFeuille";

/** Le cadre commun des pages de l'espace, nouveau dessin. */
export function CadreV10(p: PropsCadre): React.JSX.Element {
  return <CadreBase {...p} FeuillePlus={PlusFeuille} />;
}

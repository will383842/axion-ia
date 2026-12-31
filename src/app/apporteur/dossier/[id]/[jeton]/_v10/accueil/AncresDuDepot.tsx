// Les e-mails visent `…/<jeton>#depot` et `#compte`. Dans le nouvel espace, ces rubriques sont dans
// « Mes documents », et l'accueil n'a pas toujours de ligne « À faire » (attestation à renouveler avant
// son échéance). Ces deux liens n'apparaissent QUE si l'adresse porte leur ancre (`:target`, sans
// JavaScript) : en tête de page, un seul geste mène à la rubrique.

import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

const LIEN =
  "sb-bloc mb-3.5 hidden min-h-[64px] w-full scroll-mt-20 justify-center font-extrabold target:flex";

export function AncresDuDepot({ base }: { base: string }): React.JSX.Element {
  return (
    <>
      <a id="depot" href={`${base}/documents#depot`} className={LIEN} data-fond="terracotta">
        {T.ancreDepot} →
      </a>
      <a id="compte" href={`${base}/documents#compte`} className={LIEN} data-fond="terracotta">
        {T.ancreCompte} →
      </a>
    </>
  );
}

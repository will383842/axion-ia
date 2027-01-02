// « Cette page n'existe pas » : le dessin de l'écran « lien mort » de l'espace (I12).
import { espaceV10Actif } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

import { RetourAccueil } from "../../[...reste]/RetourAccueil";
import { TEXTES_ACCES } from "../../_communs/textes-acces";
import { Coquille, EcranEtat } from "../../Coquille";
import { EcranAcces } from "./EcranAcces";

const T = TEXTES_ACCES.inconnue;

export function PageInconnue() {
  if (espaceV10Actif())
    return (
      <EcranAcces titre={T.titre} phrase={T.phrase}>
        <RetourAccueil libelle={T.accueil} className="sb-bouton" ton="safran" />
      </EcranAcces>
    );
  return (
    <Coquille>
      <EcranEtat pastilleTexte={T.pastille} titre={T.titre} ligne={T.phrase}>
        <RetourAccueil
          libelle={T.accueil}
          className="text-terracotta-deep mt-6 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        />
      </EcranEtat>
    </Coquille>
  );
}

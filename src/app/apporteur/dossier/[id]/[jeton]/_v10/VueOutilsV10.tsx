// « Mes outils », nouvel espace (style B) : le serveur fournit les mots et les dessins, l'écran (navigateur,
// pour dessiner, copier et télécharger) est `outils/OutilsCommunicationV10`, chargé à la demande.

import { OutilsCommunicationV10Differe } from "../outils/OutilsCommunicationV10Differe";
import { Chevron } from "./blocs/Chevron";
import { Icone } from "./icones";
import { TEXTES_OUTILS } from "./textes-v10/outils";

export function VueOutilsV10(props: {
  readonly nomComplet: string;
  readonly lienCharte: string;
  readonly textePage: string | null;
  readonly lienPage: string;
}): React.JSX.Element {
  return (
    <OutilsCommunicationV10Differe
      {...props}
      habillage={{
        textes: TEXTES_OUTILS,
        icones: {
          telecharger: <Icone nom="telecharger" taille={20} />,
          copier: <Icone nom="copier" taille={20} />,
          coche: <Icone nom="coche" taille={20} />,
          fiche: <Icone nom="fiche" taille={20} />,
        },
        chevron: <Chevron />,
      }}
    />
  );
}

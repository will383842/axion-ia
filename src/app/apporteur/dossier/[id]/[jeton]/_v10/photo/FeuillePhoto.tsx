import { ChampPhoto } from "../../ma-page/ChampPhoto";
import { Feuille } from "../blocs/Feuille";
import { changerPhotoAction } from "./actions-photo";
import { TEXTES_PHOTO_V10 as T } from "../textes-v10/photo";

/**
 * La feuille « Choisir / Changer de photo » : basse sur téléphone, panneau de 480 px sur ordinateur (bloc Feuille).
 * `ChampPhoto` est RÉEMPLOYÉ tel quel (le seul JavaScript client de l'écran : réduction avant envoi, aperçu). Le
 * formulaire est natif : sans JavaScript, le fichier part tel quel et le serveur le réduit et le contrôle.
 * Deux gestes : « Choisir une photo » (galerie) et « Prendre une photo » (`capture="user"`, appareil photo avant).
 * L'aperçu est en cercle (cadrage au centre, comme le serveur) : aucune bibliothèque de recadrage côté client.
 */
export function FeuillePhoto({
  id,
  jeton,
  aPhoto,
}: {
  id: string;
  jeton: string;
  aPhoto: boolean;
}) {
  return (
    <Feuille titre={aPhoto ? T.changer : T.choisir} ouverture={aPhoto ? T.changer : T.choisir}>
      <form action={changerPhotoAction} encType="multipart/form-data">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="jeton" value={jeton} />
        <p className="text-fg-soft text-[18px]">{T.conseil}</p>
        <p className="text-fg-soft mt-1 text-[16px]">{T.apercuCercle}</p>
        <ChampPhoto
          prendre={T.prendre}
          cercle
          choisir={T.choisir}
          changer={T.changer}
          alt={T.apercuAlt}
          preparation={T.preparation}
          tropLourde={T.tropLourde}
        />
        <p className="text-fg-soft mt-4 text-[16px]">{T.mention}</p>
        <button
          type="submit"
          className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta mt-4 inline-flex min-h-[56px] w-full cursor-pointer items-center justify-center rounded-xl px-6 text-[17px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          {T.enregistrer}
        </button>
      </form>
    </Feuille>
  );
}

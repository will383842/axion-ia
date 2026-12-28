import { ChampPhoto } from "../../ma-page/ChampPhoto";
import { Feuille } from "../../_communs/Feuille";
import { PiegeFeuille } from "../../demandes/appel/PiegeFeuille";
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
    <Feuille
      titre={aPhoto ? T.changer : T.choisir}
      ouverture={aPhoto ? T.changer : T.choisir}
      piege={<PiegeFeuille />}
    >
      {/* La légende de l'aperçu « carte » passe à 18 px dans le nouvel espace seulement. */}
      <form
        action={changerPhotoAction}
        encType="multipart/form-data"
        className="[&_[data-legende-carte]]:text-[18px]"
      >
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="jeton" value={jeton} />
        <p className="text-fg-soft text-[18px]">{T.conseil}</p>
        <p className="text-fg-soft mt-1 text-[18px]">{T.apercuCercle}</p>
        <ChampPhoto
          choisir={T.choisir}
          changer={T.changer}
          alt={T.apercuAlt}
          preparation={T.preparation}
          tropLourde={T.tropLourde}
        />
        <label className="border-border text-fg focus-within:outline-terracotta mt-3 inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-xl border px-4 text-[18px] font-bold focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-solid">
          {/* Appareil photo avant ; le serveur réduit et contrôle ce fichier comme celui de « Choisir ». */}
          <input
            type="file"
            name="photo_prise"
            accept="image/jpeg,image/png,image/webp"
            capture="user"
            className="sr-only"
            aria-label={T.prendre}
          />
          {T.prendre}
        </label>
        <p className="text-fg-soft mt-4 text-[18px]">{T.mention}</p>
        <button
          type="submit"
          className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta mt-4 inline-flex min-h-[56px] w-full cursor-pointer items-center justify-center rounded-xl px-6 text-[18px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
        >
          {T.enregistrer}
        </button>
      </form>
    </Feuille>
  );
}

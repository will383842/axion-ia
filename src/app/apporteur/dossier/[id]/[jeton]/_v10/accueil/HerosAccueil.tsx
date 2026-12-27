// Héros de l'Accueil V10 : la photo (les initiales à défaut), une phrase, et la seule action
// pleine de la zone. Serveur. En vue administrateur : le bouton est remplacé par un encart inerte.
import { ActionReservee } from "../../_vues/ActionReservee";
import { estConsole, type ContexteEspace } from "../../_vues/contexte";
import { TEXTES_VUES_CONSOLE } from "../../_vues/textes-vues-console";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import { Icone } from "../icones";
import { PhotoCadre } from "../photo/PhotoCadre";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

export function HerosAccueil({ prenom, contexte }: { prenom: string; contexte: ContexteEspace }) {
  return (
    <section className="bg-sand mt-4 flex flex-wrap items-center gap-4 rounded-2xl p-5 md:p-6">
      <PhotoCadre
        nom={prenom}
        dossier={estConsole(contexte) ? null : { id: contexte.id, jeton: contexte.jeton }}
        className="size-16 text-[24px]"
      />
      <p className="text-fg min-w-0 flex-1 basis-[16rem] text-[18px] leading-relaxed">
        {T.phraseHeros}
      </p>
      {estConsole(contexte) ? (
        <div className="w-full">
          <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
        </div>
      ) : (
        <BoutonPrincipal
          href={`${contexte.base}/entreprises#declarer`}
          className="w-full md:w-auto"
        >
          <Icone nom="declarer" taille={22} />
          {T.declarer}
        </BoutonPrincipal>
      )}
    </section>
  );
}

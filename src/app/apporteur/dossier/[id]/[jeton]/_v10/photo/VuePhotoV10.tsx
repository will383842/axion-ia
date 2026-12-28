import type { DossierVue } from "@/features/apporteurs-reseau/donnees";

import { EspaceCadre } from "../../EspaceCadre";
import { Carte } from "../blocs/Carte";
import { TEXTES_PHOTOS_RECENTES_V10, TEXTES_PHOTO_V10 as T } from "../textes-v10/photo";
import { CarteEtat } from "./EtatsPhoto";
import { FeuillePhoto } from "./FeuillePhoto";
import { PhotoCadre } from "./PhotoCadre";
import type { ResultatLu } from "../../_communs/resultat-photo";
import type { VuePhoto } from "./lecture";
import { retirerPhotoAction, revenirPhotoAction } from "./actions-photo";

const BOUTON_SECOND =
  "border-border text-fg bg-paper focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-xl border px-5 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** « Ma photo » (E-20). Une seule action pleine : « Changer de photo » / « Choisir une photo ». Serveur. */
export function VuePhotoV10({
  dossier,
  jeton,
  vue,
  resultat,
}: {
  dossier: Pick<DossierVue, "id" | "prenom">;
  jeton: string;
  vue: VuePhoto;
  resultat: ResultatLu;
}) {
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const etat = vue.etat;
  return (
    <EspaceCadre
      actif="mapage"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={T.titre}
    >
      <div className="mt-5 grid max-w-[480px] gap-5">
        <Carte className="flex items-center gap-5">
          <PhotoCadre
            nom={dossier.prenom}
            dossier={{ id: dossier.id, jeton }}
            className="size-28 text-[36px]"
          />
          {/* Sans photo, c'est la carte d'état qui le dit : la phrase n'est écrite qu'une fois. */}
          {vue.aPhoto ? <p className="text-fg-soft text-[18px]">{T.photoActuelle}</p> : null}
        </Carte>

        {vue.changementOuvert && vue.retireeParAxionRemise && resultat.etat === null ? (
          <Carte>
            <p role="status" className="text-fg text-[18px]" data-etat="retiree_remise">
              {T.retireeParAxionRemise}
            </p>
          </Carte>
        ) : null}

        <CarteEtat
          etat={etat}
          motif={resultat.motif}
          note={resultat.note}
          pagePubliee={vue.pagePubliee}
          aPhoto={vue.aPhoto}
          changementOuvert={vue.changementOuvert}
        />

        {vue.aFiche ? (
          <div className="flex flex-col items-start gap-3">
            {vue.changementOuvert ? (
              <FeuillePhoto id={dossier.id} jeton={jeton} aPhoto={vue.aPhoto} />
            ) : null}
            {vue.changementOuvert && vue.aPrecedente ? (
              <form action={revenirPhotoAction}>
                <input type="hidden" name="id" value={dossier.id} />
                <input type="hidden" name="jeton" value={jeton} />
                <p className="text-fg-soft mb-2 text-[18px]">{T.mention}</p>
                <button type="submit" className={BOUTON_SECOND}>
                  {T.revenir}
                </button>
              </form>
            ) : null}
            {vue.aPhoto ? (
              <details className="group">
                <summary
                  className={`${BOUTON_SECOND} list-none [&::-webkit-details-marker]:hidden`}
                >
                  {T.retirer}
                </summary>
                <div className="bg-paper border-border mt-2 rounded-xl border p-4">
                  <p className="text-[18px] font-bold">{T.retirerQuestion}</p>
                  <p className="text-fg-soft mt-1 text-[18px]">
                    {vue.changementOuvert ? T.retirerExplication : T.retirerExplicationFerme}
                  </p>
                  <form action={retirerPhotoAction} className="mt-3">
                    <input type="hidden" name="id" value={dossier.id} />
                    <input type="hidden" name="jeton" value={jeton} />
                    <button type="submit" className={BOUTON_SECOND}>
                      {T.retirerConfirmer}
                    </button>
                  </form>
                </div>
              </details>
            ) : null}
            {vue.changementOuvert ? null : (
              <a href={`${base}/ma-page`} className={BOUTON_SECOND}>
                {T.lienMaPage}
              </a>
            )}
          </div>
        ) : (
          <a href={`${base}/ma-page`} className={BOUTON_SECOND}>
            {T.lienMaPage}
          </a>
        )}
        <a href={`${base}/photo/recentes`} className={BOUTON_SECOND}>
          {TEXTES_PHOTOS_RECENTES_V10.titre}
        </a>
      </div>
    </EspaceCadre>
  );
}

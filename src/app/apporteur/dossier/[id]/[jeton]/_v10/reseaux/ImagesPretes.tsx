// « Mes images prêtes » d'un réseau : un aperçu, le format, le nom de fichier et le téléchargement de chaque
// image, puis « Tout télécharger » (le ZIP du réseau). Aucun dessin ici : les images viennent du moteur du kit
// (`supports/reseaux`, session 0e) par la route PNG existante. SERVEUR, zéro JavaScript client.

import { lienTelechargement } from "@/lib/content-disposition";
import { visuelExigePhoto } from "@/features/apporteurs-reseau/supports/kit-reseaux-photo";
import type { KitPersonne } from "@/features/apporteurs-reseau/supports/reseaux";

import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Carte } from "../blocs/Carte";
import { TEXTES_RESEAUX as T } from "../textes-v10/reseaux";

type Reseau = KitPersonne["reseaux"][number];

const BOUTON =
  "border-terracotta text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center rounded-xl border-2 px-6 text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function ImagesPretes({
  ctx,
  reseau,
  personne,
  prenom,
}: {
  readonly ctx: ContexteEspace;
  readonly reseau: Reseau;
  readonly personne: KitPersonne["personne"];
  readonly prenom: string;
}): React.JSX.Element {
  // « Google Business sans logo-profil » : les visuels réservés à la console ne sont jamais proposés.
  const visuels = reseau.visuels.filter((v) => !v.reserveConsole);
  const lienZip = lienDocument(ctx, `/supports/kit-reseaux/${reseau.cle}/zip`);
  return (
    <section id={`images-${reseau.cle}`} aria-labelledby={`images-titre-${reseau.cle}`}>
      <h3
        id={`images-titre-${reseau.cle}`}
        className="text-fg scroll-mt-20 text-[22px] leading-tight font-extrabold"
      >
        {T.imagesTitre}
      </h3>
      <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{T.imagesAide}</p>
      {visuels.length === 0 ? (
        <p className="mt-3 text-[18px] leading-relaxed">{T.sansImage}</p>
      ) : (
        <>
          <ul className="mt-4 grid gap-4 min-[900px]:grid-cols-2">
            {visuels.map((v) => {
              const sansPhoto =
                visuelExigePhoto(v.gabarit) && !personne.sansPage && !personne.jetonPhoto;
              const lien = sansPhoto
                ? null
                : lienDocument(ctx, `/supports/kit-reseaux/${reseau.cle}/${v.id}/png`);
              return (
                <li key={v.id} data-visuel={v.id}>
                  <Carte className="flex h-full min-w-0 flex-col gap-2">
                    {lien ? (
                      // eslint-disable-next-line @next/next/no-img-element -- image privée générée à la demande
                      <img
                        src={lien}
                        alt={T.apercu(v.libelle)}
                        width={v.largeur}
                        height={v.hauteur}
                        loading="lazy"
                        className="bg-sand h-auto w-full max-w-full rounded-xl"
                      />
                    ) : null}
                    <h4 className="text-fg text-[20px] leading-snug font-bold">{v.libelle}</h4>
                    <p className="text-fg-soft text-[18px]">{v.usage}</p>
                    <p className="text-fg-soft text-[18px]">{`PNG · ${v.largeur} × ${v.hauteur}`}</p>
                    <p className="text-fg-soft text-[18px] break-all" data-nom-fichier="">
                      {T.nomFichier(v.nomFichier(prenom))}
                    </p>
                    <div className="mt-auto pt-2">
                      {lien ? (
                        <a href={lienTelechargement(lien)} className={BOUTON}>
                          {T.telecharger}
                        </a>
                      ) : sansPhoto ? (
                        <p className="text-[18px]" data-sans-photo="">
                          {T.photoRequise}
                        </p>
                      ) : null}
                    </div>
                  </Carte>
                </li>
              );
            })}
          </ul>
          {lienZip ? (
            <div className="mt-5" data-tout-telecharger="">
              <a
                href={lienTelechargement(lienZip)}
                className="bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] items-center justify-center rounded-xl px-6 text-[17px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
              >
                {T.toutTelecharger}
              </a>
              <p className="text-fg-soft mt-2 text-[18px]">{T.toutTelechargerAide}</p>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

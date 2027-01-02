// La tête de l'Accueil V10 (style B) : le bloc mocha (photo, phrase, puis le contenu clé passé en enfant :
// le prochain versement) et, à côté, la carte safran « Déclarer une entreprise ». Serveur. En vue
// administrateur : la carte est remplacée par un encart inerte.
import type { ReactNode } from "react";

import { ActionReservee } from "../../_vues/ActionReservee";
import { estConsole, type ContexteEspace } from "../../_vues/contexte";
import { TEXTES_VUES_CONSOLE } from "../../_vues/textes-vues-console";
import { Bloc } from "../blocs/Bloc";
import { Pieces, Vitrine } from "../blocs/dessins";
import { Case, Mosaique } from "../blocs/Mosaique";
import { Icone } from "../icones";
import { PhotoCadre } from "../photo/PhotoCadre";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { TEXTES_CADRE as CADRE } from "../textes-v10/cadre";

export function HerosAccueil({
  prenom,
  contexte,
  courbe = false,
  titre,
  children,
}: {
  /** Le titre de la page (h1), écrit dans le bloc de tête ; le cadre ne l'écrit alors pas. */
  titre?: ReactNode;
  prenom: string;
  contexte: ContexteEspace;
  /** La mini-courbe des versements est montrée : les piles de pièces passeraient derrière elle. */
  courbe?: boolean;
  children?: ReactNode;
}) {
  return (
    <div className="mt-4">
      <Mosaique>
        <Case largeur={8}>
          <Bloc fond="encre" decor={children && !courbe ? <Pieces /> : null}>
            <div className="flex flex-wrap items-center gap-4">
              {estConsole(contexte) ? (
                <PhotoCadre nom={prenom} dossier={null} className="size-16 text-[24px]" />
              ) : (
                <a
                  href={`${contexte.base}/photo`}
                  aria-label={CADRE.maPhoto}
                  className="focus-visible:outline-terracotta shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-solid"
                >
                  <PhotoCadre
                    nom={prenom}
                    dossier={{ id: contexte.id, jeton: contexte.jeton }}
                    className="size-16 text-[24px]"
                  />
                </a>
              )}
              <div className="min-w-0 flex-1 basis-[14rem]">
                {titre}
                <p className="leading-relaxed max-[599px]:hidden">{T.phraseHeros}</p>
              </div>
            </div>
            {children}
          </Bloc>
        </Case>
        <Case largeur={4}>
          {estConsole(contexte) ? (
            <Bloc fond="sable">
              <ActionReservee libelle={TEXTES_VUES_CONSOLE.declarer} />
            </Bloc>
          ) : (
            <Bloc
              fond="safran"
              href={`${contexte.base}/entreprises#declarer`}
              decor={<Vitrine />}
              className="sb-tuile-declarer min-h-[132px] max-[599px]:min-h-[88px]"
            >
              <h2 className="max-w-[70%] font-extrabold">{T.declarer}</h2>
              <span className="bg-mocha grid size-12 place-items-center rounded-full text-[var(--color-pep-safran)]">
                <Icone nom="declarer" taille={24} />
              </span>
            </Bloc>
          )}
        </Case>
      </Mosaique>
    </div>
  );
}

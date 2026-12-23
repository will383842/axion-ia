import type { CSSProperties, ReactNode } from "react";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Icone2027 } from "@/components/pages-2027/ressources/commun";
import { texteFini } from "@/lib/galerie/typographie";

const ID = "vue-en-grand";
/** En dessous, la taille réelle n'apporte rien de plus que l'image entière, même au téléphone. */
const LARGEUR_ZOOM = 768;

/**
 * Ouvre la vue agrandie, sans JavaScript (`popovertarget`). Le lien direct vers le fichier reste dans le HTML : les
 * robots le lisent, et la feuille l'affiche À LA PLACE du bouton si le navigateur ne connaît pas `popover`.
 */
export function OuvrirEnGrand({
  classe,
  src,
  children,
}: {
  classe: string;
  src: string;
  children: ReactNode;
}) {
  return (
    <>
      <button
        type="button"
        className={`${classe} gf-ouvrir`}
        popoverTarget={ID}
        aria-haspopup="dialog"
      >
        {children}
      </button>
      <a className={`${classe} gf-repli`} href={src}>
        {children}
      </a>
    </>
  );
}

/**
 * Vue agrandie. `<dialog popover>` : Échap et le bouton Fermer sont gérés par le navigateur, qui rend le focus au
 * bouton d'ouverture ; à l'ouverture, le focus va au premier bouton (Fermer).
 * - Clic à côté de l'image : c'est un vrai bouton de fermeture posé derrière tout le reste, car la fermeture « légère » du
 *   navigateur, elle, perd le focus. Il est hors du parcours au clavier et caché aux lecteurs d'écran (doublon de Fermer).
 * - `loading="lazy"` dans une vue non affichée : le fichier n'est demandé qu'à l'ouverture.
 * - « Taille réelle » : une case à cocher lue par la feuille ; l'image défile alors dans la vue.
 */
export function VueEnGrand({
  src,
  alt,
  titre,
  largeur,
  hauteur,
  lienFichier,
}: {
  src: string;
  alt: string;
  titre: string;
  largeur: number;
  hauteur: number;
  /** Photo réservée : la page ne propose pas son fichier. */
  lienFichier: boolean;
}) {
  return (
    <>
      {/* Ici et pas en tête : ces règles ne servent qu'à la vue, elles n'ont pas à retarder l'image de la page. */}
      <FeuillePage2027 cle="galerie-fiche-vue" />
      <dialog
        id={ID}
        popover="auto"
        className="gf-vue"
        aria-labelledby={`${ID}-titre`}
        style={{ "--l": largeur, "--h": hauteur } as CSSProperties}
      >
        <button type="button" className="gf-fermer" popoverTarget={ID} popoverTargetAction="hide">
          <Icone2027 nom="croix" />
          Fermer
        </button>
        <button
          type="button"
          className="gf-vue-fond"
          popoverTarget={ID}
          popoverTargetAction="hide"
          tabIndex={-1}
          aria-hidden="true"
        />
        <p id={`${ID}-titre`} className="gf-vue-titre">
          <span className="gf-vue-lu">Image en grand{"\u00a0"}: </span>
          {texteFini(titre)}
        </p>
        {/* Prend le focus : à la taille réelle, l'image se parcourt aussi avec les flèches du clavier. */}
        <div className="gf-vue-image" tabIndex={0} role="group" aria-label="Image agrandie">
          {/* eslint-disable-next-line @next/next/no-img-element -- le fichier d'origine, celui du JSON-LD */}
          <img
            src={src}
            alt={alt}
            width={largeur}
            height={hauteur}
            loading="lazy"
            decoding="async"
          />
        </div>
        {largeur > LARGEUR_ZOOM || lienFichier ? (
          <p className="gf-vue-pied">
            {largeur > LARGEUR_ZOOM ? (
              <label className="gf-reel">
                <input type="checkbox" autoComplete="off" />
                Taille réelle
              </label>
            ) : null}
            {lienFichier ? <a href={src}>Ouvrir le fichier</a> : null}
          </p>
        ) : null}
      </dialog>
    </>
  );
}

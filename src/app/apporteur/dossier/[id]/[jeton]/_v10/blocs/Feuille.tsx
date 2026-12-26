import { useId, type ReactNode } from "react";

import { TEXTES_COMMUNS } from "../textes-v10/communs";

/** Repli sans `popover` : voir le commentaire de `Feuille`. */
const BOUTON_SANS_POPOVER = "supports-[not_selector(:popover-open)]:hidden";
const PANNEAU_SANS_POPOVER = [
  "supports-[not_selector(:popover-open)]:static",
  "supports-[not_selector(:popover-open)]:mt-3",
  "supports-[not_selector(:popover-open)]:w-full",
  "supports-[not_selector(:popover-open)]:min-w-0",
  "supports-[not_selector(:popover-open)]:h-auto",
  "supports-[not_selector(:popover-open)]:max-h-none",
  "supports-[not_selector(:popover-open)]:overflow-visible",
  "supports-[not_selector(:popover-open)]:rounded-2xl",
  "supports-[not_selector(:popover-open)]:shadow-none",
  "md:supports-[not_selector(:popover-open)]:static",
  "md:supports-[not_selector(:popover-open)]:w-full",
  "md:supports-[not_selector(:popover-open)]:h-auto",
  "md:supports-[not_selector(:popover-open)]:max-h-none",
  "md:supports-[not_selector(:popover-open)]:rounded-2xl",
].join(" ");
/** L'en-tête collant de la feuille n'a plus de sens dans la page. */
const ENTETE_SANS_POPOVER = "supports-[not_selector(:popover-open)]:static";

/**
 * Feuille ouvrante en API Popover native (aucun JavaScript client) : feuille basse sous 768 px,
 * panneau de 480 px à droite au-dessus. Le bouton « Fermer » est DANS le panneau, en haut, donc
 * toujours visible et atteignable ; le fond semi-opaque (`::backdrop`) ferme au clic ; Échap ferme ;
 * le focus entre dans le panneau à l'ouverture (`autofocus` sur « Fermer ») et revient au bouton
 * d'origine à la fermeture : tout cela est fait par le navigateur. Serveur.
 *
 * `piege` (facultatif) : un petit îlot client posé DANS le panneau, pour une feuille qui porte un formulaire (clavier gardé
 * dans la feuille, focus rendu au bouton d'ouverture). Sans lui, rien ne change : les autres feuilles restent sans JavaScript.
 * C'est aussi lui qui dit la feuille modale (`aria-modal`), seulement si le navigateur sait l'ouvrir.
 *
 * NAVIGATEUR SANS `popover` (repli CSS seul, `@supports not selector(:popover-open)`) : le panneau est un bloc normal dans
 * la page, les boutons d'ouverture et de fermeture (sans effet) sont masqués, le contenu et ses formulaires restent
 * utilisables. Les classes sont écrites en entier : Tailwind les lit dans ce fichier.
 */
export function Feuille({
  titre,
  ouverture,
  variante = "plein",
  piege,
  children,
}: {
  titre: string;
  ouverture: string;
  /** « plein » (défaut) : bouton plein ; « large » : bouton plein sur toute la largeur ; « lien » : lien souligné de 48 px, pour une action secondaire. */
  variante?: "plein" | "large" | "lien";
  /** Îlot qui garde le clavier dans la feuille (voir ci-dessus) ; marque aussi la feuille comme modale pour les lecteurs d'écran. */
  piege?: ReactNode;
  children: ReactNode;
}) {
  const id = `feuille-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        popoverTargetAction="show"
        className={`${
          variante === "lien"
            ? "text-terracotta-deep focus-visible:outline-mocha inline-flex min-h-[48px] cursor-pointer items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            : `bg-terracotta focus-visible:outline-terracotta inline-flex ${variante === "large" ? "min-h-[56px] w-full justify-center" : "min-h-[48px]"} cursor-pointer items-center rounded-xl px-5 text-[19px] font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid`
        } ${BOUTON_SANS_POPOVER}`}
      >
        {ouverture}
      </button>
      <div
        id={id}
        popover="auto"
        role="dialog"
        aria-labelledby={`${id}-titre`}
        className={`${PANNEAU_SANS_POPOVER} bg-paper border-border fixed inset-x-0 top-auto bottom-0 m-0 max-h-[85dvh] w-auto max-w-none overflow-y-auto rounded-t-2xl border p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-[0_-12px_32px_-12px_color-mix(in_srgb,var(--color-mocha)_30%,transparent)] backdrop:bg-[color-mix(in_srgb,var(--color-mocha)_45%,transparent)] md:inset-y-0 md:right-0 md:left-auto md:h-dvh md:max-h-dvh md:w-[480px] md:rounded-none md:rounded-l-2xl md:pb-5`}
      >
        <div
          className={`${ENTETE_SANS_POPOVER} bg-paper sticky top-[-1.25rem] z-10 -mx-5 -mt-5 mb-4 flex items-center justify-between gap-3 px-5 pt-5 pb-2`}
        >
          <h3 id={`${id}-titre`} className="text-fg text-[22px] font-extrabold">
            {titre}
          </h3>
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            autoFocus
            className={`${BOUTON_SANS_POPOVER} border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] min-w-[48px] shrink-0 cursor-pointer items-center justify-center rounded-xl border px-4 text-[19px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid`}
          >
            {TEXTES_COMMUNS.fermer}
          </button>
        </div>
        {children}
        {piege}
      </div>
    </>
  );
}

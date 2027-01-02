import { cloneElement, isValidElement, type ReactNode } from "react";

import { lienDocument, lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { Feuille } from "../../_communs/Feuille";
import { PiegeFeuille } from "../../demandes/appel/PiegeFeuille";
import { TEXTES_COMMUNS } from "../../_communs/textes-communs";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

/**
 * Arrivée par un lien « Déclarer » (`/entreprises#declarer`) : un lien n'ouvre pas un `popover` sans
 * JavaScript (et le nouveau design n'en ajoute pas). Le CSS seul (`:target`) pose alors le formulaire
 * ouvert dans la page, comme le repli des navigateurs sans `popover`. Le bouton « Fermer » de la feuille y
 * est sans effet : un lien du même nom, visible seulement là, ramène à la liste. Classes écrites en entier : Tailwind
 * les lit ici.
 */
const OUVERTE_SUR_L_ANCRE = [
  "scroll-mt-[72px] min-[900px]:scroll-mt-4",
  "[&:target_button[popovertarget]]:hidden",
  "[&:target>a]:inline-flex",
  "[&:target_[popover]]:static",
  "[&:target_[popover]]:block",
  "[&:target_[popover]]:h-auto",
  "[&:target_[popover]]:max-h-none",
  "[&:target_[popover]]:w-full",
  "[&:target_[popover]]:overflow-visible",
  "[&:target_[popover]]:rounded-2xl",
  "[&:target_[popover]]:shadow-none",
  "[&:target_[popover]>div:first-child]:static",
  "[&:target_[popover]>div:first-child]:bg-transparent",
].join(" ");

/**
 * Arrivée avec `?declarer=` : le serveur rend la feuille DÉJÀ ouverte, sans attendre `:target`. « Déclarer
 * cette entreprise » est une action du serveur : Next change l'adresse sans recharger la page, et le
 * navigateur n'applique alors pas `:target`. « Fermer » est le lien vers la liste.
 */
const OUVERTE = [
  "scroll-mt-[72px] min-[900px]:scroll-mt-4",
  "[&_button[popovertarget]]:hidden",
  "[&>a]:inline-flex",
  "[&_[popover]]:static",
  "[&_[popover]]:block",
  "[&_[popover]]:h-auto",
  "[&_[popover]]:max-h-none",
  "[&_[popover]]:w-full",
  "[&_[popover]]:overflow-visible",
  "[&_[popover]]:rounded-2xl",
  "[&_[popover]]:shadow-none",
  "[&_[popover]>div:first-child]:static",
  "[&_[popover]>div:first-child]:bg-transparent",
].join(" ");

/**
 * La feuille « Déclarer une entreprise » : feuille basse sous 768 px, panneau à droite au-dessus
 * (le bloc `Feuille`, sans JavaScript). Le formulaire existant est posé à l'intérieur, inchangé.
 * Absente en vue administrateur (lecture seule). Serveur.
 */
export function FeuilleDeclaration({
  contexte,
  formulaire,
  ouverte = false,
}: {
  contexte: ContexteEspace;
  formulaire: ReactNode;
  ouverte?: boolean;
}) {
  if (contexte.mode !== "apporteur") return null;
  return (
    <div
      id="declarer"
      className={ouverte ? OUVERTE : OUVERTE_SUR_L_ANCRE}
      {...(ouverte ? { "data-ouverte": "" } : {})}
    >
      <a
        href={lienOnglet(contexte, "/entreprises")}
        className="text-terracotta-deep focus-visible:outline-terracotta hidden min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
      >
        {TEXTES_COMMUNS.fermer}
      </a>
      <Feuille titre={T.feuilleTitre} ouverture={T.declarer} piege={<PiegeFeuille />}>
        {/* La feuille porte déjà le titre : le formulaire ne l'écrit pas une seconde fois. */}
        {isValidElement<{ sansTitre?: boolean }>(formulaire) && typeof formulaire.type !== "string"
          ? cloneElement(formulaire, { sansTitre: true })
          : formulaire}
      </Feuille>
    </div>
  );
}

/** « Comment bien déclarer » : l'aide repliée, avec le lien vers la page d'aide (jamais en console). */
export function CommentBienDeclarer({
  contexte,
  lignes,
}: {
  contexte: ContexteEspace;
  lignes: readonly string[];
}) {
  const aide = lienDocument(contexte, "/aide");
  return (
    <details className="bg-paper border-border rounded-2xl border">
      <summary className="focus-visible:outline-terracotta text-terracotta-deep flex min-h-[48px] cursor-pointer items-center rounded-2xl px-4 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid">
        {T.commentTitre}
      </summary>
      <div className="border-border space-y-2 border-t px-4 py-3 text-[18px]">
        {lignes.map((l) => (
          <p key={l}>{l}</p>
        ))}
        {aide ? (
          <p>
            <a
              href={aide}
              className="text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              {T.commentAide}
            </a>
          </p>
        ) : null}
      </div>
    </details>
  );
}

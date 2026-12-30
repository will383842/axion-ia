// Les petites cartes de « Mon compte » V10. SERVEUR, zéro JavaScript client : la déconnexion est un
// <details>, « Couper les animations » une case + CSS :has() (voir VueMonCompteV10).
import type { ReactNode } from "react";

import { seDeconnecterAction } from "../../actions-deconnexion";
import { Bloc, type Fond } from "../blocs/Bloc";
import { Chevron } from "../blocs/Chevron";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_COMPTE_V10 as T } from "../textes-v10/compte";

export const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[19px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** Lien sur fond sombre : clair, souligné, même cible que LIEN. */
export const LIEN_SOMBRE = `${LIEN} !text-mocha-fg`;

const BOUTON =
  "inline-flex min-h-[56px] max-w-full items-center justify-center gap-2 justify-self-start rounded-full px-6 py-2 text-[19px] font-bold max-[479px]:w-full max-[479px]:text-center";
/** L'action d'un bloc sombre : jaune safran, texte encre. */
export const BOUTON_SAFRAN = `${BOUTON} text-ink bg-[var(--color-pep-safran)] hover:bg-[var(--color-pep-jaune-clair)]`;
/** L'action d'un bloc brique : papier, texte brique foncé. */
export const BOUTON_CLAIR = `${BOUTON} bg-paper text-terracotta-deep`;

const SOMBRES: readonly Fond[] = ["encre", "terracotta", "vert"];

/**
 * Un bloc du style B : icône, titre H2, phrase, puis le contenu propre à la carte. `repli` : la carte est un
 * <details> (fermé, sauf `ouvert`), avec un chevron ; son contenu reste dans la page.
 */
export function CarteCompte({
  icone,
  titre,
  phrase,
  children,
  fond = "blanc",
  repli = false,
  ouvert = false,
  dessin,
  className = "",
  grandTitre,
  id,
}: {
  /** L'ancre de la carte (liens venus d'ailleurs). */
  id?: string;
  icone: NomIcone;
  titre: string;
  phrase?: string;
  children?: ReactNode;
  fond?: Fond;
  repli?: boolean;
  ouvert?: boolean;
  /** Un dessin décoratif, à droite du titre. */
  dessin?: ReactNode;
  className?: string;
  /** Le titre de la page (h1), quand cette carte est le bloc de tête. */
  grandTitre?: ReactNode;
}) {
  const sombre = SOMBRES.includes(fond);
  const tete = (
    <div className="flex items-start gap-3">
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-full ${sombre ? "text-mocha-fg bg-white/15" : "bg-paper text-terracotta-deep shadow-[inset_0_0_0_1px_var(--color-border)]"}`}
      >
        <Icone nom={icone} taille={22} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-extrabold">{titre}</h2>
        {phrase ? <p className="mt-1 text-[18px] leading-relaxed">{phrase}</p> : null}
      </div>
      {dessin}
      {repli ? <Chevron className="mt-2.5" /> : null}
    </div>
  );
  return (
    <Bloc
      fond={fond}
      {...(id ? { id } : {})}
      className={grandTitre ? `sb-tete ${className}` : className}
    >
      {grandTitre}
      {repli ? (
        <details className="group" open={ouvert}>
          <summary className="focus-visible:outline-terracotta min-h-[48px] cursor-pointer list-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
            {tete}
          </summary>
          {children ? <div className="mt-3 grid gap-2">{children}</div> : null}
        </details>
      ) : (
        <>
          {tete}
          {children ? <div className="grid gap-2">{children}</div> : null}
        </>
      )}
    </Bloc>
  );
}

/** « Couper les animations » : préférence locale, non mémorisée (la case se décoche au rechargement). */
export function CarteAffichage() {
  return (
    <CarteCompte
      icone="activite"
      titre={T.affichage.titre}
      phrase={T.affichage.phrase}
      fond="sable"
      repli
      className="min-[900px]:!col-span-3"
    >
      <label className="flex min-h-[48px] cursor-pointer items-center gap-3 text-[18px] font-semibold">
        <input
          type="checkbox"
          data-couper-animations=""
          className="accent-terracotta size-6 shrink-0"
        />
        {T.affichage.couper}
      </label>
    </CarteCompte>
  );
}

/** « Se déconnecter ? » avec confirmation, même formulaire que le cadre (id + jeton). */
export function CarteSecurite({ id, jeton }: { id: string; jeton: string }) {
  return (
    <CarteCompte
      icone="cadenas"
      titre={T.securite.titre}
      phrase={T.securite.phrase}
      fond="sable"
      className="min-[900px]:!col-span-3"
    >
      <details className="group">
        <summary className="bg-paper border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 rounded-xl border px-5 text-[19px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          <Icone nom="deconnexion" taille={22} />
          {T.securite.ouvrir}
        </summary>
        <div className="bg-paper mt-3 rounded-xl p-4">
          <p className="text-[18px] font-bold">{T.securite.question}</p>
          <p className="text-fg-soft mt-1 text-[18px]">{T.securite.explication}</p>
          <form action={seDeconnecterAction} className="mt-3">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="jeton" value={jeton} />
            <button
              type="submit"
              className="bg-paper border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-xl border px-5 text-[19px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              {T.securite.confirmer}
            </button>
          </form>
        </div>
      </details>
    </CarteCompte>
  );
}

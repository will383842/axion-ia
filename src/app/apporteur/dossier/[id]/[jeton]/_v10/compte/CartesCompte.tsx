// Les petites cartes de « Mon compte » V10. SERVEUR, zéro JavaScript client : la déconnexion est un
// <details>, « Couper les animations » une case + CSS :has() (voir VueMonCompteV10).
import type { ReactNode } from "react";

import { seDeconnecterAction } from "../../actions-deconnexion";
import { Carte } from "../blocs/Carte";
import { Icone, type NomIcone } from "../icones";
import { TEXTES_COMPTE_V10 as T } from "../textes-v10/compte";

export const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

/** Une carte : icône, titre H2, phrase, puis le contenu propre à la carte. */
export function CarteCompte({
  icone,
  titre,
  phrase,
  children,
}: {
  icone: NomIcone;
  titre: string;
  phrase?: string;
  children?: ReactNode;
}) {
  return (
    <Carte>
      <div className="flex items-start gap-3">
        <span className="bg-sand text-terracotta-deep flex size-11 shrink-0 items-center justify-center rounded-full">
          <Icone nom={icone} taille={22} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-fg text-[22px] leading-tight font-extrabold">{titre}</h2>
          {phrase ? (
            <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{phrase}</p>
          ) : null}
        </div>
      </div>
      {children ? <div className="mt-3 grid gap-2">{children}</div> : null}
    </Carte>
  );
}

/** Carte « bientôt » : un titre, une phrase, aucune action. */
export function CarteBientot({ titre, phrase }: { titre: string; phrase: string }) {
  return (
    <CarteCompte icone="activite" titre={titre} phrase={phrase}>
      <p className="bg-sand text-fg-soft w-fit rounded-full px-4 py-1 text-[16px] font-semibold">
        {T.bientot}
      </p>
    </CarteCompte>
  );
}

/** « Couper les animations » : préférence locale, non mémorisée (la case se décoche au rechargement). */
export function CarteAffichage() {
  return (
    <CarteCompte icone="activite" titre={T.affichage.titre} phrase={T.affichage.phrase}>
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
    <CarteCompte icone="cadenas" titre={T.securite.titre} phrase={T.securite.phrase}>
      <details className="group">
        <summary className="border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer list-none items-center gap-2 rounded-xl border px-5 text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid [&::-webkit-details-marker]:hidden">
          <Icone nom="deconnexion" taille={22} />
          {T.securite.ouvrir}
        </summary>
        <div className="bg-sand mt-3 rounded-xl p-4">
          <p className="text-[18px] font-bold">{T.securite.question}</p>
          <p className="text-fg-soft mt-1 text-[16px]">{T.securite.explication}</p>
          <form action={seDeconnecterAction} className="mt-3">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="jeton" value={jeton} />
            <button
              type="submit"
              className="bg-paper border-border text-fg focus-visible:outline-terracotta inline-flex min-h-[48px] cursor-pointer items-center rounded-xl border px-5 text-[17px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              {T.securite.confirmer}
            </button>
          </form>
        </div>
      </details>
    </CarteCompte>
  );
}

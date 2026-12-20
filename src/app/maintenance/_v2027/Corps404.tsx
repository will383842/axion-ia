/**
 * Corps de la 404 v2027 : composant SERVEUR, aucun JavaScript client. Le champ de recherche est un formulaire GET natif.
 * Le statut HTTP ne dépend pas de ce corps. Style : `public/refonte/pages/erreur.css`, tout sous `.p27`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  ACCUEIL_404,
  APPUI_404,
  CHEMINS_404,
  CLE_ERREUR,
  ECRIRE_404,
  H1_404,
  PUCE_404,
  RECHERCHE_404,
  TITRE_CHEMINS,
} from "./contenu-2027";

export function Corps404_2027() {
  return (
    <CadrePage2027 cle={CLE_ERREUR}>
      <FeuillePage2027 cle={CLE_ERREUR} />
      <Section etiquette="erreur-titre">
        <div className="err-hero">
          <p className="err-puce">{PUCE_404}</p>
          <div className="err-num" aria-hidden="true">
            4<span className="err-o" />4
          </div>
          <Titre niveau={1} texte={H1_404} id="erreur-titre" />
          <p className="err-appui">{APPUI_404}</p>
          <form className="err-form" role="search" action={RECHERCHE_404.action} method="get">
            <input
              type="search"
              name="q"
              enterKeyHint="search"
              aria-label={RECHERCHE_404.libelle}
              placeholder={RECHERCHE_404.indice}
            />
            <button type="submit">{RECHERCHE_404.bouton}</button>
          </form>
          <div className="err-act">
            <Link className="p27-btn" href={ACCUEIL_404.href} prefetch={false}>
              {ACCUEIL_404.libelle}
            </Link>
            <Link className="err-lien" href={ECRIRE_404.href} prefetch={false}>
              {ECRIRE_404.libelle}
            </Link>
          </div>
        </div>
      </Section>
      <Section fond="sable" etiquette="erreur-chemins">
        <Titre niveau={2} texte={TITRE_CHEMINS} id="erreur-chemins" />
        <ul className="err-tuiles">
          {CHEMINS_404.map((c) => (
            <li key={c.href}>
              <Link className="err-tuile" href={c.href} prefetch={false}>
                {c.libelle}
              </Link>
            </li>
          ))}
        </ul>
      </Section>
    </CadrePage2027>
  );
}

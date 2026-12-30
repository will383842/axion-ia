/** « Ce que vous auriez entre les mains » : les aperçus sont communs, le titre et les légendes propres à la page. */
import { ApercuCarte } from "../apercus/ApercuCarte";
import { Ecran } from "../apercus/Ecrans";
import { APERCU_CARTE_AFFICHE, MENTION_EXEMPLE } from "../apercus/mots";
import type { PageApporteur } from "../types";
import { Bouton } from "./Appel";
import { Titre } from "./Titre";

export function Vitrine({ page, depuis }: { page: PageApporteur; depuis: string }) {
  const v = page.vitrine;
  if (!v) return null;
  return (
    <section className="aa-sec aa-sec--sable aa-vit" aria-labelledby="vitrine-titre">
      <div className="p27-in">
        <Titre niveau={2} id="vitrine-titre" texte={v.intertitre} accent={v.accent} />
        <div className="aa-vit-g">
          <Ecran nom="espace" idLegende="vitrine-espace" legende={v.espace} />
          <Ecran nom="page-web" idLegende="vitrine-page" legende={v.pageWeb} />
          {APERCU_CARTE_AFFICHE ? (
            <div>
              <ApercuCarte idLegende="vitrine-carte" />
              <p id="vitrine-carte" className="aa-ap-leg">
                {v.carte}
              </p>
            </div>
          ) : null}
        </div>
        <p className="aa-ap-fictif">{MENTION_EXEMPLE}</p>
        <Bouton depuis={`${depuis}-vitrine`} />
      </div>
    </section>
  );
}

/** « Ce que vous auriez entre les mains » : les aperçus sont communs, le titre et les légendes propres à la page. */
import { ApercuCarte } from "../apercus/ApercuCarte";
import { ApercuEspace } from "../apercus/ApercuEspace";
import { ApercuPageWeb } from "../apercus/ApercuPageWeb";
import { APERCU_CARTE_AFFICHE } from "../apercus/mots";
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
          <div>
            <ApercuEspace idLegende="vitrine-espace" />
            <p id="vitrine-espace" className="aa-ap-leg">
              {v.espace}
            </p>
          </div>
          <div className="aa-vit-c">
            <div>
              <ApercuPageWeb idLegende="vitrine-page" />
              <p id="vitrine-page" className="aa-ap-leg">
                {v.pageWeb}
              </p>
            </div>
            {APERCU_CARTE_AFFICHE ? (
              <div>
                <ApercuCarte idLegende="vitrine-carte" />
                <p id="vitrine-carte" className="aa-ap-leg">
                  {v.carte}
                </p>
              </div>
            ) : null}
          </div>
        </div>
        <Bouton depuis={`${depuis}-vitrine`} />
      </div>
    </section>
  );
}

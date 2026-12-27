// « Votre page sur le site » (accord à donner) et « Retirer ma page du site » (page provisoire en ligne) : les deux
// liens que l'accueil actuel offre, chez la personne seulement. Mêmes mots, au corps du nouvel espace. SERVEUR.
import { TEXTES_SUR_LE_SITE as S } from "../../ma-page/sur-le-site/textes";
import { Carte } from "../blocs/Carte";
import { EnTeteSection } from "../blocs/EnTeteSection";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

export function PageSurLeSite({ base }: { base: string }) {
  return (
    <section className="mt-8" data-encart="sur-le-site">
      <EnTeteSection titre={S.encartTitre} />
      <Carte className="mt-3">
        <p className="text-[18px] leading-relaxed">{S.encartLigne}</p>
        <a href={`${base}/ma-page/sur-le-site`} className={`${LIEN} mt-2`}>
          {S.encartBouton}
        </a>
      </Carte>
    </section>
  );
}

export function RetirerMaPage({ base }: { base: string }) {
  return (
    <p className="mt-2">
      <a href={`${base}/ma-page/retirer`} className={LIEN}>
        {T.retirerPage}
      </a>
    </p>
  );
}

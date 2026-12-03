/**
 * Gabarit « Guide pratique » (M-G2) : la mise en page de lecture commune, plus
 *  - les étapes numérotées à pastilles géantes « Étape n sur N » (jauge en CSS pur) ;
 *  - la check-list « Avant de commencer » et le récapitulatif final, tirés du corps ;
 *  - les encadrés du corps (callouts) relus en « À savoir » / « Attention » ;
 *  - le temps estimé, seulement s'il est annoncé dans le contenu ;
 *  - le sommaire = les étapes ; un encart du milieu dont le bouton est la Journée IA.
 * Aucun chiffre de gain, aucun prix, aucune durée inventée. Composant serveur, zéro JavaScript.
 */
import "@/styles/article-v2/guide.css";
import { useTranslations } from "next-intl";
import {
  extraireTempsEstime,
  marquerAvant,
  marquerEncadres,
  marquerEtapes,
  marquerRecap,
  sectionsDesEtapes,
} from "@/lib/blog/guide";
import { ajouterNoeud, howToDesEtapes } from "@/lib/seo/gabarits-articles-jsonld";
import type { ArticleGabaritProps } from "../types";
import { MiseEnPageAnalyse } from "./GabaritAnalyse";

export function GabaritGuide(p: ArticleGabaritProps) {
  const t = useTranslations("articleGabarits.guide");
  const c = useTranslations("articleGabarits.commun");

  if (!p.html) {
    return <MiseEnPageAnalyse p={p} cta="journee" ctaSecondaire="diagnostic" />;
  }

  // Étapes d'abord : l'« Avant de commencer » et le récapitulatif restent des sections
  // à part, hors du corps d'une étape ; on les relit ensuite, une fois les étapes enveloppées.
  let html = marquerEncadres(p.html);
  const etapes = marquerEtapes(html, {
    libelleEtape: (numero, total) => t("etapeSur", { numero, total }),
  });
  html = etapes.html;
  html = marquerAvant(html, { titre: t("avantTitre"), intro: t("avantIntro") });
  html = marquerRecap(html, { titreDebut: t("recapTitreDebut"), titreEm: t("recapTitreEm") });

  // Sans au moins deux étapes, le contenu n'est pas un mode d'emploi : mise en page Analyse.
  if (etapes.total < 2) {
    return <MiseEnPageAnalyse p={p} cta="journee" ctaSecondaire="diagnostic" />;
  }

  const temps = extraireTempsEstime(p.html);
  const howTo = howToDesEtapes({
    pageUrl: p.pageUrl,
    locale: p.locale,
    nom: p.view.title,
    etapes: etapes.etapes.map((e) => ({ ancre: e.anchor, titre: e.titre })),
    sections: sectionsDesEtapes(p.html),
  });
  const adapte: ArticleGabaritProps = {
    ...p,
    html,
    jsonLd: ajouterNoeud(p.jsonLd, howTo),
    tocItems: etapes.etapes.map((e) => ({ anchor: e.anchor, title: e.titre, level: 2 as const })),
  };

  return (
    <MiseEnPageAnalyse
      p={adapte}
      cta="journee"
      ctaSecondaire="diagnostic"
      signe={{ grand: `1 → ${etapes.total}`, legende: c("signe.guide.legende") }}
      enveloppeCorps={(contenu) => contenu}
      ouvertureExtra={
        temps ? (
          <p className="guide-temps">
            <strong>{t("tempsLibelle")}</strong> {temps}
          </p>
        ) : null
      }
    />
  );
}

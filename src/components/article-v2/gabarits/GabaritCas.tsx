/**
 * Gabarit « Démarche concrète » (G5, type case_study_local) : la mise en page de lecture commune, plus, dans l'ouverture,
 * une fiche « Contexte » en carte mocha alimentée UNIQUEMENT par des métadonnées existantes
 * (catégorie, ville ancrée) et le tampon « Démarche concrète ».
 *
 * Aucun chiffre, aucun résultat chiffré, aucun témoignage n'est produit ici. La frise
 * Avant / Pendant / Après et « Ce que l'équipe a appris » du plan n'existent pas comme
 * données de l'article : elles ne sont pas inventées (voir la fiche de PR).
 * Composant serveur, zéro JavaScript.
 */
import "@/styles/article-v2/cas.css";
import { useTranslations } from "next-intl";
import { analyserArticleCas, TYPE_CAS } from "@/server/content-gen/quality/controle-cas";
import { completerPrincipal } from "@/lib/seo/gabarits-articles-jsonld";
import type { ArticleGabaritProps } from "../types";
import { FicheContexte } from "../FicheContexte";
import { MiseEnPageAnalyse } from "./GabaritAnalyse";

/**
 * La note « aucun client cité » n'est une promesse que si le contrôle automatique ne trouve
 * aucun problème dans le texte affiché ; sinon (ou sans corps HTML) rien n'est affiché.
 */
export function noteCasAffichable(html: string | null): boolean {
  return html !== null && analyserArticleCas(html, TYPE_CAS).problemes.length === 0;
}

export function GabaritCas(p: ArticleGabaritProps) {
  const t = useTranslations("articleGabarits.cas");
  const extra = (
    <div className="cas-fiche">
      <p className="cas-fiche__tampon">{t("tampon")}</p>
      <FicheContexte
        lignes={[
          { libelle: t("categorie"), valeur: p.view.category },
          { libelle: t("ville"), valeur: p.villeAncree?.nom },
        ]}
      />
      {noteCasAffichable(p.html) ? <p className="cas-fiche__note">{t("note")}</p> : null}
    </div>
  );
  // Lieu : la ville affichée dans la fiche « Contexte », sinon rien.
  const adapte: ArticleGabaritProps = p.villeAncree
    ? {
        ...p,
        jsonLd: completerPrincipal(p.jsonLd, {
          contentLocation: { "@type": "Place", name: p.villeAncree.nom },
        }),
      }
    : p;
  return <MiseEnPageAnalyse p={adapte} cta="journee" ouvertureExtra={extra} />;
}

import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import {
  FACETTES_2027,
  PAGE_SECTEUR_FACETTE,
  RUBRIQUES_BLOG_2027,
  h1Facette2027,
  type TypeFacette2027,
} from "@/content/contenu-2027/blog";
import {
  AppelFinal2027,
  Feuille2027,
  Fleche,
  GrilleArticles,
  Heros2027,
  Pastilles,
  dateLaPlusRecente,
  pastillesRubriques,
  type CarteArticle2027,
  EtatVide,
} from "./commun";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";

/** Phrase « En bref » d'une facette : dit ce que la page rassemble, avec le nombre réel d'articles. */
export function brefFacette(type: TypeFacette2027, nom: string, n: number, slug?: string): string {
  const nb = `${n} article${n > 1 ? "s" : ""}`;
  if (type === "auteur") {
    return `Cette page du blog d’Axion-IA.com rassemble les articles signés ${nom}, avec leur date et leur temps de lecture. ${nb}.`;
  }
  if (type === "secteur") {
    const accroche =
      slug === "industrie"
        ? "Dossiers prêts à temps, moins de ressaisies"
        : "Du temps rendu sur les tâches répétitives";
    return `${accroche} : cette page du blog d’Axion-IA.com rassemble les articles pour ${nom.toLowerCase()}, ce que l’IA change dans ce métier, par où commencer et quoi vérifier. ${nb}.`;
  }
  return `Cette page du blog d’Axion-IA.com rassemble les articles classés « ${nom} » : ce que l’IA change dans ce cas, par où commencer, et les points à vérifier avant de se lancer. ${nb}.`;
}

/**
 * Page de facette (secteur, taille, besoin, thème, auteur) v2027 : un seul corps pour les cinq routes.
 * Corps serveur, aucun JavaScript client. L'indexation (`noindex, follow` sous le seuil) est dans les métadonnées.
 */
export function CorpsFacette2027({
  type,
  nom,
  chemin,
  articles,
  changer = [],
}: {
  type: TypeFacette2027;
  nom: string;
  chemin: string;
  articles: ReadonlyArray<CarteArticle2027>;
  /** Autres valeurs de la même facette (« Changer de secteur ») ; la courante est marquée. */
  changer?: ReadonlyArray<{ href: string; libelle: string; courant?: boolean }>;
}) {
  const f = FACETTES_2027[type];
  const titre = h1Facette2027(type, nom);
  const titreTexte =
    typeof titre === "string" ? titre : `${titre.avant}${titre.accent}${titre.apres ?? ""}`;
  const slugCourant = changer
    .find((c) => c.courant)
    ?.href.split("/")
    .pop();
  const pageSecteur =
    type === "secteur" && slugCourant ? PAGE_SECTEUR_FACETTE[slugCourant] : undefined;
  const bref = brefFacette(type, nom, articles.length, slugCourant);
  const maj = dateLaPlusRecente(articles);
  return (
    <CadrePage2027 cle="blog-facette">
      <Feuille2027 />
      <JsonLd
        graphe={[
          collectionBlog2027({ chemin, nom: titreTexte, bref, majLe: maj }),
          itemListBlog2027(
            chemin,
            titreTexte,
            articles.filter((a) => a.indexable !== false),
          ),
        ]}
      />
      <Heros2027
        fond="peche"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: `${f.surtitre} : ${nom}`, href: chemin },
        ]}
        titre={titre}
        bref={bref}
        maj={maj}
        bas={
          pageSecteur ? (
            <p className="bl-act">
              <Link className="p27-btn" href={`/fr${pageSecteur.href}`} prefetch={false}>
                Voir la page {pageSecteur.libelle} <Fleche />
              </Link>
            </p>
          ) : null
        }
      />

      <Section fond="sable" id="articles" etiquette="t-art">
        <Titre niveau={2} texte={f.liste} id="t-art" />
        {articles.length > 0 ? (
          <GrilleArticles articles={articles} />
        ) : (
          <EtatVide
            titre="Rien de classé ici pour l’instant"
            texte="Aucun article n’est encore classé dans cette sélection. Les autres rubriques du blog sont déjà en ligne."
            lien={false}
          />
        )}
        <p className="bl-plus">
          <Link className="bl-lien" href="/fr/blog" prefetch={false}>
            <Fleche /> Tous les articles du blog
          </Link>
        </p>
      </Section>

      <Section id="explorer" etiquette="t-ex">
        <Titre niveau={2} texte={f.changer || "Parcourir par rubrique"} id="t-ex" />
        {changer.length > 0 ? <Pastilles etiquette={f.changer} items={changer} /> : null}
        {changer.length > 0 ? <h3 className="bl-ext">Parcourir par rubrique</h3> : null}
        <Pastilles etiquette="Rubriques du blog" items={pastillesRubriques(RUBRIQUES_BLOG_2027)} />
      </Section>

      <AppelFinal2027 depuis="blog-facette" />
    </CadrePage2027>
  );
}

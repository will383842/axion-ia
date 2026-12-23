import Link from "next/link";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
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
  Pastilles,
  dateLaPlusRecente,
  dateLongue,
  hrefArticle,
  pastillesRubriques,
  type CarteArticle2027,
  EtatVide,
} from "./commun";
import { SITE_URL, buildPersonJsonLd } from "@/lib/seo";
import { dernierArticle } from "./CorpsRubrique";
import { VisuelFacette } from "./facette-visuels";
import { collectionBlog2027, itemListBlog2027 } from "./jsonld-2027";
import { TITRE_FINAL_BLOG } from "./rubrique-heros";

/** Feuille propre aux facettes : `public/refonte/pages/blog-facettes.css` (en plus de la feuille de la famille). */
export const FEUILLE_FACETTES = "blog-facettes";

/** Ligne d'appui du héros, une par type de facette. */
export const APPUI_FACETTE: Record<TypeFacette2027, string> = {
  secteur: "Ce qui change dans votre métier, et par où commencer.",
  taille: "Des articles à l’échelle de votre entreprise.",
  service: "Les articles qui répondent à ce besoin précis.",
  tag: "Tout ce que le blog a publié sur ce thème.",
  auteur: "Ses articles, avec leur date et leur temps de lecture.",
};

/**
 * Public du site : TPE et PME, associations, collectivités (positionnement du 22/12/2026). Les autres tailles
 * ne sont ni citées ni proposées dans « Changer de taille ».
 */
const TAILLE_HORS_PUBLIC = /\beti\b|grands?[\s-]+groupes?|grandes?[\s-]+entreprises?/i;
export function taillesDuPublic<T extends { href: string; libelle: string }>(
  items: ReadonlyArray<T>,
): T[] {
  return items.filter(
    (it) => !TAILLE_HORS_PUBLIC.test(it.libelle) && !/\/(eti|grande-entreprise)$/.test(it.href),
  );
}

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

/** Page de la prestation d'un besoin (mêmes adresses que l'ancienne page) : bouton du héros et `about` du JSON-LD. */
const PAGE_SERVICE_FACETTE: Record<string, { href: string; libelle: string }> = {
  audit: { href: "/audit", libelle: "Audit IA" },
  interventions: { href: "/formations", libelle: "Formations IA" },
  implementation: { href: "/implementation", libelle: "Mise en place de l’IA" },
};

/**
 * Page de facette (secteur, taille, besoin, thème, auteur) v2027 : un seul corps pour les cinq routes, un dessin
 * et une ligne d'appui par type. Corps serveur, aucun JavaScript client. L'indexation (`noindex, follow` sous le
 * seuil) est dans les métadonnées. Premier écran : fond ivoire à halo pêche, titre, dessin, nombre d'articles mis
 * en scène, un bouton brique. « En bref » est gardé mot pour mot, sous le premier écran.
 */
export function CorpsFacette2027({
  type,
  nom,
  chemin,
  articles,
  changer: changerRecu = [],
}: {
  type: TypeFacette2027;
  nom: string;
  chemin: string;
  articles: ReadonlyArray<CarteArticle2027>;
  /** Autres valeurs de la même facette (« Changer de secteur ») ; la courante est marquée. */
  changer?: ReadonlyArray<{ href: string; libelle: string; courant?: boolean }>;
}) {
  const f = FACETTES_2027[type];
  const changer = type === "taille" ? taillesDuPublic(changerRecu) : changerRecu;
  const titreSource = h1Facette2027(type, nom);
  // Espace insécable avant les deux-points : jamais de « : » rejeté en début de ligne.
  const insecable = (t: string) => t.replace(/ : /g, "\u00a0: ");
  const titre =
    typeof titreSource === "string"
      ? insecable(titreSource)
      : { ...titreSource, apres: insecable(titreSource.apres ?? "") };
  const titreTexte =
    typeof titreSource === "string"
      ? titreSource
      : `${titreSource.avant}${titreSource.accent}${titreSource.apres ?? ""}`;
  const slugCourant = changer
    .find((c) => c.courant)
    ?.href.split("/")
    .pop();
  const pageSecteur =
    type === "secteur" && slugCourant ? PAGE_SECTEUR_FACETTE[slugCourant] : undefined;
  const slugChemin = chemin.split("/").pop() ?? "";
  const pageService = type === "service" ? PAGE_SERVICE_FACETTE[slugChemin] : undefined;
  const pageLiee = pageSecteur ?? pageService;
  const bref = brefFacette(type, nom, articles.length, slugCourant);
  const maj = dateLaPlusRecente(articles);
  const une = dernierArticle(articles);
  const nb = articles.length;
  return (
    <CadrePage2027 cle="blog-facette">
      <Feuille2027 />
      <FeuillePage2027 cle={FEUILLE_FACETTES} />
      <JsonLd
        graphe={[
          {
            ...collectionBlog2027({ chemin, nom: titreTexte, bref, majLe: maj }),
            ...(pageService
              ? {
                  about: {
                    "@type": "Service",
                    name: pageService.libelle,
                    url: `${SITE_URL}/fr${pageService.href}`,
                  },
                }
              : {}),
          },
          // Auteur : ProfilePage et Person de l'ancienne page (nom, fonction, profils publics).
          type === "auteur" && {
            "@type": "ProfilePage",
            "@id": `${SITE_URL}/fr${chemin}#profil`,
            url: `${SITE_URL}/fr${chemin}`,
            inLanguage: "fr",
            mainEntity: buildPersonJsonLd({ locale: "fr", slug: slugChemin, name: nom }),
          },
          itemListBlog2027(
            chemin,
            titreTexte,
            articles.filter((a) => a.indexable !== false),
          ),
        ]}
      />

      <section aria-labelledby="hero-heading" className={`p27-sec bf-hero bf-hero--${type}`}>
        <div className="p27-in bf-hero-g">
          <div className="bf-hero-t">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Blog", href: "/blog" },
                { nom: `${f.surtitre} : ${nom}`, href: chemin },
              ]}
            />
            <Titre niveau={1} texte={titre} id="hero-heading" />
            <p className="bf-appui">{APPUI_FACETTE[type]}</p>
            <div className="bf-act">
              {une ? (
                <Link className="p27-btn" href={hrefArticle(une)} prefetch={false}>
                  Lire le dernier article
                </Link>
              ) : (
                <BoutonAppel depuis="blog-facette" />
              )}
              {pageLiee ? (
                <Link className="bf-lien2" href={`/fr${pageLiee.href}`} prefetch={false}>
                  Voir la page {pageLiee.libelle}
                </Link>
              ) : null}
            </div>
          </div>
          <div className="bf-hero-v">
            <VisuelFacette type={type} />
            <p className="bf-compte">
              <b>{nb}</b>
              <span>
                article{nb > 1 ? "s" : ""}
                <br />
                {f.surtitre.toLowerCase()} : {nom}
              </span>
            </p>
          </div>
        </div>
      </section>

      {changer.length > 1 ? (
        <nav className="bf-rail" aria-label={f.changer}>
          <div className="p27-in">
            <p className="bf-rail-t">{f.changer}</p>
            <Pastilles etiquette={f.changer} items={changer} />
          </div>
        </nav>
      ) : null}

      <div className="bf-art">
        <Section fond="sable" id="articles" etiquette="t-art">
          <div className="bf-tete">
            <Titre niveau={2} texte={f.liste} id="t-art" />
            <div className="bf-bref">
              <b>En bref</b>
              <p id="axion-direct-answer" data-en-bref>
                {bref}
              </p>
              {maj ? (
                <p className="bf-maj">
                  Mis à jour le <time dateTime={maj}>{dateLongue(maj)}</time>
                </p>
              ) : null}
            </div>
          </div>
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
      </div>

      <Section id="explorer" etiquette="t-ex">
        <Titre niveau={2} texte={{ avant: "Parcourir par ", accent: "rubrique" }} id="t-ex" />
        <Pastilles etiquette="Rubriques du blog" items={pastillesRubriques(RUBRIQUES_BLOG_2027)} />
      </Section>

      <AppelFinal2027 depuis="blog-facette" titre={TITRE_FINAL_BLOG} />
    </CadrePage2027>
  );
}

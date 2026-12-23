import Link from "next/link";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";
import {
  getBlogCategoryCounts,
  getBlogLatestArticleDate,
} from "@/server/content-gen/blog/category-loader";
import { SITE_URL } from "@/lib/seo";
import { AppelFinal2027, Feuille2027, Fleche, Heros2027, ImageRubrique } from "./commun";
import { collectionBlog2027 } from "./jsonld-2027";

export const BREF_RUBRIQUES_2027 =
  "Le blog d’Axion-IA.com est rangé en rubriques : audit, formations, mise en place, accompagnement et sites web. Chaque rubrique réunit les articles qui aident un dirigeant à décider quoi faire de l’IA, avec la date de chaque mise à jour.";

const FAQ_RUBRIQUES = [
  {
    q: "Comment choisir une rubrique ?",
    r: "Partez de votre question : savoir où l’IA vous fait gagner du temps (audit), former vos équipes (formations), mettre un outil en place, être accompagné, ou faire évoluer votre site. Si vous hésitez, commencez par le guide IA, qui oriente vers la bonne rubrique.",
  },
  {
    q: "Les articles sont-ils classés par date ?",
    r: "Dans chaque rubrique, les articles les plus récents sont en premier, et la date de mise à jour est visible. La page d’accueil du blog garde le classement général, de l’article le plus récent au plus ancien.",
  },
] as const;

/** Vue d'ensemble des rubriques du blog v2027 : corps serveur, aucun JavaScript client. */
export async function CorpsCategories2027() {
  const [comptes, derniere] = await Promise.all([
    getBlogCategoryCounts(),
    getBlogLatestArticleDate(),
  ]);
  const maj = derniere ? derniere.slice(0, 10) : null;
  const chemin = "/blog/categorie";
  return (
    <CadrePage2027 cle="blog-rubrique">
      <Feuille2027 />
      <JsonLd
        graphe={[
          collectionBlog2027({
            chemin,
            nom: "Les rubriques du blog de l’IA en entreprise",
            bref: BREF_RUBRIQUES_2027,
            majLe: maj,
          }),
          {
            "@type": "ItemList",
            "@id": `${SITE_URL}/fr${chemin}#itemlist`,
            name: "Rubriques du blog Axion-IA.com",
            inLanguage: "fr",
            numberOfItems: RUBRIQUES_BLOG_2027.length,
            itemListElement: RUBRIQUES_BLOG_2027.map((r, i) => ({
              "@type": "ListItem",
              position: i + 1,
              url: `${SITE_URL}/fr/blog/categorie/${r.slug}`,
              name: r.libelle,
            })),
          },
        ]}
      />
      <Heros2027
        fond="ivoire"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Blog", href: "/blog" },
          { nom: "Rubriques", href: chemin },
        ]}
        titre={{ avant: "Toutes les ", accent: "rubriques", apres: " du blog" }}
        bref={BREF_RUBRIQUES_2027}
        maj={maj}
      />

      <Section fond="sable" id="rubriques" etiquette="t-rub">
        <Titre niveau={2} texte={{ avant: "Choisissez une ", accent: "rubrique" }} id="t-rub" />
        <ul className="bl-rubs">
          {RUBRIQUES_BLOG_2027.map((r) => {
            const n = comptes[r.slug] ?? 0;
            return (
              <li key={r.slug}>
                <Link
                  className={`bl-rub bl-tt--${r.teinte}`}
                  href={`/fr/blog/categorie/${r.slug}`}
                  prefetch={false}
                >
                  <span className="bl-img" aria-hidden="true">
                    <ImageRubrique categorySlug={r.slug} />
                  </span>
                  <b>{r.libelle}</b>
                  <small>{r.appui}</small>
                  <span className="bl-go">
                    {n > 0 ? `${n} article${n > 1 ? "s" : ""}` : "Voir les articles"} <Fleche />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Section>

      <Section id="faq" etiquette="t-faq">
        <Titre niveau={2} texte={{ avant: "Questions sur les ", accent: "rubriques" }} id="t-faq" />
        <Faq id="faq-rubriques" questions={FAQ_RUBRIQUES} />
      </Section>

      <AppelFinal2027 depuis="blog-rubrique" />
    </CadrePage2027>
  );
}

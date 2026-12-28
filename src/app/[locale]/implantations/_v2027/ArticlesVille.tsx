/**
 * Articles de blog qui citent la ville (mêmes données et même nombre que l'ancienne page), au format 2027.
 * Composant SERVEUR asynchrone ; aucun article : rien, pas même le titre.
 */
import Link from "next/link";

import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { dateLisible } from "@/lib/date-lisible";
import { getBlogArticlesByVille } from "@/server/content-gen/blog/get-articles-by-ville";

import { adresse } from "./commun";

export const NB_ARTICLES_VILLE = 3;

export async function ArticlesVille({ slug }: { slug: string }) {
  const articles = await getBlogArticlesByVille(slug, "fr", NB_ARTICLES_VILLE);
  if (articles.length === 0) return null;
  return (
    <Section etiquette="articles-titre">
      <Titre
        niveau={2}
        large
        id="articles-titre"
        texte={{ avant: "À lire avant votre ", accent: "Journée IA" }}
      />
      <ul className="im-articles">
        {articles.map((a) => {
          const jour = a.publishedAt?.toISOString().slice(0, 10);
          return (
            <li key={a.id}>
              <h3>
                <Link
                  href={adresse(`/${a.slug.startsWith("guide-") ? "guides" : "blog"}/${a.slug}`)}
                  prefetch={false}
                >
                  {a.title}
                </Link>
              </h3>
              {a.excerpt ? <p>{a.excerpt}</p> : null}
              {jour ? <time dateTime={jour}>{dateLisible(jour, "fr")}</time> : null}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

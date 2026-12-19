// Carte d'article du hub /blog — d'après la maquette v4 validée par Will
// (docs/design/gabarits-articles/maquettes-v2/hub-blog.html).
//
// Contraintes de la fiche HUB-1 :
//   • composant SERVEUR (aucun état, aucune interaction, zéro JS client) ;
//   • photo Unsplash créditée si l'article en a une (F122), sinon illustration de rubrique
//     (verte), via next/image, largeur + hauteur FIXES (640×400, cadre `aspect-[16/10]`)
//     → CLS = 0 ;
//   • la première carte de la page est rendue en `priority`, toutes les autres
//     en `lazy` ;
//   • le terracotta reste un ACCENT (étiquette de catégorie sur fond doux,
//     survol du titre), jamais un aplat de surface.
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { formaterDateAffichee } from "@/lib/seo/date-affichee";
import { altIllustrationArticle, urlIllustrationArticle } from "@/lib/seo/illustration-article";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { altImagePourLocale } from "@/lib/image-alt-fr";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { cn } from "@/lib/utils";
import { libelleCategorieBlog } from "./blog-category-labels";

/** Données strictement nécessaires à une carte (compatible `BlogArticleView`). */
export interface BlogCardPost {
  readonly slug: string;
  readonly title: string;
  readonly excerpt: string;
  readonly publishedAt: string;
  readonly updatedAt: string | null;
  readonly readingTime: string;
  readonly author: string;
  readonly category: string;
  /**
   * Slug de catégorie : sert au regroupement par prestation du hub ET à
   * l'alignement du libellé affiché sur la navigation (cf.
   * `blog-category-labels.ts`).
   */
  readonly categorySlug: string | null;
  readonly featuredImage: string | null;
  readonly featuredImageAlt: string | null;
  /** F122 — crédit Unsplash (nom + page du photographe), pour une photo Unsplash. */
  readonly photographerName?: string | null;
  readonly photographerUrl?: string | null;
}

export type BlogCardVariant = "featured" | "default" | "side" | "prestation";

export interface BlogArticleCardProps {
  readonly post: BlogCardPost;
  readonly locale: string;
  readonly variant?: BlogCardVariant;
  /**
   * `priority` uniquement pour la PREMIÈRE carte de la page (LCP). Toutes les
   * autres restent en chargement différé.
   */
  readonly priority?: boolean;
  /** `h3` dans les grilles de tête, `h4` pour les cartes imbriquées par prestation. */
  readonly headingLevel?: "h3" | "h4";
  readonly className?: string;
}

function dateDeCarte(post: BlogCardPost): string {
  // `updatedAt` d'abord (même choix que la page article), puis `publishedAt`.
  // On ne rend une date que si elle est réellement au format jour : une valeur
  // vide ou malformée ne doit pas faire lever `Intl.DateTimeFormat`.
  for (const brut of [post.updatedAt, post.publishedAt]) {
    if (!brut || !/^\d{4}-\d{2}-\d{2}/.test(brut)) continue;
    const jour = brut.slice(0, 10);
    if (!Number.isNaN(new Date(`${jour}T00:00:00Z`).getTime())) return jour;
  }
  return "";
}

export function BlogArticleCard({
  post,
  locale,
  variant = "default",
  priority = false,
  headingLevel = "h3",
  className,
}: BlogArticleCardProps) {
  const Heading = headingLevel;
  const isFeatured = variant === "featured";
  const isSide = variant === "side";
  const isCompact = variant === "prestation";

  // Téléphone d'abord : une seule colonne de cartes verticales. Les variantes
  // ne changent la géométrie qu'à partir de `lg`.
  const imageSizes = isFeatured
    ? "(max-width: 1024px) 100vw, 58vw"
    : isSide
      ? "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw"
      : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

  const date = dateDeCarte(post);
  const categoryLabel = libelleCategorieBlog(post.categorySlug, post.category);
  // F122 : la photo si `featuredImage` existe (Unsplash : crédit complet), sinon l'illustration.
  const photo = photoAffichable(post.featuredImage, {
    nom: post.photographerName,
    url: post.photographerUrl,
  })
    ? (post.featuredImage as string)
    : null;
  const photoUnsplash = photo !== null && estUrlPhotoUnsplash(photo);

  return (
    <article
      className={cn(
        "group border-border bg-paper shadow-subtle hover:shadow-card relative flex h-full flex-col overflow-hidden rounded-2xl border transition-transform duration-200 ease-out hover:-translate-y-0.5",
        isSide && "lg:flex-row",
        className,
      )}
    >
      <Link
        href={`/blog/${post.slug}` as never}
        className={cn(
          // Anneau de focus DANS la carte : le cadre `overflow-hidden` rognerait
          // un anneau extérieur, et `outline-none` seul supprimerait le repère.
          "focus-visible:ring-terracotta flex h-full flex-col focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset",
          isSide && "lg:flex-row",
        )}
      >
        <div
          className={cn(
            "bg-sand relative w-full shrink-0 overflow-hidden",
            isSide && "aspect-[16/10] lg:aspect-[4/3] lg:w-2/5",
            !isSide && "aspect-[16/10]",
          )}
        >
          {photo ? (
            // Photo servie depuis l'URL Unsplash (largeur adaptée) : cadre 16/10 réservé, CLS = 0.
            <Image
              src={photoUnsplash ? urlUnsplashLargeur(photo, 800) : photo}
              alt={altImagePourLocale(
                post.featuredImageAlt,
                post.title,
                locale === "en" ? "en" : "fr",
              )}
              width={640}
              height={400}
              unoptimized={photoUnsplash}
              priority={priority}
              loading={priority ? "eager" : "lazy"}
              sizes={imageSizes}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          ) : (
            /* Illustration de rubrique (PNG déjà dimensionné, mis en cache) quand l'article n'a pas de photo. */
            <Image
              src={urlIllustrationArticle(post.categorySlug)}
              alt={altIllustrationArticle(categoryLabel)}
              width={640}
              height={400}
              unoptimized
              priority={priority}
              loading={priority ? "eager" : "lazy"}
              sizes={imageSizes}
              className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
            />
          )}
        </div>

        <div
          className={cn(
            "flex min-w-0 flex-1 flex-col gap-2.5",
            isFeatured ? "p-6 lg:p-8" : "p-5",
            isSide && "lg:justify-center lg:p-5",
          )}
        >
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
            <span className="bg-terracotta-soft text-terracotta-deep inline-block rounded-full px-2.5 py-0.5 font-semibold tracking-[0.02em]">
              {categoryLabel}
            </span>
          </p>

          <Heading
            className={cn(
              "text-fg font-serif font-semibold tracking-[-0.01em]",
              isFeatured
                ? "line-clamp-4 text-[26px] leading-[1.23] lg:text-[36px] lg:leading-[1.17]"
                : isSide
                  ? "line-clamp-3 text-[20px] leading-[1.3]"
                  : isCompact
                    ? "line-clamp-3 text-[19px] leading-[1.3]"
                    : "line-clamp-3 text-[20px] leading-[1.3] lg:text-[22px] lg:leading-[1.27]",
            )}
          >
            <span className="group-hover:text-terracotta-deep transition-colors group-hover:underline group-hover:underline-offset-4">
              {post.title}
            </span>
          </Heading>

          <p
            className={cn(
              "text-fg-soft line-clamp-2",
              isFeatured ? "text-[18px] leading-[1.5]" : "text-[16px] leading-[1.5]",
              isSide && "lg:hidden",
            )}
          >
            {post.excerpt}
          </p>

          <p className="text-fg-muted mt-auto pt-1 text-[14px] leading-[1.43]">
            {post.author}
            {date ? (
              <>
                <span aria-hidden="true"> · </span>
                {locale === "fr" ? "Mis à jour le " : "Updated "}
                <time dateTime={date}>{formaterDateAffichee(date, locale)}</time>
              </>
            ) : null}
            <span aria-hidden="true"> · </span>
            {post.readingTime}
            {locale === "fr" ? " de lecture" : " read"}
          </p>
          {/* Carte déjà cliquable : crédit en texte simple, sans lien imbriqué. */}
          {photoUnsplash ? (
            <UnsplashCreditTexte
              photographerName={post.photographerName}
              className="text-fg-muted text-[12px] leading-[1.4]"
            />
          ) : null}
        </div>
      </Link>
    </article>
  );
}

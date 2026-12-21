// Carte d'article des hubs de catégorie du blog — Server Component par défaut.
//
// Reprise de la maquette v4 validée par Will le 28/11
// (`docs/design/gabarits-articles/maquettes-v2/hub-categorie.html`) :
// photo 16/10 en tête, étiquette discrète, titre serif, résumé en deux lignes,
// méta sobre. Le terracotta ne sert QUE d'accent (étiquette douce, survol) —
// jamais d'aplat de surface.
//
// Web Vitals :
//   • `width` / `height` sont toujours fournis + cadre `aspect-video` → CLS = 0 ;
//   • seule la carte « À la une » passe `priority` (LCP), toutes les autres
//     restent en `loading="lazy"` (cf. NOTE-SEO-GEO-HUB §5).
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { lienSansPrefixeLangue } from "@/lib/content/liens-internes";
import { cn } from "@/lib/utils";

export interface CategoryArticleCardProps {
  /** Chemin localisé SANS préfixe de locale (le `Link` next-intl l'ajoute). */
  readonly href: string;
  readonly title: string;
  readonly excerpt: string;
  readonly publishedAt?: string;
  /** Durée déjà formatée par le chargeur (ex. « 8 min »). */
  readonly readingTime?: string;
  readonly author?: string;
  readonly imageUrl?: string | null;
  readonly imageAlt?: string | null;
  /** F122 : crédit d'une photo Unsplash ; sans lui, la carte montre l'illustration de rubrique. */
  readonly photographerName?: string | null;
  /** Lien de la page du photographe : exigé avec le nom pour afficher la photo. */
  readonly photographerUrl?: string | null;
  readonly locale?: "fr" | "en";
  /** Une seule carte par page : celle du haut, qui porte le LCP. */
  readonly priority?: boolean;
  /** Variante « À la une » : image et titre plus grands, résumé sur 3 lignes. */
  readonly featured?: boolean;
  readonly className?: string;
}

function formatDate(iso: string, locale: "fr" | "en"): string {
  const jour = iso.slice(0, 10);
  const date = new Date(`${jour}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return jour;
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-FR" : "en-GB", {
    dateStyle: "long",
  }).format(date);
}

export function CategoryArticleCard({
  href,
  title,
  excerpt,
  publishedAt,
  readingTime,
  author,
  imageUrl,
  imageAlt,
  photographerName,
  photographerUrl,
  locale = "fr",
  priority = false,
  featured = false,
  className,
}: CategoryArticleCardProps) {
  const isFr = locale === "fr";
  const dateLabel = publishedAt ? formatDate(publishedAt, locale) : null;
  const sizes = featured
    ? "(min-width: 1024px) 960px, 100vw"
    : "(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw";

  const unsplash = estUrlPhotoUnsplash(imageUrl);
  // Crédit complet = nom ET lien (même règle que la page article : `photoAffichable`).
  const creditOk = photoAffichable(imageUrl, { nom: photographerName, url: photographerUrl });
  // Photo Unsplash sans crédit : illustration de rubrique. Autre image : comportement inchangé.
  const illustration = unsplash && !creditOk;
  const src = illustration
    ? urlIllustrationArticle(null)
    : imageUrl && unsplash
      ? urlUnsplashLargeur(imageUrl, featured ? 1024 : 800)
      : imageUrl;

  return (
    <article
      className={cn(
        "group border-border bg-paper shadow-subtle hover:shadow-card focus-within:outline-terracotta relative flex h-full flex-col overflow-hidden rounded-xl border transition duration-200 ease-out focus-within:outline-2 focus-within:outline-offset-2 hover:-translate-y-0.5 motion-reduce:transition-none motion-reduce:hover:translate-y-0",
        className,
      )}
    >
      {src ? (
        <figure className="bg-sand m-0 aspect-video overflow-hidden">
          <Image
            src={src}
            alt={illustration ? altIllustrationParCategorie(null) : (imageAlt ?? "")}
            unoptimized={unsplash || illustration}
            width={featured ? 1024 : 640}
            height={featured ? 576 : 360}
            sizes={sizes}
            priority={priority}
            loading={priority ? undefined : "lazy"}
            decoding="async"
            className={cn(
              "h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100",
              illustration ? "object-contain" : "object-cover",
            )}
          />
        </figure>
      ) : null}

      <div className={cn("flex flex-1 flex-col gap-2.5", featured ? "p-6 lg:p-8" : "p-5")}>
        {readingTime ? (
          <p className="m-0 text-[13px] leading-none">
            <span className="bg-terracotta-soft text-terracotta-deep inline-block rounded-full px-2.5 py-1 text-[12px] font-semibold tracking-[0.02em]">
              {readingTime}
              {isFr ? " de lecture" : " read"}
            </span>
          </p>
        ) : null}

        <h3
          className={cn(
            "text-fg font-semibold",
            featured
              ? "text-2xl leading-[1.2] lg:text-4xl lg:leading-[1.17]"
              : "text-xl leading-snug",
          )}
          style={{ fontFamily: "var(--font-serif)" }}
        >
          <Link
            href={lienSansPrefixeLangue(href) as never}
            className="group-hover:text-terracotta-deep decoration-terracotta-deep/60 underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none"
          >
            {title}
          </Link>
        </h3>

        <p
          className={cn(
            "text-fg-soft m-0 leading-relaxed",
            featured ? "line-clamp-3 text-lg" : "line-clamp-2 text-base",
          )}
        >
          {excerpt}
        </p>

        {author || dateLabel ? (
          <p className="text-fg-muted mt-auto pt-1 text-sm leading-relaxed">
            {author ? <span>{author}</span> : null}
            {author && dateLabel ? <span aria-hidden="true"> · </span> : null}
            {dateLabel ? (
              <span>
                {isFr ? "Publié le " : "Published "}
                <time dateTime={publishedAt}>{dateLabel}</time>
              </span>
            ) : null}
          </p>
        ) : null}
        {/* Carte déjà cliquable : crédit en texte simple, sans lien imbriqué. */}
        {unsplash && creditOk ? (
          <UnsplashCreditTexte
            photographerName={photographerName}
            className="text-fg-muted text-[12px] leading-[1.4]"
          />
        ) : null}
      </div>
    </article>
  );
}

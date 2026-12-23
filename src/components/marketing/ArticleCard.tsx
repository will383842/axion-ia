import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { dateLisible } from "@/lib/date-lisible";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { altImageArticle } from "@/lib/image-alt-fr";
import { urlIllustrationArticle } from "@/lib/seo/illustration-article";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import { lienSansPrefixeLangue } from "@/lib/content/liens-internes";

interface ArticleCardProps {
  href: string;
  title: string;
  excerpt: string;
  publishedAt?: string;
  readingTime?: string;
  /**
   * Miniature 16/9 (Article.featuredImage — hero Unsplash/image-bank, cf. loader).
   * Optionnelle : si absente, AUCUN bloc n'est rendu (carte texte classique, choix
   * Will 2026-06-24 — pas de placeholder générique). Réservée au ratio 16/9 pour
   * un CLS = 0 (budget Web Vitals 2026). Lazy (pas de `priority`) : ces cartes
   * sont sous la ligne de flottaison.
   */
  imageUrl?: string | null;
  imageAlt?: string | null;
  /** F122 : crédit d'une photo Unsplash ; sans lui, la carte montre l'illustration de rubrique. */
  photographerName?: string | null;
  /** Lien de la page du photographe sur Unsplash : exigé avec le nom pour afficher la photo. */
  photographerUrl?: string | null;
  /** F148 (D3) : rubrique de l'article, pour que l'illustration de repli soit la sienne. */
  categorySlug?: string | null;
  /**
   * Variante dense pour les grilles de hub (jusqu'à 4 colonnes) — réduit padding,
   * taille du titre/extrait et marges. Demande Will 2026-06-24 (« blocs trop gros »).
   * Ajuste aussi `sizes` (images plus petites → chargement plus rapide).
   */
  compact?: boolean;
  className?: string;
}

// Editorial v3 — miniature 16/9 en tête (si photo), title in serif, sober meta line.
export function ArticleCard({
  href,
  title,
  excerpt,
  publishedAt,
  readingTime,
  imageUrl,
  imageAlt,
  photographerName,
  photographerUrl,
  categorySlug,
  compact = false,
  className,
}: ArticleCardProps) {
  // `sizes` réaliste : grilles hub à 3 col max (md:2 / lg:3) → largeur demandée
  // ~33vw au plus. Évite de charger la variante 1080px Unsplash inutilement.
  const imageSizes = compact
    ? "(max-width: 768px) 100vw, (max-width: 992px) 50vw, 33vw"
    : "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw";

  const unsplash = estUrlPhotoUnsplash(imageUrl);
  // Crédit complet = nom ET lien (même règle que la page article : `photoAffichable`).
  const creditOk = photoAffichable(imageUrl, { nom: photographerName, url: photographerUrl });
  // Photo Unsplash sans crédit : illustration de rubrique. Autre image : comportement inchangé.
  const illustration = unsplash && !creditOk;
  const src = illustration
    ? urlIllustrationArticle(categorySlug)
    : imageUrl && unsplash
      ? urlUnsplashLargeur(imageUrl, 800)
      : imageUrl;

  return (
    <Link
      href={lienSansPrefixeLangue(href) as never}
      className={cn(
        "group focus-visible:ring-primary block focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
        className,
      )}
    >
      <Card className="group-hover:border-border-strong group-hover:shadow-elevated flex h-full flex-col overflow-hidden transition duration-200 ease-out group-hover:-translate-y-1">
        {/* Miniature — rendue UNIQUEMENT si une photo existe (ratio 16/9, anti-CLS).
            Zoom doux + voile dégradé au survol (transform only → 0 CLS). */}
        {src ? (
          <div className="bg-halo-warm relative aspect-[16/9] w-full overflow-hidden">
            <Image
              src={src}
              alt={
                illustration ? `Illustration : ${title}` : altImageArticle(imageAlt, title, "fr")
              }
              unoptimized={unsplash || illustration}
              fill
              loading="lazy"
              sizes={imageSizes}
              className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
            />
          </div>
        ) : null}
        <CardHeader className={compact ? "space-y-1.5 p-4" : undefined}>
          <CardTitle
            className={cn(
              "group-hover:text-terracotta-deep transition-colors",
              compact ? "text-lg leading-snug font-medium" : "text-2xl leading-[1.2] font-medium",
            )}
            style={{ fontFamily: "var(--font-serif)" }}
          >
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className={cn("flex flex-1 flex-col", compact ? "p-4 pt-0" : undefined)}>
          <CardDescription
            className={cn(
              "leading-relaxed",
              compact ? "line-clamp-2 text-sm" : "line-clamp-3 text-base",
            )}
          >
            {excerpt}
          </CardDescription>
          <div className={cn("flex items-center justify-between gap-3", compact ? "mt-3" : "mt-5")}>
            {publishedAt || readingTime ? (
              <p className="text-fg-muted text-xs">
                {publishedAt ? (
                  <time dateTime={publishedAt}>{dateLisible(publishedAt, "fr")}</time>
                ) : null}
                {publishedAt && readingTime ? <span aria-hidden="true"> · </span> : null}
                {readingTime}
              </p>
            ) : (
              <span />
            )}
            {/* Affordance de lecture — flèche qui glisse au survol. */}
            <span
              aria-hidden="true"
              className="text-terracotta-deep inline-flex shrink-0 items-center gap-1 text-xs font-medium opacity-0 transition group-hover:opacity-100"
            >
              <span className="transition-transform group-hover:translate-x-0.5">→</span>
            </span>
          </div>
          {/* Carte déjà cliquable : crédit en texte simple, sans lien imbriqué. */}
          {unsplash && creditOk ? (
            <UnsplashCreditTexte
              photographerName={photographerName}
              className="text-fg-muted mt-2 text-[12px] leading-[1.4]"
            />
          ) : null}
        </CardContent>
      </Card>
    </Link>
  );
}

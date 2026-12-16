// Carte d’un avis client (grille du hub + facettes + « avis liés »).
// Server Component. Affiche : étoiles, badge « Vérifié », titre, extrait, réponse
// Axion-IA.com repliée, auteur (avatar de marque ou photo), méta secteur/ville.

import { BadgeCheck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { StarRating } from "./StarRating";
import { ReviewAvatar } from "./ReviewAvatar";
import type { PublicReview } from "@/server/reviews/queries";
import { getOffre } from "@/lib/reviews/offres";
import { offreDeAvis } from "@/lib/reviews/offre-avis";
import { reviewAuthorName, reviewMetaLine } from "@/lib/reviews/display";
import {
  datePublicationAffichee,
  libelleDatePublication,
  libelleMoisExperience,
} from "@/lib/reviews/dates";

interface ReviewCardProps {
  review: PublicReview;
  className?: string;
}

export function ReviewCard({ review, className }: ReviewCardProps) {
  const author = reviewAuthorName(review);
  // L'entreprise n'apparaît que si l'auteur l'a choisi.
  const meta = reviewMetaLine(
    review.entrepriseAffichee === false ? { ...review, companyName: null } : review,
  );
  const date = datePublicationAffichee(review);
  const offre = getOffre(offreDeAvis(review));
  const detailHref = { pathname: "/avis/[slug]" as const, params: { slug: review.slug } };

  return (
    <article
      className={`group bg-paper border-border shadow-card hover:border-terracotta hover:shadow-elevated relative flex h-full flex-col rounded-2xl border p-6 transition ${className ?? ""}`}
    >
      <div className="flex items-center justify-between gap-3">
        <StarRating value={review.rating} size={16} />
        {review.origine === "invitation" ? (
          <span className="bg-terracotta-soft text-terracotta-deep inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold">
            <BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={2.25} />
            Expérience vérifiée
          </span>
        ) : null}
      </div>

      {review.title ? (
        <h3 className="group-hover:text-terracotta mt-3 font-serif text-lg leading-snug font-semibold transition-colors">
          {review.title}
        </h3>
      ) : null}

      <p className="text-fg-soft mt-2 line-clamp-5 text-sm leading-relaxed">{review.comment}</p>

      {offre ? <p className="text-fg-muted mt-3 text-xs">Prestation : {offre.libelle}</p> : null}

      {review.replyBody ? (
        <div className="border-border bg-sand/60 border-l-terracotta mt-4 rounded-lg border-l-2 p-3">
          <p className="text-terracotta-deep text-xs font-semibold">Réponse d’Axion-IA.com</p>
          <p className="text-fg-soft mt-1 line-clamp-3 text-xs leading-relaxed">
            {review.replyBody}
          </p>
        </div>
      ) : null}

      <footer className="border-border mt-5 flex items-center gap-3 border-t pt-4">
        <ReviewAvatar
          name={author}
          photoUrl={review.photoUrl}
          photoAlt={review.photoAlt}
          size={44}
        />
        <div className="min-w-0">
          <p className="text-fg truncate font-medium">{author}</p>
          {meta ? <p className="text-terracotta truncate text-xs">{meta}</p> : null}
          {review.dateExperience ? (
            <p className="text-fg-muted text-xs">
              Expérience : {libelleMoisExperience(review.dateExperience)}
            </p>
          ) : null}
          <p className="text-fg-muted text-xs">
            Publié le <time dateTime={date.toISOString()}>{libelleDatePublication(date)}</time>
          </p>
        </div>
        {/* Lien « étiré » : le ::after recouvre toute la carte (article relative)
            → toute la carte est cliquable, tout en gardant UN seul lien accessible. */}
        <Link
          href={detailHref}
          className="text-terracotta ml-auto self-start text-xs whitespace-nowrap group-hover:underline after:absolute after:inset-0"
          aria-label={`Lire l’avis de ${author}`}
        >
          Lire →
        </Link>
      </footer>
    </article>
  );
}

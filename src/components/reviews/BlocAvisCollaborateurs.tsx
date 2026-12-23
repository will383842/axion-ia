// Bloc « Ce qu'en disent nos collaborateurs » (lot L7) — composant serveur, 0 JS, AUCUN JSON-LD.
// Visible seulement si le bouton général est allumé ET ≥ 3 avis collaborateurs publiés.
// Pas de note moyenne (étoiles par carte seulement) ; chaque carte porte la mention d'intérêt
// « Collaborateur indépendant, rémunéré à la commission », la date de publication et, si elle
// diffère, la date de mise à jour ; la réponse d'Axion-IA.com est affichée.

import Link from "next/link";
import { Section } from "@/components/layout/Section";
import { StarRating } from "./StarRating";
import { ReviewAvatar } from "./ReviewAvatar";
import { avisCollaborateursPourBloc } from "@/server/reviews/collaborateurs";
import { MENTION_COLLABORATEUR } from "@/lib/reviews/collaborateurs-pages";

const FMT_JOUR = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const FMT_MOIS = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

const UN_JOUR_MS = 24 * 3600 * 1000;

export async function BlocAvisCollaborateurs({ className }: { className?: string }) {
  const { items } = await avisCollaborateursPourBloc();
  if (items.length === 0) return null;

  return (
    <Section
      tone="sand"
      spacing="compact"
      eyebrow="Avis collaborateurs"
      title="Ce qu’en disent"
      titleEm="nos collaborateurs"
      {...(className ? { className } : {})}
    >
      <ul className="grid list-none gap-6 p-0 md:grid-cols-2 lg:grid-cols-3">
        {items.map((a) => {
          const nom = `${a.prenom} ${a.initiale}`.trim();
          const publie = a.publieIso ? new Date(a.publieIso) : null;
          const maj = a.misAJourIso ? new Date(a.misAJourIso) : null;
          const afficherMaj = publie && maj && maj.getTime() - publie.getTime() > UN_JOUR_MS;
          return (
            <li key={a.id}>
              <article className="bg-paper border-border shadow-card flex h-full flex-col rounded-2xl border p-6">
                <StarRating value={a.note} size={16} />
                {a.titre ? (
                  <h3 className="mt-3 font-serif text-lg leading-snug font-semibold">{a.titre}</h3>
                ) : null}
                <p className="text-fg-soft mt-2 text-sm leading-relaxed">{a.commentaire}</p>
                {a.reponse ? (
                  <div className="border-border bg-sand/60 border-l-terracotta mt-4 rounded-lg border-l-2 p-3">
                    <p className="text-terracotta-deep text-xs font-semibold">
                      Réponse d’Axion-IA.com
                    </p>
                    <p className="text-fg-soft mt-1 text-xs leading-relaxed">{a.reponse}</p>
                  </div>
                ) : null}
                <footer className="border-border mt-5 flex items-center gap-3 border-t pt-4">
                  <ReviewAvatar name={nom} photoUrl={a.photoUrl} photoAlt={a.photoAlt} size={44} />
                  <div className="min-w-0">
                    <p className="text-fg font-medium">{nom}</p>
                    <p className="text-terracotta text-xs">{MENTION_COLLABORATEUR}</p>
                    {a.depuisIso ? (
                      <p className="text-fg-muted text-xs">
                        Collaborateur depuis{" "}
                        <time dateTime={a.depuisIso}>{FMT_MOIS.format(new Date(a.depuisIso))}</time>
                      </p>
                    ) : null}
                    {publie ? (
                      <p className="text-fg-muted text-xs">
                        Publié le{" "}
                        <time dateTime={publie.toISOString()}>{FMT_JOUR.format(publie)}</time>
                        {afficherMaj && maj ? (
                          <>
                            {" · mis à jour le "}
                            <time dateTime={maj.toISOString()}>{FMT_JOUR.format(maj)}</time>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </div>
                </footer>
              </article>
            </li>
          );
        })}
      </ul>
      <p className="mt-6">
        <Link href="/fr/avis/charte" className="text-primary font-medium underline">
          Comment nous contrôlons les avis →
        </Link>
      </p>
    </Section>
  );
}

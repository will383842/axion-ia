import Link from "next/link";
import { BadgeCheck } from "lucide-react";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { ReviewAvatar } from "@/components/reviews/ReviewAvatar";
import { StarRating } from "@/components/reviews/StarRating";
import { reviewAuthorName } from "@/lib/reviews/display";
import { getOffre } from "@/lib/reviews/offres";
import { offreDeAvis } from "@/lib/reviews/offre-avis";
import {
  datePublicationAffichee,
  libelleDatePublication,
  libelleMoisExperience,
} from "@/lib/reviews/dates";
import { clientSectorLabel } from "@/content/sectors";
import { reviewToJsonLd } from "@/server/reviews/jsonld";
import type { PublicReview } from "@/server/reviews/queries";
import { AppelFinalAvis, CadreAvis, GrilleAvis, HeroAvis, LienDiscret, VoirAussi } from "./commun";

export interface FacetteLien {
  key: string;
  href: string;
  label: string;
}

const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" });

/** Fiche d'un avis publié v2027. Contenu complet, `Review` en JSON-LD, aucune note moyenne. */
export function CorpsFiche2027({
  r,
  slug,
  ville,
  contexte,
  facettes,
  similaires,
}: {
  r: PublicReview;
  slug: string;
  ville: string | null;
  /** Phrase d'ensemble, seulement si le seuil de 5 avis est atteint (sinon null). */
  contexte: string | null;
  facettes: ReadonlyArray<FacetteLien>;
  similaires: ReadonlyArray<PublicReview>;
}) {
  const auteur = reviewAuthorName(r);
  const date = datePublicationAffichee(r);
  const offre = getOffre(offreDeAvis(r));
  const secteur = r.clientSector ? clientSectorLabel(r.clientSector) : null;
  return (
    <CadreAvis>
      <JsonLd graphe={[reviewToJsonLd(r)]} />
      <HeroAvis
        etiquette="Avis client"
        fil={[
          { nom: "Accueil", href: "/" },
          { nom: "Avis clients", href: "/avis" },
          { nom: auteur, href: `/avis/${slug}` },
        ]}
        titre={r.title ?? `Avis de ${auteur}`}
        intro={`${auteur} attribue la note de ${r.rating}/5 à Axion-IA.com${
          offre ? ` pour ${offre.libelle.toLowerCase()}` : ""
        }${ville ? `, à ${ville}` : ""}.`}
      />
      <Section etiquette="av-avis">
        <h2 id="av-avis" className="av-sr">
          L’avis de {auteur}
        </h2>
        <article className="av-fiche">
          <div className="av-tete">
            <ReviewAvatar name={auteur} photoUrl={r.photoUrl} photoAlt={r.photoAlt} size={56} />
            <div className="av-qui">
              <b>{auteur}</b>
              {offre ? <span>{offre.libelle}</span> : null}
              {secteur || ville ? (
                <span>{[secteur, ville].filter(Boolean).join(" · ")}</span>
              ) : null}
              {r.dateExperience ? (
                <span>Expérience : {libelleMoisExperience(r.dateExperience)}</span>
              ) : null}
              <span>
                Publié le <time dateTime={date.toISOString()}>{libelleDatePublication(date)}</time>
              </span>
            </div>
          </div>
          <StarRating value={r.rating} size={22} showValue />
          {r.origine === "invitation" ? (
            <span className="av-badge">
              <BadgeCheck aria-hidden="true" width={16} height={16} /> Expérience vérifiée
            </span>
          ) : null}
          <p className="av-corps" data-answer>
            {r.comment}
          </p>
          {offre ? (
            <p className="av-dates">
              Prestation concernée :{" "}
              <Link href={`/fr${offre.chemin}`} prefetch={false}>
                {offre.libelle}
              </Link>
            </p>
          ) : null}
          {r.replyBody ? (
            <div className="av-reponse">
              <b>Réponse d’Axion-IA.com</b>
              <p>{r.replyBody}</p>
              {r.repliedAt ? (
                <time dateTime={r.repliedAt.toISOString()}>{DATE_LONGUE.format(r.repliedAt)}</time>
              ) : null}
            </div>
          ) : null}
        </article>
        <p className="av-compte">
          <LienDiscret href="/fr/avis/charte">Comment nous contrôlons les avis</LienDiscret>
        </p>
      </Section>

      {contexte || facettes.length ? (
        <Section fond="sable" etiquette="av-contexte">
          <Titre
            niveau={2}
            texte={{ avant: "Cet avis dans ", accent: "son ensemble" }}
            id="av-contexte"
          />
          {contexte ? <p>{contexte}</p> : null}
          {facettes.length ? (
            <ul className="av-puces">
              {facettes.map((f) => (
                <li key={f.key}>
                  <Link href={f.href} prefetch={false}>
                    {f.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link href="/fr/avis" prefetch={false}>
                  Tous les avis clients
                </Link>
              </li>
            </ul>
          ) : null}
        </Section>
      ) : null}

      {similaires.length ? (
        <Section etiquette="av-simil">
          <Titre niveau={2} texte={{ avant: "Avis ", accent: "similaires" }} id="av-simil" />
          <GrilleAvis avis={similaires} />
        </Section>
      ) : null}

      <VoirAussi
        liens={[
          { href: "/fr/avis", nom: "Tous les avis clients" },
          { href: "/fr/avis/charte", nom: "Comment nous contrôlons les avis" },
          { href: "/fr/avis/deposer", nom: "Déposer un avis" },
        ]}
      />
      <AppelFinalAvis />
    </CadreAvis>
  );
}

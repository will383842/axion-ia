import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section, type FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { StarRating } from "@/components/reviews/StarRating";
import { ReviewAvatar } from "@/components/reviews/ReviewAvatar";
import { FeuilleFamilleAvis } from "./famille";
import { VISUELS_TETE, type VisuelTete } from "./visuels-tete";
import type { PublicReview } from "@/server/reviews/queries";
import { reviewAuthorName, reviewMetaLine } from "@/lib/reviews/display";
import { getOffre } from "@/lib/reviews/offres";
import { offreDeAvis } from "@/lib/reviews/offre-avis";
import {
  datePublicationAffichee,
  libelleDatePublication,
  libelleMoisExperience,
} from "@/lib/reviews/dates";

/**
 * Éléments communs des pages Avis v2027. Composants SERVEUR, aucun JavaScript client ajouté.
 * Feuille propre : `public/refonte/pages/avis.css` (liée seulement si une page v2027 est rendue).
 */

export type FilItem = { nom: string; href: string };

export function CadreAvis({ children }: { children: ReactNode }) {
  return (
    <CadrePage2027 cle="avis">
      <FeuilleFamilleAvis />
      <FeuillePage2027 cle="avis" />
      {children}
    </CadrePage2027>
  );
}

/**
 * Haut de page : fil d'Ariane, étiquette, H1, visuel, phrase d'appui (la même sur tous les écrans), actions. Même
 * premier écran que les fiches et les facettes (`avm-hero`) : ivoire, halo pêche, texte à gauche, visuel à droite.
 */
export function HeroAvis({
  fil,
  etiquette = "Avis",
  titre,
  intro,
  chiffres,
  visuel = "hub",
  children,
}: {
  /** Absent = ni fil visible ni BreadcrumbList (pages à jeton). */
  fil?: ReadonlyArray<FilItem>;
  etiquette?: string;
  titre: TexteAccent;
  intro: string;
  /** Ancienne version courte pour le téléphone : acceptée, plus rendue (la phrase `intro` est visible partout). */
  introTel?: string;
  chiffres?: ReadonlyArray<{ n: string; t: string }>;
  visuel?: VisuelTete;
  children?: ReactNode;
}) {
  return (
    <section className="avm-hero" aria-labelledby="av-h1">
      <div className="p27-in">
        {fil ? <FilAriane items={fil} /> : null}
        <div className="avm-hero-g">
          <div className="avm-hero-t">
            <p className="avm-chip">{etiquette}</p>
            <Titre niveau={1} texte={titre} id="av-h1" />
            {/* La phrase sous le H1 est la même au téléphone et à l'ordinateur (norme N12, audit GEO du 22/12/2026). */}
            <p className="avm-appui" data-en-bref>
              {intro}
            </p>
            {chiffres?.length ? (
              <ul className="av-chiffres">
                {chiffres.map((c) => (
                  <li key={c.t}>
                    <b>{c.n}</b>
                    <span>{c.t}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {children ? <div className="avm-actions">{children}</div> : null}
          </div>
          <figure className="avt-scene" aria-hidden="true">
            {VISUELS_TETE[visuel]}
          </figure>
        </div>
      </div>
    </section>
  );
}

export const Bouton = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link className="p27-btn" href={href} prefetch={false}>
    {children}
  </Link>
);

export const LienDiscret = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link className="avm-lien" href={href} prefetch={false}>
    {children}
  </Link>
);

export function VoirAussi({
  liens,
  fond = "sable",
}: {
  liens: ReadonlyArray<{ href: string; nom: string }>;
  /** Jamais le même fond que la section d'avant (charte V5). */
  fond?: FondSection;
}) {
  return (
    <Section fond={fond} etiquette="av-voir">
      <Titre niveau={2} texte="Voir aussi" id="av-voir" />
      <ul className="av-voir">
        {liens.map((l) => (
          <li key={l.href}>
            <Link href={l.href} prefetch={false}>
              {l.nom}
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function AppelFinalAvis() {
  return (
    <BandeauNuit
      titre={{ avant: "Vous avez vécu une prestation avec ", accent: "Axion-IA.com", apres: " ?" }}
      appui="Partagez votre avis : il est relu avant publication, qu’il soit positif ou critique."
    >
      <Bouton href="/fr/avis/deposer">Déposer un avis</Bouton>
    </BandeauNuit>
  );
}

/** Carte d'un avis publié : étoiles, auteur, prestation, dates, badge, réponse repliée. Jamais de note inventée. */
export function CarteAvis({ r }: { r: PublicReview }) {
  const auteur = reviewAuthorName(r);
  const meta = reviewMetaLine(r.entrepriseAffichee === false ? { ...r, companyName: null } : r);
  const date = datePublicationAffichee(r);
  const offre = getOffre(offreDeAvis(r));
  return (
    <article className="av-carte">
      <div className="av-tete">
        <ReviewAvatar name={auteur} photoUrl={r.photoUrl} photoAlt={r.photoAlt} size={44} />
        <div className="av-qui">
          <b>{auteur}</b>
          {offre ? <span>{offre.libelle}</span> : null}
          {meta ? <span className="av-tel-non">{meta}</span> : null}
        </div>
      </div>
      <StarRating value={r.rating} size={18} />
      {r.title ? <h3 className="av-titre-avis">{r.title}</h3> : null}
      <p className="av-texte">{r.comment}</p>
      <p className="av-dates">
        {r.dateExperience ? (
          <span className="av-tel-non">
            Expérience : {libelleMoisExperience(r.dateExperience)} ·{" "}
          </span>
        ) : null}
        Publié le <time dateTime={date.toISOString()}>{libelleDatePublication(date)}</time>
      </p>
      {r.origine === "invitation" ? (
        <span className="av-badge">
          <BadgeCheck aria-hidden="true" width={16} height={16} /> Expérience vérifiée
        </span>
      ) : null}
      {r.replyBody ? (
        <details className="av-rep">
          <summary>Réponse d’Axion-IA.com</summary>
          <p>{r.replyBody}</p>
        </details>
      ) : null}
      <Link
        className="av-lire"
        href={`/fr/avis/${r.slug}`}
        prefetch={false}
        aria-label={`Lire l’avis de ${auteur}`}
      >
        Lire l’avis
      </Link>
    </article>
  );
}

export function GrilleAvis({ avis }: { avis: ReadonlyArray<PublicReview> }) {
  return (
    <ul className="av-grille">
      {avis.map((r) => (
        <li key={r.id}>
          <CarteAvis r={r} />
        </li>
      ))}
    </ul>
  );
}

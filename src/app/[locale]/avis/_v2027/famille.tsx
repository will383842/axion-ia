import Link from "next/link";
import type { ReactNode } from "react";
import { BadgeCheck } from "lucide-react";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { ReviewAvatar } from "@/components/reviews/ReviewAvatar";
import { reviewAuthorName, reviewMetaLine } from "@/lib/reviews/display";
import { getOffre } from "@/lib/reviews/offres";
import { offreDeAvis } from "@/lib/reviews/offre-avis";
import { datePublicationAffichee, libelleDatePublication } from "@/lib/reviews/dates";
import type { PublicReview } from "@/server/reviews/queries";

/**
 * Pièces communes des fiches et des facettes d'avis v2027 (famille « avis et presse », 22/12/2026). Composants
 * SERVEUR, aucun JavaScript client. Feuille propre : `public/refonte/pages/avis-famille.css`, en plus de la feuille
 * de la page (`avis-fiche.css`, `avis-facette.css`). Le hub, la charte et « déposer » gardent `commun.tsx` et
 * `avis.css`, non modifiés ici. Seuls des avis PUBLIÉS arrivent dans ces composants ; aucune note n'est calculée.
 */

export const FeuilleFamilleAvis = () => <FeuillePage2027 cle="avis-famille" />;

/** Étoiles d'UN avis, en grand, dessinées en SVG (dimensions fixes, CLS 0). Jamais une moyenne. */
export function EtoilesAvis({ note, taille = 22 }: { note: number; taille?: number }) {
  const pleines = Math.max(0, Math.min(5, Math.round(note)));
  return (
    <span className="avm-etoiles" role="img" aria-label={`Note : ${pleines} sur 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg
          key={i}
          className={i <= pleines ? "avm-et avm-et--pleine" : "avm-et"}
          viewBox="0 0 24 24"
          width={taille}
          height={taille}
          aria-hidden="true"
          focusable="false"
        >
          <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" />
        </svg>
      ))}
    </span>
  );
}

/** Guillemet de décor (Fraunces italique), jamais lu. */
export const Guillemet = () => (
  <span className="avm-guil" aria-hidden="true">
    «
  </span>
);

/** Carte d'un avis publié : guillemet, étoiles, titre, extrait, auteur, badge, réponse repliée, lien unique. */
export function CarteAvisFamille({ r, grande = false }: { r: PublicReview; grande?: boolean }) {
  const auteur = reviewAuthorName(r);
  const meta = reviewMetaLine(r.entrepriseAffichee === false ? { ...r, companyName: null } : r);
  const date = datePublicationAffichee(r);
  const offre = getOffre(offreDeAvis(r));
  return (
    <article className={grande ? "avm-carte avm-carte--grande" : "avm-carte"}>
      <div className="avm-carte-h">
        <EtoilesAvis note={r.rating} taille={grande ? 26 : 20} />
        {r.origine === "invitation" ? (
          <span className="avm-badge">
            <BadgeCheck aria-hidden="true" width={16} height={16} /> Expérience vérifiée
          </span>
        ) : null}
      </div>
      {r.title ? <h3 className="avm-carte-t">{r.title}</h3> : null}
      <p className="avm-carte-x">{r.comment}</p>
      {r.replyBody ? (
        <details className="avm-rep">
          <summary>Réponse d’Axion-IA.com</summary>
          <p>{r.replyBody}</p>
        </details>
      ) : null}
      <div className="avm-qui">
        <ReviewAvatar name={auteur} photoUrl={r.photoUrl} photoAlt={r.photoAlt} size={44} />
        <p>
          <b>{auteur}</b>
          {offre ? <span>{offre.libelle}</span> : null}
          {meta ? <span className="avm-pc">{meta}</span> : null}
          <span>
            Publié le <time dateTime={date.toISOString()}>{libelleDatePublication(date)}</time>
          </span>
        </p>
      </div>
      <Link
        className="avm-lire"
        href={`/fr/avis/${r.slug}`}
        prefetch={false}
        aria-label={`Lire l’avis de ${auteur}`}
      >
        Lire l’avis
      </Link>
    </article>
  );
}

/**
 * Grille « bento » : le premier avis (le plus récent) prend deux colonnes à l'ordinateur si `une` est vrai, et la
 * dernière ligne de trois colonnes est toujours pleine : le dernier avis s'élargit (4, 7, 10…) ; avec 3, 6, 9… avis,
 * les cartes gardent toutes la même taille.
 */
export function GrilleAvisFamille({
  avis,
  une = false,
}: {
  avis: ReadonlyArray<PublicReview>;
  une?: boolean;
}) {
  const reste = avis.length % 3;
  const vedette = une && reste !== 0;
  const classes = [
    "avm-grille",
    vedette ? "avm-grille--une" : "",
    vedette && reste === 1 && avis.length > 1 ? "avm-grille--pleine" : "",
  ];
  return (
    <ul className={classes.filter(Boolean).join(" ")}>
      {avis.map((r, i) => (
        <li key={r.id}>
          <CarteAvisFamille r={r} grande={vedette && i === 0} />
        </li>
      ))}
    </ul>
  );
}

export interface RegleAvis {
  t: string;
  d: string;
  /** Tracé du pictogramme, grille de 24 × 24. */
  trait: string;
}

export const TRAITS_REGLES = {
  coche: "M4 12.5l5 5L20 6.5",
  etoile: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8L3.5 9.7l5.9-.9z",
  ordre: "M6 5v14m0 0l-3-3m3 3l3-3M13 7h8M13 12h6M13 17h4",
  sansCadeau: "M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-2.5-4S12 7 12 7s0-4 2.5-4S17 7 12 7",
} as const;

const REGLES_COURTES: ReadonlyArray<RegleAvis> = [
  { t: "Relu à la main", d: "avant toute publication", trait: TRAITS_REGLES.coche },
  {
    t: "Négatifs publiés",
    d: "une note basse n’est jamais écartée",
    trait: TRAITS_REGLES.etoile,
  },
  { t: "Du plus récent au plus ancien", d: "aucun tri par note", trait: TRAITS_REGLES.ordre },
];

/** Règles de contrôle, en pictogrammes : trois en bref (facettes) ou les quatre du hub. Le texte complet reste sur la page « charte ». */
export function ReglesAvis({
  regles = REGLES_COURTES,
}: {
  regles?: ReadonlyArray<RegleAvis>;
} = {}) {
  return (
    <ul className={regles.length === 4 ? "avm-regles avm-regles--4" : "avm-regles"}>
      {regles.map((x) => (
        <li key={x.t}>
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d={x.trait} />
          </svg>
          <p>
            <b>{x.t}</b>
            <span>{x.d}</span>
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Liens de maillage de bas de page (mêmes trois adresses qu'avant la refonte). */
export function VoirAussiFamille({
  liens,
  children,
}: {
  liens: ReadonlyArray<{ href: string; nom: string }>;
  children?: ReactNode;
}) {
  return (
    <section className="p27-sec p27-sec--sable avm-voir" aria-labelledby="av-voir">
      <div className="p27-in">
        <h2 id="av-voir" className="avm-voir-t">
          Voir aussi
        </h2>
        <ul>
          {liens.map((l) => (
            <li key={l.href}>
              <Link href={l.href} prefetch={false}>
                {l.nom}
              </Link>
            </li>
          ))}
        </ul>
        {children}
      </div>
    </section>
  );
}

export const LIENS_AVIS: ReadonlyArray<{ href: string; nom: string }> = [
  { href: "/fr/avis", nom: "Tous les avis clients" },
  { href: "/fr/avis/charte", nom: "Comment nous contrôlons les avis" },
  { href: "/fr/avis/deposer", nom: "Déposer un avis" },
];

/**
 * Dernier écran : déposer un avis (même texte que le hub). Bande mocha et feuille d'avis à remplir : la scène de nuit
 * du socle (une maison) n'est pas reprise ici, les visuels de la famille montrent l'entreprise.
 */
export function AppelFinalFamille() {
  return (
    <section className="p27-sec p27-sec--mocha avm-fin" aria-labelledby="av-fin-t">
      <div className="p27-in">
        <div>
          <h2 id="av-fin-t" className="p27-h p27-h--2 p27-h--large">
            Vous avez vécu une prestation avec <em className="p27-acc">Axion-IA.com</em>&nbsp;?
          </h2>
          <p className="avm-fin-st">
            Partagez votre avis : il est relu avant publication, qu’il soit positif ou critique.
          </p>
          <Link className="p27-btn avm-fin-btn" href="/fr/avis/deposer" prefetch={false}>
            Déposer un avis
          </Link>
        </div>
        <svg
          className="avm-fin-vis"
          viewBox="0 0 320 220"
          width="320"
          height="220"
          aria-hidden="true"
          focusable="false"
        >
          <rect className="avm-v-papier" x="40" y="24" width="240" height="172" rx="22" />
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              className={i < 4 ? "avm-v-etoile" : "avm-v-etoile avm-v-etoile--vide"}
              transform={`translate(${66 + i * 40} 48) scale(1.4)`}
              d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z"
            />
          ))}
          <rect className="avm-v-ligne" x="66" y="108" width="188" height="10" rx="5" />
          <rect className="avm-v-ligne" x="66" y="130" width="150" height="10" rx="5" />
          <rect className="avm-v-ligne" x="66" y="152" width="96" height="10" rx="5" />
          <path className="avm-v-crayon" d="M244 182l44-44 16 16-44 44-22 6z" />
        </svg>
      </div>
    </section>
  );
}

import type { ReactNode } from "react";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import Image from "next/image";
import Link from "next/link";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import type { FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { UnsplashCreditTexte } from "@/components/media/UnsplashCredit";
import { altImageArticle } from "@/lib/image-alt-fr";
import {
  estUrlPhotoUnsplash,
  photoAffichable,
  urlUnsplashLargeur,
} from "@/lib/images/photo-unsplash";
import {
  altIllustrationParCategorie,
  urlIllustrationArticle,
} from "@/lib/seo/illustration-article";
import { rubrique2027, type TeinteBlog } from "@/content/contenu-2027/blog";

/** Clé de la feuille de la famille : `public/refonte/pages/blog.css`. */
export const FEUILLE_BLOG = "blog";

export function Feuille2027() {
  return <FeuillePage2027 cle={FEUILLE_BLOG} />;
}

const MOIS_COURTS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

/** Jour ISO valide (AAAA-MM-JJ) ou null : une date malformée ne fait jamais lever l'affichage. */
export function jourIso(iso: string | null | undefined): string | null {
  const j = (iso ?? "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(j)) return null;
  return Number.isNaN(new Date(`${j}T00:00:00Z`).getTime()) ? null : j;
}

export function dateLongue(iso: string): string {
  const j = jourIso(iso);
  if (!j) return "";
  return new Date(`${j}T00:00:00Z`).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function dateCourte(iso: string): string {
  const j = jourIso(iso);
  if (!j) return "";
  const [a, m, d] = j.split("-");
  return `${Number(d)} ${MOIS_COURTS[Number(m) - 1]} ${a}`;
}

/** Date la plus récente (mise à jour, sinon publication) d'une liste, jour seul. */
export function dateLaPlusRecente(
  articles: ReadonlyArray<{ publieLe: string; majLe?: string | null }>,
): string | null {
  let max = "";
  for (const a of articles) {
    const j = jourIso(a.majLe ?? a.publieLe);
    if (j && j > max) max = j;
  }
  return max || null;
}

/** Ce que les cartes affichent : normalisé depuis l'index, les catégories ou les facettes. */
export interface CarteArticle2027 {
  readonly slug: string;
  readonly titre: string;
  readonly chapo: string;
  readonly publieLe: string;
  readonly majLe?: string | null;
  readonly lecture: string;
  readonly categorySlug: string | null;
  readonly route?: "blog" | "actualites" | "guides";
  /** Faux = affiché mais absent de l'ItemList (articles non indexables des facettes). */
  readonly indexable?: boolean;
  /**
   * Image propre de l'article : tête (Unsplash créditée ou fichier local, `photoDeCarte`), sinon
   * photo créditée de son texte (`illustrerCartes`). Sinon : dessin.
   */
  readonly photo?: PhotoCarte | undefined;
}

export interface PhotoCarte {
  readonly src: string;
  readonly alt: string;
  /** Nom du photographe (texte simple sur la carte) ; `null` pour une image locale. */
  readonly credit: string | null;
  /** Image locale (souvent un schéma avec du texte) : montrée entière, jamais recadrée. */
  readonly entiere?: boolean;
}

/**
 * Fichier propre à un article, sous `/images/articles/` seulement (pas l'ancienne banque d'images),
 * sans `..` ni `%` (remontée de dossier), sans paramètre (`next/image` le refuserait).
 */
const estImageLocale = (src: string) =>
  !src.includes("..") &&
  /^\/images\/articles\/[^?#%\s\\]+\.(?:png|jpe?g|webp|avif|svg)$/i.test(src);

/** Photo d'une carte depuis les champs de la base, ou `undefined` (illustration de rubrique). */
export function photoDeCarte(
  featuredImage: string | null | undefined,
  alt: string | null | undefined,
  titre: string,
  photographerName: string | null | undefined,
  photographerUrl: string | null | undefined,
): PhotoCarte | undefined {
  const local = (featuredImage ?? "").trim();
  if (estImageLocale(local)) {
    return { src: local, alt: altImageArticle(alt, titre, "fr"), credit: null, entiere: true };
  }
  if (!photoAffichable(featuredImage, { nom: photographerName, url: photographerUrl })) {
    return undefined;
  }
  return {
    src: featuredImage as string,
    alt: altImageArticle(alt, titre, "fr"),
    credit: estUrlPhotoUnsplash(featuredImage) ? (photographerName ?? "").trim() : null,
  };
}

export function hrefArticle(a: Pick<CarteArticle2027, "slug" | "route">): string {
  return `/fr/${a.route ?? "blog"}/${a.slug}`;
}

export function teinteDe(categorySlug: string | null | undefined): TeinteBlog {
  return rubrique2027(categorySlug)?.teinte ?? "sable";
}

export function libelleRubrique(categorySlug: string | null | undefined, repli = "Blog"): string {
  return rubrique2027(categorySlug)?.libelle ?? repli;
}

/** Illustration de rubrique : dimensions fixes (CLS = 0), alt vide dans les cartes (le titre porte le lien). */
export function ImageRubrique({
  categorySlug,
  priorite = false,
  decorative = true,
  classe = "bl-ph",
}: {
  categorySlug: string | null | undefined;
  priorite?: boolean;
  decorative?: boolean;
  classe?: string;
}) {
  return (
    <Image
      className={classe}
      src={urlIllustrationArticle(categorySlug)}
      alt={decorative ? "" : altIllustrationParCategorie(categorySlug)}
      width={1200}
      height={675}
      sizes="(max-width: 767px) 90vw, (max-width: 1100px) 45vw, 400px"
      unoptimized
      {...(priorite ? { priority: true } : { loading: "lazy" as const })}
    />
  );
}

/** Photo de carte : servie depuis l'URL Unsplash (largeur adaptée), cadre réservé (CLS = 0). */
export function ImagePhoto({
  photo,
  priorite = false,
  classe = "bl-ph",
}: {
  photo: PhotoCarte;
  priorite?: boolean;
  classe?: string;
}) {
  const unsplash = estUrlPhotoUnsplash(photo.src);
  return (
    <Image
      className={classe}
      src={unsplash ? urlUnsplashLargeur(photo.src, 640) : photo.src}
      alt=""
      width={1200}
      height={675}
      sizes="(max-width: 767px) 90vw, (max-width: 1100px) 45vw, 400px"
      unoptimized={unsplash}
      {...(photo.entiere
        ? {
            // Le cadre (16/9, vignette carrée au téléphone) vient des feuilles de style.
            style: {
              objectFit: "contain" as const,
              background: "var(--color-bg)",
            },
          }
        : {})}
      {...(priorite ? { priority: true } : { loading: "lazy" as const })}
    />
  );
}

export function MetaLecture({ lecture, publieLe }: { lecture: string; publieLe: string }) {
  const j = jourIso(publieLe);
  return (
    <span className="bl-meta">
      {lecture ? <span>{lecture}</span> : null}
      {lecture && j ? (
        <span className="bl-pt" aria-hidden="true">
          ·
        </span>
      ) : null}
      {j ? <time dateTime={j}>{dateCourte(j)}</time> : null}
    </span>
  );
}

/** Carte d'article : image, rubrique, titre (le seul lien utile), chapô, temps de lecture et date. */
export function CarteArticle({
  a,
  titreNiveau = 3,
  priorite = false,
}: {
  a: CarteArticle2027;
  titreNiveau?: 2 | 3;
  priorite?: boolean;
}) {
  const T = `h${titreNiveau}` as "h2" | "h3";
  const href = hrefArticle(a);
  return (
    <article className="bl-card">
      <Link className="bl-img" href={href} prefetch={false} tabIndex={-1} aria-hidden="true">
        {a.photo ? (
          <ImagePhoto photo={a.photo} priorite={priorite} />
        ) : (
          <ImageRubrique categorySlug={a.categorySlug} priorite={priorite} />
        )}
      </Link>
      <div className="bl-txt">
        <p className={`bl-kick bl-tt--${teinteDe(a.categorySlug)}`}>
          {libelleRubrique(a.categorySlug)}
        </p>
        <T className="bl-ct">
          <Link href={href} prefetch={false}>
            {a.titre}
          </Link>
        </T>
        {a.chapo ? <p className="bl-chapo">{a.chapo}</p> : null}
        <MetaLecture lecture={a.lecture} publieLe={a.publieLe} />
        {/* Carte déjà cliquable : crédit en texte simple, sans lien imbriqué. */}
        <UnsplashCreditTexte photographerName={a.photo?.credit} className="bl-credit" />
      </div>
    </article>
  );
}

export function GrilleArticles({
  articles,
  prioriteDuPremier = false,
  id,
}: {
  articles: ReadonlyArray<CarteArticle2027>;
  prioriteDuPremier?: boolean;
  id?: string;
}) {
  return (
    <ul className="bl-grille" id={id}>
      {articles.map((a, i) => (
        <li
          key={`${a.route ?? "blog"}/${a.slug}`}
          data-t={a.titre}
          data-d={jourIso(a.publieLe) ?? ""}
        >
          <CarteArticle a={a} priorite={prioriteDuPremier && i === 0} />
        </li>
      ))}
    </ul>
  );
}

/** Pastilles : de vrais liens (pas de JavaScript), 44 px de haut, défilement horizontal au téléphone. */
export function Pastilles({
  etiquette,
  items,
}: {
  etiquette: string;
  items: ReadonlyArray<{ href: string; libelle: string; teinte?: TeinteBlog; courant?: boolean }>;
}) {
  return (
    <ul className="bl-chips" aria-label={etiquette}>
      {items.map((it) => (
        <li key={it.href}>
          <Link
            className={[
              "bl-chip",
              it.teinte ? `bl-tt--${it.teinte}` : "",
              it.courant ? "bl-on" : "",
            ]
              .filter(Boolean)
              .join(" ")}
            href={it.href}
            prefetch={false}
            aria-current={it.courant ? "page" : undefined}
          >
            {it.teinte ? <span className="bl-pt-c" aria-hidden="true" /> : null}
            {it.libelle}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Rubriques du blog, dans l'ordre du registre de navigation. */
export function pastillesRubriques(
  rubriques: ReadonlyArray<{ slug: string; libelle: string; teinte: TeinteBlog }>,
  courant?: string,
) {
  return rubriques.map((r) => ({
    href: `/fr/blog/categorie/${r.slug}`,
    libelle: r.libelle,
    teinte: r.teinte,
    courant: r.slug === courant,
  }));
}

/**
 * Héros commun : fil d'Ariane visible (+ BreadcrumbList), lien de retour (44 px), un seul H1,
 * « En bref » visible (citation pour les IA), date de mise à jour.
 */
export function Heros2027({
  fond,
  fil,
  titre,
  bref,
  bas,
  droite,
  maj,
  retour = true,
}: {
  fond: FondSection;
  fil: ReadonlyArray<{ nom: string; href: string }>;
  titre: TexteAccent;
  bref: string;
  bas?: ReactNode;
  droite?: ReactNode;
  maj: string | null;
  retour?: boolean;
}) {
  return (
    <section aria-labelledby="hero-heading" className={`p27-sec p27-sec--${fond} bl-hero`}>
      <div className="p27-in">
        <div>
          <FilAriane items={fil} />
          {retour ? (
            <Link className="bl-retour" href="/fr/blog" prefetch={false}>
              ‹ Le blog
            </Link>
          ) : null}
          <Titre niveau={1} texte={titre} id="hero-heading" large />
          <div className="bl-bref">
            <b>En bref</b>
            <p id="axion-direct-answer" data-en-bref>
              {bref}
            </p>
          </div>
          {bas}
          {maj ? (
            <p className="bl-maj">
              Mis à jour le <time dateTime={maj}>{dateLongue(maj)}</time>
            </p>
          ) : null}
        </div>
        {droite ? <div className="bl-visu">{droite}</div> : null}
      </div>
    </section>
  );
}

/** Petit picto de flèche (maquette : « i-arrow »), décoratif. */
export function Fleche() {
  return (
    <svg
      className="bl-ico"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

/** Picto RSS (maquette : « i-rss »), décoratif. */
export function PictoRss() {
  return (
    <svg
      className="bl-ico"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 11a9 9 0 0 1 9 9M4 4a16 16 0 0 1 16 16" />
      <circle cx="5" cy="19" r="1.5" />
    </svg>
  );
}

/** Dernier écran commun : un seul bouton « Réserver un appel » (adresse du registre), jamais de durée. */
export function AppelFinal2027({
  depuis,
  titre = { avant: "Du temps rendu à vos équipes, ", accent: "chez vous", apres: " ? Parlons-en." },
}: {
  depuis: string;
  titre?: TexteAccent;
}) {
  return (
    <BandeauNuit
      titre={titre}
      appui="Un échange, en visio ou par téléphone, gratuit et sans engagement."
    >
      <BoutonAppel depuis={depuis} />
      <Link href="/fr/journee-ia" prefetch={false}>
        Voir la Journée IA
      </Link>
    </BandeauNuit>
  );
}

/**
 * État vide d'une liste d'articles : un encart posé, un titre, une phrase et une sortie vers le blog.
 * Jamais un paragraphe nu. `role="status"` n'est pas posé : le contenu est statique, pas une annonce.
 */
export function EtatVide({
  titre,
  texte,
  lien = true,
}: {
  titre: string;
  texte: string;
  lien?: boolean;
}) {
  return (
    <div className="bl-vide">
      <p className="bl-vide-t">{titre}</p>
      <p className="bl-vide-p">{texte}</p>
      {lien ? (
        <p className="bl-plus">
          <Link className="bl-lien" href="/fr/blog" prefetch={false}>
            <Fleche /> Voir tous les articles du blog
          </Link>
        </p>
      ) : null}
    </div>
  );
}

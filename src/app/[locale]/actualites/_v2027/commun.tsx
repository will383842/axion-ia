import type { ReactNode } from "react";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import Image from "next/image";
import Link from "next/link";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import type { FondSection } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import { estUrlPhotoUnsplash, urlUnsplashLargeur } from "@/lib/images/photo-unsplash";

/** Clé de la feuille de la famille : `public/refonte/pages/actualites-connaissances.css`. */
export const FEUILLE_FAMILLE = "actualites-connaissances";

export function Feuille2027() {
  return <FeuillePage2027 cle={FEUILLE_FAMILLE} />;
}

/**
 * Titre ou extrait venu de la base, prêt à l'affichage : espace insécable devant « : ; ? ! » et à l'intérieur des guillemets,
 * pour qu'un signe ne parte jamais seul en début de ligne. Affichage seulement : le JSON-LD garde le texte d'origine.
 */
export function typoFr(t: string): string {
  return t.replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
}

/** « CYBER », « PRESSE » : un sigle tiré de l'adresse, qui ne dit pas au lecteur où il va. */
const SIGLE_SEUL = /^[A-Z0-9-]{2,16}$/;

/** Titre affiché d'une source : une adresse brute ou un sigle seul laisse la place à l'éditeur, sinon au domaine. */
export function libelleSource(c: { title: string; url: string; publisher?: string }): string {
  const sigle = SIGLE_SEUL.test(c.title.trim());
  if (!sigle && !/^\s*http/i.test(c.title)) return c.title;
  const editeur = c.publisher?.trim();
  if (editeur && !SIGLE_SEUL.test(editeur)) return editeur;
  try {
    return new URL(c.url).hostname.replace(/^www\./, "");
  } catch {
    return c.title;
  }
}

/** « 15 décembre 2026 » (UTC : la même date au build et à la requête). */
export function dateLongue(d: Date | string): string {
  return new Date(d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** « 15 déc. 2026 ». */
export function dateCourte(d: Date | string): string {
  return new Date(d).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Visuel 16/9 à cadre réservé (CLS = 0). Les illustrations de rubrique (`/api/og/article/…`) sont servies telles quelles
 * (`unoptimized`), comme sur la page d'article actuelle ; une photo passe par l'optimiseur d'images.
 */
export function Visuel({
  src,
  alt,
  prioritaire = false,
  tailles,
}: {
  src: string;
  alt: string;
  prioritaire?: boolean;
  tailles: string;
}) {
  // F122 : une photo Unsplash est servie DEPUIS Unsplash (URL fournie par l'API, largeur adaptée),
  // jamais resservie par /_next/image depuis notre domaine.
  const unsplash = estUrlPhotoUnsplash(src);
  return (
    <span className="ac-cadre">
      <Image
        src={unsplash ? urlUnsplashLargeur(src, 800) : src}
        alt={alt}
        fill
        sizes={tailles}
        unoptimized={unsplash || src.startsWith("/api/og/article/")}
        {...(prioritaire ? { loading: "eager" as const, fetchPriority: "high" as const } : {})}
      />
    </span>
  );
}

/**
 * Héros commun des deux listes : fil d'Ariane visible (+ BreadcrumbList), lien de retour de 44 px au téléphone (facultatif : à omettre
 * s'il répète le premier maillon du fil), H1 unique,
 * « En bref » toujours visible (citation pour les IA), puis le bloc de droite (brève à la une, chiffre-clé…).
 */
export function Heros2027({
  fond,
  fil,
  retour,
  titre,
  bref,
  bas,
  droite,
  maj,
}: {
  fond: FondSection;
  fil: ReadonlyArray<{ nom: string; href: string }>;
  retour?: { nom: string; href: string };
  titre: TexteAccent;
  bref: string;
  bas?: ReactNode;
  droite?: ReactNode;
  maj?: ReactNode;
}) {
  return (
    <section aria-labelledby="hero-heading" className={`p27-sec p27-sec--${fond} ac-hero`}>
      <div className="p27-in">
        <div>
          <FilAriane items={fil} />
          {retour ? (
            <Link className="ac-retour" href={`/fr${retour.href}`} prefetch={false}>
              ‹ {retour.nom}
            </Link>
          ) : null}
          <Titre niveau={1} texte={titre} id="hero-heading" large />
          <div className="ac-bref">
            <b>En bref</b>
            <p data-en-bref>{bref}</p>
          </div>
          {bas}
          {maj ? <p className="ac-maj">{maj}</p> : null}
        </div>
        {droite ? <div>{droite}</div> : null}
      </div>
    </section>
  );
}

/** Dernier écran : un seul bouton « Réserver un appel » (adresse du registre), jamais de durée. */
export function AppelFinal2027({
  titre,
  depuis,
  ligne,
  micro = true,
}: {
  titre: TexteAccent;
  depuis: string;
  ligne?: string;
  /** Micro-ligne sous le bouton ; fausse quand la phrase est déjà dans `ligne` (maquette des actualités). */
  micro?: boolean;
}) {
  return (
    <BandeauNuit titre={titre} appui={ligne}>
      <BoutonAppel depuis={depuis} micro={micro} />
      <Link href="/fr/journee-ia" prefetch={false}>
        Voir la Journée IA
      </Link>
      <Link href="/fr/contact" prefetch={false}>
        Une question ? Nous écrire
      </Link>
    </BandeauNuit>
  );
}

/** Trois points de méthode, avec un pictogramme (symboles inline, aucun JavaScript). */
export function Pictos2027({
  items,
}: {
  items: ReadonlyArray<{ titre: string; texte: string; picto: "coche" | "aide" | "balance" }>;
}) {
  const traits: Record<string, string> = {
    coche: "M5 12l4 4 10-10",
    aide: "M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4M12 18h.01",
    balance: "M12 4v16M6 8h12M6 8l-3 7h6l-3-7zm12 0l-3 7h6l-3-7z",
  };
  return (
    <ul className="ac-pict">
      {items.map((p) => (
        <li key={p.titre}>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
          >
            <path d={traits[p.picto]} />
          </svg>
          <div>
            <b>{p.titre}</b>
            <span>{p.texte}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}

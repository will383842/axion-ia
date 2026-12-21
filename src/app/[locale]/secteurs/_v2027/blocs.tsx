/**
 * Blocs communs au hub et à la fiche secteur v2027 : composants SERVEUR, balisage et classes des maquettes
 * (27-secteurs/maquette-secteurs.html, maquette-secteur.html). Les adresses sont écrites avec `/fr`.
 */
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";

import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE, MICRO_LIGNE, type Secteur2027 } from "./contenu-2027";
import { Fleche, Icone } from "./icones";
import { T } from "./typo";

const IMG = "/refonte/secteurs";

export const urlSecteur = (slug: string): string => `/fr/secteurs/${slug}`;

/** Photo de secteur (webp 96, 640 ou 1200 px de large, ratio 8:5 conservé). */
export function PhotoSecteur({
  slug,
  taille,
  sizes,
  alt = "",
  haute = false,
}: {
  slug: string;
  taille: 640 | 1200;
  sizes: string;
  alt?: string;
  haute?: boolean;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fichiers statiques de public/, dimensions fixes, CLS 0
    <img
      src={`${IMG}/${slug}-${taille}.webp`}
      srcSet={`${IMG}/${slug}-640.webp 640w, ${IMG}/${slug}-1200.webp 1200w`}
      sizes={sizes}
      width={taille}
      height={taille === 640 ? 400 : 750}
      alt={alt}
      decoding="async"
      {...(haute ? { fetchPriority: "high" as const } : { loading: "lazy" as const })}
    />
  );
}

export function Vignette({ slug }: { slug: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- vignette statique de public/
    <img
      src={`${IMG}/${slug}-96.webp`}
      width={96}
      height={96}
      alt=""
      loading="lazy"
      decoding="async"
      style={{ width: 44, height: 44 }}
    />
  );
}

/** Titre de section : le mot d'accent est en `<em class="acc">` (un seul par titre). */
export function H2({
  id,
  avant,
  accent,
  apres,
}: {
  id: string;
  avant?: string;
  accent: string;
  apres?: string;
}) {
  return (
    <h2 className="h2" id={id}>
      {avant ? <T>{avant}</T> : null}
      <em className="acc">{accent}</em>
      {apres ? <T>{apres}</T> : null}
    </h2>
  );
}

export function FilAriane({ items }: { items: ReadonlyArray<{ href?: string; nom: string }> }) {
  return (
    <nav aria-label="Fil d’Ariane">
      <ol className={`sc-fil${items.length > 3 ? "long" : ""}`}>
        {items.map((it) => (
          <li key={it.nom}>
            {it.href ? (
              <Link href={it.href} prefetch={false}>
                {it.nom}
              </Link>
            ) : (
              <span aria-current="page">{it.nom}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Bouton plein « Réserver un appel » (adresse d'appel du socle, avec l'origine `depuis`). */
export function BoutonPlein({ depuis, clair = false }: { depuis: string; clair?: boolean }) {
  return (
    <BoutonAppel depuis={depuis} classe={clair ? "btn-p clair" : "btn-p"} fleche={<Fleche />} />
  );
}

export const Micro = () => <p className="sc-micro">{MICRO_LIGNE}</p>;

/** Carte de tâche (« Avant » replié au téléphone, « Avec l'IA » toujours visible). */
export function CarteTache({
  rang,
  icone,
  surtitre,
  numero,
  titre,
  avant,
  apres,
}: {
  rang: number;
  icone: string;
  surtitre?: string;
  numero?: number;
  titre: string;
  avant: string;
  apres: string;
}) {
  return (
    <li className={`sc-k k-${"abcde"[rang % 5]}`}>
      <span className="t">
        <i className="tt-mocha">
          <Icone id={icone} />
        </i>
        {surtitre ? <T>{surtitre}</T> : null}
        {numero ? (
          <span className="tn" data-l="Tâche" aria-hidden="true">
            {numero}
          </span>
        ) : null}
      </span>
      <h3>
        <T>{titre}</T>
      </h3>
      <details className="av sc-plus" data-m>
        <summary>Avant</summary>
        <p>
          <T>{avant}</T>
        </p>
      </details>
      <p className="ap">
        <b>Avec l’IA</b>
        {" "}
        <span>
          <T>{apres}</T>
        </span>
      </p>
    </li>
  );
}

/** Bulles décoratives de la FAQ (colonne gauche dès 1 100 px). */
export function BullesFaq() {
  return (
    <div className="sc-qv" aria-hidden="true">
      <svg viewBox="0 0 240 180" focusable="false">
        <rect x="14" y="14" width="150" height="86" rx="18" fill="var(--color-pep-safran)" />
        <path d="M44 100l-6 30 36-30z" fill="var(--color-pep-safran)" />
        <rect x="34" y="40" width="96" height="10" rx="5" fill="var(--color-ink)" opacity=".5" />
        <rect x="34" y="62" width="64" height="10" rx="5" fill="var(--color-ink)" opacity=".3" />
        <rect
          x="86"
          y="82"
          width="140"
          height="80"
          rx="18"
          fill="var(--color-terracotta-on-mocha)"
        />
        <path d="M196 162l8 12 4-12z" fill="var(--color-terracotta-on-mocha)" />
        <circle cx="156" cy="122" r="6" fill="var(--color-ink)" opacity=".55" />
        <circle cx="176" cy="122" r="6" fill="var(--color-ink)" opacity=".55" />
        <circle cx="196" cy="122" r="6" fill="var(--color-ink)" opacity=".55" />
      </svg>
    </div>
  );
}

/** Accordéon de questions : `<details name="faq">`, la première ouverte, les autres repliées au téléphone. */
export function QuestionsReponses({
  questions,
}: {
  questions: ReadonlyArray<{ q: string; r: string }>;
}) {
  return (
    <div className="sc-qr">
      {questions.map((x, i) => (
        <details key={x.q} name="faq" {...(i === 0 ? { open: true } : { "data-m": "" })}>
          <summary>
            <span>
              <T>{x.q}</T>
            </span>
          </summary>
          <div className="rep">
            <p>
              <T>{x.r}</T>
            </p>
          </div>
        </details>
      ))}
    </div>
  );
}

/** Mention de production (A12) : rédaction, responsabilité, date, lien « Qui est derrière ». */
export function Prod({ statut = false }: { statut?: boolean }) {
  return (
    <p className="sc-maj">
      Rédigé par l’équipe <span className="nw">Axion-IA.com</span> avec l’aide d’une IA, sous la
      responsabilité de Williams Jullin, fondateur. Mis à jour le{" "}
      <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.{" "}
      <Link href="/fr/equipe/williams" prefetch={false}>
        Qui est derrière
      </Link>
      {statut ? (
        <>
          {" "}
          Les collaborateurs d’<span className="nw">Axion-IA.com</span> exercent sous leur propre
          statut professionnel.
        </>
      ) : null}
    </p>
  );
}

/** Crédits Unsplash (CGU : attribution visible). */
export function Credits({ secteurs }: { secteurs: readonly Secteur2027[] }) {
  return (
    <details className="sc-cred">
      <summary>Crédits photos (Unsplash)</summary>
      <ul>
        {secteurs.map((s) => (
          <li key={s.slug}>
            <a href={s.credit.url} rel="nofollow noopener" target="_blank">
              {s.credit.nom}, {s.label}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** Dernier écran : appel, « Nous écrire », scène de nuit. */
export function AppelNuit({ depuis }: { depuis: string }) {
  return (
    <section className="nuit" id="appel-final" aria-labelledby="t-final">
      <div className="in">
        <h2 className="h2" id="t-final">
          Des heures rendues dans votre <em className="acc">métier</em>
          {"\u202f"}? <span className="nw">Parlons-en</span>.
        </h2>
        <p className="st">{MICRO_LIGNE}</p>
        <div className="actions">
          <BoutonPlein depuis={depuis} clair />
          <Link className="l lien-f" href="/fr/contact" prefetch={false}>
            Une question{"\u00a0"}? Nous écrire
          </Link>
        </div>
      </div>
      <picture>
        <source media="(max-width:767px)" srcSet={`${IMG}/nuit-m.svg`} width="390" height="180" />
        <img
          className="fen"
          src={`${IMG}/nuit-d.svg`}
          alt=""
          width="1440"
          height="300"
          loading="lazy"
          decoding="async"
        />
      </picture>
    </section>
  );
}

/** Barre « Réserver un appel » collée au pouce (téléphone). */
export function BarreCollee({ depuis }: { depuis: string }) {
  return (
    <div className="sc-coll" id="sc-coll">
      <BoutonPlein depuis={depuis} />
    </div>
  );
}

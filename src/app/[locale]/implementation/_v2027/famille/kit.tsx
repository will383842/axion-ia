/**
 * Famille « Implémentation, sous-pages » (v2027, grille qualité du 22/12) : pièces communes aux douze pages
 * (`/implementation/<brique>`, `par-fonction`, `par-fonction/<slug>`, `par-techno`). Chaque page garde SON corps
 * (`<route>/_v2027/Corps.tsx`), SON visuel et SA feuille (`public/refonte/pages/implementation-<page>.css`) ; ici,
 * seulement ce qui doit rester identique d'une page à l'autre : titre du héros, bouton, « En bref », FAQ, fin.
 * Vocabulaire du socle (`p27-*`) + préfixe `imp-` (feuille `implementation-famille.css`). Serveur seulement,
 * aucun JavaScript client. Aucun texte nouveau : tout vient de `contenu-2027.ts` et `contenu-briques-2027.ts`.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { Faq, type QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { DATE_MAJ_ISO, DATE_MAJ_LISIBLE, MENTION_REDACTION, MICRO_APPEL } from "../contenu-2027";
import { Picto } from "../pictos";

export interface TexteTitre {
  avant?: string;
  accent: string;
  apres?: string;
}

/** Les deux feuilles d'une page de la famille : la base commune, puis celle de la page. */
export function FeuillesImp({ page }: { page: string }) {
  return (
    <>
      <FeuillePage2027 cle="implementation-famille" />
      <FeuillePage2027 cle={`implementation-${page}`} />
    </>
  );
}

/** Trait dessiné à la main sous le mot d'accent. */
function Soul() {
  return (
    <svg className="imp-soul-t" viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M3 9C30 3 60 12 100 6S170 4 197 8"
        fill="none"
        strokeWidth="3"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

/** H1 du héros : `id="hero-heading"` (lu par le `speakable` du JSON-LD), mot d'accent souligné à la main. */
export function TitreHero({ texte }: { texte: TexteTitre }) {
  // Une ponctuation collée au mot d'accent reste sur sa ligne (sinon la virgule part seule à la ligne suivante).
  // Espace insécable devant « : » (typographie française) : le deux-points ne commence jamais une ligne.
  const ins = (x: string | undefined) => (x ?? "").replace(/ ([:;!?])/g, "\u00a0$1");
  const colle = /^[,.;!?…]+/.exec(texte.apres ?? "")?.[0] ?? "";
  return (
    <h1 className="p27-h p27-h--1 imp-h1" id="hero-heading">
      {ins(texte.avant)}
      <span className="imp-nb">
        <span className="imp-soul">
          <em className="p27-acc">{texte.accent}</em>
          <Soul />
        </span>
        {colle}
      </span>
      {ins((texte.apres ?? "").slice(colle.length))}
    </h1>
  );
}

/**
 * Premier écran : deux zones (texte, visuel). `sens="visuel-gauche"` inverse à l'ordinateur ; au téléphone l'ordre est
 * titre, bouton, visuel (le visuel est recadré par la feuille de la page). Un seul bouton principal.
 */
export function HeroImp({
  fil,
  titre,
  appui,
  depuis,
  visuel,
  sens = "visuel-droite",
  secondaire,
}: {
  fil: ReadonlyArray<{ nom: string; href: string }>;
  titre: TexteTitre;
  appui: string;
  depuis: string;
  visuel: ReactNode;
  sens?: "visuel-droite" | "visuel-gauche";
  secondaire?: { href: string; libelle: string };
}) {
  return (
    <section className={`imp-hero imp-hero--${sens}`} aria-labelledby="hero-heading">
      <div className="p27-in">
        <FilAriane items={fil} />
        <div className="imp-hero-g">
          <div className="imp-hero-t">
            <TitreHero texte={titre} />
            <p className="imp-appui">{appui}</p>
            <div className="imp-act">
              <BoutonAppel depuis={depuis} />
              {secondaire ? (
                <a className="imp-sec" href={secondaire.href}>
                  {secondaire.libelle}
                </a>
              ) : null}
            </div>
            <p className="p27-micro imp-micro">{MICRO_APPEL}</p>
          </div>
          <div className="imp-hero-v">{visuel}</div>
        </div>
      </div>
    </section>
  );
}

/** « En bref » : la réponse directe de la page (GEO, `speakable`), en étiquette posée de biais sous le héros. */
export function EnBref({ texte }: { texte: string }) {
  return (
    <div className="imp-bref">
      <div className="p27-in">
        <p className="imp-bref-c">
          <b className="imp-bref-e">En bref</b>
          <span data-en-bref>{texte}</span>
        </p>
      </div>
    </div>
  );
}

const JETON = {
  ivoire: "var(--color-bg)",
  sable: "var(--color-sand)",
  peche: "var(--color-pep-peche)",
  safran: "var(--color-pep-safran)",
  mocha: "var(--color-mocha)",
  brique: "var(--color-terracotta-deep)",
  encre: "var(--color-ink)",
} as const;
export type FondImp = keyof typeof JETON;

const FORMES = {
  vague: "M0 0h1440v22c-180 34-380 34-600 10S380-6 0 30z",
  biais: "M0 0h1440v8L0 56z",
  arche: "M0 0h1440v56C1080 8 360 8 0 56z",
} as const;

/** Raccord entre deux bandes : vague, biais ou arche à la place d'un trait droit. Décoratif. */
export function Raccord({
  de,
  vers,
  forme = "vague",
}: {
  de: FondImp;
  vers: FondImp;
  forme?: keyof typeof FORMES;
}) {
  return (
    <div className="imp-raccord" style={{ background: JETON[vers] }} aria-hidden="true">
      <svg viewBox="0 0 1440 56" preserveAspectRatio="none" focusable="false">
        <path d={FORMES[forme]} style={{ fill: JETON[de] }} />
      </svg>
    </div>
  );
}

export interface Benefice {
  titre: string;
  texte: string;
  public: string;
  icone: string;
}

/**
 * Bénéfices ou tâches en cartes. `variante` change la composition (chaque page prend la sienne) :
 * `bento` (une grande, deux petites), `eventail` (cartes inclinées qui se chevauchent), `numeros` (grands chiffres),
 * `rangs` (lignes larges, pictogramme en marge).
 */
export function CartesImp({
  items,
  variante,
  classe,
}: {
  items: ReadonlyArray<Benefice>;
  variante: "bento" | "eventail" | "numeros" | "rangs";
  classe?: string;
}) {
  return (
    <ul className={`imp-cartes imp-cartes--${variante}${classe ? ` ${classe}` : ""}`}>
      {items.map((t, i) => (
        <li key={t.titre} className="imp-carte">
          <span className="imp-carte-n" aria-hidden="true">
            {String(i + 1).padStart(2, "0")}
          </span>
          <span className="imp-carte-p" aria-hidden="true">
            <Picto nom={t.icone} />
          </span>
          <h3>{t.titre}</h3>
          <p>{t.texte}</p>
          <span className="imp-carte-q">{t.public}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Étapes numérotées (visibles : elles portent le HowTo et l'ItemList de la page). `variante` :
 * `frise` (ligne et jalons), `escalier` (marches qui montent), `serpentin` (zigzag), `piles` (cartes empilées de biais).
 */
export function EtapesImp({
  etapes,
  variante,
}: {
  etapes: ReadonlyArray<{ titre: string; texte: string }>;
  variante: "frise" | "escalier" | "serpentin" | "piles";
}) {
  return (
    <ol className={`imp-etapes imp-etapes--${variante}`}>
      {etapes.map((e, i) => (
        <li key={e.titre}>
          <b aria-hidden="true">{i + 1}</b>
          <h3>{e.titre}</h3>
          <p>{e.texte}</p>
        </li>
      ))}
    </ol>
  );
}

/** FAQ : titre et bulle à gauche, questions à droite. FAQ visible = FAQPage (même liste, `Faq` du socle). */
export function FaqImp({
  id,
  titre,
  questions,
  apresDerniere,
}: {
  id: string;
  titre: TexteTitre;
  questions: ReadonlyArray<QuestionFaq>;
  apresDerniere?: ReactNode;
}) {
  return (
    <section className="p27-sec imp-faq" id="questions" aria-labelledby="t-faq">
      <div className="p27-in imp-faq-g">
        <div className="imp-faq-t">
          <Titre niveau={2} large id="t-faq" texte={titre} />
          <svg className="imp-faq-b" viewBox="0 0 120 120" aria-hidden="true" focusable="false">
            <path
              d="M18 20h84a8 8 0 0 1 8 8v50a8 8 0 0 1-8 8H68l-24 22V86H18a8 8 0 0 1-8-8V28a8 8 0 0 1 8-8z"
              style={{ fill: "var(--color-terracotta)" }}
            />
            <path
              d="M45 42c0-9 7-15 15-15s15 6 15 14c0 11-15 12-15 24"
              fill="none"
              strokeWidth="10"
              strokeLinecap="round"
              style={{ stroke: "var(--color-paper)" }}
            />
            <circle cx="60" cy="76" r="5.5" style={{ fill: "var(--color-paper)" }} />
          </svg>
        </div>
        <div>
          <Faq id={id} questions={questions} premiereOuverte />
          {apresDerniere}
        </div>
      </div>
    </section>
  );
}

/** Pages voisines en pastilles (maillage interne de la famille, dans le HTML servi). */
export function VoisinesImp({
  titre,
  etiquette,
  liens,
  tous,
}: {
  titre: TexteTitre;
  etiquette: string;
  liens: ReadonlyArray<{ href: string; nom: string; icone?: string }>;
  tous: { href: string; nom: string };
}) {
  return (
    <section className="p27-sec p27-sec--sable imp-voisines" id="voisines" aria-labelledby="t-v">
      <div className="p27-in">
        <Titre niveau={2} large id="t-v" texte={titre} />
        <nav aria-label={etiquette}>
          {liens.map((l) => (
            <Link key={l.href} href={l.href} prefetch={false}>
              {l.icone ? <Picto nom={l.icone} /> : null}
              {l.nom}
            </Link>
          ))}
          <Link className="imp-tous" href={tous.href} prefetch={false}>
            {tous.nom}
            <Picto nom="i-arrow" />
          </Link>
        </nav>
      </div>
    </section>
  );
}

/** Appel final commun au site (scène de nuit du socle), puis mention de rédaction et date de mise à jour. */
export function FinImp({
  titre,
  depuis,
  liens,
}: {
  titre: TexteTitre;
  depuis: string;
  liens?: ReadonlyArray<{ href: string; libelle: string }>;
}) {
  return (
    <>
      <BandeauNuit titre={titre} appui={`Parlons-en. ${MICRO_APPEL}`} classe="imp-fin">
        <BoutonAppel depuis={depuis} classe="p27-btn imp-btn-clair" />
        <Link href="/fr/contact" prefetch={false}>
          Une question ? Nous écrire
        </Link>
        {liens ? (
          <nav className="imp-fin-l" aria-label="Pour aller plus loin">
            {liens.map((l) => (
              <Link key={l.href} href={l.href} prefetch={false}>
                {l.libelle}
              </Link>
            ))}
          </nav>
        ) : null}
      </BandeauNuit>
      <p className="imp-maj">
        {MENTION_REDACTION} Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>{" "}
        <span className="imp-maj-qui">
          {"· "}
          <Link href="/fr/equipe/williams" prefetch={false}>
            Qui est derrière
          </Link>
        </span>
      </p>
    </>
  );
}

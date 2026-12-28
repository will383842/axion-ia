import Link from "next/link";
import { classeEvenementAppel, repereAppel } from "@/lib/appel/evenement-appel";
import type { ReactNode } from "react";
import { buildFaqJsonLd } from "@/lib/seo";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { RDV } from "@/components/nav/v2027/nav-registre";
import type { QuestionFaq } from "@/components/pages-2027/socle/Faq";
import { PliTel } from "@/components/pages-2027/offres/PliTel";
import type { TexteAccent } from "@/components/pages-2027/socle/texte";
import {
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  LIEN_DEVIS,
  MENTION_REDACTION,
  MICRO_APPEL,
  NOM_VISUEL_HERO,
  VISUEL_NUIT_D,
  VISUEL_NUIT_M,
} from "./contenu-2027";
import { Picto } from "./pictos";

/**
 * Éléments communs aux deux corps (hub et fonction), au vocabulaire de la maquette du 19/12 :
 * `band`, `in`, `h1`, `h2`, `acc`, `btn-p`, `nuit`. Serveur seulement, aucun JavaScript client.
 */

/** Titre : le mot d'accent est en Fraunces italique. `soul` = trait ondulé sous le mot (H1 du héros). */
export function TitreMp({
  niveau,
  texte,
  id,
  large = false,
  soul = false,
  extra,
}: {
  niveau: 1 | 2;
  texte: Exclude<TexteAccent, string>;
  id: string;
  large?: boolean;
  soul?: boolean;
  extra?: string;
}) {
  const Balise = niveau === 1 ? "h1" : "h2";
  const classe = `${niveau === 1 ? "h1" : `h2${large ? " large" : ""}`}${extra ? ` ${extra}` : ""}`;
  const accent = <em className="acc">{texte.accent}</em>;
  return (
    <Balise className={classe} id={id}>
      {texte.avant}
      {soul ? (
        <span className="soul">
          {accent}
          <svg viewBox="0 0 200 14" preserveAspectRatio="none" aria-hidden="true">
            <path
              d="M3 9C30 3 60 12 100 6S170 4 197 8"
              strokeWidth="3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </span>
      ) : (
        accent
      )}
      {texte.apres}
    </Balise>
  );
}

export function Bande({
  id,
  etiquette,
  fond,
  classeIn,
  children,
}: {
  id: string;
  etiquette: string;
  fond?: "peche" | "mocha" | "safran" | "sable";
  classeIn?: string;
  children: ReactNode;
}) {
  return (
    <section className={`band${fond ? ` ${fond}` : ""}`} id={id} aria-labelledby={etiquette}>
      <div className={`in${classeIn ? ` ${classeIn}` : ""}`}>{children}</div>
    </section>
  );
}

/** Bouton « Réserver un appel » : adresse et libellé du registre ; micro-ligne de la maquette. */
export function BoutonAppelMp({
  depuis,
  clair = false,
  micro = false,
}: {
  depuis: string;
  clair?: boolean;
  micro?: boolean;
}) {
  return (
    <>
      <Link
        className={`${clair ? "btn-p clair" : "btn-p"} ${classeEvenementAppel(repereAppel(depuis))}`.trim()}
        href={`/fr${RDV.href}`}
        prefetch={false}
      >
        {RDV.fr}
        <Picto nom="i-arrow" />
      </Link>
      {micro ? <p className="micro">{MICRO_APPEL}</p> : null}
    </>
  );
}

/** Illustration du héros (carte de la famille), décorative. */
export function VisuelHero({ children }: { children?: ReactNode }) {
  return (
    <figure className="h2l-vis" aria-hidden={children ? undefined : "true"}>
      <img
        src={NOM_VISUEL_HERO}
        alt=""
        aria-hidden="true"
        width={480}
        height={320}
        decoding="async"
        fetchPriority="high"
      />
      {children}
    </figure>
  );
}

/** Appel final illustré : titre, phrase, bouton, « Nous écrire », illustration de nuit. */
export function AppelFinal({
  titre,
  depuis,
  liens,
}: {
  titre: Exclude<TexteAccent, string>;
  depuis: string;
  liens?: ReadonlyArray<{ href: string; libelle: string }>;
}) {
  return (
    <section className="nuit" id="appel-final" aria-labelledby="t-fin">
      <div className="in">
        <TitreMp niveau={2} id="t-fin" texte={titre} />
        <p className="st">Parlons-en. {MICRO_APPEL}</p>
        <div className="actions">
          <BoutonAppelMp depuis={depuis} clair />
          <Link className="l lien-f" href="/fr/contact" prefetch={false}>
            Une question ? Nous écrire
          </Link>
        </div>
        {liens ? (
          <nav className="liens" aria-label="Pour aller plus loin">
            {liens.map((l) => (
              <Link key={l.href} href={l.href} prefetch={false}>
                {l.libelle}
              </Link>
            ))}
          </nav>
        ) : null}
      </div>
      <picture>
        <source media="(max-width:767px)" srcSet={VISUEL_NUIT_M} width={390} height={200} />
        <img
          className="fen"
          src={VISUEL_NUIT_D}
          alt=""
          width={1440}
          height={300}
          loading="lazy"
          decoding="async"
        />
      </picture>
    </section>
  );
}

/** Mention de rédaction (IA) + date de mise à jour. */
export function Maj() {
  return (
    <p className="mp-maj">
      {MENTION_REDACTION} Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>{" "}
      <span aria-hidden="true">·</span>{" "}
      <Link href="/fr/equipe/williams" prefetch={false}>
        Qui est derrière
      </Link>
    </p>
  );
}

/** Bulle « ? » décorative à gauche de la FAQ. */
export function BulleQuestion() {
  return (
    <div className="mp-qv" aria-hidden="true">
      <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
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
  );
}

/**
 * FAQ visible = FAQPage (même liste). `<details name>` natif. `lienDevis` : dans la dernière réponse, les mots
 * « demande de devis » deviennent un lien (le JSON-LD garde le texte seul).
 */
export function FaqMp({
  id,
  questions,
  lienDevis = false,
  enPlus = [],
}: {
  id: string;
  questions: ReadonlyArray<QuestionFaq>;
  lienDevis?: boolean;
  /** Questions affichées plus bas par `FaqRetrouvee` : ajoutées au MÊME FAQPage, jamais affichées ici. */
  enPlus?: ReadonlyArray<QuestionFaq>;
}) {
  const VISIBLES = 1;
  const dernier = questions.length - 1;
  const item = (x: QuestionFaq, i: number) => {
    const morceaux = lienDevis && i === dernier ? x.r.split(LIEN_DEVIS.libelle) : [x.r];
    return (
      <details key={x.q} name={id} open={i === 0 || undefined}>
        <summary data-faq-q>{x.q}</summary>
        <p data-faq-a>
          {morceaux.length === 2 ? (
            <>
              {morceaux[0]}
              <Link className="lien-f" href={LIEN_DEVIS.href} prefetch={false}>
                {LIEN_DEVIS.libelle}
              </Link>
              {morceaux[1]}
            </>
          ) : (
            x.r
          )}
        </p>
      </details>
    );
  };
  return (
    <>
      <div className="mp-faq" id={id}>
        {questions.slice(0, VISIBLES).map((x, i) => item(x, i))}
        {questions.length > VISIBLES ? (
          <PliTel libelle="Autres questions">
            {questions.slice(VISIBLES).map((x, i) => item(x, i + VISIBLES))}
          </PliTel>
        ) : null}
      </div>
      <JsonLd
        graphe={[
          buildFaqJsonLd({
            items: [...questions, ...enPlus].map((x) => ({ question: x.q, answer: x.r })),
          }),
        ]}
      />
    </>
  );
}

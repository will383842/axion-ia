/**
 * Pièces communes des pages d'Audit IA v2027 (serveur seulement), au balisage de la MAQUETTE (classes `fm-*`, `au-*`,
 * `nuit`) : fil d'Ariane, appel, FAQ repliable, ligne de mise à jour, appel final de nuit.
 */
import Link from "next/link";
import { classeEvenementAppel, repereAppel } from "@/lib/appel/evenement-appel";
import type { ReactNode } from "react";

import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildFaqJsonLd } from "@/lib/seo";

export const DATE_MAJ_ISO = "2026-12-19";
export const DATE_MAJ_LISIBLE = "19 décembre 2026";
export const ECHANGE_GRATUIT = "Un échange, en visio ou par téléphone, gratuit et sans engagement.";

export function Fleche() {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24">
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Fil({ items }: { items: ReadonlyArray<{ nom: string; href: string }> }) {
  return <FilAriane items={items} classe="fm-fil" />;
}

/** « Réserver un appel » + formule de la maquette. */
export function Appel({ depuis }: { depuis: string }) {
  return (
    <div className="fm-act">
      <Link
        className={`btn-p ${classeEvenementAppel(repereAppel(depuis))}`.trim()}
        href="/fr/appel"
        prefetch={false}
      >
        Réserver un appel <Fleche />
      </Link>
      <p className="micro">{ECHANGE_GRATUIT}</p>
    </div>
  );
}

/** « En bref » : repliable, ouvert à l'ordinateur par la feuille de la page (sans JavaScript). */
export function EnBref({ titre, texte }: { titre: string; texte: string }) {
  return (
    <div className="fm-plus fm-bref">
      <details data-ouvert-ordi="">
        <summary>{titre}</summary>
        <p data-en-bref="">{texte}</p>
      </details>
    </div>
  );
}

export function Maj() {
  return (
    <p className="fm-maj">
      Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time> ·{" "}
      <Link href="/fr/equipe/williams" prefetch={false}>
        Williams Jullin
      </Link>
      , fondateur d’Axion-IA.com
    </p>
  );
}

/** FAQ visible = FAQPage (même liste). */
/** Espace fine insécable devant « ? » (maquette). */
const fine = (t: string) => t.replace(/ \?/g, "\u202f?");

export function FaqMq({
  questions: brutes,
  variante = "fm-faq",
  plie = false,
  jsonLd = true,
  enPlus = [],
}: {
  questions: ReadonlyArray<{ q: string; r: string }>;
  variante?: "fm-faq" | "qs";
  /** Au téléphone (≤ 599 px), les questions au-delà de la troisième sont repliées (« Plus de questions »), sans JavaScript. */
  plie?: boolean;
  /** `false` si la page porte déjà son FAQPage (même liste). */
  jsonLd?: boolean;
  /** Questions affichées plus bas par `FaqRetrouvee` : ajoutées au MÊME FAQPage, jamais affichées ici. */
  enPlus?: ReadonlyArray<{ q: string; r: string }>;
}) {
  const questions = brutes.map((x) => ({ q: fine(x.q), r: fine(x.r) }));
  const ligne = (x: { q: string; r: string }) =>
    variante === "qs" ? (
      <details key={x.q} name="faq">
        <summary data-faq-q="">
          <span>{x.q}</span>
        </summary>
        <p className="reponse" data-faq-a="">
          {x.r}
        </p>
      </details>
    ) : (
      <details key={x.q} name="faq">
        <summary data-faq-q="">{x.q}</summary>
        <p data-faq-a="">{x.r}</p>
      </details>
    );
  const debut = plie ? questions.slice(0, 3) : questions;
  const suite = plie ? questions.slice(3) : [];
  return (
    <>
      <div className={variante}>
        {debut.map(ligne)}
        {suite.length > 0 ? (
          <details className="tel-plus">
            <summary>Plus de questions</summary>
            {suite.map(ligne)}
          </details>
        ) : null}
      </div>
      {jsonLd ? (
        <JsonLd
          graphe={[
            buildFaqJsonLd({
              items: [...questions, ...enPlus].map((x) => ({ question: x.q, answer: x.r })),
            }),
          ]}
        />
      ) : null}
    </>
  );
}

/** Appel final : scène de nuit (maquette : section `nuit`, bouton clair, « Nous écrire », liens, fenêtre SVG). */
export function Nuit({
  titre,
  liens,
  depuis,
  dossier = "audit",
}: {
  titre: ReactNode;
  liens: ReadonlyArray<{ nom: string; href: string }>;
  depuis: string;
  dossier?: "audit" | "formations" | "coaching";
}) {
  const DOSSIER_VISUELS = `/refonte/pages/${dossier}`;
  return (
    <section className="nuit" id="appel-final" aria-labelledby="t-fin">
      <div className="in">
        <h2 className="h2" id="t-fin">
          {titre}
        </h2>
        <p className="st">Parlons-en. {ECHANGE_GRATUIT}</p>
        <div className="actions">
          <Link
            className={`btn-p clair ${classeEvenementAppel(repereAppel(depuis))}`.trim()}
            href="/fr/appel"
            prefetch={false}
          >
            Réserver un appel <Fleche />
          </Link>
          <Link className="l lien-f" href="/fr/contact" prefetch={false}>
            Une question ? Nous écrire
          </Link>
        </div>
        <nav className="liens" aria-label="Pour aller plus loin">
          {liens.map((l) => (
            <Link key={l.href} href={l.href} prefetch={false}>
              {l.nom}
            </Link>
          ))}
        </nav>
      </div>
      <picture>
        <source
          media="(max-width:767px)"
          srcSet={`${DOSSIER_VISUELS}/nuit-m.svg`}
          width="390"
          height="200"
        />
        <img
          className="fen"
          src={`${DOSSIER_VISUELS}/nuit-d.svg`}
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

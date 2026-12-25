/**
 * Tarifs, corps v2027 : composant SERVEUR, aucun JavaScript client (aucun « use client » ici ni en dessous).
 * Rendu seulement si `pageNouvelle("tarifs", locale)` (aperçu admin, ou clé à « nouvelle »).
 *
 * Décision de Will (19/12/2026) : la MAQUETTE `23-tarifs-a-propos/maquette-tarifs.html` fait référence, la page codée
 * la reproduit à l'identique, à 1 440 et à 390 px. Le balisage et les noms de classes sont ceux de la maquette ; la
 * feuille `public/refonte/pages/tarifs.css` est celle de la maquette, sous `.p27` (fichier statique, `FeuillePage2027`).
 * Ce qui diffère (liste commentée dans la PR) : chiffres non sourcés, mots interdits, FAQ et JSON-LD inchangés,
 * règle de remboursement lue dans `journee-ia-commun.ts`.
 *
 * Six prestations à égalité : même carte, même taille, même corps pour le prix. Le montant de la Journée IA et la
 * règle de remboursement sont lus dans `pricing.ts` et `journee-ia-commun.ts` (voir `contenu-2027.ts`).
 * Sans JavaScript : « En bref » replié au téléphone (`<details>`), ouvert à l'ordinateur (`::details-content`) ;
 * « Voir les autres questions » = case à cocher + étiquette (CSS seul).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { BlocBrasDroit } from "@/components/pages-2027/socle/BlocBrasDroit";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { CONDITION_GARANTIE, REGLE_REMBOURSEMENT } from "@/content/journee-ia-commun";
import { buildFaqJsonLd } from "@/lib/seo";

import {
  APPEL_FINAL,
  APPUI,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  EN_BREF_TITRE,
  ETAPES,
  FAQ,
  FAQ_TITRE,
  FIL,
  H1,
  LIEN_CGV,
  MICRO_APPEL,
  NOTE_HT,
  PRESTATIONS,
  SIGNATURE_FAQ,
  TITRE_ETAPES,
  TITRE_PRESTATIONS,
  type IconePrestation,
  type Prestation,
} from "./contenu-2027";
import { jsonLdTarifs2027 } from "./jsonld-2027";

const TRAIT = {
  viewBox: "0 0 24 24",
  "aria-hidden": true,
  focusable: false,
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Les six pictos de la maquette (mêmes tracés). */
const ICONES: Record<IconePrestation, ReactNode> = {
  journee: (
    <svg {...TRAIT}>
      <path d="M4 20.5V8.5l8-5 8 5v12" />
      <path d="M9.5 20.5v-6h5v6" />
    </svg>
  ),
  formations: (
    <svg {...TRAIT}>
      <circle cx="8" cy="8" r="2.6" />
      <circle cx="16.5" cy="9" r="2.2" />
      <path d="M3.5 19c0-3.6 2.2-5.6 4.5-5.6s4.5 2 4.5 5.6M13.5 14.2c.9-.4 1.7-.5 2.4-.4 2.3.3 3.6 2.2 3.6 5.2" />
    </svg>
  ),
  audit: (
    <svg {...TRAIT}>
      <circle cx="10.5" cy="10.5" r="6" />
      <path d="M15 15l5 5" />
      <path d="M8 10.5l2 2 3.5-4" />
    </svg>
  ),
  coaching: (
    <svg {...TRAIT}>
      <circle cx="12" cy="8" r="3.5" />
      <path d="M5 20c0-4.2 3-6.6 7-6.6s7 2.4 7 6.6" />
    </svg>
  ),
  "mise-en-place": (
    <svg {...TRAIT}>
      <path d="M4 7h7v7H4zM13 10h7v7h-7z" />
      <path d="M11 10.5h2M11.5 14v3.5h1.5" />
    </svg>
  ),
  "sites-web": (
    <svg {...TRAIT}>
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <path d="M3.5 9.5h17" />
      <circle cx="6.5" cy="7.3" r=".6" />
      <path d="M8 14h5M8 16.5h8" />
    </svg>
  ),
};

function Fleche() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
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

/** Titre à mot d'accent : « avant <em class="acc">accent</em> ». */
function Accent({ t }: { t: { avant: string; accent: string } }) {
  return (
    <>
      {t.avant}
      <em className="acc">{t.accent}</em>
    </>
  );
}

function Carte({ p, i }: { p: Prestation; i: number }) {
  return (
    <li id={`c-${i}`} className="p-c">
      <Link className="p-a" href={`/fr${p.href}`} prefetch={false}>
        <span className="pic">{ICONES[p.icone]}</span>
        <h3 className="nm">{p.nom}</h3>
        <span className={p.mode ? "px" : "px dv-px"}>{p.prix}</span>
        <span className="mo">{p.mode}</span>
        <span className="bn">{p.benefice}</span>
        <span className="go">
          <span className="t">{p.lien}</span> <Fleche />
        </span>
      </Link>
    </li>
  );
}

const NUIT_TELEPHONE = "/refonte/pages/accueil/visuels/dir-a/nuit-m.svg";
const NUIT_ORDINATEUR = "/refonte/pages/accueil/visuels/dir-a/nuit-d.svg";

export function CorpsTarifs2027() {
  const autres = Math.max(0, FAQ.length - 3);
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle={CLE_PAGE} />
      <JsonLd graphe={[...jsonLdTarifs2027()]} />

      {/* 1. Héros : titre, appui, appel, « En bref » ; à droite, les six tuiles (ancres vers les cartes) */}
      <section className="hero c-hero t-hero" aria-labelledby="hero-heading">
        <div className="in c-grid">
          <div className="c-txt">
            <FilAriane items={[...FIL]} classe="fil" />
            <h1 className="h1 c-h1" id="hero-heading">
              <Accent t={H1} />
            </h1>
            <p className="appui">{APPUI}</p>
            <div className="hero-act">
              <BoutonAppel depuis="tarifs-hero" classe="btn-p p27-btn" fleche={<Fleche />} />
              <p className="micro">{MICRO_APPEL}</p>
            </div>
            <details className="plie pl-bref">
              <summary className="s-bt">{EN_BREF_TITRE}</summary>
              <p className="bref reponse" data-en-bref>
                {EN_BREF}
              </p>
            </details>
          </div>
          <div className="c-vis t-vis">
            <ul className="t-six">
              {PRESTATIONS.map((p, i) => (
                <li key={p.id}>
                  <a className="pic" href={`#c-${i}`} aria-label={p.nom}>
                    {ICONES[p.icone]}
                  </a>
                  <span className="lb">{p.nom}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2. Les six cartes, identiques : prix du code pour la Journée IA, « Sur devis » pour les autres */}
      <section className="band sable prestations" id="prestations" aria-labelledby="t-prest">
        <div className="in">
          <div className="tete">
            <h2 className="h2" id="t-prest">
              <Accent t={TITRE_PRESTATIONS} />
            </h2>
          </div>
          <ul className="p-l" id="p-liste">
            {PRESTATIONS.map((p, i) => (
              <Carte key={p.id} p={p} i={i} />
            ))}
          </ul>
          <p className="p-note">{NOTE_HT}</p>
          <p className="p-note p-regle">
            {REGLE_REMBOURSEMENT.phrase} {CONDITION_GARANTIE}{" "}
            <Link href={`/fr${LIEN_CGV.href}`} prefetch={false}>
              {LIEN_CGV.texte}
            </Link>
            .
          </p>
        </div>
      </section>

      <BlocBrasDroit />

      {/* 3. Du premier échange à la mise en route : trois étapes sur une feuille, aucun délai */}
      <section className="band peche" id="devis-etapes" aria-labelledby="t-etapes">
        <div className="in c-flex-p">
          <div className="tete">
            <h2 className="h2" id="t-etapes">
              <Accent t={TITRE_ETAPES} />
            </h2>
          </div>
          <ol className="papier">
            {ETAPES.map((e) => (
              <li key={e}>
                <i />
                {e}
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Vos questions sur les tarifs : texte visible = FAQPage ; au téléphone, trois questions puis le bouton */}
      <section className="band faq" id="faq" aria-labelledby="t-faq">
        <div className="in b12-g">
          <div className="b12-t">
            <h2 className="h2 large" id="t-faq">
              <Accent t={FAQ_TITRE} />
            </h2>
            <p className="maj">
              Par <Link href={`/fr${SIGNATURE_FAQ.lien}`}>{SIGNATURE_FAQ.auteur}</Link>,{" "}
              {SIGNATURE_FAQ.fonction}. Mise à jour le{" "}
              <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div className="b12-l">
            <div className="qs" id="faq-tarifs">
              <input
                type="checkbox"
                id="faq-plus"
                className="plus-c"
                aria-label="Afficher toutes les questions"
              />
              {FAQ.map((x) => (
                <details key={x.q} name="faq">
                  <summary>
                    <span data-faq-q>{x.q}</span>
                  </summary>
                  <p className="reponse" data-faq-a>
                    {x.r}
                  </p>
                </details>
              ))}
              {autres > 0 ? (
                <label htmlFor="faq-plus" className="plus-b">
                  {autres === 1 ? "Voir l’autre question" : `Voir les ${autres} autres questions`}
                </label>
              ) : null}
            </div>
          </div>
        </div>
        <JsonLd
          graphe={[buildFaqJsonLd({ items: FAQ.map((x) => ({ question: x.q, answer: x.r })) })]}
        />
      </section>

      {/* 5. Appel final : scène de nuit de l'accueil, calendrier à droite (ordinateur) */}
      <section className="nuit fin-c t-fin" id="appel-final" aria-labelledby="t-final">
        <div className="in c-flex">
          <div className="fc-t">
            <h2 className="h2" id="t-final">
              <Accent t={APPEL_FINAL.titre} />
            </h2>
            <div className="actions">
              <BoutonAppel depuis="tarifs-fin" classe="btn-p p27-btn" fleche={<Fleche />} />
              <Link className="l lien-f" href={`/fr${APPEL_FINAL.ecrire.href}`} prefetch={false}>
                {APPEL_FINAL.ecrire.libelle}
              </Link>
            </div>
          </div>
          <div className="vis" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- illustration décorative statique */}
            <img
              src="/refonte/pages/tarifs/calendrier.svg"
              alt=""
              width={360}
              height={240}
              loading="lazy"
            />
          </div>
        </div>
        <picture>
          <source media="(max-width:767px)" srcSet={NUIT_TELEPHONE} width="390" height="200" />
          <img
            className="fen"
            src={NUIT_ORDINATEUR}
            alt=""
            width="1440"
            height="300"
            loading="lazy"
            decoding="async"
          />
        </picture>
      </section>
    </CadrePage2027>
  );
}

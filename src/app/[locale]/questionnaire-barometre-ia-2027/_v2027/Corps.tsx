import type { ReactNode } from "react";

import { Icone } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RGPD, RETRAIT, SECTIONS } from "@/content/barometre-questionnaire/textes";

import * as c from "./contenu-2027";
import { Picto } from "./visuels";

/** Le cadran du premier écran : fichier SVG statique (couleurs exactes de la charte), dimensions réservées. */
const CADRAN_SRC = "/refonte/pages/questionnaire-barometre/barometre.svg";

/**
 * « Questionnaire du Baromètre » v2027. Serveur : le formulaire (`FormulaireBarometre`) et le retrait
 * (`RetraitQuestionnaire`) sont les MÊMES composants que l'ancienne page, passés en `formulaire` et `retrait` avec les
 * MÊMES props ; l'ouverture de la collecte (`estOuvert`) est décidée par la page, comme avant. Le bloc `#retrait` est
 * TOUJOURS présent. Pas de fil d'Ariane lié ni de JSON-LD : la page est `noindex`, diffusée par lien, et n'offre aucun
 * lien qui fasse quitter le questionnaire (le bouton du premier écran est une ancre de la page).
 *
 * Idée visuelle (reprise du 22/12/2026) : un baromètre dont la mesure est « en cours de relevé ». Aucun résultat
 * n'est montré. Feuille propre : `public/refonte/pages/questionnaire-barometre.css` (classes `qb-*`).
 */
export function CorpsQuestionnaire2027({
  formulaire,
  ferme,
  retrait,
}: {
  /** Le formulaire réel, quand la collecte est ouverte. */
  formulaire: ReactNode | null;
  /** Message « pas ouvert » (titre + texte datés par la page), quand elle est fermée. */
  ferme: { titre: string; texte: string } | null;
  retrait: ReactNode;
}) {
  const parties = [SECTIONS.entreprise, SECTIONS.usage, SECTIONS.freins, SECTIONS.ouvertes];
  return (
    <CadrePage2027 cle="questionnaire-barometre">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="questionnaire-barometre" />

      {/* 1. Premier écran : le gain, le cadran, un bouton */}
      <section className="qb-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <nav className="p27-fil" aria-label="Fil d’Ariane">
            <ol>
              <li>{c.FIL[0].nom}</li>
              <li aria-current="page">{c.FIL[2].nom}</li>
            </ol>
          </nav>
          <div className="qb-hero-g">
            <p className="qb-kick">{c.SURTITRE}</p>
            <h1 className="p27-h p27-h--1" id="hero-heading">
              {c.H1.map((l) => (
                <span key={l.texte} className="qb-ligne">
                  {l.texte}
                  {"accent" in l ? <em className="p27-acc">{l.accent}</em> : null}{" "}
                </span>
              ))}
            </h1>
            <p className="qb-lead">{c.APPUI}</p>
            <figure className="qb-fig">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique, dimensions réservées, image du premier écran */}
              <img
                src={CADRAN_SRC}
                alt={c.CADRAN.alt}
                width="520"
                height="440"
                fetchPriority="high"
              />
              <figcaption className="qb-releve">
                <i aria-hidden="true" />
                {c.CADRAN.releve}
              </figcaption>
              {c.CADRAN.etiquettes.map((e, i) => (
                <span key={e} className={`qb-etiq qb-etiq--${i + 1}`} aria-hidden="true">
                  {e}
                </span>
              ))}
            </figure>
            <div className="qb-actions">
              <a className="p27-btn" href="#questions">
                {formulaire ? c.BOUTON : c.BOUTON_FERME}
              </a>
              <a className="qb-lien" href="#mention">
                {c.LIEN_INFO}
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Trois repères (bande sombre, bord en courbe), le résumé citable et la mention d'information */}
      <section className="qb-reperes" aria-labelledby="t-rep">
        <div className="p27-in">
          <Titre niveau={2} texte={c.TITRE_REPERES} id="t-rep" />
          <ul className="qb-cartes">
            {c.REPERES.map((r) => (
              <li key={r.mot}>
                <Picto nom={r.icone} />
                <b>{r.mot}</b>
                <span>{r.appui}</span>
              </li>
            ))}
          </ul>
          <div className="qb-suite">
            <p className="qb-bref" data-en-bref>
              {c.EN_BREF}
            </p>
            <details className="fo-plus qb-mention" id="mention">
              <summary>{c.RESUME_INFO}</summary>
              <div>
                <dl>
                  {RGPD.map((r) => (
                    <div key={r.titre}>
                      <dt>{r.titre}</dt>
                      <dd>{r.texte}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </details>
          </div>
        </div>
      </section>

      {/* 3. Les questions : colonne graduée des quatre parties, puis le formulaire réel */}
      <section className="qb-questions" id="questions" aria-labelledby="t-q">
        <div className="p27-in qb-q-g">
          <div className="qb-col">
            <Titre niveau={2} texte={c.TITRE_QUESTIONS} id="t-q" />
            <p className="qb-col-t">{c.COLONNE.titre}</p>
            <ol className="qb-grad">
              {parties.map((p) => (
                <li key={p}>{p}</li>
              ))}
              <li className="qb-grad-fin">{c.COLONNE.fin}</li>
            </ol>
          </div>
          <div className="fo-outil qb-outil">
            {formulaire ??
              (ferme ? (
                <div className="fo-info" role="status">
                  <Icone nom="aide" />
                  <span>
                    <b>{ferme.titre}</b>
                    <br />
                    {ferme.texte}
                  </span>
                </div>
              ) : null)}
            <section id="retrait" aria-labelledby="bq-retrait-titre" className="fo-retrait">
              <h2 id="bq-retrait-titre" className="p27-h p27-h--2">
                {RETRAIT.titre}
              </h2>
              <p className="fo-texte">{RETRAIT.intro}</p>
              {retrait}
            </section>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}

import type { ReactNode } from "react";

import { Icone } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RGPD, RETRAIT } from "@/content/barometre-questionnaire/textes";

import * as c from "./contenu-2027";

/** Le cadran du baromètre : décor du premier écran (SVG en ligne, couleurs posées par la feuille de la page). */
function Cadran() {
  const graduations = Array.from({ length: 15 }, (_, i) => -90 + i * (180 / 14));
  return (
    <div className="qb-cadran" aria-hidden="true">
      <svg viewBox="0 0 400 250" width="400" height="250" focusable="false">
        <path className="qb-arc qb-arc--1" d="M40 210a160 160 0 0 1 80-138.6" />
        <path className="qb-arc qb-arc--2" d="M120 71.4a160 160 0 0 1 160 0" />
        <path className="qb-arc qb-arc--3" d="M280 71.4A160 160 0 0 1 360 210" />
        {graduations.map((a) => (
          <line
            key={a}
            className="qb-grad"
            x1="200"
            y1="78"
            x2="200"
            y2={a % 45 === 0 ? 100 : 90}
            transform={`rotate(${a} 200 210)`}
          />
        ))}
        <g className="qb-aiguille">
          <path d="M193 210 200 74l7 136z" />
        </g>
        <circle className="qb-moyeu" cx="200" cy="210" r="20" />
        <circle className="qb-moyeu-c" cx="200" cy="210" r="7" />
      </svg>
      <p className="qb-etiq qb-etiq--temps">{c.CADRAN.temps}</p>
      <p className="qb-etiq qb-etiq--nb">
        <b>{c.CADRAN.nombre}</b> {c.CADRAN.unite}
      </p>
    </div>
  );
}

/**
 * « Questionnaire du Baromètre » v2027. Serveur : le formulaire (`FormulaireBarometre`) et le retrait
 * (`RetraitQuestionnaire`) sont les MÊMES composants que l'ancienne page, passés en `formulaire` et `retrait` avec les
 * MÊMES props ; l'ouverture de la collecte (`estOuvert`) est décidée par la page, comme avant. Le bloc `#retrait` est
 * TOUJOURS présent. Pas de fil d'Ariane ni de JSON-LD : la page est `noindex`, diffusée par lien.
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
  return (
    <CadrePage2027 cle="questionnaire-barometre">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="questionnaire-barometre" />
      {/* Premier écran, « le cadran » : titre, cadran du baromètre et bouton visibles ensemble. */}
      <section className="qb-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <nav className="p27-fil" aria-label="Fil d’Ariane">
            <ol>
              <li>{c.FIL[0].nom}</li>
              <li aria-current="page">{c.FIL[2].nom}</li>
            </ol>
          </nav>
          <div className="qb-hero-g">
            <div className="qb-tete">
              <p className="cr-chip">{c.SURTITRE}</p>
              <Titre niveau={1} texte={c.H1} id="hero-heading" />
              <p className="qb-appui">{c.APPUI}</p>
            </div>
            <Cadran />
            <div className="qb-actions">
              <a className="p27-btn" href="#questions">
                {c.BOUTON}
              </a>
              <a className="qb-lien" href="#retrait">
                {c.LIEN_RETRAIT}
              </a>
            </div>
          </div>
        </div>
      </section>

      <Section fond="sable" etiquette="t-info">
        <div className="qb-info">
          <h2 className="p27-h p27-h--2" id="t-info">
            {c.TITRE_INFO.avant}
            <em className="p27-acc">{c.TITRE_INFO.accent}</em>
          </h2>
          <ul className="qb-puces">
            {c.PUCES.map((p, i) => (
              <li key={p}>
                <span className="qb-puce-n" aria-hidden="true">
                  {i + 1}
                </span>
                <Icone nom="coche" />
                {p}
              </li>
            ))}
          </ul>
          <p className="cr-bref qb-bref" data-en-bref>
            {c.EN_BREF}
          </p>
          <details className="fo-plus">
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
      </Section>

      <Section id="questions" etiquette="t-q">
        <h2 className="cr-sr" id="t-q">
          {c.TITRE_QUESTIONS}
        </h2>
        <div className="fo-outil">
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
      </Section>
    </CadrePage2027>
  );
}

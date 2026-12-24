import type { CSSProperties, ReactNode } from "react";

import { Faq } from "@/components/pages-2027/socle/Faq";
import { Icone, Pastille } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RetraitBloc } from "@/components/score-ia-pme/RetraitBloc";
import {
  FAQ,
  CRITERES_LIBELLES,
  METHODE,
  OBSERVATOIRE,
  RETRAIT,
} from "@/content/score-ia-pme/textes";
import { plagesNiveaux, reponsesDuBareme } from "@/lib/score-ia-pme/affichage-formule";
import { POIDS, type CritereId } from "@/lib/score-ia-pme/formule";
import Link from "next/link";

import * as c from "./contenu-2027";
import { jsonLdDiagnostic2027 } from "./jsonld-2027";
import { BarrePoids, Cadran, CRITERES, TOTAL_POIDS, niveaux } from "./visuels";

/**
 * « Score IA TPE-PME » v2027. Serveur : le questionnaire (`ScoreFlow`, passé en `flux`) et le retrait (`RetraitBloc`) sont
 * les MÊMES composants que l'ancienne page ; le calcul reste dans le navigateur, rien ne part sans la case de l'Observatoire.
 * Aucun JavaScript client nouveau. La méthode, la formule et le retrait sont repliés (`<details>`), jamais supprimés.
 *
 * Idée visuelle de la page (reprise du 22/12) : LE CADRAN. Le score de 0 à 100 est mis en scène comme un instrument de
 * mesure : grand cadran au premier écran, sept critères en tuiles dont la taille suit le poids, règle graduée des niveaux.
 * Tous les chiffres dessinés sont lus de `POIDS` et de `plagesNiveaux()` (voir `visuels.tsx`).
 * CSS : `public/refonte/pages/diagnostic.css`, chargée après les feuilles de la famille.
 */
export function CorpsDiagnostic2027({ flux, dateMaj }: { flux: ReactNode; dateMaj: string }) {
  const paliers = niveaux();
  return (
    <CadrePage2027 cle="diagnostic">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="diagnostic" />
      <JsonLd graphe={jsonLdDiagnostic2027()} />

      {/* 1. Premier écran : le gain, une ligne, un bouton, le cadran */}
      <section className="dg-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane items={c.FIL} />
          <div className="dg-hero-g">
            <div className="dg-hero-t">
              <h1 className="p27-h p27-h--1" id="hero-heading">
                <span className="dg-chip">{c.NOM}</span>
                <span className="cr-sr"> : </span>
                {c.H1_AVANT}
                <em className="p27-acc">{c.H1_ACCENT}</em>
              </h1>
              <p className="dg-appui">{c.APPUI}</p>
              <div className="dg-actions">
                <a className="p27-btn" href="#questionnaire">
                  {c.BOUTON}
                </a>
                <a className="dg-lien" href={c.LIEN_METHODE.href}>
                  {c.LIEN_METHODE.nom}
                </a>
              </div>
            </div>
            <figure className="dg-hero-fig">
              <div className="dg-instrument">
                <Cadran />
                <p className="dg-score" aria-hidden="true">
                  <b>{c.SCORE_VIDE.signe}</b>
                  <span>{c.SCORE_VIDE.sur}</span>
                </p>
                <BarrePoids />
              </div>
              <figcaption className="dg-fig-leg">
                {CRITERES.length} critères · {TOTAL_POIDS} points · {paliers.length} niveaux
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* 2. L'outil réel */}
      <section className="p27-sec p27-sec--sable dg-outil" aria-labelledby="t-q">
        <div className="p27-in">
          <h2 className="cr-sr" id="t-q">
            {c.NOM}
          </h2>
          <ul className="fo-puces dg-puces">
            {c.PUCES.map((p) => (
              <li key={p}>
                <Icone nom="coche" />
                {p}
              </li>
            ))}
          </ul>
          <section id="questionnaire" aria-label={c.NOM} className="fo-outil">
            {flux}
          </section>
          <p className="p27-micro dg-micro">{c.MICRO_BOUTON}</p>
          <noscript>
            <p className="p27-micro dg-micro">{c.SANS_SCRIPT}</p>
          </noscript>
        </div>
      </section>

      {/* 3. Ce que mesure le score : sept tuiles, la taille suit le poids */}
      <Section etiquette="t-cr" id="criteres">
        <div className="dg-tete">
          <Titre niveau={2} texte={c.TITRE_CRITERES} id="t-cr" large />
          <p className="dg-bref" data-en-bref>
            {c.EN_BREF}
          </p>
        </div>
        <ul className="dg-bento">
          {CRITERES.map((k, i) => (
            <li
              key={k.id}
              className={`dg-tuile dg-tuile--${i}`}
              style={{ "--dg-p": k.poids } as CSSProperties}
            >
              <span className="dg-tuile-n">
                {k.poids}
                <small>{c.NOTE_CRITERES.unite}</small>
              </span>
              <b>{k.nom}</b>
              <i aria-hidden="true" />
            </li>
          ))}
          <li className="dg-tuile dg-tuile--note">
            <span>{c.NOTE_CRITERES.total}</span>
            <a className="dg-lien" href="#methode">
              {c.NOTE_CRITERES.lien}
            </a>
          </li>
        </ul>
      </Section>

      {/* 4. Les niveaux : une règle graduée, bornes lues de la formule */}
      <section className="p27-sec dg-regle-sec" aria-labelledby="t-niv" id="niveaux">
        <div className="p27-in">
          <Titre niveau={2} texte={c.TITRE_NIVEAUX} id="t-niv" large />
          <p className="dg-appui">{c.APPUI_NIVEAUX}</p>
          <ol className="dg-regle">
            {paliers.map((n) => (
              <li
                key={n.niveau}
                className={`dg-palier dg-palier--${n.rang}`}
                style={{ flexGrow: n.fin - n.de }}
              >
                <span className="dg-palier-b">
                  {n.de}
                  <small> à {n.a}</small>
                </span>
                <b>{n.niveau}</b>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5. Comment ça marche, méthode repliée */}
      <Section etiquette="t-co">
        <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
        <ol className="dg-etapes" aria-label="Les trois temps du Score IA TPE-PME">
          {c.ETAPES.map((e, i) => (
            <li key={e.titre}>
              <span className="dg-etape-n" aria-hidden="true">
                {i + 1}
              </span>
              <Pastille nom={e.icone} />
              <b>{e.titre}</b>
              <span className="dg-etape-a">{e.appui}</span>
            </li>
          ))}
        </ol>
        <details className="fo-plus" id="methode">
          <summary>{c.RESUME_METHODE}</summary>
          <div id="formule">
            <p>{METHODE.mesure}</p>
            <p>{METHODE.conventions}</p>
            <p>{METHODE.taille}</p>
            <p>{METHODE.echantillon}</p>
            <p>{METHODE.officielles}</p>
            <ul>
              {METHODE.liens.map((l) => (
                <li key={l.href}>
                  <a href={l.href} rel="noopener">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
            <p>{METHODE.versionLibelle(dateMaj)}</p>
            <h3>{METHODE.formuleTitre}</h3>
            <p>{METHODE.formuleIntro}</p>
            <div className="fo-defile">
              <table className="fo-table">
                <thead>
                  <tr>
                    <th scope="col">{METHODE.colonnes.critere}</th>
                    <th scope="col">{METHODE.colonnes.poids}</th>
                    <th scope="col">{METHODE.colonnes.reponses}</th>
                  </tr>
                </thead>
                <tbody>
                  {(Object.keys(POIDS) as CritereId[]).map((k) => (
                    <tr key={k}>
                      <th scope="row">{CRITERES_LIBELLES[k]}</th>
                      <td>{POIDS[k]}</td>
                      <td>{reponsesDuBareme(k)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <h3>{METHODE.niveauxTitre}</h3>
            <ul>
              {plagesNiveaux().map((n) => (
                <li key={n.niveau}>
                  {n.niveau} : de {n.de} à {n.a}
                </li>
              ))}
            </ul>
          </div>
        </details>
      </Section>

      {/* 6. L'Observatoire : la bande sombre de la page */}
      <Section fond="mocha" etiquette="t-obs" id="observatoire">
        <div className="dg-obs">
          <div>
            <Titre niveau={2} texte={c.TITRE_OBSERVATOIRE} id="t-obs" />
            <p className="dg-obs-fort">{c.SOUS_TITRE_OBSERVATOIRE}</p>
          </div>
          <div>
            <p className="dg-obs-t">{OBSERVATOIRE.texte}</p>
            <details className="fo-plus">
              <summary>{c.RESUME_RETRAIT}</summary>
              <div id="retrait">
                <p>{RETRAIT.intro}</p>
                <RetraitBloc />
              </div>
            </details>
          </div>
        </div>
      </Section>

      {/* 7. Questions */}
      <Section etiquette="t-faq">
        <div className="cr-faq-g">
          <div>
            <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
            <p className="p27-micro">
              Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div>
            <Faq id={c.FAQ_ID} questions={FAQ} premiereOuverte />
            <ul className="cr-liens">
              {c.LIENS_FAQ.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} prefetch={false}>
                    {l.nom}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* 8. Appel final : aplat brique, le cadran en filigrane */}
      <section
        className="p27-sec p27-sec--brique dg-final"
        aria-labelledby="t-final"
        id="appel-final"
      >
        <div className="p27-in dg-final-in">
          <div>
            <Titre niveau={2} texte={c.FINAL.titre} id="t-final" large />
            <p className="dg-final-a">{c.FINAL.appui}</p>
            <div className="dg-actions">
              <Link className="p27-btn dg-btn-clair" href="/fr/appel" prefetch={false}>
                {c.FINAL.bouton}
              </Link>
              <Link className="dg-lien" href={c.FINAL.lien.href} prefetch={false}>
                {c.FINAL.lien.nom}
              </Link>
            </div>
          </div>
          <div className="dg-final-vis" aria-hidden="true">
            <Cadran compact />
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}

import type { ReactNode } from "react";

import { Faq } from "@/components/pages-2027/socle/Faq";
import { Icone, Pastille } from "@/components/pages-2027/formulaires/Parties";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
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
import { JaugeScore } from "./visuel";

/**
 * « Score IA TPE-PME » v2027. Serveur : le questionnaire (`ScoreFlow`, passé en `flux`) et le retrait (`RetraitBloc`) sont
 * les MÊMES composants que l'ancienne page ; le calcul reste dans le navigateur, rien ne part sans la case de l'Observatoire.
 * Aucun JavaScript client nouveau. La méthode, la formule et le retrait sont repliés (`<details>`), jamais supprimés.
 */
export function CorpsDiagnostic2027({ flux, dateMaj }: { flux: ReactNode; dateMaj: string }) {
  return (
    <CadrePage2027 cle="diagnostic">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="score-ia" />
      <JsonLd graphe={jsonLdDiagnostic2027()} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="sc-hero">
          <div className="cr-titre sc-t">
            <h1 className="p27-h p27-h--1" id="hero-heading">
              <span className="cr-chip">{c.NOM}</span>
              <span className="cr-sr"> : </span>
              {c.H1_APRES}
              <em className="p27-acc">{c.H1_ACCENT}</em>&nbsp;?
            </h1>
            <p className="cr-appui">{c.APPUI}</p>
            <div className="cr-presse">
              <a className="p27-btn" href="#questionnaire">
                {c.BOUTON}
              </a>
              <p className="p27-micro">{c.MICRO_BOUTON}</p>
            </div>
            <ul className="fo-puces">
              {c.PUCES.map((p) => (
                <li key={p}>
                  <Icone nom="coche" />
                  {p}
                </li>
              ))}
            </ul>
            <noscript>
              <p className="p27-micro">{c.SANS_SCRIPT}</p>
            </noscript>
          </div>
          <JaugeScore />
          <p className="cr-bref sc-bref" data-en-bref>
            {c.EN_BREF}
          </p>
        </div>
      </Section>

      <Section fond="sable" etiquette="t-q">
        <h2 className="cr-sr" id="t-q">
          {c.NOM}
        </h2>
        <section id="questionnaire" aria-label={c.NOM} className="fo-outil">
          {flux}
        </section>
      </Section>

      <Section etiquette="t-co">
        <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
        <ol className="fo-etapes sc-etapes" aria-label="Les trois temps du Score IA TPE-PME">
          {c.ETAPES.map((e) => (
            <li key={e.titre}>
              <Pastille nom={e.icone} />
              <b>{e.titre}</b>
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

      <Section fond="sable" etiquette="t-obs" id="observatoire">
        <Titre niveau={2} texte={c.TITRE_OBSERVATOIRE} id="t-obs" />
        <p className="fo-texte">{c.SOUS_TITRE_OBSERVATOIRE}</p>
        <p className="fo-texte">{OBSERVATOIRE.texte}</p>
        <details className="fo-plus">
          <summary>{c.RESUME_RETRAIT}</summary>
          <div id="retrait">
            <p>{RETRAIT.intro}</p>
            <RetraitBloc />
          </div>
        </details>
      </Section>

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

      <BandeauNuit titre={c.FINAL.titre} appui={c.FINAL.appui}>
        <Link className="p27-btn" href="/fr/appel" prefetch={false}>
          {c.FINAL.bouton}
        </Link>
        <Link href={c.FINAL.lien.href} prefetch={false}>
          {c.FINAL.lien.nom}
        </Link>
      </BandeauNuit>
    </CadrePage2027>
  );
}

import type { ReactNode } from "react";

import { Icone } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { RGPD, RETRAIT } from "@/content/barometre-questionnaire/textes";

import * as c from "./contenu-2027";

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
      <Section fond="peche" etiquette="hero-heading">
        <nav className="p27-fil" aria-label="Fil d’Ariane">
          <ol>
            <li>{c.FIL[0].nom}</li>
            <li aria-current="page">{c.FIL[2].nom}</li>
          </ol>
        </nav>
        <div className="cr-titre fo-centre">
          <p className="cr-chip">{c.SURTITRE}</p>
          <Titre niveau={1} texte={c.H1} id="hero-heading" />
          <p className="cr-appui">{c.APPUI}</p>
          <p className="cr-bref" data-en-bref>
            {c.EN_BREF}
          </p>
          <ul className="fo-puces">
            {c.PUCES.map((p) => (
              <li key={p}>
                <Icone nom="coche" />
                {p}
              </li>
            ))}
          </ul>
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

      <Section etiquette="t-q">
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

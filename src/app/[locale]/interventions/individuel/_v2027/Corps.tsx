/**
 * /fr/interventions/individuel v2027 : composant SERVEUR, aucun JavaScript client.
 * Idée visuelle de la page : UNE TABLE, DEUX CHAISES, vue de dessus. Le coaching individuel, c'est un expert et vous
 * autour de votre table de travail ; la page sert ensuite d'aiguillage entre les deux formats.
 * CSS : `interventions-individuel.css` (propre à la page) et `interventions-coaching.css` (bas de page commun).
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { Fleche, Picto } from "../../coaching-decouverte/_v2027/Pictos";
import {
  ActionsIntervention,
  ComparerIntervention,
  EnBrefIntervention,
  PiedIntervention,
  h1Insecable,
} from "../../coaching-decouverte/_v2027/PiedIntervention";
import { CONFIG_INDIVIDUEL as C } from "./contenu-2027";
import { SceneTable } from "./Scene";
import { AIGUILLAGE, OBJECTIF_INDIVIDUEL, TABLE } from "./scene-2027";

export function CorpsIndividuel2027(): ReactNode {
  const bloc = C.bloc?.genre === "formats" ? C.bloc : null;
  return (
    <CadrePage2027 cle="interventions">
      <FeuillePage2027 cle="interventions" />
      <FeuillePage2027 cle="interventions-coaching" />
      <FeuillePage2027 cle="interventions-individuel" />

      <section className="in-hero" aria-labelledby="hero-heading">
        <div className="p27-in in-hero-in">
          <div className="in-tete">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: C.nomFil, href: C.chemin },
              ]}
            />
            <p className="in-chip">{C.chip}</p>
            <Titre niveau={1} texte={h1Insecable(C.h1)} id="hero-heading" />
            <p className="in-appui">{C.appui}</p>
          </div>

          <figure className="in-vis" data-hero-visuel>
            <SceneTable />
            <p className="in-etiq in-etiq--expert">{TABLE.expert}</p>
            <p className="in-etiq in-etiq--vous">{TABLE.vous}</p>
            <p className="in-pastille">
              <b>{TABLE.pastille.gras}</b>
              {TABLE.pastille.suite}
            </p>
            <p className="in-lieu">{TABLE.lieu}</p>
          </figure>

          <div className="in-act">
            <ActionsIntervention config={C} />
            <p className="p27-micro">
              Un échange, en visio ou par téléphone, gratuit et sans engagement.
            </p>
          </div>
        </div>
      </section>

      <EnBrefIntervention config={C} />

      {bloc ? (
        <Section id={bloc.id} etiquette="t-bloc">
          <Titre niveau={2} texte={bloc.titre} large id="t-bloc" />
          <ul className="in-voies">
            {bloc.tuiles.map((t, i) => (
              <li key={t.href}>
                <Link className="in-voie" href={t.href} prefetch={false}>
                  <span className="in-q">{AIGUILLAGE.questions[i]}</span>
                  <span className="in-pic">
                    <Picto nom={t.icone} />
                  </span>
                  <b>{t.titre}</b>
                  <span className="in-vt">{t.texte}</span>
                  <span className="in-go">
                    {AIGUILLAGE.suite} <Fleche />
                  </span>
                </Link>
              </li>
            ))}
            <li className="in-ou" aria-hidden="true">
              {AIGUILLAGE.ou}
            </li>
          </ul>
        </Section>
      ) : null}

      <Section fond="mocha" id="emporte" etiquette="t-emporte">
        <Titre niveau={2} texte={C.titreEmporte} large id="t-emporte" />
        <ul className="in-badges">
          {C.emporte.map((e) => (
            <li key={e.titre}>
              <span className="in-trou" aria-hidden="true" />
              <span className="in-bpic">
                <Picto nom={e.icone} />
              </span>
              <b>{e.titre}</b>
              <span>{e.texte}</span>
            </li>
          ))}
        </ul>
        <p className="in-objectif">
          <b>{OBJECTIF_INDIVIDUEL.gras}</b> {OBJECTIF_INDIVIDUEL.suite}
        </p>
      </Section>

      <ComparerIntervention fond="peche" />

      <PiedIntervention config={C} />
    </CadrePage2027>
  );
}

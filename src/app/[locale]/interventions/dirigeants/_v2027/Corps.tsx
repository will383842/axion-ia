/**
 * /fr/interventions/dirigeants v2027 : composant SERVEUR, aucun JavaScript client.
 * Idée visuelle de la page : LE TABLEAU DE BORD DU DIRIGEANT. Trois cadrans (marges, charges de personnel, chiffre
 * d'affaires) et une pile de priorités : on pilote au lieu de subir. Aucune valeur, aucun résultat promis.
 * CSS : `interventions-dirigeants.css` (propre à la page) et `interventions-coaching.css` (bas de page commun).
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
import { CONFIG_DIRIGEANTS as C } from "./contenu-2027";
import { TableauDeBord } from "./Scene";
import { OBJECTIF_DIRIGEANTS, REFERENCE, TABLEAU } from "./scene-2027";

export function CorpsDirigeants2027(): ReactNode {
  const bloc = C.bloc?.genre === "formats" ? C.bloc : null;
  return (
    <CadrePage2027 cle="interventions">
      <FeuillePage2027 cle="interventions" />
      <FeuillePage2027 cle="interventions-coaching" />
      <FeuillePage2027 cle="interventions-dirigeants" />

      <section className="di-hero" aria-labelledby="hero-heading">
        <div className="p27-in di-hero-in">
          <div className="di-tete">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: C.nomFil, href: C.chemin },
              ]}
            />
            <p className="di-chip">{C.chip}</p>
            <Titre niveau={1} texte={h1Insecable(C.h1)} id="hero-heading" />
            <p className="di-appui">{C.appui}</p>
          </div>

          <figure className="di-vis" data-hero-visuel>
            <TableauDeBord />
            <p className="di-pastille">
              <b>{TABLEAU.pastille.gras}</b>
              {TABLEAU.pastille.suite}
            </p>
            <p className="di-lieu">{TABLEAU.lieu}</p>
          </figure>

          <div className="di-act">
            <ActionsIntervention config={C} />
            <p className="p27-micro">
              Un échange, en visio ou par téléphone, gratuit et sans engagement.
            </p>
          </div>
        </div>
      </section>

      <EnBrefIntervention config={C} />

      <Section id="emporte" etiquette="t-emporte">
        <div className="di-emporte">
          <div>
            <Titre niveau={2} texte={C.titreEmporte} large id="t-emporte" />
            <p className="di-objectif">
              <b>{OBJECTIF_DIRIGEANTS.gras}</b> {OBJECTIF_DIRIGEANTS.suite}
            </p>
          </div>
          <ol className="di-marches">
            {C.emporte.map((e, i) => (
              <li key={e.titre}>
                <span className="di-rang" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="di-mpic">
                  <Picto nom={e.icone} />
                </span>
                <b>{e.titre}</b>
                <span className="di-mt">{e.texte}</span>
              </li>
            ))}
          </ol>
        </div>
      </Section>

      {bloc ? (
        <Section fond="brique" id={bloc.id} etiquette="t-bloc">
          <div className="di-ref">
            <div>
              <p className="di-sur">{REFERENCE.surtitre}</p>
              <Titre niveau={2} texte={bloc.titre} large id="t-bloc" />
            </div>
            <ul className="di-ref-l">
              {bloc.tuiles.map((t) => (
                <li key={t.href}>
                  <Link className="di-carte" href={t.href} prefetch={false}>
                    <span className="di-cpic">
                      <Picto nom={t.icone} />
                    </span>
                    <b>{t.titre}</b>
                    <span className="di-ct">{t.texte}</span>
                    <span className="di-go">
                      {REFERENCE.suite} <Fleche />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Section>
      ) : null}

      <ComparerIntervention fond="sable" />

      <PiedIntervention config={C} fondFaq="ivoire" />
    </CadrePage2027>
  );
}

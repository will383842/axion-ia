/**
 * /fr/interventions/coaching-decouverte v2027 : composant SERVEUR, aucun JavaScript client.
 * Idée visuelle de la page : LA SEMAINE DU POSTE, avant et après. Un écran de bureau montre la même semaine deux
 * fois ; les tâches qui reviennent rétrécissent, les dossiers prennent la place. Schéma sans aucun chiffre.
 * CSS : `interventions-decouverte.css` (propre à la page) ; `interventions.css` reste liée pour le bas de page commun.
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { CONFIG_DECOUVERTE as C } from "./contenu-2027";
import { Picto } from "./Pictos";
import {
  ActionsIntervention,
  ComparerIntervention,
  EnBrefIntervention,
  PiedIntervention,
  h1Insecable,
} from "./PiedIntervention";
import { SEMAINE, SUITE_DECOUVERTE } from "./scene-2027";

/** Une ligne de la semaine : les tâches qui reviennent (hachurées), puis les dossiers. */
function Ligne({ genre }: { genre: "avant" | "apres" }): ReactNode {
  const l = SEMAINE[genre];
  return (
    <div className={`cd-ligne cd-ligne--${genre}`}>
      <p className="cd-quand">{l.libelle}</p>
      <ul className="cd-barre" aria-label={l.lecture}>
        {SEMAINE.taches.map((t) => (
          <li key={t} className="cd-rep">
            <span>{t}</span>
          </li>
        ))}
        <li className="cd-fond">
          <span>{SEMAINE.dossiers}</span>
        </li>
      </ul>
    </div>
  );
}

export function CorpsDecouverte2027(): ReactNode {
  const bloc = C.bloc?.genre === "deroule" ? C.bloc : null;
  return (
    <CadrePage2027 cle="interventions">
      <FeuillePage2027 cle="interventions" />
      <FeuillePage2027 cle="interventions-coaching" />
      <FeuillePage2027 cle="interventions-decouverte" />

      <section className="cd-hero" aria-labelledby="hero-heading">
        <div className="p27-in cd-hero-in">
          <div className="cd-tete">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: C.nomFil, href: C.chemin },
              ]}
            />
            <p className="cd-chip">{C.chip}</p>
            <Titre niveau={1} texte={h1Insecable(C.h1)} id="hero-heading" />
            <p className="cd-appui">{C.appui}</p>
          </div>

          <figure className="cd-vis" data-hero-visuel>
            <div className="cd-ecran">
              <p className="cd-ecran-t">
                <span className="cd-points" aria-hidden="true" />
                <b>{SEMAINE.titre}</b>
                <span className="cd-ex">{SEMAINE.mention}</span>
              </p>
              <Ligne genre="avant" />
              <span className="cd-fleche" aria-hidden="true" />
              <Ligne genre="apres" />
              <ul className="cd-legende">
                <li className="cd-l-rep">{SEMAINE.legende}</li>
                <li className="cd-l-fond">{SEMAINE.dossiers}</li>
              </ul>
            </div>
            <span className="cd-pied" aria-hidden="true" />
            <p className="cd-pastille">
              <b>1 journée</b>à deux
            </p>
            <p className="cd-etiq">Partout en France</p>
          </figure>

          <div className="cd-act">
            <ActionsIntervention config={C} />
            <p className="p27-micro">
              Un échange, en visio ou par téléphone, gratuit et sans engagement.
            </p>
          </div>
        </div>
      </section>

      <EnBrefIntervention config={C} />

      <Section id="emporte" etiquette="t-emporte">
        <div className="cd-emporte">
          <div className="cd-emporte-t">
            <Titre niveau={2} texte={C.titreEmporte} large id="t-emporte" />
            <p className="cd-note">{SUITE_DECOUVERTE.emporte}</p>
          </div>
          <ul className="cd-fiches">
            {C.emporte.map((e, i) => (
              <li key={e.titre}>
                <span className="cd-onglet" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="cd-pic">
                  <Picto nom={e.icone} />
                </span>
                <b>{e.titre}</b>
                <span>{e.texte}</span>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {bloc ? (
        <Section fond="mocha" id={bloc.id} etiquette="t-bloc">
          <Titre niveau={2} texte={bloc.titre} large id="t-bloc" />
          <div className="cd-temps">
            <ol className="iv-tl" aria-label={bloc.legende}>
              {bloc.etapes.map((e) => (
                <li key={e.repere}>
                  <span className="cd-num" aria-hidden="true">
                    {e.repere}
                  </span>
                  <b>{e.titre}</b>
                  {e.texte ? <span className="cd-s">{e.texte}</span> : null}
                </li>
              ))}
            </ol>
          </div>
        </Section>
      ) : null}

      <ComparerIntervention fond="peche" />

      <section className="cd-suite" aria-label="Et après le coaching">
        <div className="p27-in">
          <p>
            <b>{SUITE_DECOUVERTE.objectif.gras}</b> {SUITE_DECOUVERTE.objectif.suite}
          </p>
        </div>
      </section>

      <PiedIntervention config={C} />
    </CadrePage2027>
  );
}

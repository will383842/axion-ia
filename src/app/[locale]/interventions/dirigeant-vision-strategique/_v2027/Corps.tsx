/**
 * /fr/interventions/dirigeant-vision-strategique v2027 : composant SERVEUR, aucun JavaScript client.
 * Idée visuelle de la page : LA CARTE DES LEVIERS. Deux axes, des repères numérotés, une zone « à lancer d'abord » :
 * le dirigeant voit où mettre ses forces. La journée se lit ensuite en zigzag, heure par heure.
 * CSS : `interventions-vision.css` (propre à la page) et `interventions-coaching.css` (bas de page commun).
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { Picto } from "../../coaching-decouverte/_v2027/Pictos";
import {
  ActionsIntervention,
  ComparerIntervention,
  EnBrefIntervention,
  PiedIntervention,
  h1Insecable,
} from "../../coaching-decouverte/_v2027/PiedIntervention";
import { CONFIG_VISION as C } from "./contenu-2027";
import { CarteLeviers } from "./Scene";
import { CARTE, NOTE } from "./scene-2027";

export function CorpsVision2027(): ReactNode {
  const bloc = C.bloc?.genre === "deroule" ? C.bloc : null;
  // Côté de chaque temps dans le zigzag : les pauses restent au centre, les autres alternent gauche et droite.
  const etapes = bloc
    ? bloc.etapes.map((e, i) => {
        const rang = bloc.etapes.slice(0, i + 1).filter((x) => !x.pause).length;
        return { ...e, classe: e.pause ? "vs-pause" : rang % 2 === 1 ? "vs-g" : "vs-d" };
      })
    : [];
  return (
    <CadrePage2027 cle="interventions">
      <FeuillePage2027 cle="interventions" />
      <FeuillePage2027 cle="interventions-coaching" />
      <FeuillePage2027 cle="interventions-vision" />

      <section className="vs-hero" aria-labelledby="hero-heading">
        <div className="p27-in vs-hero-in">
          <div className="vs-tete">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: C.nomFil, href: C.chemin },
              ]}
            />
            <p className="vs-chip">{C.chip}</p>
            <Titre niveau={1} texte={h1Insecable(C.h1)} id="hero-heading" />
            <p className="vs-appui">{C.appui}</p>
          </div>

          <figure className="vs-vis" data-hero-visuel>
            <CarteLeviers />
            <p className="vs-pastille">
              <b>{CARTE.pastille.gras}</b>
              {CARTE.pastille.suite}
            </p>
            <p className="vs-lieu">{CARTE.lieu}</p>
          </figure>

          <div className="vs-act">
            <ActionsIntervention config={C} />
            <p className="p27-micro">
              Un échange, en visio ou par téléphone, gratuit et sans engagement.
            </p>
          </div>
        </div>
      </section>

      <EnBrefIntervention config={C} />

      <Section fond="peche" id="emporte" etiquette="t-emporte">
        <div className="vs-emporte">
          <div>
            <Titre niveau={2} texte={C.titreEmporte} large id="t-emporte" />
            <p className="vs-objectif">
              <b>{NOTE.objectif.gras}</b> {NOTE.objectif.suite}
            </p>
          </div>
          <div className="vs-note">
            <p className="vs-note-t">
              <b>{NOTE.entete}</b>
              <span>{NOTE.destinataire}</span>
            </p>
            <ul>
              {C.emporte.map((e) => (
                <li key={e.titre}>
                  <span className="vs-npic">
                    <Picto nom={e.icone} />
                  </span>
                  <b>{e.titre}</b>
                  <span className="vs-nt">{e.texte}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {bloc ? (
        <Section id={bloc.id} etiquette="t-bloc">
          <Titre niveau={2} texte={bloc.titre} large id="t-bloc" />
          <div className="vs-jour">
            <ol className="iv-tl" aria-label={bloc.legende}>
              {etapes.map((e) => (
                <li key={`${e.repere}-${e.titre}`} className={e.classe}>
                  <span className="vs-h">{e.repere}</span>
                  <b>{e.titre}</b>
                  {e.texte ? <span className="vs-s">{e.texte}</span> : null}
                </li>
              ))}
            </ol>
          </div>
        </Section>
      ) : null}

      <ComparerIntervention fond="sable" />

      <PiedIntervention config={C} fondFaq="ivoire" />
    </CadrePage2027>
  );
}

/**
 * Corps v2027 de la landing du Tour France IA, SERVEUR (le seul composant client est `PiloteCta`, déjà présent sur
 * l'ancienne page : il recopie les `utm_*` sur les boutons `a[data-tdf-cta]`). Rendu seulement si
 * `pageNouvelle("landing-tour", "fr")`, APRÈS le contrôle `TOUR_PUBLIC` de `page.tsx`. Une seule action : la demande
 * (`/tour-france-ia/demande`), mêmes emplacements mesurés (`EmplacementCta`).
 * Idée visuelle : l'itinéraire. La carte de France du site (réutilisée, non modifiée), un trajet pointillé et le
 * billet de l'étape « votre ville ». CSS : `public/refonte/pages/landing-tour.css`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { PiloteCta } from "../_composants/PiloteCta";
import { ENTETE, PIED, lienDemande, type EmplacementCta } from "../contenu";

import {
  APPEL_FINAL,
  CLE_PAGE,
  CONDITIONS,
  CONDITIONS_CARTES,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  ETAPES,
  FAQ,
  H1,
  H1_PREFIXE,
  HERO,
  LIBELLE_BOUTON,
  LIEN_CONDITIONS,
  NON_AFFILIATION,
  REPERES_ETAPES,
  SURTITRE,
  TITRE_CONDITIONS,
  TITRE_EN_BREF,
  TITRE_ETAPES,
  TITRE_FAQ,
} from "./contenu-2027";
import { jsonLdTour2027 } from "./jsonld-2027";
import { CarteItineraire, CinqPlaces, Route, SCENES_TOUR, Vague } from "./visuels";

function Bouton({ depuis, clair = false }: { depuis: EmplacementCta; clair?: boolean }) {
  return (
    <a
      className={clair ? "p27-btn tf-cta tf-btn--clair" : "p27-btn tf-cta"}
      href={lienDemande(depuis)}
      data-tdf-cta=""
    >
      {LIBELLE_BOUTON}
    </a>
  );
}

export function CorpsTour2027({ compteur }: { compteur?: React.ReactNode }) {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="landing-tour" />
      <JsonLd graphe={jsonLdTour2027()} />
      <PiloteCta />

      <div className="tf">
        <header className="tf-entete">
          <div className="p27-in tf-entete-in">
            <p className="tf-logo" role="img" aria-label={ENTETE.logo}>
              {ENTETE.marque}
              <span aria-hidden="true">-</span>
              <em>{ENTETE.marqueAccent}</em>
            </p>
          </div>
        </header>

        <main>
          {/* 1. Premier écran : le gain, la carte et le billet de l'étape */}
          <section className="tf-hero" aria-labelledby="lp-h1">
            <div className="p27-in tf-hero-g">
              <div className="tf-hero-t">
                <p className="tf-kick" aria-hidden="true">
                  {SURTITRE}
                </p>
                <h1 className="p27-h p27-h--1" id="lp-h1">
                  <span className="tf-sr">{H1_PREFIXE}</span>
                  {H1.avant}
                  <em className="p27-acc">{H1.accent}</em>
                </h1>
              </div>
              <figure className="tf-hero-fig">
                <CarteItineraire
                  alt={HERO.altCarte}
                  billet={
                    <>
                      <small>{HERO.billet.etape}</small>
                      <b>{HERO.billet.ville}</b>
                      <span>{HERO.billet.places}</span>
                    </>
                  }
                />
              </figure>
              <div className="tf-hero-a">
                <p className="tf-lead">
                  <span className="tf-m">{HERO.court}</span>
                  <span className="tf-d">{HERO.long}</span>
                </p>
                <Bouton depuis="tdf-heros" />
                <p className="p27-micro">{HERO.micro}</p>
              </div>
            </div>
          </section>

          {/* 2. Les trois temps, le long d'une route */}
          <section className="tf-temps" id="temps" aria-labelledby="lp-t-temps">
            <div className="p27-in">
              <div className="tf-temps-tete">
                <Titre niveau={2} id="lp-t-temps" texte={TITRE_ETAPES} />
                <div className="tf-bref">
                  <p className="tf-bref-t">{TITRE_EN_BREF}</p>
                  <p data-en-bref>{HERO.enBref}</p>
                </div>
              </div>
              <div className="tf-temps-z">
                <Route />
                <ol className="tf-etapes">
                  {ETAPES.map((e, i) => (
                    <li key={e.titre}>
                      {SCENES_TOUR[i]}
                      <p className="tf-repere">{REPERES_ETAPES[i]}</p>
                      <h3>{e.titre}</h3>
                      <p className="tf-etape-p">
                        <span className="tf-m">{e.court}</span>
                        <span className="tf-d">{e.long}</span>
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>

          {/* 3. Les conditions : cinq places par ville */}
          <section className="tf-cond" id="conditions" aria-labelledby="lp-t-cond">
            <Vague classe="tf-vague--sable" />
            <div className="p27-in">
              <div className="tf-cond-tete">
                <Titre niveau={2} id="lp-t-cond" texte={TITRE_CONDITIONS} />
                <CinqPlaces />
              </div>
              <ul className="tf-cartes">
                {CONDITIONS_CARTES.map((c) => (
                  <li key={c.id} className={`tf-carte-c tf-carte-c--${c.id}`}>
                    <b>{c.gros}</b>
                    <span>{c.titre}</span>
                  </li>
                ))}
              </ul>
              <p className="tf-seuil">{CONDITIONS}</p>
              {compteur}
              <p className="tf-lien">
                <Link href="/tour-france-ia/conditions-generales" prefetch={false}>
                  {LIEN_CONDITIONS}
                </Link>
              </p>
            </div>
          </section>

          {/* 4. Questions */}
          <section className="tf-faq" id="questions" aria-labelledby="lp-t-faq">
            <div className="p27-in tf-faq-g">
              <div>
                <Titre niveau={2} id="lp-t-faq" texte={TITRE_FAQ} />
                <p className="tf-maj">
                  Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
                </p>
              </div>
              <Faq id="faq-tour" questions={FAQ} premiereOuverte />
            </div>
          </section>

          {/* 5. Dernier écran */}
          <section className="tf-fin" id="demande" aria-labelledby="lp-t-fin">
            <div className="p27-in tf-fin-in">
              <Titre niveau={2} id="lp-t-fin" texte={APPEL_FINAL} large />
              <div>
                <Bouton depuis="tdf-final" clair />
                <p className="p27-micro">{HERO.micro}</p>
              </div>
            </div>
          </section>
        </main>

        <footer className="tf-pied">
          <div className="p27-in">
            <p>{NON_AFFILIATION}</p>
            <ul className="tf-liens">
              {PIED.liens.map((l) => (
                <li key={l.href}>
                  <a href={l.href}>{l.libelle}</a>
                </li>
              ))}
            </ul>
          </div>
        </footer>

        {/* Barre collante, téléphone seulement : CSS pur (sticky), aucun JavaScript */}
        <div className="tf-barre">
          <Bouton depuis="tdf-collant" />
        </div>
      </div>
    </CadrePage2027>
  );
}

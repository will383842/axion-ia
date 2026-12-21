/**
 * Corps v2027 de la landing du Tour France IA, SERVEUR (le seul composant client est `PiloteCta`, déjà présent sur
 * l'ancienne page : il recopie les `utm_*` sur les boutons `a[data-tdf-cta]`). Rendu seulement si
 * `pageNouvelle("landing-tour", "fr")`, APRÈS le contrôle `TOUR_PUBLIC` de `page.tsx`. Une seule action : la demande
 * (`/tour-france-ia/demande`), mêmes emplacements mesurés (`EmplacementCta`). CSS : `landings-portes.css`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SITE_URL } from "@/lib/site-url";

import { PiloteCta } from "../_composants/PiloteCta";
import { ENTETE, PIED, lienDemande, type EmplacementCta } from "../contenu";

import {
  APPEL_FINAL,
  CHEMIN,
  CLE_PAGE,
  CONDITIONS,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DESCRIPTION_META,
  ETAPES,
  FAQ,
  H1,
  HERO,
  LIBELLE_BOUTON,
  LIEN_CONDITIONS,
  NON_AFFILIATION,
  SURTITRE,
  TITRE_CONDITIONS,
  TITRE_ETAPES,
  TITRE_FAQ,
  TITRE_META,
} from "./contenu-2027";

function Bouton({ depuis }: { depuis: EmplacementCta }) {
  return (
    <a className="p27-btn lp-cta" href={lienDemande(depuis)} data-tdf-cta="">
      {LIBELLE_BOUTON}
    </a>
  );
}

export function CorpsTour2027({ compteur }: { compteur?: React.ReactNode }) {
  const pageWeb = {
    "@type": "WebPage",
    name: TITRE_META,
    description: DESCRIPTION_META,
    url: `${SITE_URL}${CHEMIN}`,
    inLanguage: "fr-FR",
    dateModified: DATE_MAJ_ISO,
  };
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="landings-portes" />
      <JsonLd graphe={[pageWeb]} />
      <PiloteCta />

      <header className="lp-entete">
        <div className="p27-in lp-entete-in">
          <p className="lp-logo" role="img" aria-label={ENTETE.logo}>
            {ENTETE.marque}
            <span aria-hidden="true">-</span>
            <em>{ENTETE.marqueAccent}</em>
          </p>
        </div>
      </header>

      <main>
        <section className="lp-hero" aria-labelledby="lp-h1">
          <div className="p27-in">
            <p className="lp-kick">{SURTITRE}</p>
            <Titre niveau={1} id="lp-h1" texte={H1} large />
            <p className="lp-lead">
              <span className="lp-m">{HERO.court}</span>
              <span className="lp-d">{HERO.long}</span>
            </p>
            <p className="lp-d lp-conditions" data-en-bref>
              {HERO.enBref}
            </p>
            <Bouton depuis="tdf-heros" />
            <p className="p27-micro">{HERO.micro}</p>
          </div>
        </section>

        <Section fond="sable" id="temps" etiquette="lp-t-temps">
          <Titre niveau={2} id="lp-t-temps" texte={TITRE_ETAPES} />
          <ol className="lp-etapes">
            {ETAPES.map((e, i) => (
              <li key={e.titre}>
                <span className="lp-num" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3>{e.titre}</h3>
                  <p>
                    <span className="lp-m">{e.court}</span>
                    <span className="lp-d">{e.long}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section fond="peche" id="conditions" etiquette="lp-t-cond">
          <Titre niveau={2} id="lp-t-cond" texte={TITRE_CONDITIONS} />
          <p className="lp-seuil">{CONDITIONS}</p>
          {compteur}
          <p className="lp-liens">
            <Link href="/tour-france-ia/conditions-generales" prefetch={false}>
              {LIEN_CONDITIONS}
            </Link>
          </p>
        </Section>

        <Section id="questions" etiquette="lp-t-faq">
          <Titre niveau={2} id="lp-t-faq" texte={TITRE_FAQ} />
          <Faq id="faq-tour" questions={FAQ} />
          <p className="lp-maj">
            Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
          </p>
        </Section>

        <Section fond="mocha" id="demande" etiquette="lp-t-fin">
          <div className="lp-final">
            <Titre niveau={2} id="lp-t-fin" texte={APPEL_FINAL} />
            <Bouton depuis="tdf-final" />
            <p className="p27-micro">{HERO.micro}</p>
          </div>
        </Section>
      </main>

      <footer className="lp-pied">
        <div className="p27-in">
          <p>{NON_AFFILIATION}</p>
          <ul className="lp-liens">
            {PIED.liens.map((l) => (
              <li key={l.href}>
                <a href={l.href}>{l.libelle}</a>
              </li>
            ))}
          </ul>
        </div>
      </footer>
    </CadrePage2027>
  );
}

import Link from "next/link";

import { LandingViewTracker } from "@/components/lp/LandingViewTracker";
import { FaqSection, Icone, Pastille } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SuiviClicsLanding } from "@/components/recrutement/landings/SuiviClicsLanding";

import * as c from "./contenu-2027";
import { jsonLdMemoIsere2027 } from "./jsonld-2027";

/**
 * « Le Mémo de l'Isère » v2027. Serveur ; la mesure de la landing (vue de page, clics sur les boutons) est conservée :
 * `LandingViewTracker` et `SuiviClicsLanding` sont les MÊMES composants que l'ancienne page. Le dossier (3 minutes,
 * sans CV) reste l'unique action ; l'ancre `#postuler`, publiée dans une annonce, est conservée.
 */
export function CorpsMemoIsere2027() {
  return (
    <CadrePage2027 cle="memo-isere">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <JsonLd graphe={[jsonLdMemoIsere2027()]} />
      <div className="lp-app">
        <Section fond="peche" etiquette="hero-heading">
          <FilAriane items={c.FIL} />
          {/* Ancre publiée dans une annonce : à ne pas retirer. */}
          <span id="postuler" />
          <div className="fo-duo">
            <div className="cr-titre">
              <p className="cr-chip">{c.CANAL}</p>
              <Titre niveau={1} texte={c.H1} id="hero-heading" />
              <p className="cr-appui">{c.APPUI}</p>
              <p className="cr-bref" data-en-bref>
                {c.EN_BREF}
              </p>
              <div className="cr-presse">
                <Link className="p27-btn btn" href={c.HREF_DOSSIER} prefetch={false}>
                  {c.BOUTON}
                </Link>
                <p className="p27-micro">{c.MICRO}</p>
              </div>
            </div>
            <div className="fo-journal" role="img" aria-label={c.JOURNAL.alt}>
              <div className="fo-journal-tit">
                <span>{c.JOURNAL.titre}</span>
                <small>{c.JOURNAL.mention}</small>
              </div>
              <div className="fo-col" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </div>
              <div className="fo-annonce" aria-hidden="true">
                <b>{c.JOURNAL.accroche}</b>
                <span>{c.JOURNAL.appui}</span>
                <em>{c.JOURNAL.bouton}</em>
              </div>
              <div className="fo-col" aria-hidden="true">
                <i />
                <i />
                <i />
              </div>
            </div>
          </div>
        </Section>

        <Section fond="sable" etiquette="t-co" id="comment">
          <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
          <ol className="fo-etapes fo-etapes--4">
            {c.ETAPES.map((e) => (
              <li key={e.titre}>
                <Pastille nom={e.icone} />
                <span>
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </span>
              </li>
            ))}
          </ol>
        </Section>

        <Section etiquette="t-pq" id="pour-qui">
          <Titre niveau={2} texte={c.TITRE_FAUT} id="t-pq" />
          <ul className="fo-puces">
            {c.PUCES.map((p) => (
              <li key={p}>
                <Icone nom="coche" />
                {p}
              </li>
            ))}
          </ul>
          <div className="cr-presse">
            <Link className="p27-btn btn" href={c.HREF_DOSSIER} prefetch={false}>
              {c.BOUTON}
            </Link>
          </div>
        </Section>

        <FaqSection
          titre={c.TITRE_FAQ}
          id={c.FAQ_ID}
          questions={c.FAQ}
          dateIso={c.DATE_MAJ_ISO}
          dateLisible={c.DATE_MAJ_LISIBLE}
          liens={c.LIENS_FAQ}
        />
        <SuiviClicsLanding landing={c.LANDING_MESURE} />
      </div>
      <LandingViewTracker landing={c.LANDING_MESURE} />
    </CadrePage2027>
  );
}

import Link from "next/link";

import { LandingViewTracker } from "@/components/lp/LandingViewTracker";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SuiviClicsLanding } from "@/components/recrutement/landings/SuiviClicsLanding";

import * as c from "./contenu-2027";
import { jsonLdMemoIsere2027 } from "./jsonld-2027";
import { CoupureDePresse, Dechirure } from "./visuels";

/**
 * Le bouton unique de la page : le dossier (3 minutes, sans CV). `btn` + `lp-app` SUR le lien : `SuiviClicsLanding`
 * suit `a.btn` dont `closest(".lp-app")` existe (l'élément lui-même compte), sans faire entrer la page sous la feuille
 * de l'ancienne landing (`.lp-app section`, `.lp-app .btn`).
 */
function Bouton({ clair = false }: { clair?: boolean }) {
  return (
    <Link
      className={clair ? "p27-btn btn lp-app mi-cta mi-btn--clair" : "p27-btn btn lp-app mi-cta"}
      href={c.HREF_DOSSIER}
      prefetch={false}
    >
      {c.BOUTON}
    </Link>
  );
}

/**
 * « Le Mémo de l'Isère » v2027 : « la coupure de presse ». Serveur ; la mesure de la landing (vue de page, clics sur
 * les boutons) est conservée : `LandingViewTracker` et `SuiviClicsLanding` sont les MÊMES composants que l'ancienne
 * page. Le dossier reste l'unique action ; l'ancre `#postuler`, publiée dans une annonce, est conservée.
 * CSS : `public/refonte/pages/memo-isere.css`.
 */
export function CorpsMemoIsere2027() {
  return (
    <CadrePage2027 cle="memo-isere">
      <FeuillePage2027 cle="memo-isere" />
      <JsonLd graphe={[jsonLdMemoIsere2027()]} />
      <div className="mi">
        {/* 1. Premier écran : l'annonce, entourée au stylo */}
        <section className="mi-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane items={c.FIL} />
            {/* Ancre publiée dans une annonce : à ne pas retirer. */}
            <span id="postuler" />
            <div className="mi-hero-g">
              <div className="mi-hero-t">
                <p className="mi-kick">{c.CANAL}</p>
                <Titre niveau={1} texte={c.H1} id="hero-heading" />
              </div>
              <figure className="mi-hero-fig">
                <CoupureDePresse
                  alt={c.JOURNAL.alt}
                  titre={c.JOURNAL.titre}
                  mention={c.JOURNAL.mention}
                  accroche={c.JOURNAL.accroche}
                  appui={c.JOURNAL.appui}
                  bouton={c.JOURNAL.bouton}
                />
              </figure>
              <div className="mi-hero-a">
                <p className="mi-lead">{c.APPUI}</p>
                <Bouton />
                <p className="p27-micro">{c.MICRO}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Comment ça marche : quatre colonnes de journal */}
        <section className="mi-comment" id="comment" aria-labelledby="t-co">
          <Dechirure classe="mi-dechirure--ivoire" />
          <div className="p27-in">
            <div className="mi-tete">
              <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
              <div className="mi-bref">
                <p className="mi-bref-t">{c.TITRE_EN_BREF}</p>
                <p data-en-bref>{c.EN_BREF}</p>
              </div>
            </div>
            <ol className="mi-colonnes">
              {c.ETAPES.map((e, i) => (
                <li key={e.titre}>
                  <span className="mi-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3>{e.titre}</h3>
                  <p>{e.appui}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. Ce qu'il faut, la commission : trois tampons */}
        <section className="mi-faut" id="pour-qui" aria-labelledby="t-pq">
          <div className="p27-in mi-faut-g">
            <div>
              <Titre niveau={2} texte={c.TITRE_FAUT} id="t-pq" />
              <ul className="mi-tampons">
                {c.PUCES.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
            <div className="mi-com">
              <p className="mi-com-gros">
                <b>{c.COMMISSION.gros}</b> <span>{c.COMMISSION.suite}</span>
              </p>
              <p className="mi-com-detail">{c.COMMISSION.detail}</p>
              <Bouton />
            </div>
          </div>
        </section>

        {/* 4. Questions */}
        <section className="mi-faq" aria-labelledby="t-faq">
          <div className="p27-in mi-faq-g">
            <div>
              <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
              <p className="mi-maj">
                Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
              </p>
            </div>
            <div>
              <Faq id={c.FAQ_ID} questions={c.FAQ} premiereOuverte />
              <ul className="mi-liens">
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
        </section>

        {/* 5. Dernier écran */}
        <section className="mi-fin" aria-labelledby="t-fin">
          <div className="p27-in mi-fin-in">
            <Titre niveau={2} texte={c.FINAL} id="t-fin" large />
            <Bouton clair />
          </div>
        </section>

        {/* Barre collante, téléphone seulement : CSS pur (sticky), aucun JavaScript */}
        <div className="mi-barre">
          <Bouton />
        </div>
        <SuiviClicsLanding landing={c.LANDING_MESURE} />
      </div>
      <LandingViewTracker landing={c.LANDING_MESURE} />
    </CadrePage2027>
  );
}

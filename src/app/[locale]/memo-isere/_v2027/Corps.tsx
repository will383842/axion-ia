import Link from "next/link";

import { LandingViewTracker } from "@/components/lp/LandingViewTracker";
import { FaqSection, Icone } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SuiviClicsLanding } from "@/components/recrutement/landings/SuiviClicsLanding";

import * as c from "./contenu-2027";
import { jsonLdMemoIsere2027 } from "./jsonld-2027";

/** Décor du mémo de poche : fichier SVG statique (couleurs exactes de la charte), dimensions réservées. */
const MEMO_SRC = "/refonte/pages/memo-isere/memo-de-poche.svg";

/** Bouton vers le dossier. La classe `btn` est lue par `SuiviClicsLanding` (mesure des clics) : à garder. */
function BoutonDossier({ classe = "" }: { classe?: string }) {
  return (
    <Link className={`p27-btn btn ${classe}`.trim()} href={c.HREF_DOSSIER} prefetch={false}>
      {c.BOUTON}
    </Link>
  );
}

/**
 * « Le Mémo de l'Isère » v2027. Serveur ; la mesure de la landing (vue de page, clics sur les boutons) est conservée :
 * `LandingViewTracker` et `SuiviClicsLanding` sont les MÊMES composants que l'ancienne page. Le dossier (3 minutes,
 * sans CV) reste l'unique action ; l'ancre `#postuler`, publiée dans une annonce, est conservée.
 *
 * Idée visuelle (reprise du 22/12/2026) : un mémo de poche. Une fiche bristol inclinée, tenue par un trombone, porte
 * le calcul de l'apporteur ; un cachet rappelle l'Isère, sans carte. Feuille propre :
 * `public/refonte/pages/memo-isere.css` (classes `mi-*`).
 */
export function CorpsMemoIsere2027() {
  return (
    <CadrePage2027 cle="memo-isere">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="memo-isere" />
      <JsonLd graphe={[jsonLdMemoIsere2027()]} />
      <div className="lp-app mi">
        {/* 1. Premier écran : le gain, le mémo de poche, un bouton */}
        <section className="mi-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane items={c.FIL} />
            {/* Ancre publiée dans une annonce : à ne pas retirer. */}
            <span id="postuler" />
            <div className="mi-hero-g">
              <p className="mi-kick">{c.CANAL}</p>
              <h1 className="p27-h p27-h--1" id="hero-heading">
                {c.H1.map((l) => (
                  <span key={"accent" in l ? l.accent : l.texte} className="mi-ligne">
                    {l.texte}
                    {"accent" in l ? <em className="p27-acc">{l.accent}</em> : null}{" "}
                  </span>
                ))}
              </h1>
              <p className="mi-lead">{c.APPUI}</p>
              <figure className="mi-fig">
                {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique, dimensions réservées, image du premier écran */}
                <img
                  src={MEMO_SRC}
                  alt={c.MEMO.alt}
                  width="560"
                  height="460"
                  fetchPriority="high"
                />
                <figcaption className="mi-fiche">
                  <span className="mi-fiche-t">{c.MEMO.titre}</span>
                  <span className="mi-fiche-l">{c.MEMO.ligne1}</span>
                  <b className="mi-fiche-m">{c.MEMO.montant}</b>
                  <span className="mi-fiche-l">{c.MEMO.ligne3}</span>
                  <small className="mi-fiche-n">{c.MEMO.note}</small>
                </figcaption>
              </figure>
              <div className="mi-actions">
                <BoutonDossier />
                <a className="p27-btn mi-btn--contour" href="#comment">
                  {c.SECONDAIRE}
                </a>
                <p className="p27-micro">{c.MICRO}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. Comment ça marche : quatre feuillets le long d'un trait de crayon, sur fond sombre */}
        <section className="mi-comment" id="comment" aria-labelledby="t-co">
          <div className="p27-in">
            <div className="mi-tete">
              <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
              <p className="mi-bref" data-en-bref>
                {c.EN_BREF}
              </p>
            </div>
            <ol className="mi-etapes">
              {c.ETAPES.map((e, i) => (
                <li key={e.titre}>
                  <span className="mi-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <Icone nom={e.icone} className="mi-ico" />
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. Ce qu'il faut : trois fiches de tailles inégales et la fiche « commission » */}
        <section className="mi-faut" id="pour-qui" aria-labelledby="t-pq">
          <div className="p27-in">
            <Titre niveau={2} texte={c.TITRE_FAUT} id="t-pq" />
            <div className="mi-bento">
              <ul className="mi-fiches">
                {c.PUCES.map((p, i) => (
                  <li key={p}>
                    <Icone nom="coche" className="mi-coche" />
                    <b>{p}</b>
                    <span>{c.PUCES_APPUI[i]}</span>
                  </li>
                ))}
              </ul>
              <aside className="mi-com" aria-label={c.FICHE_COMMISSION.titre}>
                <p className="mi-com-t">{c.FICHE_COMMISSION.titre}</p>
                <p className="mi-com-m">{c.FICHE_COMMISSION.montant}</p>
                <p className="mi-com-l">{c.FICHE_COMMISSION.libelle}</p>
                <p className="mi-com-n">{c.FICHE_COMMISSION.note}</p>
                <p className="mi-com-n">{c.PRUDENCE}</p>
                <p className="mi-com-j">{c.FICHE_COMMISSION.journee}</p>
              </aside>
            </div>
            <div className="mi-suite">
              <BoutonDossier />
            </div>
          </div>
        </section>

        <FaqSection
          titre={c.TITRE_FAQ}
          id={c.FAQ_ID}
          questions={c.FAQ}
          dateIso={c.DATE_MAJ_ISO}
          dateLisible={c.DATE_MAJ_LISIBLE}
          liens={c.LIENS_FAQ}
        />

        {/* 5. Appel final : un dernier feuillet */}
        <section className="mi-final" aria-labelledby="t-fin">
          <div className="p27-in">
            <div className="mi-final-f">
              <Titre niveau={2} texte={c.FINAL.titre} id="t-fin" />
              <p>{c.FINAL.appui}</p>
              <BoutonDossier />
            </div>
          </div>
        </section>

        <SuiviClicsLanding landing={c.LANDING_MESURE} />
      </div>
      <LandingViewTracker landing={c.LANDING_MESURE} />
    </CadrePage2027>
  );
}

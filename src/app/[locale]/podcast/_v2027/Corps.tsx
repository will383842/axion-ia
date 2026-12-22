import Link from "next/link";

import { PodcastRequestForm } from "@/components/forms/PodcastRequestForm";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";

import * as c from "./contenu-2027";
import { jsonLdPodcast2027 } from "./jsonld-2027";
import { Onde, Picto, Plateau, type NomPicto } from "./visuels";

const PICTOS_COMPRIS: ReadonlyArray<NomPicto> = ["lieu", "montage", "fichiers"];

/**
 * « Podcast dirigeants » v2027 : « le plateau dans vos locaux ». Serveur, aucun JavaScript client nouveau : le
 * formulaire est `PodcastRequestForm`, le MÊME composant que l'ancienne page (champs, consentement, Turnstile, Server
 * Action : inchangés). La carte du formulaire garde l'habillage commun des formulaires du site (`contact-recherche`,
 * `formulaires`) ; tout le reste vient de `public/refonte/pages/podcast.css`.
 */
export function CorpsPodcast2027() {
  return (
    <CadrePage2027 cle="podcast">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="podcast" />
      <JsonLd graphe={[jsonLdPodcast2027()]} />
      <div className="pc">
        {/* 1. Premier écran : le plateau, dans un bureau */}
        <section className="pc-hero" aria-labelledby="hero-heading">
          <div className="p27-in">
            <FilAriane items={c.FIL} />
            <div className="pc-hero-g">
              <div className="pc-hero-t">
                <Titre niveau={1} texte={c.H1} id="hero-heading" />
              </div>
              <figure className="pc-hero-fig">
                <Plateau alt={c.ALT_VISUEL} />
              </figure>
              <div className="pc-hero-a">
                <p className="pc-lead">{c.APPUI}</p>
                <a className="p27-btn pc-cta" href="#formulaire">
                  {c.BOUTON_HERO}
                </a>
                <p className="p27-micro">{c.MICRO_HERO}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 2. La demande : ce qui est compris, le formulaire */}
        <section className="pc-demande" aria-labelledby="t-de">
          <Onde classe="pc-onde--haut" />
          <div className="p27-in pc-demande-g">
            <div className="pc-compris">
              <h2 className="p27-h p27-h--2" id="t-de">
                {c.TITRE_COMPRIS.avant}
                <em className="p27-acc">{c.TITRE_COMPRIS.accent}</em>
              </h2>
              <ul className="pc-cartes">
                {c.COMPRIS.map((x, i) => (
                  <li key={x.titre}>
                    <Picto nom={PICTOS_COMPRIS[i] ?? "lieu"} />
                    <b>{x.titre}</b>
                  </li>
                ))}
              </ul>
              <div className="pc-bref">
                <p className="pc-bref-t">{c.TITRE_EN_BREF}</p>
                <p data-en-bref>{c.EN_BREF}</p>
              </div>
            </div>
            <div className="cr-carte pc-carte" id="formulaire">
              <h2 className="pc-carte-t">{c.TITRE_FORMULAIRE}</h2>
              <PodcastRequestForm />
            </div>
          </div>
        </section>

        {/* 3. Comment ça se passe : trois pistes */}
        <section className="pc-pistes" aria-labelledby="t-co">
          <div className="p27-in">
            <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
            <ol className="pc-etapes" aria-label="Les trois temps du podcast">
              {c.ETAPES.map((e, i) => (
                <li key={e.titre}>
                  <p className="pc-piste" aria-hidden="true">
                    {c.PISTE} <b>{i + 1}</b>
                  </p>
                  <Onde />
                  <h3>{e.titre}</h3>
                  <p className="pc-etape-p">{e.appui}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 4. Pourquoi : la phrase, puis où sert l'épisode */}
        <section className="pc-pourquoi" aria-labelledby="t-po">
          <div className="p27-in pc-pourquoi-g">
            <div>
              <Titre niveau={2} texte={c.TITRE_POURQUOI} id="t-po" />
              <p className="pc-phrase">{c.POURQUOI}</p>
              <p className="pc-plus">{c.POURQUOI_PLUS}</p>
            </div>
            <ul className="pc-usages">
              {c.USAGES.map((u) => (
                <li key={u.id} className={`pc-usage pc-usage--${u.id}`}>
                  <Picto nom={u.id} />
                  <b>{u.nom}</b>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 5. Questions */}
        <section className="pc-faq" aria-labelledby="t-faq">
          <div className="p27-in pc-faq-g">
            <div>
              <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
              <p className="pc-maj">
                Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
              </p>
            </div>
            <div>
              <Faq id={c.FAQ_ID} questions={c.FAQ} premiereOuverte />
              <ul className="pc-liens">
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

        {/* 6. Dernier écran */}
        <section className="pc-fin" id="appel-final" aria-labelledby="t-final">
          <div className="p27-in pc-fin-in">
            <div>
              <Titre niveau={2} texte={c.FINAL.titre} id="t-final" large />
              <p className="pc-fin-st">{c.FINAL.appui}</p>
            </div>
            <a className="p27-btn pc-btn--clair" href="#formulaire">
              {c.FINAL.bouton}
            </a>
          </div>
        </section>
      </div>
    </CadrePage2027>
  );
}

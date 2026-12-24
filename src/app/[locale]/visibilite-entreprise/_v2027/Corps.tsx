import Link from "next/link";

import { FaqSection, Icone } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";

import * as c from "./contenu-2027";
import { jsonLdVisibilite2027 } from "./jsonld-2027";

/** Décor de la devanture : fichier SVG statique (couleurs exactes de la charte), dimensions réservées. */
const DEVANTURE_SRC = "/refonte/pages/visibilite-entreprise/devanture.svg";

/** La fiche d'entreprise d'exemple (décorative : le texte utile est dans la page). */
function Fiche({ classe }: { classe: string }) {
  return (
    <div className={`ve-fiche ${classe}`} aria-hidden="true">
      <div className="ve-fiche-n">
        <i />
        <div>
          <b>{c.FENETRE.nom}</b>
          <small>{c.FENETRE.sous}</small>
        </div>
      </div>
      <div className="ve-fiche-l">
        <i />
        <i />
        <i />
      </div>
      <span className="ve-fiche-s">
        {c.FENETRE.lien}
        <Icone nom="fleche" />
      </span>
    </div>
  );
}

/**
 * « Visibilité entreprise » v2027 : page de présentation, sans formulaire. Serveur seulement, aucun JavaScript client.
 *
 * Idée visuelle (reprise du 22/12/2026) : la fiche d'entreprise « en vitrine ». Une devanture (enseigne éclairée,
 * store, porte) expose la fiche d'exemple, devant une pile de fiches décalées. Feuille propre :
 * `public/refonte/pages/visibilite-entreprise.css` (classes `ve-*`).
 */
export function CorpsVisibilite2027() {
  return (
    <CadrePage2027 cle="visibilite-entreprise">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="visibilite-entreprise" />
      <JsonLd graphe={[jsonLdVisibilite2027()]} />

      {/* 1. Premier écran : le gain, la devanture, un bouton */}
      <section className="ve-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane items={c.FIL} />
          <div className="ve-hero-g">
            <p className="ve-kick">{c.SURTITRE}</p>
            <h1 className="p27-h p27-h--1" id="hero-heading">
              {c.H1.map((l) => (
                <span key={l.texte} className="ve-ligne">
                  {l.texte}
                  {"accent" in l ? <em className="p27-acc">{l.accent}</em> : null}{" "}
                </span>
              ))}
            </h1>
            <p className="ve-lead">{c.APPUI}</p>
            <figure className="ve-fig">
              {/* eslint-disable-next-line @next/next/no-img-element -- SVG statique, dimensions réservées, image du premier écran */}
              <img
                src={DEVANTURE_SRC}
                alt={c.FENETRE.alt}
                width="560"
                height="420"
                fetchPriority="high"
              />
              <span className="ve-enseigne" aria-hidden="true">
                {c.FENETRE.nom}
              </span>
              <div className="ve-vitrine">
                <Fiche classe="ve-fiche--vitrine" />
              </div>
              <figcaption className="ve-exemple">{c.FENETRE.exemple}</figcaption>
            </figure>
            <div className="ve-actions">
              <Link className="p27-btn" href="/fr/appel" prefetch={false}>
                {c.BOUTON_APPEL}
              </Link>
              <Link className="ve-lien" href="/fr/contact" prefetch={false}>
                {c.BOUTON_ECRIRE}
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 2. En trois temps : trois fiches qui se chevauchent, en pile décalée */}
      <section className="ve-trois" id="trois" aria-labelledby="t-tr">
        <div className="p27-in">
          <Titre niveau={2} texte={c.TITRE_TROIS} id="t-tr" />
          <ol className="ve-pile" aria-label="Les trois temps">
            {c.ETAPES.map((e, i) => (
              <li key={e.titre}>
                <span className="ve-num" aria-hidden="true">
                  {i + 1}
                </span>
                <Icone nom={e.icone} className="ve-ico" />
                <b>{e.titre}</b>
                <span>{e.appui}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 3. Ce que montre la fiche : la fiche d'exemple sous le projecteur, annotée (bande sombre) */}
      <section className="ve-montre" aria-labelledby="t-fi">
        <div className="p27-in ve-montre-g">
          <div className="ve-montre-t">
            <Titre niveau={2} texte={c.TITRE_FICHE} id="t-fi" />
            <p className="ve-bref" data-en-bref>
              {c.EN_BREF}
            </p>
          </div>
          <div className="ve-scene">
            <Fiche classe="ve-fiche--grande" />
            <span className="ve-cachet" aria-hidden="true">
              {c.CACHET}
            </span>
          </div>
          <ul className="ve-notes">
            {c.NOTES.map((n) => (
              <li key={n.titre}>
                <b>{n.titre}</b>
                <span>{n.appui}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 4. Pour aller plus loin : quatre tuiles de tailles inégales */}
      <section className="ve-liens-s" aria-labelledby="t-li">
        <div className="p27-in">
          <Titre niveau={2} texte={c.TITRE_LIENS} id="t-li" large />
          <ul className="ve-tuiles">
            {c.TUILES.map((t) => (
              <li key={t.href}>
                <Link href={t.href} prefetch={false}>
                  <Icone nom={t.icone} className="ve-ico" />
                  <b>{t.titre}</b>
                  <span>{t.appui}</span>
                  <Icone nom="fleche" className="ve-go" />
                </Link>
              </li>
            ))}
          </ul>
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

      {/* 6. Appel final : l'enseigne allumée, la nuit */}
      <section className="ve-final" id="appel-final" aria-labelledby="t-final">
        <div className="p27-in">
          <div className="ve-neon">
            <h2 className="p27-h p27-h--2" id="t-final">
              {c.FINAL.titre}
            </h2>
          </div>
          <p className="ve-final-a">{c.FINAL.appui}</p>
          <div className="ve-final-act">
            <Link className="p27-btn" href="/fr/appel" prefetch={false}>
              {c.FINAL.bouton}
            </Link>
            <Link href={c.FINAL.lien.href} prefetch={false}>
              {c.FINAL.lien.nom}
            </Link>
          </div>
        </div>
      </section>
    </CadrePage2027>
  );
}

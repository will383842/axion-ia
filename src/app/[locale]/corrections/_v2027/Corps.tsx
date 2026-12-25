/**
 * Les Corrections, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau, aucun formulaire.
 * « Signaler une erreur » ouvre un message préparé (`mailto:`), comme la maquette.
 * Rendu seulement si `pageNouvelle("corrections", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/methodo-transparence.css` (héros, trio, pied : commun aux pages de confiance) et
 * `public/refonte/pages/charte-corrections.css` (sections propres), fichiers statiques sous `.p27`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { PictoTrait, type NomPictoTrait } from "@/components/pages-2027/socle/PictoTrait";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  AFFICHAGE,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  FAQ,
  FIL,
  FIN,
  H1,
  LIBELLE_SIGNALER,
  MAILTO_SIGNALER,
  MODELE,
  PARCOURS,
  PERIMETRE,
  TITRE_FAQ,
  TRIO,
} from "./contenu-2027";
import { jsonLdCorrections2027 } from "./jsonld-2027";
import { PiedProduction } from "./visuels";

/** Pictogrammes (décor, repris de la maquette), dans l'ordre du contenu. */
const PIC_ETAPES: ReadonlyArray<NomPictoTrait> = ["courrier", "horloge", "recherche", "coche"];
const PIC_POINTS: ReadonlyArray<NomPictoTrait> = ["calendrier", "boucle", "coche"];
const PIC_TRIO: Readonly<Record<string, NomPictoTrait>> = {
  "/fr/charte-editoriale": "stylo",
  "/fr/transparence": "oeil",
  "/fr/corrections": "drapeau",
};

export function CorpsCorrections2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="methodo-transparence" />
      <FeuillePage2027 cle="charte-corrections" />
      <JsonLd graphe={jsonLdCorrections2027()} />

      {/* 1. Héros : titre, phrase citable, bouton, barre des trois pages de confiance, modèle de message */}
      <section className="mt-hero cc-hero" aria-labelledby="hero-heading">
        <div className="p27-in mt-hero-in cc-hero-in">
          <div className="mt-tx cc-tx">
            <FilAriane items={FIL} />
            <Titre niveau={1} id="hero-heading" texte={H1} />
            <p className="mt-intro" data-en-bref>
              {EN_BREF}
            </p>
            <div className="mt-actions">
              <a className="p27-btn" href={MAILTO_SIGNALER}>
                {LIBELLE_SIGNALER}
              </a>
            </div>
            <nav className="mt-trio" aria-label="Confiance : charte, transparence, corrections">
              {TRIO.map((t) =>
                t.courant ? (
                  <span key={t.href} aria-current="page">
                    <PictoTrait nom={PIC_TRIO[t.href]!} />
                    {t.nom}
                  </span>
                ) : (
                  <Link key={t.href} href={t.href} prefetch={false}>
                    <PictoTrait nom={PIC_TRIO[t.href]!} />
                    {t.nom}
                  </Link>
                ),
              )}
            </nav>
          </div>
          <div className="cc-mail" role="group" aria-labelledby="mdl">
            <p className="cc-cachet" aria-hidden="true">
              <span>{MODELE.cachet.haut}</span>
              <small>{MODELE.cachet.bas}</small>
            </p>
            <p className="cc-mail-barre">
              <PictoTrait nom="courrier" />
              <span id="mdl">{MODELE.titre}</span>
            </p>
            <p className="cc-mail-ph">{MODELE.phrase}</p>
            <dl>
              {MODELE.champs.map((c) => (
                <div key={c.nom}>
                  <dt>{c.nom}</dt>
                  <dd>{c.exemple}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* 2. Après votre signalement */}
      <Section fond="peche" id="parcours" etiquette="t-par">
        <Titre niveau={2} id="t-par" large texte={PARCOURS.titre} />
        <ol className="cc-etapes" aria-label={PARCOURS.etiquette}>
          {PARCOURS.etapes.map((e, i) => (
            <li key={e.titre}>
              <span className="cc-d">
                <PictoTrait nom={PIC_ETAPES[i]!} />
              </span>
              <h3>{e.titre}</h3>
              {e.texte ? <p>{e.texte}</p> : null}
            </li>
          ))}
        </ol>
      </Section>

      {/* 3. Ce qui est une correction */}
      <Section id="perimetre" etiquette="t-per">
        <Titre niveau={2} id="t-per" texte={PERIMETRE.titre} />
        <div className="cc-duo">
          <div className="cc-on cc-on--oui">
            <h3>
              <PictoTrait nom="coche" />
              <span>{PERIMETRE.oui.titre}</span>
            </h3>
            <p>{PERIMETRE.oui.phrase}</p>
            <ul>
              {PERIMETRE.oui.cas.map((c) => (
                <li key={c}>
                  <b>
                    <PictoTrait nom="coche" />
                  </b>
                  <span>{c}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="cc-on cc-on--non">
            <h3>
              <PictoTrait nom="fleche" />
              <span>{PERIMETRE.non.titre}</span>
            </h3>
            <p>{PERIMETRE.non.phrase}</p>
            <ul>
              {PERIMETRE.non.cas.map((c) => (
                <li key={c.href}>
                  {c.avant}
                  <Link className="cc-lien" href={c.href} prefetch={false}>
                    {c.lien}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* 4. Une correction se voit */}
      <Section fond="sable" id="affichage" etiquette="t-aff">
        <div className="cc-voit">
          <div>
            <Titre niveau={2} id="t-aff" large texte={AFFICHAGE.titre} />
            <ul className="cc-pts">
              {AFFICHAGE.points.map((p, i) => (
                <li key={p}>
                  <PictoTrait nom={PIC_POINTS[i]!} />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
          <article className="cc-art">
            <span className="cc-ex">{AFFICHAGE.exemple.etiquette}</span>
            <p className="cc-bande">
              <PictoTrait nom="boucle" />
              <span>{AFFICHAGE.exemple.bande}</span>
            </p>
            <p>
              <s>{AFFICHAGE.exemple.ancien}</s> <mark>{AFFICHAGE.exemple.nouveau}</mark>
              {AFFICHAGE.exemple.suite}
            </p>
          </article>
        </div>
      </Section>

      {/* 5. Questions (texte visible = FAQPage) */}
      <Section id="questions" etiquette="t-faq">
        <div className="cc-faq-g">
          <Titre niveau={2} id="t-faq" texte={TITRE_FAQ} />
          <div className="cc-faq-l">
            <Faq id="faq-corrections" questions={FAQ} premiereOuverte />
          </div>
        </div>
      </Section>

      {/* 6. Dernier écran */}
      <Section fond="mocha" id="contact-final" etiquette="t-final">
        <Titre niveau={2} id="t-final" large texte={FIN.titre} />
        <div className="mt-actions">
          <a className="p27-btn" href={MAILTO_SIGNALER}>
            {LIBELLE_SIGNALER}
          </a>
          <p className="p27-micro">{FIN.micro}</p>
        </div>
        <p className="mt-fin-q">
          Une question ?{" "}
          <Link className="mt-lien" href={FIN.contact.href} prefetch={false}>
            {FIN.contact.libelle}
          </Link>
          .
        </p>
      </Section>
      <PiedProduction iso={DATE_MAJ_ISO} lisible={DATE_MAJ_LISIBLE} />
    </CadrePage2027>
  );
}

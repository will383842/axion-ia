/**
 * La Charte éditoriale, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("charte-editoriale", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/methodo-transparence.css` (héros, trio, pied : commun aux pages de confiance) et
 * `public/refonte/pages/charte-corrections.css` (sections propres), fichiers statiques sous `.p27`.
 */
import Image from "next/image";
import Link from "next/link";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  ALT_SCEAU,
  CLE_PAGE,
  DATEE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  EN_BREF,
  FAQ,
  FIL,
  FIN,
  H1,
  INDEPENDANCE,
  MISSION,
  PRODUCTION,
  PUCE,
  SIGNATURE,
  SOURCES,
  TITRE_FAQ,
  TRIO,
} from "./contenu-2027";
import { jsonLdCharte2027 } from "./jsonld-2027";
import { Coche, PiedProduction, Sceau } from "./visuels";

const PORTRAIT = "/refonte/pages/a-propos/williams-jullin-visage";

export function CorpsCharte2027() {
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="methodo-transparence" />
      <FeuillePage2027 cle="charte-corrections" />
      <JsonLd graphe={jsonLdCharte2027()} />

      {/* 1. Héros : titre, phrase citable, barre des trois pages de confiance, feuille « Charte » */}
      <section className="mt-hero" aria-labelledby="hero-heading">
        <div className="p27-in mt-hero-in">
          <div className="mt-tx">
            <FilAriane items={FIL} />
            <p className="mt-chip">{PUCE}</p>
            <Titre niveau={1} id="hero-heading" texte={H1} />
            <p className="mt-intro" data-en-bref>
              {EN_BREF}
            </p>
            <nav className="mt-trio" aria-label="Confiance : charte, transparence, corrections">
              {TRIO.map((t) =>
                t.courant ? (
                  <span key={t.href} aria-current="page">
                    {t.nom}
                  </span>
                ) : (
                  <Link key={t.href} href={t.href} prefetch={false}>
                    {t.nom}
                  </Link>
                ),
              )}
            </nav>
          </div>
          <figure className="mt-vis" role="img" aria-label={ALT_SCEAU}>
            <Sceau />
          </figure>
        </div>
      </section>

      {/* 2. Mission */}
      <Section id="mission" etiquette="t-mission">
        <Titre niveau={2} id="t-mission" texte={MISSION.titre} />
        <ul className="cc-cartes cc-cartes--trois">
          {MISSION.cartes.map((c) => (
            <li key={c.titre}>
              <h3>{c.titre}</h3>
              <p>{c.texte}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* 3. De l'idée à la page publiée */}
      <Section fond="sable" id="production" etiquette="t-prod">
        <Titre niveau={2} id="t-prod" large texte={PRODUCTION.titre} />
        <ol className="cc-flux" aria-label={PRODUCTION.etiquette}>
          {PRODUCTION.etapes.map((e) => (
            <li key={e}>
              <h3>{e}</h3>
            </li>
          ))}
        </ol>
      </Section>

      {/* 4. Sources */}
      <Section id="sources" etiquette="t-src">
        <Titre niveau={2} id="t-src" texte={SOURCES.titre} />
        <ul className="cc-cartes cc-cartes--quatre">
          {SOURCES.lignes.map((l) => (
            <li key={l.titre}>
              <h3>{l.titre}</h3>
              <p>{l.texte}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* 5. Indépendance */}
      <Section fond="safran" id="independance" etiquette="t-ind">
        <Titre niveau={2} id="t-ind" texte={INDEPENDANCE.titre} />
        <ul className="cc-non">
          {INDEPENDANCE.lignes.map((l) => (
            <li key={l}>
              <Coche />
              <span>{l}</span>
            </li>
          ))}
        </ul>
      </Section>

      {/* 6. Qui répond des contenus */}
      <Section fond="mocha" id="signature" etiquette="t-sig">
        <div className="cc-sign">
          <Image
            className="cc-portrait"
            src={`${PORTRAIT}-600.webp`}
            width={600}
            height={760}
            sizes="260px"
            alt={SIGNATURE.alt}
            loading="lazy"
          />
          <div className="cc-sign-tx">
            <Titre niveau={2} id="t-sig" texte={SIGNATURE.titre} />
            <p>{SIGNATURE.texte}</p>
            <ul aria-label={SIGNATURE.etiquette}>
              <li>
                <Coche />
                <span>{SIGNATURE.point}</span>
              </li>
            </ul>
          </div>
        </div>
      </Section>

      {/* 7. Une charte datée */}
      <Section id="revision" etiquette="t-rev">
        <Titre niveau={2} id="t-rev" large texte={DATEE.titre} />
        <p className="cc-carte">
          <Coche />
          <span>{DATEE.texte}</span>
        </p>
      </Section>

      {/* 8. Questions (texte visible = FAQPage) */}
      <Section fond="sable" id="questions" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" large texte={TITRE_FAQ} />
        <Faq id="faq-charte" questions={FAQ} premiereOuverte />
      </Section>

      {/* 9. Dernier écran */}
      <Section fond="mocha" id="contact-final" etiquette="t-final">
        <Titre niveau={2} id="t-final" large texte={FIN.titre} />
        <div className="mt-actions">
          <BoutonAppel depuis="charte-editoriale" micro />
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

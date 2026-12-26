/**
 * La Transparence IA, corps v2027 : composant SERVEUR, aucun JavaScript client nouveau.
 * Rendu seulement si `pageNouvelle("transparence", locale)` (aperçu admin, ou clé à « nouvelle »).
 * CSS : `public/refonte/pages/methodo-transparence.css` (fichier statique, sous `.p27`), lié par `FeuillePage2027`.
 * Aucun formulaire : « Signaler une erreur » reste sur la page Corrections ; les droits passent par « Mes données ».
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import {
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  DONNEES,
  EN_BREF,
  ETIQUETTE,
  FAQ,
  FIL,
  FIN,
  H1,
  NE_FAISONS_PAS,
  PUCE,
  QUI,
  TRIO,
} from "./contenu-2027";
import { jsonLdTransparence2027 } from "./jsonld-2027";
import { Coche, PiedProduction } from "./visuels";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";

const FEUILLE = "methodo-transparence";

export function CorpsTransparence2027() {
  return (
    <CadrePage2027 cle="transparence">
      <FeuillePage2027 cle={FEUILLE} />
      <JsonLd graphe={jsonLdTransparence2027()} />

      {/* 1. Héros : titre, phrase citable, barre des trois pages de confiance, étiquette */}
      <section className="mt-hero" aria-labelledby="hero-heading">
        <div className="p27-in mt-hero-in">
          <div className="mt-tx">
            <FilAriane items={FIL} />
            <p className="mt-chip">{PUCE}</p>
            <Titre niveau={1} id="hero-heading" texte={H1} />
            <p className="mt-intro" data-en-bref>
              {EN_BREF}
            </p>
            <p className="mt-date">
              Dernière révision : <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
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
          <div className="mt-etiq" role="group" aria-labelledby="etq">
            <h2 id="etq">{ETIQUETTE.titre}</h2>
            <p className="mt-etiq-sous">{ETIQUETTE.sous}</p>
            <ul>
              {ETIQUETTE.lignes.map((l) => (
                <li key={l.texte}>
                  <Coche />
                  <span>
                    {l.texte}
                    {l.precision ? <small>{l.precision}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* 2. Qui fait quoi */}
      <Section id="qui" etiquette="t-qui">
        <Titre
          niveau={2}
          id="t-qui"
          texte={{ avant: "Qui fait quoi\u00a0: l’IA ou ", accent: "l’équipe" }}
        />
        <div className="mt-duo">
          {[QUI.ia, QUI.equipe].map((c) => (
            <div key={c.titre} className="mt-col">
              <h3>{c.titre}</h3>
              <ul>
                {c.lignes.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      {/* 3. Vos données et vos droits */}
      <Section fond="sable" id="donnees" etiquette="t-don">
        <Titre
          niveau={2}
          id="t-don"
          large
          texte={{ avant: "Vos données et ", accent: "vos droits" }}
        />
        <p className="mt-sous">{DONNEES.sous}</p>
        <ul className="mt-droits" aria-label="Vos droits">
          {DONNEES.droits.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
        <div className="mt-actions">
          <Link className="p27-btn" href={DONNEES.bouton.href} prefetch={false}>
            {DONNEES.bouton.libelle}
          </Link>
        </div>
        <p className="mt-liens">
          {DONNEES.liens.map((l) => (
            <Link key={l.href} className="mt-lien" href={l.href} prefetch={false}>
              {l.libelle}
            </Link>
          ))}
        </p>
      </Section>

      {/* 4. Ce que nous ne faisons pas */}
      <Section fond="mocha" id="cadre" etiquette="t-cadre">
        <Titre
          niveau={2}
          id="t-cadre"
          large
          texte={{ avant: "Nos engagements sur ", accent: "l’IA" }}
        />
        <ul className="mt-gros mt-gros--deux">
          {NE_FAISONS_PAS.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </Section>

      {/* 5. Questions (texte visible = FAQPage) */}
      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" large texte="Questions sur l’IA" />
        <Faq id="faq-transparence" questions={FAQ} />
      </Section>

      {/* 6. Dernier écran */}
      <Section fond="mocha" id="contact-final" etiquette="t-final" appelFinal>
        <Titre niveau={2} id="t-final" large texte={FIN.titre} />
        <p className="mt-sous">{FIN.appui}</p>
        <div className="mt-actions">
          <BoutonAppel depuis="transparence" micro />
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

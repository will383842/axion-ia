import Link from "next/link";

import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { FaqSection, Pastille } from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { prixJourneeIa } from "@/content/offre";

import * as c from "./contenu-2027";
import { jsonLdDemandeDevis2027 } from "./jsonld-2027";
import { FeuilleDevis } from "./visuels";

export { CorpsConfirmationDevis2027 } from "./Confirmation";

/**
 * « Demande de devis » v2027. Serveur, aucun JavaScript client nouveau : le formulaire est `UnifiedContactForm`, le MÊME
 * composant, avec les MÊMES props que l'ancienne page (type « devis », source, sous-type `?intervention=`) : champs,
 * Server Action, consentement et envoi inchangés. L'ancre `#formulaire` reste celle de la carte.
 *
 * Idée visuelle de la page (reprise du 22/12) : LE DEVIS COMME OBJET. Une feuille de devis dessinée, posée de biais, qui
 * déborde du premier écran sur la bande du formulaire ; les prix y sont des traits et le tampon dit la règle : « Sur
 * devis, après un échange ». CSS : `public/refonte/pages/demande-devis.css`, chargée après les feuilles de la famille.
 */
export function CorpsDemandeDevis2027({
  defaultIntervention,
}: {
  defaultIntervention?: string | undefined;
}) {
  return (
    <CadrePage2027 cle="demande-devis">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="demande-devis" />
      <JsonLd graphe={[jsonLdDemandeDevis2027()]} />

      {/* 1. Premier écran : le gain, une ligne, un bouton, la feuille de devis */}
      <section className="dv-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane items={c.FIL} />
          <div className="dv-hero-g">
            <div className="dv-hero-t">
              <Titre niveau={1} texte={c.H1} id="hero-heading" />
              <p className="dv-appui">{c.APPUI}</p>
              <div className="dv-actions">
                <a className="p27-btn" href="#formulaire">
                  {c.BOUTON}
                </a>
                <a className="dv-lien" href={c.LIEN_SANS_PROJET.href}>
                  {c.LIEN_SANS_PROJET.nom}
                </a>
              </div>
            </div>
            <FeuilleDevis />
          </div>
        </div>
      </section>

      {/* 2. Le formulaire réel, et ce qui se passe après l'envoi */}
      <section className="p27-sec p27-sec--sable dv-demande" aria-labelledby="t-apres">
        <div className="p27-in dv-demande-g">
          <div className="cr-carte" id="formulaire">
            <h2 className="cr-sr">{c.TITRE_FORMULAIRE}</h2>
            <UnifiedContactForm
              defaultType="devis"
              advancedOpenByDefault
              source="/demande-devis"
              {...(defaultIntervention ? { defaultSubType: defaultIntervention } : {})}
            />
          </div>
          <div className="dv-apres">
            <Titre niveau={2} texte={c.TITRE_APRES} id="t-apres" />
            <ol className="dv-frise">
              {c.FRISE.map((e, i) => (
                <li key={e.titre}>
                  <span className="dv-frise-n" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span className="dv-frise-t">
                    <b>{e.titre}</b>
                    <span>{e.appui}</span>
                  </span>
                  <Pastille nom={e.icone} />
                </li>
              ))}
            </ol>
            <p className="dv-bref" data-en-bref>
              {c.EN_BREF}
            </p>
          </div>
        </div>
      </section>

      {/* 3. Pas encore de projet précis : quatre portes, sur la bande sombre de la page */}
      <Section fond="mocha" etiquette="t-avant">
        <Titre niveau={2} texte={c.TITRE_AVANT} id="t-avant" />
        <ul className="dv-portes">
          {c.TUILES.map((t, i) => (
            <li key={t.href}>
              <Link className="dv-porte" href={t.href} prefetch={false}>
                {/* Le prix de la Journée IA en grand : lu de pricing.ts, jamais tapé. */}
                {i === 0 ? <span className="dv-porte-prix">{prixJourneeIa("fr")}</span> : null}
                <Pastille nom={t.icone} />
                <span className="dv-porte-t">
                  <b>{t.titre}</b>
                  <span>{t.appui}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <FaqSection
        titre={c.TITRE_FAQ}
        id={c.FAQ_ID}
        questions={c.FAQ}
        dateIso={c.DATE_MAJ_ISO}
        dateLisible={c.DATE_MAJ_LISIBLE}
        liens={c.LIENS_FAQ}
      />
    </CadrePage2027>
  );
}

/**
 * /fr/interventions/demande v2027 : composant SERVEUR autour du formulaire existant (`UnifiedContactForm`, déjà chargé
 * par l'ancienne page : aucun JavaScript ajouté). Le formulaire, ses champs, son antispam et son envoi ne changent pas.
 * Idée visuelle de la page : LE TRAJET DE VOTRE DEMANDE. Une fiche part, passe par l'équipe et revient en réponse :
 * trois arrêts reliés par un fil, à côté de la fiche à remplir (tamponnée « sans engagement »).
 * CSS : `interventions-demande.css` (propre à la page) ; `interventions.css` reste liée (repli des questions).
 */
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { FaqPliee } from "@/components/pages-2027/offres/PliTel";
import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import { SITE_URL, buildWebPageJsonLd } from "@/lib/seo";
import { Fleche, Picto } from "../../coaching-decouverte/_v2027/Pictos";
import { DATE_MAJ_DEMANDE_ISO, DATE_MAJ_DEMANDE_LISIBLE, DEMANDE as D } from "./contenu-2027";
import { TRAJET } from "./scene-2027";

export type ParamsFormulaire = Pick<
  ComponentProps<typeof UnifiedContactForm>,
  "defaultType" | "defaultSubType" | "defaultMessage"
>;

export function CorpsDemande2027({ formulaire }: { formulaire: ParamsFormulaire }): ReactNode {
  return (
    <CadrePage2027 cle="interventions-demande">
      <FeuillePage2027 cle="interventions" />
      <FeuillePage2027 cle="interventions-demande" />
      <section className="dm-hero" aria-labelledby="hero-heading">
        <div className="p27-in dm-hero-in">
          <div className="dm-tete">
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: "Demande", href: D.chemin },
              ]}
            />
            <p className="dm-chip">{D.chip}</p>
            <Titre niveau={1} texte={D.h1} id="hero-heading" />
            <p className="dm-appui">{D.appui}</p>

            <figure className="dm-trajet" data-hero-visuel>
              <svg
                className="dm-fil"
                viewBox="0 0 600 120"
                preserveAspectRatio="none"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M40 70C140 10 200 110 300 60S470 10 560 64" />
              </svg>
              <ol aria-label={TRAJET.legende}>
                {D.temps.map((t, i) => (
                  <li key={t.libelle}>
                    <span className="dm-arret">
                      <Picto nom={t.icone} />
                      <i aria-hidden="true">{i + 1}</i>
                    </span>
                    <b>{t.libelle}</b>
                  </li>
                ))}
              </ol>
            </figure>

            <p className="dm-aller">
              <a className="p27-btn" href="#formulaire" data-hero-bouton>
                {TRAJET.bouton}
              </a>
            </p>
          </div>

          <div className="dm-fiche">
            <p className="dm-tampon" aria-hidden="true">
              <b>{TRAJET.tampon.gras}</b>
              {TRAJET.tampon.suite}
            </p>
            <div className="iv-formulaire dm-formulaire" id="formulaire">
              <UnifiedContactForm {...formulaire} source={D.chemin} />
            </div>
          </div>

          <details className="dm-bref">
            <summary>En bref</summary>
            <p data-en-bref>{D.enBref}</p>
          </details>
        </div>
      </section>

      <Section fond="mocha" id="avant" etiquette="t-avant">
        <Titre niveau={2} texte={D.titreAlternatives} large id="t-avant" />
        <ul className="dm-bento">
          {D.alternatives.map((a, i) => (
            <li key={a.href}>
              <Link className="dm-case" href={a.href} prefetch={false}>
                {i === 0 ? <span className="dm-vedette">{TRAJET.vedette}</span> : null}
                <span className="dm-cpic">
                  <Picto nom={a.icone} />
                </span>
                <b>{a.titre}</b>
                <span className="dm-ct">{a.texte}</span>
                <span className="dm-go" aria-hidden="true">
                  <Fleche />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <div className="dm-faq">
          <div>
            <Titre niveau={2} texte={D.titreFaq} large id="t-faq" />
            <p className="dm-lieu">{TRAJET.lieu}</p>
          </div>
          <div>
            <FaqPliee id="faq-demande" questions={D.faq} />
            <p className="iv-maj">
              Mis à jour le <time dateTime={DATE_MAJ_DEMANDE_ISO}>{DATE_MAJ_DEMANDE_LISIBLE}</time>
            </p>
            <p className="iv-retour">
              <BoutonAppel depuis="interventions-demande" />
            </p>
          </div>
        </div>
      </Section>
      <JsonLd
        graphe={[
          buildWebPageJsonLd({
            locale: "fr",
            path: D.chemin,
            name: D.h1Texte,
            type: "ContactPage",
            description: D.description,
            dateModified: DATE_MAJ_DEMANDE_ISO,
            speakable: { selectors: ["h1", "[data-en-bref]"] },
            breadcrumb: { "@id": `${SITE_URL}/fr${D.chemin}#breadcrumb` },
          }),
        ]}
      />
    </CadrePage2027>
  );
}

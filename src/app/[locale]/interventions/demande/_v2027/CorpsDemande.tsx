/**
 * /fr/interventions/demande v2027 : composant SERVEUR autour du formulaire existant (`UnifiedContactForm`, déjà chargé
 * par l'ancienne page : aucun JavaScript ajouté). CSS : `interventions.css`, sous `.p27`.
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
import { Picto } from "../../coaching-decouverte/_v2027/Pictos";
import { DATE_MAJ_DEMANDE_ISO, DATE_MAJ_DEMANDE_LISIBLE, DEMANDE as D } from "./contenu-2027";

export type ParamsFormulaire = Pick<
  ComponentProps<typeof UnifiedContactForm>,
  "defaultType" | "defaultSubType" | "defaultMessage"
>;

export function CorpsDemande2027({ formulaire }: { formulaire: ParamsFormulaire }): ReactNode {
  return (
    <CadrePage2027 cle="interventions-demande">
      <FeuillePage2027 cle="interventions" />
      <section className="iv-hero iv-hero--demande" aria-labelledby="hero-heading">
        <div className="p27-in iv-demande">
          <div>
            <FilAriane
              items={[
                { nom: "Accueil", href: "/" },
                { nom: "Coaching IA", href: "/un-a-un" },
                { nom: "Demande", href: D.chemin },
              ]}
            />
            <p className="iv-chip">{D.chip}</p>
            <Titre niveau={1} texte={D.h1} id="hero-heading" />
            <p className="iv-appui">{D.appui}</p>
            <details className="iv-bref">
              <summary>En bref</summary>
              <p data-en-bref>{D.enBref}</p>
            </details>
            <ol className="iv-frise" aria-label="Les trois temps">
              {D.temps.map((t) => (
                <li key={t.libelle}>
                  <span className="iv-pic">
                    <Picto nom={t.icone} />
                  </span>
                  <b>{t.libelle}</b>
                </li>
              ))}
            </ol>
          </div>
          <div className="iv-formulaire" id="formulaire">
            <UnifiedContactForm {...formulaire} source={D.chemin} />
          </div>
        </div>
      </section>

      <Section fond="sable" id="avant" etiquette="t-avant">
        <Titre niveau={2} texte={D.titreAlternatives} large id="t-avant" />
        <ul className="iv-tuiles iv-tuiles--4">
          {D.alternatives.map((a) => (
            <li key={a.href}>
              <Link className="iv-tuile" href={a.href} prefetch={false}>
                <span className="iv-pic">
                  <Picto nom={a.icone} />
                </span>
                <span className="iv-tt">
                  <b>{a.titre}</b>
                  <span>{a.texte}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="questions" etiquette="t-faq">
        <Titre niveau={2} texte={D.titreFaq} large id="t-faq" />
        <FaqPliee id="faq-demande" questions={D.faq} />
        <p className="iv-maj">
          Mis à jour le <time dateTime={DATE_MAJ_DEMANDE_ISO}>{DATE_MAJ_DEMANDE_LISIBLE}</time>
        </p>
        <p className="iv-retour">
          <BoutonAppel depuis="interventions-demande" />
        </p>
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
            speakable: true,
            breadcrumb: { "@id": `${SITE_URL}/fr${D.chemin}#breadcrumb` },
          }),
        ]}
      />
    </CadrePage2027>
  );
}

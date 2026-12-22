import { UnifiedContactForm } from "@/components/forms/UnifiedContactForm";
import {
  FaqSection,
  Frise,
  Pastille,
  TuilesSection,
} from "@/components/pages-2027/formulaires/Parties";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import Link from "next/link";

import * as c from "./contenu-2027";
import { jsonLdDemandeDevis2027 } from "./jsonld-2027";
import { EnveloppeRecue, FeuilleDevis } from "./visuels";

/**
 * « Demande de devis » v2027. Serveur, aucun JavaScript client nouveau : le formulaire est `UnifiedContactForm`, le MÊME
 * composant, avec les MÊMES props que l'ancienne page (type « devis », source, sous-type `?intervention=`) : champs,
 * Server Action, consentement et envoi inchangés.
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
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="cr-grille dv-grille">
          <div className="cr-titre dv-titre">
            <Titre niveau={1} texte={c.H1} id="hero-heading" />
            <FeuilleDevis />
            <p className="cr-appui">{c.APPUI}</p>
          </div>
          <div className="cr-carte" id="formulaire">
            <h2 className="cr-sr">{c.TITRE_FORMULAIRE}</h2>
            <UnifiedContactForm
              defaultType="devis"
              advancedOpenByDefault
              source="/demande-devis"
              {...(defaultIntervention ? { defaultSubType: defaultIntervention } : {})}
            />
          </div>
          <div className="cr-suite">
            <p className="cr-bref" data-en-bref>
              {c.EN_BREF}
            </p>
            <Frise etiquette="Les trois temps" etapes={c.FRISE} />
          </div>
        </div>
      </Section>
      <TuilesSection
        fond="sable"
        etiquette="t-avant"
        titre={c.TITRE_AVANT}
        tuiles={c.TUILES}
        deux
      />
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

/**
 * Confirmation de la demande, sans JSON-LD (fiche § 5). Aucune donnée saisie n'est relue ni affichée.
 * Composition propre à la page : le titre et le bouton à gauche, le trajet de la demande à droite (trois cartes en
 * escalier, la première tamponnée). Les trois étapes restent une liste ordonnée, lue par les lecteurs d'écran.
 */
export function CorpsConfirmationDevis2027() {
  const k = c.CONFIRMATION;
  return (
    <CadrePage2027 cle="demande-devis">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <FeuillePage2027 cle="demande-devis" />
      <section className="dv-conf" aria-labelledby="hero-heading">
        <div className="p27-in">
          <nav className="p27-fil" aria-label="Fil d’Ariane">
            <ol>
              <li>
                <Link href="/fr" prefetch={false}>
                  {k.fil[0].nom}
                </Link>
              </li>
              <li aria-current="page">{k.fil[1].nom}</li>
            </ol>
          </nav>
          <div className="dv-conf-g">
            <div className="dv-conf-t">
              <Titre
                niveau={1}
                texte={{ avant: `${k.titre.a} `, accent: k.titre.b, apres: "." }}
                id="hero-heading"
              />
              <p className="cr-appui">{k.appui}</p>
            </div>
            <div className="dv-trajet">
              <EnveloppeRecue />
              <ol className="dv-pas" aria-label="La suite de votre demande">
                {k.etapes.map((e, i) => (
                  <li key={e} className={i === 0 ? "dv-fait" : undefined}>
                    <Pastille nom={k.icones[i] ?? "courrier"} />
                    <b>{e}</b>
                    <span className="dv-etat">{i === 0 ? "Fait" : "À venir"}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="cr-presse dv-conf-a">
              <Link className="p27-btn" href={k.presse.href} prefetch={false}>
                {k.presse.bouton}
              </Link>
              <p className="p27-micro">{k.presse.micro}</p>
            </div>
          </div>
        </div>
      </section>
      <Section etiquette="t-att">
        <Titre niveau={2} texte={k.titreAttendant} id="t-att" large />
        <ul className="cr-tuiles">
          {k.tuiles.map((e) => (
            <li key={e.href}>
              <Link className="cr-tuile" href={e.href} prefetch={false}>
                <Pastille nom={e.icone} />
                <span className="cr-autre-t">
                  <b>{e.titre}</b>
                  <span>{e.appui}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="cr-retour">
          <Link href={k.retour.href} prefetch={false}>
            {k.retour.nom}
          </Link>
        </p>
      </Section>
    </CadrePage2027>
  );
}

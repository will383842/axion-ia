import Link from "next/link";

import { LIGNE_REPLI } from "@/lib/equipe/repli-fiche-regles";
import { ContactFormDepuis } from "@/components/forms/ContactFormDepuis";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import * as c from "./contenu-2027";
import { Icone, Pastille } from "./icones";
import { jsonLdContact2027 } from "./jsonld-2027";

/**
 * « Nous écrire » v2027. Composant serveur, aucun JavaScript client nouveau : le formulaire est `ContactFormDepuis`,
 * le MÊME composant que l'ancienne page (champs, Server Action, honeypot, Turnstile, `?depuis=` : inchangés).
 */
export function CorpsContact2027() {
  return (
    <CadrePage2027 cle="contact">
      <FeuillePage2027 cle="contact-recherche" />
      <JsonLd graphe={[jsonLdContact2027()]} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="cr-grille">
          <div className="cr-titre">
            <p className="cr-chip">{c.SURTITRE}</p>
            <Titre niveau={1} texte={c.H1} id="hero-heading" />
            <p className="cr-appui">{c.APPUI}</p>
          </div>
          <div className="cr-carte group scroll-mt-24" id="formulaire">
            <h2 className="cr-sr">{c.TITRE_FORMULAIRE}</h2>
            {/* Visible seulement à l'arrivée par `#formulaire` (renvoi d'une fiche) : CSS `:target`, aucun JavaScript. */}
            <p className="text-fg-muted mb-3 hidden text-sm group-target:block">{LIGNE_REPLI}</p>
            <ContactFormDepuis />
          </div>
          <div className="cr-suite">
            <p className="cr-bref" data-en-bref>
              {c.EN_BREF}
            </p>
            <ol className="cr-frise" aria-label="Comment ça se passe">
              {c.FRISE.map((f) => (
                <li key={f.titre}>
                  <Pastille nom={f.icone as "stylo" | "personnes" | "courrier"} />
                  <b>{f.titre}</b>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Section>

      <Section fond="sable" etiquette="t-autres">
        <Titre niveau={2} texte={c.TITRE_AUTREMENT} id="t-autres" />
        <ul className="cr-autres">
          {c.AUTRES.map((a, i) => (
            <li key={a.href}>
              <Link className="cr-autre" href={a.href} prefetch={false}>
                <Pastille nom={i === 0 ? "calendrier" : "courrier"} />
                <span className="cr-autre-t">
                  <b>{a.titre}</b>
                  <span>{a.appui}</span>
                </span>
                <Icone nom="fleche" className="cr-go" />
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      <Section etiquette="t-faq">
        <div className="cr-faq-g">
          <div>
            <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
            <p className="p27-micro">
              Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div>
            <Faq id={c.FAQ_ID} questions={c.FAQ} />
            <ul className="cr-liens">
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
      </Section>
    </CadrePage2027>
  );
}

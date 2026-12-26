import Link from "next/link";
import { preload } from "react-dom";

import { FormulaireContactCourt } from "@/components/forms/FormulaireContactCourt";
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
 * « Nous écrire » v2027. Composant serveur ; le formulaire est `FormulaireContactCourt` (3 champs, îlot client) : la
 * MÊME Server Action que l'ancienne page (honeypot, limite de fréquence, Turnstile, `?depuis=` : inchangés). L'ancien
 * formulaire complet (`ContactFormDepuis` / `UnifiedContactForm`) reste intact pour ses autres usages.
 */
export function CorpsContact2027() {
  // La police des pages v2027 (`@font-face` de `socle-2027.css`) n'est découverte qu'avec la feuille de style : sans
  // ce préchargement elle arrive après le premier affichage et le texte du formulaire glisse au changement de police
  // (CLS > 0 en arrivant par `#formulaire`). Même fichier que celui du site : aucun octet de plus.
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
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
            {/* « En bref » : accordéon replié AVANT le formulaire au téléphone, ouvert dès 1000 px (maquette). */}
            <details className="cr-bref-pl" data-ouvert-ordi="">
              <summary>En bref</summary>
              <p className="cr-bref" data-en-bref>
                {c.EN_BREF}
              </p>
            </details>
          </div>
          <div className="cr-carte scroll-mt-24" id="formulaire">
            <h2 className="cr-sr">{c.TITRE_FORMULAIRE}</h2>
            <FormulaireContactCourt />
          </div>
          <div className="cr-suite">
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

      <Section etiquette="t-faq" appelFinal>
        <div className="cr-faq-g">
          <div>
            <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
            <p className="p27-micro">
              Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div>
            <Faq id={c.FAQ_ID} questions={c.FAQ} autresApres={2} />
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

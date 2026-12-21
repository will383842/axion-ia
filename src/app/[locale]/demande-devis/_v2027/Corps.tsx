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
import { Icone, Pastille, type NomIcone } from "../../contact/_v2027/icones";

import * as c from "./contenu-2027";
import { jsonLdDemandeDevis2027 } from "./jsonld-2027";

/**
 * « Demande de devis » v2027. Composant serveur ; le formulaire est `FormulaireContactCourt` réglé pour le devis : la
 * MÊME Server Action que l'ancienne page (type `devis`, source `/demande-devis`, `?intervention=` en sous-type,
 * leurre, limite de fréquence, Turnstile : inchangés). Mise en page et feuille de « Nous écrire » (même famille).
 */
export function CorpsDemandeDevis2027() {
  // Même raison que `contact` : sans ce préchargement, la police arrive après le premier affichage (CLS).
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  return (
    <CadrePage2027 cle={c.CLE}>
      <FeuillePage2027 cle="contact-recherche" />
      <JsonLd graphe={[jsonLdDemandeDevis2027()]} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="cr-grille">
          <div className="cr-titre">
            <p className="cr-chip">{c.SURTITRE}</p>
            <Titre niveau={1} texte={c.H1} id="hero-heading" />
            <p className="cr-appui">{c.APPUI}</p>
            <details className="cr-bref-pl" data-ouvert-ordi="">
              <summary>En bref</summary>
              <p className="cr-bref" data-en-bref>
                {c.EN_BREF}
              </p>
            </details>
          </div>
          <div className="cr-carte scroll-mt-24" id="formulaire">
            <h2 className="cr-sr">{c.TITRE_FORMULAIRE}</h2>
            <FormulaireContactCourt
              typeParDefaut="devis"
              sourceFixe="/demande-devis"
              sousTypeParam="intervention"
              entrepriseVisible
              {...c.FORMULAIRE}
            />
          </div>
          <div className="cr-suite">
            <ol className="cr-frise" aria-label="Les trois temps">
              {c.FRISE.map((f) => (
                <li key={f.titre}>
                  <Pastille nom={f.icone as NomIcone} />
                  <b>{f.titre}</b>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Section>

      <Section fond="sable" etiquette="t-avant">
        <Titre niveau={2} texte={c.TITRE_AVANT} id="t-avant" />
        <ul className="cr-tuiles cr-tuiles--2">
          {c.AVANT.map((a) => (
            <li key={a.href}>
              <Link className="cr-tuile" href={a.href} prefetch={false}>
                <Pastille nom={a.icone as NomIcone} />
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

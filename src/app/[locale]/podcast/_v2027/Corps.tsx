import Link from "next/link";
import { preload } from "react-dom";

import type { PageRefonte } from "@/lib/refonte/pages";

import { FormulairePodcast2027 } from "@/components/forms/PodcastRequestForm";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import { Icone, Pastille } from "../../contact/_v2027/icones";
import * as c from "./contenu-2027";
import { jsonLdPodcast2027 } from "./jsonld-2027";

/** Clé de la page : absente de `pages.ts` tant que l'allumage n'a pas eu lieu (cf. `page.tsx`). */
const CLE_PODCAST = "podcast" as PageRefonte;

/**
 * « Podcast dirigeants » v2027 (maquette 39). Composant serveur ; le formulaire est l'îlot client
 * `FormulairePodcast2027` (même Server Action que l'ancien, `forme=court`).
 */
export function CorpsPodcast2027() {
  preload("/refonte/polices/manrope-latin-var.woff2", {
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  });
  return (
    <CadrePage2027 cle={CLE_PODCAST}>
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="podcast" />
      <JsonLd graphe={[jsonLdPodcast2027()]} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="cr-grille">
          <div className="cr-titre">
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
            <h2 className="pc-titre-form" id="t-form">
              {c.TITRE_FORMULAIRE}
            </h2>
            <FormulairePodcast2027 />
          </div>
          <div className="cr-suite">
            <ul className="pc-compris" aria-label="Ce qui est compris">
              {c.COMPRIS.map((x) => (
                <li key={x}>
                  <span className="cr-pic">
                    <Icone nom="coche" />
                  </span>
                  {x}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      <Section fond="sable" etiquette="t-comment" id="comment">
        <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-comment" />
        <ol className="pc-pas" aria-label="Les trois temps du podcast">
          {c.PAS.map((p) => (
            <li key={p.titre}>
              <Pastille nom={p.icone} />
              <span>
                <b>{p.titre}</b>
                <span className="pc-pas-s">{p.appui}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>

      <Section etiquette="t-pourquoi" id="pourquoi">
        <Titre niveau={2} texte={c.TITRE_POURQUOI} id="t-pourquoi" />
        <p className="pc-pourquoi">{c.POURQUOI}</p>
        <details className="pc-plus">
          <summary>En lire plus</summary>
          <p>{c.POURQUOI_PLUS}</p>
        </details>
      </Section>

      <Section etiquette="t-faq" id="faq">
        <div className="cr-faq-g">
          <div>
            <Titre niveau={2} texte={c.TITRE_FAQ} id="t-faq" large />
            <p className="p27-micro">
              Mis à jour le <time dateTime={c.DATE_MAJ_ISO}>{c.DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
          <div>
            <Faq id={c.FAQ_ID} questions={c.FAQ} autresApres={2} premiereOuverte />
          </div>
        </div>
      </Section>

      <BandeauNuit id="final" titre={c.NUIT.titre} appui={c.NUIT.appui}>
        <Link className="p27-btn p27-btn--clair" href="#formulaire" prefetch={false}>
          {c.NUIT.bouton}
          <Icone nom="fleche" className="cr-go" />
        </Link>
      </BandeauNuit>
    </CadrePage2027>
  );
}

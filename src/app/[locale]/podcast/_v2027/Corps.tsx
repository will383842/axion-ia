import { PodcastRequestForm } from "@/components/forms/PodcastRequestForm";
import { FaqSection, HeroFormulaire, Pastille } from "@/components/pages-2027/formulaires/Parties";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import * as c from "./contenu-2027";
import { jsonLdPodcast2027 } from "./jsonld-2027";

/**
 * « Podcast dirigeants » v2027. Serveur, aucun JavaScript client nouveau : le formulaire est `PodcastRequestForm`, le
 * MÊME composant que l'ancienne page (champs, consentement, Turnstile, Server Action : inchangés).
 */
export function CorpsPodcast2027() {
  return (
    <CadrePage2027 cle="podcast">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <JsonLd graphe={[jsonLdPodcast2027()]} />
      <HeroFormulaire
        fil={c.FIL}
        h1={c.H1}
        appui={c.APPUI}
        enBref={c.EN_BREF}
        titreCarte={c.TITRE_FORMULAIRE}
        carte={<PodcastRequestForm />}
        apres={
          <ul className="fo-liste" aria-label="Ce qui est compris">
            {c.COMPRIS.map((x) => (
              <li key={x.titre}>
                <Pastille nom={x.icone} />
                {x.titre}
              </li>
            ))}
          </ul>
        }
      />
      <Section fond="sable" etiquette="t-co">
        <Titre niveau={2} texte={c.TITRE_COMMENT} id="t-co" />
        <ol className="fo-etapes" aria-label="Les trois temps du podcast">
          {c.ETAPES.map((e) => (
            <li key={e.titre}>
              <Pastille nom={e.icone} />
              <span>
                <b>{e.titre}</b>
                <span>{e.appui}</span>
              </span>
            </li>
          ))}
        </ol>
      </Section>
      <Section etiquette="t-po">
        <Titre niveau={2} texte={c.TITRE_POURQUOI} id="t-po" />
        <p className="fo-texte">{c.POURQUOI}</p>
        <details className="fo-plus">
          <summary>En lire plus</summary>
          <div>
            <p>{c.POURQUOI_PLUS}</p>
          </div>
        </details>
      </Section>
      <FaqSection
        titre={c.TITRE_FAQ}
        id={c.FAQ_ID}
        questions={c.FAQ}
        dateIso={c.DATE_MAJ_ISO}
        dateLisible={c.DATE_MAJ_LISIBLE}
        liens={c.LIENS_FAQ}
      />
      <BandeauNuit titre={c.FINAL.titre} appui={c.FINAL.appui}>
        <a className="p27-btn" href="#formulaire">
          {c.FINAL.bouton}
        </a>
      </BandeauNuit>
    </CadrePage2027>
  );
}

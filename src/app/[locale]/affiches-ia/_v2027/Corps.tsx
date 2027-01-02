/**
 * Corps v2027 de `/fr/affiches-ia` : composant SERVEUR, aucun JavaScript client. Les images d'abord. Textes des
 * affiches : `src/content/affiches.ts`. CSS : `public/refonte/pages/affiches.css`, fichier statique sous `.p27`.
 */
import Link from "next/link";

import { ImageAffiche } from "@/components/affiches/Affiche";
import { BoutonAppel } from "@/components/pages-2027/socle/BoutonAppel";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { DOSSIER_AFFICHES, VUE_ENSEMBLE, affichesDe } from "@/content/affiches";
import { catalogueOuvert } from "@/lib/refonte/catalogue-ouvert";
import {
  EN_BREF,
  FAQ,
  FIL,
  FIN,
  H1,
  LIEN_CATALOGUE,
  motAccent,
  PARTIES,
  PRIX_JOURNEE,
  TITRE_EN_BREF,
  TITRE_FAQ,
} from "./contenu-2027";
import { jsonLdAffiches2027 } from "./jsonld-2027";

export function CorpsAffiches2027() {
  const vue = `${DOSSIER_AFFICHES}/${VUE_ENSEMBLE.fichier}`;
  return (
    <CadrePage2027 cle="affiches">
      <FeuillePage2027 cle="affiches" />
      <JsonLd graphe={jsonLdAffiches2027()} />

      <section className="af-hero" aria-labelledby="hero-heading">
        <div className="p27-in">
          <FilAriane items={FIL} />
          <Titre niveau={1} id="hero-heading" texte={motAccent(H1)} />
          <ul className="af-ancres">
            {PARTIES.map((p) => (
              <li key={p.id}>
                <a href={`#${p.id}`}>{p.titre}</a>
              </li>
            ))}
          </ul>
          <picture>
            <source type="image/webp" srcSet={`${vue}.webp`} />
            <img
              className="af-vue"
              src={`${vue}.jpg`}
              alt={VUE_ENSEMBLE.alt}
              width={VUE_ENSEMBLE.largeur}
              height={VUE_ENSEMBLE.hauteur}
              fetchPriority="high"
            />
          </picture>
          <div className="af-bref">
            <p className="af-bref-t">{TITRE_EN_BREF}</p>
            <p data-en-bref>{EN_BREF}</p>
          </div>
        </div>
      </section>

      {PARTIES.map((p, i) => (
        <Section key={p.id} id={p.id} etiquette={`t-${p.id}`} fond={i === 0 ? "sable" : "ivoire"}>
          <Titre niveau={2} id={`t-${p.id}`} texte={motAccent(p.titre)} />
          <ul className="af-grille">
            {affichesDe(p.famille).map((a) => (
              <li key={a.cle} id={a.cle} className="af-carte">
                <ImageAffiche affiche={a} lienVersImage />
                <h3>{a.titre}</h3>
                <p>
                  {a.texte}
                  {a.cle === "journee-ia" ? ` ${PRIX_JOURNEE}` : null}
                </p>
                <Link className="af-suite" href={`/fr${a.lien.chemin}`} prefetch={false}>
                  {a.lien.libelle}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      ))}

      <Section fond="sable" id="faq" etiquette="t-faq">
        <Titre niveau={2} id="t-faq" texte={motAccent(TITRE_FAQ)} />
        <Faq id="faq-affiches" questions={FAQ} premiereOuverte />
        {catalogueOuvert() ? (
          <p>
            <Link className="af-suite" href="/fr/catalogue" prefetch={false}>
              {LIEN_CATALOGUE}
            </Link>
          </p>
        ) : null}
      </Section>

      <Section fond="mocha" id="appel-final" etiquette="t-fin" appelFinal>
        <div className="af-fin">
          <Titre niveau={2} id="t-fin" large texte={motAccent(FIN.titre)} />
          <p>{FIN.texte}</p>
          <BoutonAppel depuis="affiches-fin" micro />
        </div>
      </Section>
    </CadrePage2027>
  );
}

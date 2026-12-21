import Link from "next/link";

import {
  FaqSection,
  Icone,
  Pastille,
  TuilesSection,
} from "@/components/pages-2027/formulaires/Parties";
import { BandeauNuit } from "@/components/pages-2027/socle/BandeauNuit";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";

import * as c from "./contenu-2027";
import { jsonLdVisibilite2027 } from "./jsonld-2027";

/** « Visibilité entreprise » v2027 : page de présentation, sans formulaire. Serveur seulement, aucun JavaScript client. */
export function CorpsVisibilite2027() {
  return (
    <CadrePage2027 cle="visibilite-entreprise">
      <FeuillePage2027 cle="contact-recherche" />
      <FeuillePage2027 cle="formulaires" />
      <JsonLd graphe={[jsonLdVisibilite2027()]} />
      <Section fond="peche" etiquette="hero-heading">
        <FilAriane items={c.FIL} />
        <div className="fo-duo">
          <div className="cr-titre">
            <p className="cr-chip">{c.SURTITRE}</p>
            <Titre niveau={1} texte={c.H1} id="hero-heading" />
            <p className="cr-appui">{c.APPUI}</p>
            <p className="cr-bref" data-en-bref>
              {c.EN_BREF}
            </p>
            <ul className="fo-puces">
              {c.PUCES.map((p) => (
                <li key={p}>
                  <Icone nom="coche" />
                  {p}
                </li>
              ))}
            </ul>
            <div className="fo-actions">
              <Link className="p27-btn" href="/fr/appel" prefetch={false}>
                {c.BOUTON_APPEL}
              </Link>
              <Link className="cr-lien" href="/fr/contact" prefetch={false}>
                {c.BOUTON_ECRIRE}
              </Link>
            </div>
          </div>
          <div className="fo-aside">
            <div className="fo-fenetre" role="img" aria-label={c.FENETRE.alt}>
              <div className="fo-barre" aria-hidden="true">
                <i />
                <i />
                <i />
                <span>{c.FENETRE.adresse}</span>
              </div>
              <div className="fo-corps-f" aria-hidden="true">
                <div className="fo-nom-f">
                  <span className="fo-rond" />
                  <div>
                    <b>{c.FENETRE.nom}</b>
                    <small>{c.FENETRE.sous}</small>
                  </div>
                </div>
                <div className="fo-col">
                  <i />
                  <i />
                  <i />
                </div>
                <span className="cr-lien">{c.FENETRE.lien}</span>
              </div>
            </div>
            <span className="fo-exemple">{c.FENETRE.exemple}</span>
          </div>
        </div>
      </Section>

      <Section fond="sable" etiquette="t-tr" id="trois">
        <Titre niveau={2} texte={c.TITRE_TROIS} id="t-tr" />
        <ol className="fo-etapes" aria-label="Les trois temps">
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

      <TuilesSection etiquette="t-li" titre={c.TITRE_LIENS} tuiles={c.TUILES} deux />
      <FaqSection
        titre={c.TITRE_FAQ}
        id={c.FAQ_ID}
        questions={c.FAQ}
        dateIso={c.DATE_MAJ_ISO}
        dateLisible={c.DATE_MAJ_LISIBLE}
        liens={c.LIENS_FAQ}
      />
      <BandeauNuit titre={c.FINAL.titre} appui={c.FINAL.appui}>
        <Link className="p27-btn" href="/fr/appel" prefetch={false}>
          {c.FINAL.bouton}
        </Link>
        <Link href={c.FINAL.lien.href} prefetch={false}>
          {c.FINAL.lien.nom}
        </Link>
      </BandeauNuit>
    </CadrePage2027>
  );
}

/**
 * Corps v2027 des landings d'annonce (`/fr/indeed`, `/fr/leboncoin`), SERVEUR : aucun « use client » ici.
 * Rendu seulement si `pageNouvelle("landing-annonce", locale)`. Même coquille de tunnel que l'ancienne page (barre
 * « nom seul », pied légal), même mesure (`?depuis=`, `.lp-app a.btn` suivi par `SuiviClicsLanding`).
 * CSS : `public/refonte/pages/landings-portes.css` (fichier statique, sous `.p27`).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Section } from "@/components/pages-2027/socle/Section";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SuiviClicsLanding } from "@/components/recrutement/landings/SuiviClicsLanding";
import type { PartenaireSource } from "@/content/recrutement/partenaire-landings";
import { DOSSIER_COMPLET_PATH } from "@/lib/commercial-application/lead-apporteur";

import {
  APPEL_FINAL,
  CANAUX,
  CLE_PAGE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  LIBELLE_BOUTON,
  TITRE_ETAPES,
  TITRE_FAQ,
} from "./contenu-2027";

/** `depuis` : mêmes valeurs que l'ancienne page (`annonce-haut`, `annonce`) ; la barre collante porte la source. */
function Bouton({ depuis }: { depuis: "annonce-haut" | "annonce" }) {
  return (
    <Link
      className="p27-btn btn lp-cta"
      href={`${DOSSIER_COMPLET_PATH}?depuis=${depuis}`}
      prefetch={false}
    >
      {LIBELLE_BOUTON}
    </Link>
  );
}

export function CorpsAnnonce2027({ source }: { source: PartenaireSource }) {
  const c = CANAUX[source];
  const landing = `apporteur-${source}`;
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="landings-portes" />
      <div className="lp-app">
        <section className="lp-hero" aria-labelledby="lp-h1">
          <div className="p27-in">
            <p className="lp-kick">{c.badge}</p>
            <Titre niveau={1} id="lp-h1" texte={c.h1} large />
            <p className="lp-lead" data-en-bref>
              <span className="lp-m">{c.courte}</span>
              <span className="lp-d">{c.longue}</span>
            </p>
            <Bouton depuis="annonce-haut" />
            <p className="p27-micro">{c.micro}</p>
          </div>
        </section>

        <Section fond="sable" id="temps" etiquette="lp-t-temps">
          <Titre niveau={2} id="lp-t-temps" texte={TITRE_ETAPES} />
          <ol className="lp-etapes">
            {c.etapes.map((e, i) => (
              <li key={e.titre}>
                <span className="lp-num" aria-hidden="true">
                  {i + 1}
                </span>
                <div>
                  <h3>{e.titre}</h3>
                  <p>
                    <span className="lp-m">{e.court}</span>
                    <span className="lp-d">{e.long}</span>
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="questions" etiquette="lp-t-faq">
          <Titre niveau={2} id="lp-t-faq" texte={TITRE_FAQ} />
          <Faq id={`faq-${source}`} questions={c.faq} jsonLd={false} />
          <p className="lp-maj">
            Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
          </p>
        </Section>

        <Section fond="mocha" id="dossier" etiquette="lp-t-fin">
          <div className="lp-final">
            <Titre niveau={2} id="lp-t-fin" texte={APPEL_FINAL} />
            <Bouton depuis="annonce" />
            <p className="p27-micro">{c.micro}</p>
          </div>
        </Section>
        <SuiviClicsLanding landing={landing} />
      </div>
    </CadrePage2027>
  );
}

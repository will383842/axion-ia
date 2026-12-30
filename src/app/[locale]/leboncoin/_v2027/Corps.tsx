/**
 * Corps v2027 de la landing d'annonce `/fr/leboncoin`, SERVEUR : aucun « use client ». « Le carnet d'adresses » :
 * la page part d'une question (« Vous connaissez des dirigeants ? ») et montre des fiches de contact.
 * Appelé par `CorpsAnnonce2027` (`../../indeed/_v2027/Corps`), donc derrière `pageNouvelle("landing-annonce", …)`.
 * Même mesure que l'ancienne page (`?depuis=`, `a.btn.lp-app` : cf. l'en-tête du corps Indeed). Feuille : `public/refonte/pages/landing-leboncoin.css`.
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SuiviClicsLanding } from "@/components/recrutement/landings/SuiviClicsLanding";
import { DOSSIER_COMPLET_PATH } from "@/lib/commercial-application/lead-apporteur";

import {
  CANAUX,
  CLE_PAGE,
  COMMISSION,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  IL_FAUT,
  LEBONCOIN,
  LIBELLE_BOUTON,
  SANS,
  TITRE_FAQ,
} from "../../indeed/_v2027/contenu-2027";
import { Biais, IllustrationCarnet, PictoFiche, TraitRelais, type IdFiche } from "./visuels";

function Bouton({
  depuis,
  clair = false,
}: {
  depuis: "annonce-haut" | "annonce";
  clair?: boolean;
}) {
  return (
    <Link
      className={clair ? "p27-btn btn lp-app lp-cta lb-btn--clair" : "p27-btn btn lp-app lp-cta"}
      href={`/fr${DOSSIER_COMPLET_PATH}?depuis=${depuis}`}
      prefetch={false}
    >
      {LIBELLE_BOUTON}
    </Link>
  );
}

export function CorpsLeboncoin2027() {
  const c = CANAUX.leboncoin;
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="landing-leboncoin" />
      <div className="lb">
        {/* 1. Premier écran : la question, le carnet */}
        <section className="lb-hero" aria-labelledby="lp-h1">
          <div className="p27-in lb-hero-g">
            <figure className="lb-hero-fig">
              <IllustrationCarnet alt={c.altVisuel} />
            </figure>
            <div className="lb-hero-t">
              <p className="lb-kick">{c.badge}</p>
              <Titre niveau={1} id="lp-h1" texte={c.h1} />
              <p className="lb-lead" data-en-bref>
                <span className="lb-m">{c.courte}</span>
                <span className="lb-d">{c.longue}</span>
              </p>
              <Bouton depuis="annonce-haut" />
              <p className="p27-micro">{c.micro}</p>
            </div>
          </div>
        </section>

        {/* 2. Le relais : trois mains, un trait */}
        <section className="lb-relais" id="temps" aria-labelledby="lp-t-temps">
          <div className="p27-in">
            <Titre niveau={2} id="lp-t-temps" texte={LEBONCOIN.relais.titre} large />
            <div className="lb-relais-z">
              <TraitRelais />
              <ol className="lb-etapes">
                {c.etapes.map((e, i) => (
                  <li key={e.titre}>
                    <span className="lb-num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <h3>{e.titre}</h3>
                    <p>
                      <span className="lb-m">{e.court}</span>
                      <span className="lb-d">{e.long}</span>
                    </p>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* 3. Le carnet : qui connaissez-vous ? */}
        <section className="lb-carnet" id="carnet" aria-labelledby="lp-t-carnet">
          <Biais classe="lb-biais--sable" />
          <div className="p27-in">
            <Titre niveau={2} id="lp-t-carnet" texte={LEBONCOIN.carnet.titre} large />
            <ul className="lb-fiches">
              {LEBONCOIN.carnet.fiches.map((f) => (
                <li key={f.id} className={`lb-fiche lb-fiche--${f.id}`}>
                  <PictoFiche id={f.id as IdFiche} />
                  <b>{f.nom}</b>
                </li>
              ))}
            </ul>
            <p className="lb-legende">{LEBONCOIN.carnet.legende}</p>
          </div>
        </section>

        {/* 4. Et pour vous : la commission, sans montant */}
        <section className="lb-com" id="remuneration" aria-labelledby="lp-t-com">
          <div className="p27-in lb-com-g">
            <div>
              <Titre niveau={2} id="lp-t-com" texte={LEBONCOIN.commission.titre} />
              <p className="lb-com-gros">
                <b>{COMMISSION.gros}</b> <span>{COMMISSION.suite}</span>
              </p>
              <p className="lb-com-detail">{COMMISSION.detail}</p>
            </div>
            <ul className="lb-puces">
              {[...IL_FAUT, ...SANS].map((t) => (
                <li key={t}>
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <circle cx="12" cy="12" r="10" />
                    <path d="M7.5 12.5l3 3 6-7" />
                  </svg>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 5. Questions */}
        <section className="lb-faq" id="questions" aria-labelledby="lp-t-faq">
          <div className="p27-in lb-faq-in">
            <Titre niveau={2} id="lp-t-faq" texte={TITRE_FAQ} />
            <Faq id="faq-leboncoin" questions={c.faq} jsonLd={false} premiereOuverte />
            <p className="lb-maj">
              Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
            </p>
          </div>
        </section>

        {/* 6. Dernier écran */}
        <section className="lb-fin" aria-labelledby="lp-t-fin">
          <div className="p27-in lb-fin-in">
            <Titre niveau={2} id="lp-t-fin" texte={LEBONCOIN.final} large />
            <Bouton depuis="annonce" clair />
          </div>
        </section>

        <SuiviClicsLanding landing="apporteur-leboncoin" />
      </div>
    </CadrePage2027>
  );
}

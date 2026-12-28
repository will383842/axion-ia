/**
 * Corps v2027 des landings d'annonce, SERVEUR : aucun « use client » ici. Rendu seulement si
 * `pageNouvelle("landing-annonce", locale)`. Même coquille de tunnel que l'ancienne page (barre « nom seul », pied
 * légal), même mesure (`?depuis=`, `a.btn` suivi par `SuiviClicsLanding`).
 * `lp-app` est posé SUR le bouton (le suivi lit `closest(".lp-app")`, qui accepte l'élément lui-même) : la feuille de
 * l'ancienne landing (`.lp-app section`, `.lp-app .btn`), encore chargée par la route, ne touche ainsi pas cette page.
 * Deux canaux, deux pages : `/fr/indeed` (ce fichier, « le dossier sans CV », feuille `landing-indeed.css`) et
 * `/fr/leboncoin` (`../../leboncoin/_v2027/Corps`, « le carnet d'adresses », feuille `landing-leboncoin.css`).
 */
import Link from "next/link";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { SuiviClicsLanding } from "@/components/recrutement/landings/SuiviClicsLanding";
import type { PartenaireSource } from "@/content/recrutement/partenaire-landings";
import { DOSSIER_COMPLET_PATH } from "@/lib/commercial-application/lead-apporteur";

import { CorpsLeboncoin2027 } from "../../leboncoin/_v2027/Corps";
import {
  CANAUX,
  CLE_PAGE,
  COMMISSION,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  IL_FAUT,
  INDEED,
  LIBELLE_BOUTON,
  SANS,
  TITRE_ETAPES,
  TITRE_FAQ,
} from "./contenu-2027";
import { IllustrationDossier, Picto, SCENES_INDEED, Vague } from "./visuels";

/** `depuis` : mêmes valeurs que l'ancienne page (`annonce-haut`, `annonce`) ; la barre collante porte la source. */
function Bouton({
  depuis,
  clair = false,
}: {
  depuis: "annonce-haut" | "annonce";
  clair?: boolean;
}) {
  return (
    <Link
      className={clair ? "p27-btn btn lp-app lp-cta li-btn--clair" : "p27-btn btn lp-app lp-cta"}
      href={`/fr${DOSSIER_COMPLET_PATH}?depuis=${depuis}`}
      prefetch={false}
    >
      {LIBELLE_BOUTON}
    </Link>
  );
}

const PICTOS_MOMENTS = ["matin", "apresMidi", "lieu"] as const;

function CorpsIndeed2027() {
  const c = CANAUX.indeed;
  const j = INDEED.journee;
  return (
    <CadrePage2027 cle={CLE_PAGE}>
      <FeuillePage2027 cle="landing-indeed" />
      <div className="li">
        {/* 1. Premier écran : le CV barré, le dossier de trois minutes */}
        <section className="li-hero" aria-labelledby="lp-h1">
          <div className="p27-in li-hero-g">
            <div className="li-hero-t">
              <p className="li-kick">{c.badge}</p>
              <Titre niveau={1} id="lp-h1" texte={c.h1} />
            </div>
            <figure className="li-hero-fig">
              <IllustrationDossier alt={c.altVisuel} />
            </figure>
            <div className="li-hero-a">
              <p className="li-lead" data-en-bref>
                <span className="li-m">{c.courte}</span>
                <span className="li-d">{c.longue}</span>
              </p>
              <Bouton depuis="annonce-haut" />
              <p className="p27-micro">{c.micro}</p>
            </div>
          </div>
        </section>

        {/* 2. Les trois temps, sur fond sombre */}
        <section className="li-temps" id="temps" aria-labelledby="lp-t-temps">
          <Vague classe="li-vague--ivoire" />
          <div className="p27-in">
            <Titre niveau={2} id="lp-t-temps" texte={TITRE_ETAPES} />
            <ol className="li-etapes">
              {c.etapes.map((e, i) => (
                <li key={e.titre}>
                  {SCENES_INDEED[i]}
                  <span className="li-num" aria-hidden="true">
                    {i + 1}
                  </span>
                  <h3>{e.titre}</h3>
                  <p>
                    <span className="li-m">{e.court}</span>
                    <span className="li-d">{e.long}</span>
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 3. Ce que vous présentez : la Journée IA, en une fiche */}
        <section className="li-journee" id="journee" aria-labelledby="lp-t-journee">
          <div className="p27-in li-journee-g">
            <div>
              <Titre niveau={2} id="lp-t-journee" texte={j.titre} />
              <ul className="li-partage">
                <li>
                  <b>{j.partage.vous.qui}</b> {j.partage.vous.fait}
                </li>
                <li className="li-partage--nous">
                  <b>{j.partage.nous.qui}</b> {j.partage.nous.fait}
                </li>
              </ul>
            </div>
            <div className="li-fiche">
              <p className="li-fiche-t">{j.nom}</p>
              <ul>
                {j.moments.map((m, i) => (
                  <li key={m.quand}>
                    <Picto nom={PICTOS_MOMENTS[i] ?? "lieu"} />
                    <span>
                      <small>{m.quand}</small>
                      <b>{m.quoi}</b>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 4. La rémunération, dite en grand, sans montant */}
        <section className="li-com" id="remuneration" aria-labelledby="lp-t-com">
          <div className="p27-in">
            <h2 className="li-sr" id="lp-t-com">
              {INDEED.commission.titre}
            </h2>
            <p className="li-com-gros">
              <b>{COMMISSION.gros}</b> <span>{COMMISSION.suite}</span>
            </p>
            <ul className="li-puces">
              {[...SANS, ...IL_FAUT].map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p className="li-com-detail">{COMMISSION.detail}</p>
          </div>
        </section>

        {/* 5. Questions */}
        <section className="li-faq" id="questions" aria-labelledby="lp-t-faq">
          <div className="p27-in li-faq-g">
            <div>
              <Titre niveau={2} id="lp-t-faq" texte={TITRE_FAQ} />
              <p className="li-maj">
                Mis à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>
              </p>
            </div>
            <Faq id="faq-indeed" questions={c.faq} jsonLd={false} premiereOuverte />
          </div>
        </section>

        {/* 6. Dernier écran */}
        <section className="li-fin" aria-labelledby="lp-t-fin">
          <div className="p27-in li-fin-in">
            <Titre niveau={2} id="lp-t-fin" texte={INDEED.final} large />
            <Bouton depuis="annonce" clair />
          </div>
        </section>

        <SuiviClicsLanding landing="apporteur-indeed" />
      </div>
    </CadrePage2027>
  );
}

export function CorpsAnnonce2027({ source }: { source: PartenaireSource }) {
  return source === "leboncoin" ? <CorpsLeboncoin2027 /> : <CorpsIndeed2027 />;
}

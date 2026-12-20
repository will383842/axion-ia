/**
 * Écran 1 du parcours de rendez-vous v2027 (`/fr/appel` et `/fr/appel/demande-diagnostic`) : composant SERVEUR.
 * Les créneaux sont lus par la page (même source que l'ancienne : `fetchAvailableSlots`), jamais ici.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { Faq } from "@/components/pages-2027/socle/Faq";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { Titre } from "@/components/pages-2027/socle/Titre";
import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";

import { CeQuiVaSePasser, Creneaux, FilEtapes, MentionEtAiguillage, Portes } from "./composants";
import {
  DATE_MAJ_LISIBLE,
  EN_BREF,
  FAQ,
  INDISPONIBLE,
  PIED_FAQ,
  PORTES,
  TITRE_META,
  type Porte,
} from "./contenu-2027";
import { jsonLdAppel2027 } from "./jsonld-2027";

export const FEUILLE_APPEL = "appel";

export interface PropsCorpsAppel2027 {
  readonly porte: Porte;
  /** `null` = créneaux indisponibles (jeton absent, API muette, agenda plein). */
  readonly jours: readonly CalendlyAvailabilityDay[] | null;
  /** `rdv=diagnostic&depuis=…&porte=…` : recopié dans chaque lien de créneau. */
  readonly parametresCreneau: string;
  /** `?depuis=…` éventuel, recopié dans les liens des deux portes. */
  readonly suiteDesPortes: string;
  readonly locale: string;
}

export function CorpsAppel2027({
  porte,
  jours,
  parametresCreneau,
  suiteDesPortes,
  locale,
}: PropsCorpsAppel2027): ReactNode {
  const p = PORTES[porte];
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: TITRE_META, href: "/appel" },
  ];
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <section className="rd-hero" aria-labelledby="hero-heading">
        <div className="p27-in rd-hero-in">
          <FilAriane items={fil} />
          <FilEtapes courante={1} />
          <Titre niveau={1} texte={p.h1} id="hero-heading" />
          <p className="rd-appui" data-en-bref>
            {porte === "rendez-vous" ? EN_BREF : p.appui}
          </p>
          <MentionEtAiguillage />
          <Portes courante={porte} suite={suiteDesPortes} />
        </div>
      </section>

      <section className="rd-creneaux" aria-labelledby="t-creneaux" id="creneaux">
        <div className="p27-in">
          <h2 className="p27-h p27-h--2" id="t-creneaux">
            Choisissez un créneau
          </h2>
          {jours && jours.length > 0 ? (
            <>
              <p className="rd-fuseau">Heure de Paris</p>
              <Creneaux jours={jours} parametres={parametresCreneau} locale={locale} />
            </>
          ) : (
            <div className="rd-indispo" role="status">
              <p>
                <strong>{INDISPONIBLE.titre}</strong> {INDISPONIBLE.texte}
              </p>
              <Link className="rd-bouton" href={INDISPONIBLE.href} prefetch={false}>
                {INDISPONIBLE.lien}
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="rd-suite" aria-labelledby="t-passe">
        <div className="p27-in">
          <h2 className="p27-h p27-h--2" id="t-passe">
            Ce qui va se passer
          </h2>
          <CeQuiVaSePasser porte={porte} />
        </div>
      </section>

      <section className="rd-faq" aria-labelledby="t-faq" id="questions">
        <div className="p27-in rd-faq-in">
          <h2 className="p27-h p27-h--2" id="t-faq">
            Questions fréquentes
          </h2>
          <Faq id="faq-appel" questions={FAQ} jsonLd={porte === "rendez-vous"} />
          <p className="rd-pied-faq">
            Envie d’en savoir plus avant de réserver ?{" "}
            {PIED_FAQ.map((l, i) => (
              <span key={l.href}>
                {i > 0 ? (i === PIED_FAQ.length - 1 ? " ou " : ", ") : ""}
                <Link href={l.href} prefetch={false}>
                  {l.libelle}
                </Link>
              </span>
            ))}
            .
          </p>
          <p className="rd-maj">Page mise à jour le {DATE_MAJ_LISIBLE}.</p>
        </div>
      </section>
      {/* La porte 2 est en noindex : aucun JSON-LD de contenu (FICHE-SEO), seul le fil d'Ariane. */}
      {porte === "rendez-vous" ? <JsonLd graphe={[...jsonLdAppel2027()]} /> : null}
    </CadrePage2027>
  );
}

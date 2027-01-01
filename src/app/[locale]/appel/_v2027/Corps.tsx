/**
 * Écran 1 du parcours de rendez-vous v2027 (`/fr/appel` et `/fr/appel/demande-diagnostic`) : composant SERVEUR.
 * Les créneaux sont lus par la page (même source que l'ancienne : `fetchAvailableSlots`), jamais ici.
 * Structure et textes : maquette 18-parcours-rdv (héros illustré, FAQ), calendrier ouvert d'office, puis une ligne discrète pour les autres profils (CSS `:target`, sans script).
 */
import type { ReactNode } from "react";

import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { FilAriane } from "@/components/pages-2027/socle/FilAriane";
import { JsonLd } from "@/components/pages-2027/socle/JsonLd";
import { buildFaqJsonLd } from "@/lib/seo";
import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";

import {
  AutresProfils,
  CarteCreneaux,
  FilEtapes,
  Ico,
  PanneauProfil,
  Sprite,
  TitreRdv,
} from "./composants";
import {
  AIGUILLE,
  DATE_MAJ_ISO,
  DATE_MAJ_LISIBLE,
  FAQ,
  NOM_FIL,
  PORTES,
  PROFILS,
  type Porte,
} from "./contenu-2027";
import { jsonLdAppel2027 } from "./jsonld-2027";
import { RappelDirect, RappelReplie, type ActionRappel } from "./Rappel";

export const FEUILLE_APPEL = "appel";

export interface PropsCorpsAppel2027 {
  readonly porte: Porte;
  /** `null` = créneaux indisponibles (jeton absent, API muette, agenda plein). */
  readonly jours: readonly CalendlyAvailabilityDay[] | null;
  /** `rdv=diagnostic&depuis=…&porte=…` : recopié dans chaque lien de créneau. */
  readonly parametresCreneau: string;
  /** `?creneau=indisponible` : le calendrier est ouvert par le serveur, avec le message. */
  readonly creneauIndisponible?: boolean | undefined;
  readonly locale: string;
  /** Action du formulaire « On vous rappelle » ; absente = interrupteur éteint, page inchangée. */
  readonly actionRappel?: ActionRappel | undefined;
}

export function CorpsAppel2027({
  porte,
  jours,
  parametresCreneau,
  creneauIndisponible,
  locale,
  actionRappel,
}: PropsCorpsAppel2027): ReactNode {
  const p = PORTES[porte];
  const fil = [
    { nom: "Accueil", href: "/" },
    { nom: NOM_FIL, href: "/appel" },
  ];
  return (
    <CadrePage2027 cle="appel">
      <FeuillePage2027 cle={FEUILLE_APPEL} />
      <div className="rdm">
        <Sprite />
        <section className="hero compact" aria-labelledby="hero-heading">
          <div className="in">
            <div className="hero-t">
              <FilAriane items={fil} />
              <FilEtapes courante={1} />
              <TitreRdv texte={p.h1} id="hero-heading" />
              <p className="lede lede-vue" data-en-bref>
                {p.appui}
              </p>
            </div>
            <div className="hero-i">
              <Ico nom="scene-rdv" vue="0 0 480 340" />
            </div>
          </div>
        </section>

        <div className="in corps corps-pub">
          {/* AVANT la carte : `.panneau:target ~ .panneau-creneaux` masque le calendrier, sans `:has()`. */}
          {PROFILS.map((x) =>
            x.profil === "client" || x.profil === "presse" ? null : (
              <PanneauProfil key={x.profil} profil={x} />
            ),
          )}
          <CarteCreneaux
            surtitre={p.surtitreCoordonnees}
            jours={jours}
            parametres={parametresCreneau}
            locale={locale}
            panneau={{
              pourQui: AIGUILLE.pourQui,
              heure: AIGUILLE.heure,
              indisponible: creneauIndisponible ? AIGUILLE.indisponible : undefined,
            }}
            sansCreneau={
              actionRappel ? <RappelDirect action={actionRappel} locale={locale} /> : undefined
            }
          >
            {actionRappel && jours && jours.length > 0 ? (
              <RappelReplie action={actionRappel} locale={locale} />
            ) : null}
          </CarteCreneaux>
          <AutresProfils />
        </div>

        <section className="faq" aria-labelledby="t-faq" id="questions">
          <div className="in faq-in">
            <h2 id="t-faq">Questions fréquentes</h2>
            <div className="qr" id="faq-appel">
              {FAQ.map((x) => (
                <details key={x.q} name="faq-appel">
                  <summary data-faq-q>{x.q}</summary>
                  <p data-faq-a>{x.r}</p>
                </details>
              ))}
            </div>
            <p className="maj">
              Page mise à jour le <time dateTime={DATE_MAJ_ISO}>{DATE_MAJ_LISIBLE}</time>.
            </p>
          </div>
        </section>
      </div>
      {/* La porte 2 est en noindex : aucun JSON-LD de contenu (FICHE-SEO), seul le fil d'Ariane. */}
      {porte === "rendez-vous" ? (
        <JsonLd
          graphe={[
            ...jsonLdAppel2027(),
            buildFaqJsonLd({ items: FAQ.map((x) => ({ question: x.q, answer: x.r })) }),
          ]}
        />
      ) : null}
    </CadrePage2027>
  );
}

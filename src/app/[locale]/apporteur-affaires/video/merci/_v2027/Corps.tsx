/**
 * `/fr/apporteur-affaires/video/merci` v2027 : PRÉSENTATION seule. Idée visuelle : « le billet de rendez-vous »
 * (un billet à talon et perforations qui porte le calendrier ou le bouton ; le fil des trois moments, le premier
 * coché ; confettis de réussite D9). Toute la logique (UTM, jeton, personne déjà connue, résolution du calendrier,
 * liens) reste dans `page.tsx` : ce corps ne reçoit que des valeurs déjà calculées. Le calendrier est le MÊME
 * composant (`CalendlyInlineWidget`) avec les mêmes props ; la mesure (`VslMerciMesure`) aussi. Aucun lien vers
 * calendly.com, aucun téléphone, aucun délai de réponse chiffré. Page noindex : aucun JSON-LD.
 * CSS : `public/refonte/pages/apporteur-video-merci.css`.
 */
import { CalendlyInlineWidget } from "@/components/booking/CalendlyInlineWidget";
import { Cta } from "@/components/marketing/Cta";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { VslMerciMesure } from "@/components/recrutement/VslMerciMesure";
import { VSL_MERCI, VSL_SLUG } from "@/content/recrutement/vsl-apporteur";
import type { SuiviArrivee } from "@/server/calendly/choix-rendez-vous";

import { CoquilleTunnel2027 } from "../../../_v2027/Coquille";
import { BULLES, CALENDRIER, COCHE, COURRIER, Confettis, LIVRE } from "./visuels";

const CLE = "apporteur-video-merci" as const;

/** Le titre, coupé autour de son mot fort (« C'est noté. »). */
const MOT = "noté.";
const TITRE = VSL_MERCI.title.endsWith(MOT)
  ? { avant: VSL_MERCI.title.slice(0, -MOT.length), accent: MOT }
  : VSL_MERCI.title;

/** Le fil des trois moments (libellés de mise en scène, sans chiffre). */
const FIL = [
  { libelle: "Vos réponses", etat: "fait", picto: COCHE },
  { libelle: "Votre créneau", etat: "ici", picto: CALENDRIER },
  { libelle: "L'échange", etat: "apres", picto: BULLES },
] as const;

export interface PropsCorpsMerci2027 {
  locale: string;
  /** Personne déjà connue : aucun e-mail ne lui part, la page n'en promet aucun. */
  dejaConnue: boolean;
  /** Adresse du bouton « Choisir mon créneau » (page de réservation du site). */
  hrefCreneau: string;
  /** Lien du catalogue (kit de l'apporteur). */
  catalogueUrl: string;
  /** La grille des créneaux, seulement si la réservation directe est allumée et le calendrier lisible. */
  calendrier: {
    url: string;
    utmContent: string;
    parametres: string;
    suivi: SuiviArrivee;
  } | null;
}

/** Le gros bouton « Choisir mon créneau » : un lien simple vers la page de réservation du site (même `data-cta`). */
function BoutonCreneau({ href }: { href: string }) {
  return (
    <div className="avm-bouton">
      <a className="p27-btn" href={href} data-cta="vsl-merci-creneau">
        {VSL_MERCI.cta}
      </a>
      <p className="avm-bouton-m">{VSL_MERCI.ctaMicro}</p>
    </div>
  );
}

export function CorpsMerci2027({
  locale,
  dejaConnue,
  hrefCreneau,
  catalogueUrl,
  calendrier,
}: PropsCorpsMerci2027) {
  const bouton = <BoutonCreneau href={hrefCreneau} />;
  return (
    <CoquilleTunnel2027 cle={CLE} sousTitre="Apporteurs d'affaires">
      <VslMerciMesure landing={VSL_SLUG} />

      {/* Exception charte : écran de réussite d'un parcours (titre, fil B4 en trois moments, billet). */}
      <section className={`avm-hero ${calendrier ? "avm-hero--cal" : ""}`} aria-labelledby="avm-h1">
        <div className="p27-in avm-g">
          <div className="avm-t">
            <div className="avm-titre">
              <Confettis />
              <Titre niveau={1} id="avm-h1" texte={TITRE} />
            </div>
            <p className="avm-lead">{dejaConnue ? VSL_MERCI.texteDejaConnu : VSL_MERCI.texte}</p>
            <ol className="avm-fil">
              {FIL.map((m) => (
                <li
                  key={m.libelle}
                  className={`avm-fil--${m.etat}`}
                  aria-current={m.etat === "ici" ? "step" : undefined}
                >
                  <span>{m.picto}</span>
                  <b>{m.libelle}</b>
                </li>
              ))}
            </ol>
          </div>

          <div className="avm-billet-z">
            <span className="avm-plaque" aria-hidden="true" />
            <div className="avm-billet">
              <div className="avm-talon" aria-hidden="true">
                {CALENDRIER}
              </div>
              <div className="avm-corps">
                {calendrier ? (
                  <>
                    <h2 className="sr-only">Calendrier de réservation</h2>
                    <CalendlyInlineWidget
                      calendlyUrl={calendrier.url}
                      isFr
                      height={720}
                      reservationDirecte
                      locale={locale}
                      utmContent={calendrier.utmContent}
                      parametresDuChoix={calendrier.parametres}
                      suivi={calendrier.suivi}
                      repli={<div className="avm-repli">{bouton}</div>}
                    />
                  </>
                ) : (
                  bouton
                )}
              </div>
            </div>
          </div>

          {dejaConnue ? null : (
            <p className="avm-email">
              <span aria-hidden="true">{COURRIER}</span>
              <span>
                {VSL_MERCI.email} {VSL_MERCI.aucunCreneau}
              </span>
            </p>
          )}
        </div>
      </section>

      {/* Le kit : découvrir ce qu'on recommandera. Secondaire : l'action est le créneau. */}
      <section className="avm-kit" aria-labelledby="avm-t-kit">
        <div className="p27-in">
          <div className="avm-kit-c">
            <span className="avm-kit-p" aria-hidden="true">
              {LIVRE}
            </span>
            <h2 id="avm-t-kit">{VSL_MERCI.kitTitre}</h2>
            <Cta
              href={catalogueUrl}
              size="lg"
              variant="outline"
              external
              track="vsl-merci-catalogue"
              className="w-full justify-center px-4 whitespace-nowrap sm:w-auto"
            >
              {VSL_MERCI.kitCatalogue} →
            </Cta>
          </div>
        </div>
      </section>
    </CoquilleTunnel2027>
  );
}

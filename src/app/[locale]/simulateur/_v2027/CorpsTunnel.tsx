/**
 * Le questionnaire nu du simulateur (`/simulateur`, tunnel publicitaire, noindex), corps v2027 : composant SERVEUR,
 * aucun JavaScript client nouveau. Rendu seulement si `pageNouvelle("simulateur-tunnel", locale)` (aperçu admin, ou clé
 * à « nouvelle »). Sans maquette propre : gabarit de la page Simulateur (`/roi`) et de la mise en place, version resserrée.
 *
 * L'outil est `SimulatorFlow`, RÉUTILISÉ TEL QUEL (déjà dans le chunk de l'ancienne page : 0 octet de plus). L'enveloppe
 * `.axion-vsl-shell` reste posée : c'est elle qui masque l'en-tête et le pied publics (écran de tunnel).
 * CSS : `public/refonte/pages/simulateur.css` + `simulateur-tunnel.css` (fichiers statiques, sous `.p27`).
 */
import { ShieldCheck } from "lucide-react";

import { SimulatorFlow } from "@/components/roi/v2/SimulatorFlow";
import { CadrePage2027 } from "@/components/pages-2027/socle/CadrePage2027";
import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";
import { Titre } from "@/components/pages-2027/socle/Titre";
import { AUTOMATABLE_TASKS } from "@/content/roi/model/tasks";
import { decodeAnswers, REPORT_QUERY_PARAM, ROI_QUERY_PARAM } from "@/lib/roi/encode";

type ParamsRecherche = Record<string, string | string[] | undefined>;

export const TUNNEL = {
  marque: "Axion-IA.com",
  h1: {
    avant: "Quelles tâches votre entreprise ",
    accent: "doit automatiser",
    apres: " en premier ?",
  },
  intro: "Une dizaine de questions sur vos volumes réels. Trois minutes, sans inscription.",
  modele: `Modèle ouvert : ${AUTOMATABLE_TASKS.length} tâches de référence, chacune avec son temps et la justification de son taux. Rien n’est transmis tant que vous ne le demandez pas.`,
  mention:
    "Estimation issue d’un modèle dont les hypothèses sont publiées. Ni un devis, ni un audit, ni un engagement de résultat.",
} as const;

export async function CorpsTunnel2027({
  searchParams,
}: {
  searchParams: Promise<ParamsRecherche>;
}) {
  const sp = await searchParams;
  const brut = typeof sp[ROI_QUERY_PARAM] === "string" ? sp[ROI_QUERY_PARAM] : null;
  const reponses = decodeAnswers(brut);
  const rapportOuvert = sp[REPORT_QUERY_PARAM] === "1" && reponses !== null;
  return (
    <div className="axion-vsl-shell">
      <CadrePage2027 cle="simulateur-tunnel">
        <FeuillePage2027 cle="simulateur" />
        <FeuillePage2027 cle="simulateur-tunnel" />
        <section className="sm-hero sm-tun" aria-labelledby="hero-heading">
          <div className="p27-in sm-tun-in">
            <p className="sm-marque">{TUNNEL.marque}</p>
            <Titre niveau={1} id="hero-heading" texte={TUNNEL.h1} />
            <p className="sm-bref">{TUNNEL.intro}</p>
            <div className="sm-outil" id="simulateur">
              <SimulatorFlow
                locale="fr"
                initialAnswers={reponses}
                initialShowReport={rapportOuvert}
                funnel
                tone="dark"
              />
            </div>
            <p className="sm-tun-modele">
              <ShieldCheck aria-hidden="true" />
              <span>{TUNNEL.modele}</span>
            </p>
            <p className="sm-maj sm-tun-mention">{TUNNEL.mention}</p>
          </div>
        </section>
      </CadrePage2027>
    </div>
  );
}

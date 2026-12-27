import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { routing } from "@/i18n/routing";
import { CadreLiens2027 } from "@/components/equipe/CadreLiens2027";
import { ChampsQuestionnaire } from "@/components/equipe/questionnaire/ChampsQuestionnaire";
import { FormulaireQuestionnaire } from "@/components/equipe/questionnaire/FormulaireQuestionnaire";
import { envoyerQuestionnaireAction } from "@/server/actions/equipe/questionnaire";
import {
  MESSAGE_NEUTRE,
  SUITE_MESSAGE_NEUTRE,
  lireInvitation,
} from "@/server/equipe/questionnaire/questionnaire";

// Page PRIVÉE, atteinte par le seul lien personnel : jamais dans le sitemap, aucun lien depuis le site,
// jamais indexée, et le jeton (dans l'adresse) ne part dans aucun en-tête Referer.
// Rendue à la demande : le jeton est lu en base (le build n'en a pas besoin).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Votre page web",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

interface Props {
  params: Promise<{ locale: string; jeton: string }>;
}

export default async function QuestionnaireEquipePage({ params }: Props) {
  const { locale, jeton } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const lecture = await lireInvitation(jeton);

  const ouverte = lecture.etat === "ok" ? lecture : null;

  // Un seul formulaire, monté à la même place que le lien vaille encore ou non : l'envoi consomme le jeton et
  // redessine cette page, et c'est le formulaire qui garde la confirmation à l'écran (COR-AU11).
  return (
    <CadreLiens2027 page="equipe-questionnaire">
      <div className="eql">
        <FormulaireQuestionnaire
          action={envoyerQuestionnaireAction}
          classeBouton="eql-btn"
          messageNeutre={MESSAGE_NEUTRE}
          titre={
            <h1>
              Votre <em>page web</em>
            </h1>
          }
          introduction={
            <p className="eql-intro">
              Une dizaine de minutes. Seul votre prénom sera affiché. Cette page remplace votre page
              générique : elle est relue avant sa mise en ligne, et votre photo et vos réponses ne
              sont publiées qu&apos;avec votre accord.
            </p>
          }
          lienMort={
            ouverte ? null : (
              <div role="alert" className="eql-fin eql-mort">
                <h1>Ce lien n&apos;est plus valable.</h1>
                <p>{SUITE_MESSAGE_NEUTRE}</p>
              </div>
            )
          }
        >
          {ouverte && (
            <ChampsQuestionnaire jeton={jeton} questions={ouverte.invitation.questions} />
          )}
        </FormulaireQuestionnaire>
      </div>
    </CadreLiens2027>
  );
}

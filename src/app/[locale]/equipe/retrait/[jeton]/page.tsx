import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";

import { routing } from "@/i18n/routing";
import { CadreLiens2027 } from "@/components/equipe/CadreLiens2027";
import { FormulaireRetrait } from "@/components/equipe/FormulaireRetrait";
import { retirerParLienAction } from "@/server/actions/equipe/retrait";
import { SUITE_MESSAGE_NEUTRE_RETRAIT, lireLienRetrait } from "@/server/equipe/retrait/retrait";

// Page PRIVÉE, atteinte par le seul lien personnel : jamais dans le sitemap, interdite dans robots.txt,
// jamais indexée, et le jeton (dans l'adresse) ne part dans aucun en-tête Referer.
// Rendue à la demande : le jeton est lu en base.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Retirer ma page web",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

interface Props {
  params: Promise<{ locale: string; jeton: string }>;
}

export default async function RetraitEquipePage({ params }: Props) {
  const { locale, jeton } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const lecture = await lireLienRetrait(jeton);

  const ouverte = lecture.etat === "ok" ? lecture : null;

  // Un seul formulaire, monté à la même place que le lien vaille encore ou non : l'envoi consomme le jeton et
  // redessine cette page, et c'est le formulaire qui garde la confirmation à l'écran (COR-AU11).
  return (
    <CadreLiens2027 page="equipe-retrait">
      <div className="eql">
        <FormulaireRetrait
          action={retirerParLienAction}
          jeton={ouverte ? jeton : ""}
          classeBouton="eql-btn"
          peutRetirerPhoto={ouverte?.peutRetirerPhoto ?? false}
          peutRetirerLinkedin={ouverte?.peutRetirerLinkedin ?? false}
          titre={
            <h1>
              Retirer <em>ma page web</em>
            </h1>
          }
          introduction={
            <p className="eql-intro">
              Le retrait est immédiat. Vous pouvez retirer toute la page, ou seulement votre photo
              ou votre lien LinkedIn.
            </p>
          }
          lienMort={
            ouverte ? null : (
              <div role="alert" className="eql-fin eql-mort">
                <h1>Ce lien n&apos;est plus valable.</h1>
                <p>{SUITE_MESSAGE_NEUTRE_RETRAIT}</p>
              </div>
            )
          }
        />
      </div>
    </CadreLiens2027>
  );
}

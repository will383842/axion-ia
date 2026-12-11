// APERÇU RÉEL de la page, chez la personne (B2c1) : la fiche telle qu'elle sera publiée, avec ses textes en vigueur.
// Aucun lien actif (`inert`), aucun JSON-LD, jamais indexable. Lien faux, dossier non signé, mode restreint,
// fiche absente ou publiée : retour à « Ma page web » ou page neutre.

import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { redirect } from "next/navigation";

import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireApercu } from "@/features/apporteurs-reseau/page-equipe-apercu";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { paletteDe } from "@/lib/equipe/palette";

import { Coquille, EcranInvalide } from "../../Coquille";
import { validerApercuAction } from "../actions-v2";
import { TEXTES_MA_PAGE_V2 as T } from "../textes-v2";

// Les liens `@/i18n/navigation` n'ont besoin que du contexte ; `common` suffit aux composants du gabarit.
const NAMESPACES_APERCU = ["_", "common"] as const;

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Aperçu de ma page web — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const BOUTON_PLEIN =
  "bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[52px] w-full items-center justify-center rounded-2xl px-6 text-[17px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto";
const LIEN =
  "text-terracotta-deep inline-flex min-h-[48px] items-center text-[17px] font-bold underline underline-offset-4";

export default async function ApercuMaPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  if (
    !dossier ||
    etatDeLaPage(dossier.statut) !== "signe" ||
    dossier.restreint ||
    !(await pageEquipeDemandable(dossier))
  ) {
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  if (!(await maPageV2Active())) redirect(`${base}/ma-page`);
  const apercu = await lireApercu(dossier, base);
  if (!apercu) redirect(`${base}/ma-page`);
  // Hors `[locale]/` : le proxy ne pose pas la langue ; les composants du gabarit (liens `@/i18n/navigation`)
  // ont besoin du contexte `next-intl`, sinon « No intl context found » (écran « Un souci est survenu »).
  // Seuls les espaces de noms utiles (comme `messagesClient()` du layout `[locale]`) : pas tout fr.json (~37 Ko).
  const tous = (await getMessages({ locale: "fr" })) as Record<string, unknown>;
  const messages = Object.fromEntries(
    NAMESPACES_APERCU.filter((ns) => ns in tous).map((ns) => [ns, tous[ns]]),
  );

  return (
    <main className="mx-auto w-full max-w-[1100px] px-4 py-4">
      <p
        role="status"
        className="bg-sand rounded-xl p-3 text-center text-[17px] font-bold"
        data-bandeau-apercu
      >
        {T.bandeauApercu}
      </p>
      <div inert className="mt-4" data-apercu-inert>
        <NextIntlClientProvider locale="fr" messages={messages}>
          <FicheAvecPalette palette={paletteDe(apercu.categoryAnswers)}>
            <ProfilCollaborateur fiche={apercu.fiche} contenu={apercu.contenu} indexable={false} />
          </FicheAvecPalette>
        </NextIntlClientProvider>
      </div>
      <div className="mt-6 flex flex-col items-start gap-3">
        {apercu.statut === "en_apercu" ? (
          <form action={validerApercuAction}>
            <input type="hidden" name="id" value={dossier.id} />
            <input type="hidden" name="jeton" value={jeton} />
            <button type="submit" className={BOUTON_PLEIN}>
              {T.envoyer}
            </button>
          </form>
        ) : null}
        {apercu.statut === "en_apercu" ? (
          <a href={`${base}/ma-page/corriger`} className={LIEN}>
            {T.corriger}
          </a>
        ) : null}
        <a href={`${base}/ma-page`} className={LIEN}>
          {T.revenir}
        </a>
      </div>
    </main>
  );
}

// APERÇU RÉEL de la page, chez la personne (B2c1) : la fiche telle qu'elle sera publiée, avec ses textes en vigueur,
// EXACTEMENT comme le public la verra : pleine largeur, sans conteneur qui la rétrécit (Will voyait des bandes
// blanches sur les côtés). Deux vues : « Ordinateur » (la fiche, pleine largeur) et « Mobile » (`?vue=mobile` : la
// page `cadre` dans une iframe de 390 px, dans un cadre de téléphone — seule une vraie largeur de 390 px
// déclenche la mise en page téléphone du site). Aucun lien actif (`inert`), aucun JSON-LD, jamais indexable.
// Lien faux, dossier non signé, mode restreint, fiche absente ou publiée : retour à « Ma page web » ou page neutre.

import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";

import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { paletteDe } from "@/lib/equipe/palette";
import { redirect } from "next/navigation";

import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireApercu } from "@/features/apporteurs-reseau/page-equipe-apercu";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { CorpsB } from "../../_communs/CorpsB";
import { Coquille, EcranInvalide } from "../../Coquille";
import { validerApercuAction } from "../actions-v2";
import { TEXTES_MA_PAGE_V2 as T } from "../textes-v2";
import { messagesApercu } from "./messages-apercu";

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
const BASCULE =
  "inline-flex min-h-[48px] items-center rounded-xl border-2 px-4 text-[17px] font-bold";

/** Largeur et hauteur de l'écran du téléphone de la vue « Mobile » (iPhone courant). */
const ECRAN_MOBILE = { largeur: 390, hauteur: 780 } as const;

export default async function ApercuMaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ [cle: string]: string | string[] | undefined }>;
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
  const mobile = (await searchParams)?.vue === "mobile";
  const messages = mobile ? {} : await messagesApercu();
  const bascules = [
    { cle: "ordinateur", texte: T.vueOrdinateur, href: `${base}/ma-page/apercu`, actif: !mobile },
    { cle: "mobile", texte: T.vueMobile, href: `${base}/ma-page/apercu?vue=mobile`, actif: mobile },
  ] as const;

  return (
    <main className="w-full" data-apercu-plein-ecran>
      <CorpsB v10={espaceV10Pour(dossier.id)} seul>
        <div className="mx-auto flex w-full max-w-[1100px] flex-wrap items-center gap-3 px-4 py-4">
          <p
            role="status"
            className="bg-sand min-w-0 flex-1 rounded-xl p-3 text-[17px] font-bold"
            data-bandeau-apercu
          >
            {T.bandeauApercu}
          </p>
          <nav aria-label={T.vueChoix} className="flex gap-2">
            {bascules.map((b) => (
              <a
                key={b.cle}
                href={b.href}
                aria-current={b.actif ? "page" : undefined}
                data-vue={b.cle}
                className={`${BASCULE} ${b.actif ? "border-terracotta bg-terracotta text-white" : "border-border text-fg"}`}
              >
                {b.texte}
              </a>
            ))}
          </nav>
        </div>
      </CorpsB>

      {mobile ? (
        <div className="flex justify-center px-4 py-6" data-cadre-telephone>
          <div
            className="bg-mocha max-w-full rounded-[44px] p-3 shadow-xl"
            style={{ width: ECRAN_MOBILE.largeur + 24 }}
          >
            <iframe
              src={`${base}/ma-page/apercu/cadre`}
              title={T.vueMobile}
              width={ECRAN_MOBILE.largeur}
              height={ECRAN_MOBILE.hauteur}
              loading="eager"
              className="bg-paper block max-w-full rounded-[32px]"
            />
          </div>
        </div>
      ) : (
        <div inert className="w-full" data-apercu-inert>
          <NextIntlClientProvider locale="fr" messages={messages}>
            <FicheAvecPalette palette={paletteDe(apercu.categoryAnswers)}>
              <ProfilCollaborateur
                fiche={apercu.fiche}
                contenu={apercu.contenu}
                indexable={false}
              />
            </FicheAvecPalette>
          </NextIntlClientProvider>
        </div>
      )}

      <CorpsB v10={espaceV10Pour(dossier.id)} seul>
        <div className="mx-auto flex w-full max-w-[1100px] flex-col items-start gap-3 px-4 py-6">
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
      </CorpsB>
    </main>
  );
}

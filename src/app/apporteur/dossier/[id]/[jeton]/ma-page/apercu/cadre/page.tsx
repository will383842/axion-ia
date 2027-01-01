// La fiche SEULE, pour l'iframe de la vue « Mobile » de l'aperçu de « Ma page web » : une vraie largeur de 390 px
// fait jouer la mise en page téléphone du site. Mêmes gardes que la page d'aperçu ; ni bandeau ni bouton.
// Seule page de l'espace autorisée en cadre, et seulement par le site lui-même (`frame-ancestors 'self'`,
// `X-Frame-Options: SAMEORIGIN`, posés par `next.config.ts`). Jamais indexée.

import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";

import { FicheAvecPalette } from "@/components/equipe/FicheAvecPalette";
import { ProfilCollaborateur } from "@/components/equipe/ProfilCollaborateur";
import { paletteDe } from "@/lib/equipe/palette";

import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { lireApercu } from "@/features/apporteurs-reseau/page-equipe-apercu";
import { pageEquipeDemandable } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { Coquille, EcranInvalide } from "../../../Coquille";
import { messagesApercu } from "../messages-apercu";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Aperçu de ma page web — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function CadreApercuMaPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  const valide =
    dossier &&
    etatDeLaPage(dossier.statut) === "signe" &&
    !dossier.restreint &&
    (await pageEquipeDemandable(dossier)) &&
    (await maPageV2Active());
  const apercu = valide
    ? await lireApercu(dossier, `/apporteur/dossier/${dossier.id}/${jeton}`)
    : null;
  if (!apercu) {
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }
  const messages = await messagesApercu();
  return (
    <main className="w-full">
      {/* La page qui porte ce cadre montre déjà l'information CRM : pas deux fois (sans JS). */}
      <style>{"[data-information-crm]{display:none}"}</style>
      <div inert className="w-full" data-apercu-inert>
        <NextIntlClientProvider locale="fr" messages={messages}>
          <FicheAvecPalette palette={paletteDe(apercu.categoryAnswers)}>
            <ProfilCollaborateur fiche={apercu.fiche} contenu={apercu.contenu} indexable={false} />
          </FicheAvecPalette>
        </NextIntlClientProvider>
      </div>
    </main>
  );
}

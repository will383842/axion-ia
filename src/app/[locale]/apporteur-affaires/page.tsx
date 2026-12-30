// Landing du tunnel Facebook apporteurs d'affaires — servie à la RACINE
// (`/apporteur-affaires`), de la même forme que `/leboncoin` et `/memo-isere`.
//
// Une route par canal, jamais un `[slug]` racine (il avalerait toutes les URL
// inconnues du site). Tout le contenu vit dans le gabarit ; ce fichier ne fait
// que nommer la page.

import type { Metadata } from "next";
import {
  FacebookLandingPage,
  buildFacebookLandingMetadata,
} from "@/components/recrutement/FacebookLandingPage";
import { LandingViewTracker } from "@/components/lp/LandingViewTracker";
import { TunnelFacebookShell } from "@/components/recrutement/TunnelFacebookShell";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  // Refonte 2027 : métadonnées de la nouvelle landing si la clé vaut « nouvelle » ou en aperçu admin (noindex).
  if (await pageNouvelle("landing-annonce", locale)) {
    const { metaAnnexeApporteurs2027 } = await import("../devenir-commercial-ia/_v2027/meta-2027");
    return avecApercu("landing-annonce", await metaAnnexeApporteurs2027("facebook", locale));
  }
  return buildFacebookLandingMetadata(locale);
}

export default async function Page({ params }: Props) {
  // Refonte 2027 : nouveau corps derrière la clé des landings d'annonce (éteinte = page actuelle, inchangée).
  const { locale } = await params;
  if (await pageNouvelle("landing-annonce", locale)) {
    const { PageAnnexeApporteurs2027 } = await import("../devenir-commercial-ia/_v2027/PageAnnexe");
    const { BlocChallengesDuMois } = await import("./_v2027/BlocChallengesDuMois");
    // La coquille du tunnel est passée d'ici (déjà atteinte par l'ancienne page), jamais importée par `_v2027`.
    return PageAnnexeApporteurs2027({
      locale,
      annexe: "facebook",
      Mesure: LandingViewTracker,
      Coquille: TunnelFacebookShell,
      // Ne rend rien tant qu'aucun challenge public n'est en cours (réglage éteint par défaut).
      challenges: <BlocChallengesDuMois />,
    });
  }
  return FacebookLandingPage({ params });
}

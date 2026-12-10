// « Bien démarrer » : `/apporteur/dossier/<id>/<jeton>/demarrer` (lot DS-16), même lien personnel que l'espace.
//
//   · interrupteur `APPORTEUR_ESPACE_DEMARRAGE_ENABLED` éteint → 404 neutre, AUCUNE lecture (ni dossier, ni table) ;
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import {
  cocherEtapeDemarrage,
  repondreGoogleBusiness,
  rangerParcoursDemarrage,
  rouvrirParcoursDemarrage,
} from "@/features/apporteurs-reseau/demarrage/actions";
import { CLES_ETAPES } from "@/features/apporteurs-reseau/demarrage/etapes";
import { demarrageActif } from "@/features/apporteurs-reseau/demarrage/interrupteur-demarrage";
import {
  lireDemarrage,
  type LectureDemarrage,
} from "@/features/apporteurs-reseau/demarrage/lecture";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";

import { Coquille, EcranEtat } from "../Coquille";
import { TEXTES } from "../textes";
import { VueDemarrerV10 } from "../_v10/VueDemarrerV10";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bien démarrer — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function DemarrerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ ouvrir?: string; google?: string }>;
}) {
  const { id, jeton } = await params;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte={TEXTES.exemplePastille}
          titre={TEXTES.exempleTitre}
          ligne={TEXTES.exempleLigne}
        />
      </Coquille>
    );
  }
  if (!demarrageActif()) notFound();
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();

  const requete = await searchParams;
  const ouvrir = (CLES_ETAPES as readonly string[]).includes(requete.ouvrir ?? "")
    ? (requete.ouvrir ?? null)
    : null;
  let lecture: LectureDemarrage | null = null;
  try {
    lecture = await lireDemarrage(dossier);
  } catch {
    lecture = null;
  }

  return (
    <VueDemarrerV10
      dossier={dossier}
      lecture={lecture}
      contexte={{
        mode: "apporteur",
        id: dossier.id,
        jeton,
        base: `/apporteur/dossier/${dossier.id}/${jeton}`,
      }}
      ouvrir={ouvrir}
      googleOui={requete.google === "oui"}
      kitAllume={kitReseauxActif()}
      maintenant={new Date()}
      actions={{
        cocher: cocherEtapeDemarrage.bind(null, dossier.id, jeton),
        repondreGoogle: repondreGoogleBusiness.bind(null, dossier.id, jeton),
      }}
      ranger={rangerParcoursDemarrage.bind(null, dossier.id, jeton)}
      rouvrir={rouvrirParcoursDemarrage.bind(null, dossier.id, jeton)}
    />
  );
}

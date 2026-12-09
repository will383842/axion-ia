// MON KIT RÉSEAUX — parcours pas à pas, descriptif commun, images à son nom, prompt de photo.
//
// `/apporteur/dossier/<apporteurId>/<jeton>/supports/kit-reseaux`. Même garde que « Mes supports » : lien
// personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu, plus l'interrupteur
// `APPORTEUR_KIT_RESEAUX_ENABLED`. Sinon : l'écran « Réservé » sobre. Composant SERVEUR, aucun JavaScript client.
// Distinct du dossier `supports/reseaux/**`, réservé aux contenus livrés par une autre session.

import type { Metadata } from "next";

import { assurerCodeCarte, urlCarte } from "@/features/apporteurs-reseau/carte-code";
import { lireContexteCarte } from "@/features/apporteurs-reseau/carte-visite-donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { RESEAUX_KIT } from "@/features/apporteurs-reseau/supports/kit-reseaux-donnees";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";

import { Coquille, EcranEtat } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { VueKitReseaux } from "../../_vues/VueKitReseaux";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { SUPPORTS_RESERVE } from "../../_vues/textes-supports";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Mon kit réseaux — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}

export default async function KitReseauxPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const dossier =
    !kitReseauxActif() || id.toLowerCase() === ID_DOSSIER_EXEMPLE
      ? null
      : await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte="Réservé"
          titre={SUPPORTS_RESERVE.titre}
          ligne={SUPPORTS_RESERVE.texte}
        />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const contexte = await lireContexteCarte(dossier.id);
  const demande = (await searchParams).accord;
  const choisi = (Array.isArray(demande) ? demande[0] : demande) === "f" ? "f" : "m";
  const accord = contexte.accordPage === "n" ? choisi : contexte.accordPage;
  const code = await assurerCodeCarte(dossier.id).catch(() => null);
  return (
    <EspaceCadre
      actif="supports"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={KIT_RESEAUX.titre}
    >
      <VueKitReseaux
        ctx={{ mode: "apporteur", id: dossier.id, jeton, base }}
        reseaux={RESEAUX_KIT}
        accord={accord}
        lienPage={code ? urlCarte(code) : null}
      />
    </EspaceCadre>
  );
}

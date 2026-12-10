// MON KIT RÉSEAUX — un écran par réseau : parcours, images à son nom, textes à copier, prompt de photo.
//
// `/apporteur/dossier/<apporteurId>/<jeton>/supports/kit-reseaux`. Même garde que « Mes supports » : lien
// personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu, plus l'interrupteur
// `APPORTEUR_KIT_RESEAUX_ENABLED`. Sinon : l'écran « Réservé » sobre. Composant SERVEUR, aucun JavaScript client.
// Consomme l'API publique de `supports/reseaux` (`lirePersonneKit`, `kitDe`) sans rien y modifier.

import type { Metadata } from "next";

import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { kitDe, lirePersonneKit } from "@/features/apporteurs-reseau/supports/reseaux";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";

import { Coquille, EcranEtat } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { VueKitReseaux } from "../../_vues/VueKitReseaux";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { SUPPORTS_RESERVE } from "../../_vues/textes-supports";
import { VueReseauxV10 } from "../../_v10/VueReseauxV10";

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
    (!kitReseauxActif() && !espaceV10Pour(id)) || id.toLowerCase() === ID_DOSSIER_EXEMPLE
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
  if (espaceV10Pour(dossier.id))
    return await VueReseauxV10({ dossier, jeton, demande: (await searchParams).reseau }); // V10 : interrupteur éteint = ce fichier tel quel
  const etat = await lirePersonneKit(dossier.id, dossier.prenom);
  const personne = etat.etat === "pret" || etat.etat === "sans-page" ? etat.personne : null;
  const kit = personne ? kitDe(personne) : null;
  const demande = (await searchParams).reseau;
  const reseau = Array.isArray(demande) ? demande[0] : demande;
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
        kit={kit}
        raison={
          personne ? undefined : (etat.etat as "page-hors-ligne" | "sans-accord" | "indisponible")
        }
        sansPage={etat.etat === "sans-page" ? { refus: etat.refusPage } : undefined}
        reseauDemande={reseau}
      />
    </EspaceCadre>
  );
}

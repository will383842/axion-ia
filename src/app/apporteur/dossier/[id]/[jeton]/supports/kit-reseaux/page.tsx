// MON KIT RÉSEAUX — un écran par réseau : parcours, images à son nom, textes à copier, prompt de photo.
//
// `/apporteur/dossier/<apporteurId>/<jeton>/supports/kit-reseaux`. Même garde que « Mes supports » : lien
// personnel valide, dossier signé, hors mode restreint, lien d'exemple exclu, plus l'interrupteur
// `APPORTEUR_KIT_RESEAUX_ENABLED`. Sinon : l'écran « Réservé » sobre. Composant SERVEUR, aucun JavaScript client.
// Consomme l'API publique de `supports/reseaux` (`lirePersonneKit`, `kitDe`) sans rien y modifier.

import type { Metadata } from "next";

import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { kitDe, lirePersonneKit } from "@/features/apporteurs-reseau/supports/reseaux";
import { kitReseauxActif } from "@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux";
import { outilsUnifiesActifs } from "@/features/apporteurs-reseau/supports/interrupteur-outils-communication";
import { lireCouleurs } from "@/features/apporteurs-reseau/supports/reseaux/couleurs";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";

import { lirePageEnLigne } from "@/features/apporteurs-reseau/pour-demarrer/etat";

import { BandeauPageWeb } from "../../_communs/BandeauPageWeb";
import { EcranReserve } from "../../_v10/dernieres/EcranReserve";
import { Coquille, EcranEtat } from "../../Coquille";
import { EspaceCadre } from "../../EspaceCadre";
import { Bulles } from "../../_v10/blocs/dessins";
import { VueKitReseauxV10 } from "../../_v10/VueKitReseauxV10";
import { VueKitReseaux } from "../../_vues/VueKitReseaux";
import { KIT_RESEAUX } from "@/features/apporteurs-reseau/supports/kit-reseaux-textes";
import { casReserveSupports } from "../../_vues/cas-reserve-supports";
import { SUPPORTS_RESERVE } from "../../_vues/textes-supports";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Mon kit réseaux sociaux — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams: Promise<{ [cle: string]: string | string[] | undefined }>;
}

export default async function KitReseauxPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const active = kitReseauxActif();
  const exemple = id.toLowerCase() === ID_DOSSIER_EXEMPLE;
  const dossier = !active || exemple ? null : await lireDossierOuAccueil(id, jeton);
  const cas = casReserveSupports({ active, exemple, dossier });
  if (!dossier || cas) {
    const r = SUPPORTS_RESERVE[cas ?? "lien"];
    if (espaceV10Actif())
      return (
        <EcranReserve
          id={id}
          jeton={jeton}
          pastille={r.pastille}
          titre={r.titre}
          ligne={r.texte}
          lienMort={cas === "lien"}
          aide={cas === "restreint"}
        />
      );
    return (
      <Coquille>
        <EcranEtat pastilleTexte={r.pastille} titre={r.titre} ligne={r.texte} />
      </Coquille>
    );
  }
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const etat = await lirePersonneKit(dossier.id, dossier.prenom);
  const personne = etat.etat === "pret" || etat.etat === "sans-page" ? etat.personne : null;
  // Même interrupteur que le choix des couleurs : « Mes outils de communication » allumé.
  const outilsAllumes = espaceV10Pour(dossier.id) && outilsUnifiesActifs();
  const kit = personne ? kitDe(personne, null, { titreDuGuide: outilsAllumes }) : null;
  const pageFaite = await lirePageEnLigne(dossier);
  const requete = await searchParams;
  const demande = requete.reseau;
  const reseau = Array.isArray(demande) ? demande[0] : demande;
  // [11-A1] Choix des couleurs : nouvel espace et seul moteur allumé seulement.
  const choixOuvert = outilsAllumes;
  const couleurs = choixOuvert ? lireCouleurs(requete.couleurs) : null;
  const ctx = {
    mode: "apporteur",
    id: dossier.id,
    jeton,
    base,
    ...(couleurs ? { couleurs } : {}),
  } as const;
  const raison = personne
    ? undefined
    : (etat.etat as "page-hors-ligne" | "sans-accord" | "indisponible");
  const sansPage =
    etat.etat === "sans-page"
      ? { refus: etat.refusPage, photo: etat.personne.jetonPhoto !== null }
      : undefined;
  return (
    <EspaceCadre
      actif="supports"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={KIT_RESEAUX.titre}
      bandeau={{ decor: <Bulles className="sb-decor sb-decor-bandeau" /> }}
    >
      {pageFaite ? null : <BandeauPageWeb base={base} />}
      {espaceV10Pour(dossier.id) ? (
        <VueKitReseauxV10
          ctx={ctx}
          kit={kit}
          raison={raison}
          sansPage={sansPage}
          reseauDemande={reseau}
          choixCouleurs={choixOuvert ? { actif: couleurs } : undefined}
        />
      ) : (
        <VueKitReseaux
          ctx={ctx}
          kit={kit}
          raison={raison}
          sansPage={sansPage}
          reseauDemande={reseau}
        />
      )}
    </EspaceCadre>
  );
}

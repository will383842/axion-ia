// BESOIN D'AIDE ? — la demande d'aide de l'espace de l'apporteur.
//
// `/apporteur/dossier/<apporteurId>/<jeton>/aide` : un sujet, un message, et l'équipe est
// prévenue par une alerte interne. Même contrôle que les pages sœurs (`lireDossierParLien` :
// jeton et version du lien) ; l'action le refait côté serveur. Lien invalide, dossier refusé ou
// résilié sans argent dû, lien d'exemple de l'aperçu : la page neutre, sans 404 brutal.
//
// Ouverte aussi en MODE RESTREINT (retiré du réseau ou résilié, argent encore en jeu) : c'est là qu'une
// question sur ses commissions a le plus de chances de se poser.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { envoyerDemandeAide } from "@/features/apporteurs-reseau/demande-aide";
import { SUJETS_AIDE, TEXTES_AIDE } from "@/features/apporteurs-reseau/demande-aide-textes";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import { reservationSuffitActive } from "@/features/apporteurs-reseau/interrupteur-reservation-suffit";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";

import { Coquille, EcranInvalide } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { VueAide } from "../_vues/VueAide";
import { SousOngletsRubrique } from "../_v10/CadreV10";
import { VueAideV10 } from "../_v10/VueAideV10";
import { TEXTES_AIDE_V10 } from "../_v10/textes-v10/aide";
import { lignesComment } from "../textes-comment";
import { FormulaireAide } from "./FormulaireAide";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Besoin d'aide ? — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AideApporteurPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const brut = (await searchParams)?.["sujet"];
  const sujetBrut = Array.isArray(brut) ? brut[0] : brut;
  const sujetInitial = SUJETS_AIDE.find((s) => s.cle === sujetBrut)?.cle;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  if (!dossier || (!dossier.restreint && etatDeLaPage(dossier.statut) === "neutre")) {
    // Nouvel espace allumé : la même page neutre que les pages sœurs. Éteint : rien ne change.
    if (espaceV10Actif()) notFound();
    return (
      <Coquille>
        <EcranInvalide />
      </Coquille>
    );
  }

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // Le CADRE (menu de l'espace) n'ouvre que la branche SIGNÉE hors mode restreint. L'aide reste
  // ouverte en mode restreint (et avant la signature) : là, la coquille simple, sans menu.
  const sousContrat = !dossier.restreint && etatDeLaPage(dossier.statut) === "signe";

  const v10 = sousContrat && espaceV10Pour(dossier.id);
  const ctx = { mode: "apporteur", id: dossier.id, jeton, base } as const;
  const formulaire = (
    <FormulaireAide
      envoyerAction={envoyerDemandeAide.bind(null, dossier.id, jeton)}
      sujetInitial={sujetInitial}
    />
  );
  const contenu = v10 ? (
    <VueAideV10
      ctx={ctx}
      sousOnglets={<SousOngletsRubrique actif="aide" contexte={ctx} />}
      formulaire={formulaire}
      // Même calcul que « Mes entreprises » : le texte suit la version du contrat signé.
      reservation={lignesComment(
        dossier.regleAttribution ?? null,
        PROTECTION_MOIS,
        RESERVATION_PROVISOIRE_JOURS,
        dossier.contratSigne2_11 === true &&
          dossier.regleAttribution != null &&
          reservationSuffitActive(),
      )}
    />
  ) : (
    <VueAide ctx={ctx} formulaire={formulaire} />
  );

  return sousContrat ? (
    <EspaceCadre
      actif="aide"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={v10 ? TEXTES_AIDE_V10.titre : TEXTES_AIDE.titre}
      titreDansLaVue={v10}
      sousOngletsParLaVue={v10}
    >
      {contenu}
    </EspaceCadre>
  ) : (
    <Coquille titre={TEXTES_AIDE.titre} sansAide>
      {contenu}
    </Coquille>
  );
}

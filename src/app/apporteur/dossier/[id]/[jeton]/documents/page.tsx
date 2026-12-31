// MES DOCUMENTS (2026-11-25).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/documents` : tout ce qui a été remis à l'apporteur,
// au même endroit — son contrat signé, son guide de démarrage, la fiche des commissions, le livret d'accueil, la charte
// de marque, ses outils de communication. Une ligne et une phrase simple par document.
//
// Même contrôle que son espace (`lireDossierParLien` : jeton et version du lien) ; AUCUN
// contrôle d'accès écrit ici, et chaque adresse listée refait le sien. Sinon — lien invalide,
// fiche retirée, dossier refusé ou résilié, lien d'exemple — un message sobre, sans 404 brutal,
// comme la grille de référence et les outils.
//
// La liste vient du registre `documents-remis.ts` (pur). Seule chose constatée ici, côté
// serveur : la présence du livret (`lireLivret() !== null`) — sa ligne n'apparaît que si le
// fichier est livré.
//
// Composant SERVEUR : aucun JavaScript envoyé au navigateur.

import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { DOCUMENTS_RESERVES, DOCUMENTS_TITRE } from "@/features/apporteurs-reseau/documents-remis";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { EcranReserve } from "../_v10/dernieres/EcranReserve";
import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { TEXTES } from "../textes";
import { VueDocuments } from "../_vues/VueDocuments";
import { SousOngletsRubrique } from "../_v10/CadreV10";
import { VueMonCompteV10 } from "../_v10/VueMonCompteV10";
import { TEXTES_COMPTE_V10 as T } from "../_v10/textes-v10/compte";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Mes documents — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ email?: string | string[]; photo?: string | string[] }>;
}

export default async function MesDocumentsPage({ params, searchParams }: PageProps) {
  const { id, jeton } = await params;
  const recherche = await searchParams;
  const brut = recherche?.email;
  const echecPhoto = typeof recherche?.photo === "string" ? recherche.photo : undefined;
  const codeEmail = typeof brut === "string" ? brut.slice(0, 20) : undefined;
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  // Accès limité, sur son propre lien : l'accueil montre déjà ses documents. Rien de plus n'est ouvert.
  if (dossier?.restreint && espaceV10Pour(dossier.id))
    redirect(`/apporteur/dossier/${dossier.id}/${encodeURIComponent(jeton)}#documents`);
  const etat = dossier && !dossier.restreint ? etatDeLaPage(dossier.statut) : "neutre";
  if (!dossier || etat === "neutre") {
    if (espaceV10Actif())
      return (
        <EcranReserve
          id={id}
          jeton={jeton}
          pastille="Réservé"
          titre={DOCUMENTS_RESERVES.titre}
          ligne={DOCUMENTS_RESERVES.texte}
          lienMort={!dossier || !dossier.restreint}
        />
      );
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte="Réservé"
          titre={DOCUMENTS_RESERVES.titre}
          ligne={DOCUMENTS_RESERVES.texte}
        />
      </Coquille>
    );
  }
  const sousContrat = etat === "signe";
  const espace = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // Appel direct (et non <VueDocuments />) : la page reste testable en rendu synchrone.
  const ctx = { mode: "apporteur", id: dossier.id, jeton, base: espace } as const;
  const v10 = sousContrat && espaceV10Pour(dossier.id);
  const contenu = v10
    ? await VueMonCompteV10({
        ctx,
        dossierId: dossier.id,
        statut: dossier.statut,
        aContratSigne: dossier.aContratSigne,
        pieces: dossier.pieces,
        titreDansLaVue: true,
        sousOnglets: <SousOngletsRubrique actif="documents" contexte={ctx} />,
        ...(codeEmail !== undefined ? { codeEmail } : {}),
      })
    : await VueDocuments({
        ctx,
        dossierId: dossier.id,
        sousContrat,
        aContratSigne: dossier.aContratSigne,
        echecPhoto,
      });

  // Le CADRE (menu de l'espace) n'ouvre que la branche SIGNÉE hors mode restreint. Les autres
  // branches gardent la coquille, qui porte alors le titre de la page.
  if (sousContrat) {
    return (
      <EspaceCadre
        actif="documents"
        base={espace}
        id={dossier.id}
        jeton={jeton}
        prenom={dossier.prenom}
        signeLe={dossier.signeParSocieteAt}
        titre={v10 ? T.titre : DOCUMENTS_TITRE}
        titreDansLaVue={v10}
        sousOngletsParLaVue={v10}
      >
        {contenu}
      </EspaceCadre>
    );
  }

  return (
    <Coquille titre={TEXTES.bonjour(dossier.prenom)}>
      <h1 className="mt-6 font-serif text-[28px] leading-tight font-medium">{DOCUMENTS_TITRE}</h1>
      {contenu}
    </Coquille>
  );
}

// « Mes entreprises » : la déclaration d'une entreprise et la liste de SES déclarations.
//
// `/apporteur/dossier/<id>/<jeton>/entreprises` : même lien personnel que l'espace. Le
// formulaire est déplacé ici depuis la page d'accueil ; il actualise cette page
// (`router.refresh()`), qui relit alors les déclarations de l'apporteur.
//
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDeclarationsDe } from "@/features/apporteurs-reseau/declaration-entreprise";
import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { RESERVATION_PROVISOIRE_JOURS } from "@/features/apporteurs-reseau/regle-attribution";
import { PROTECTION_MOIS } from "@/features/apporteurs-reseau/regles";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { Coquille, EcranEtat } from "../Coquille";
import { DeclarationEntreprise } from "../DeclarationEntreprise";
import { EspaceCadre } from "../EspaceCadre";
import { ListeDeclarations } from "../ListeDeclarations";
import { lignesComment } from "../textes-comment";
import { TEXTES } from "../textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes entreprises — Axion-IA",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const TITRE = "Mes entreprises";

export default async function EntreprisesPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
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
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const declarations = await lireDeclarationsDe(dossier.id);

  return (
    <EspaceCadre
      actif="entreprises"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={TITRE}
    >
      <section id="declarer" className="mt-4">
        <DeclarationEntreprise
          id={dossier.id}
          jeton={jeton}
          lignesComment={lignesComment(
            dossier.regleAttribution ?? null,
            PROTECTION_MOIS,
            RESERVATION_PROVISOIRE_JOURS,
          )}
        />
      </section>

      <ListeDeclarations
        declarations={declarations}
        contratDepuis2_8={dossier.contratDepuis2_8 ?? false}
      />
    </EspaceCadre>
  );
}

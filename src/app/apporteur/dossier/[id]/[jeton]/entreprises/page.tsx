// « Mes entreprises » : la déclaration d'une entreprise et la liste de SES déclarations.
//
// `/apporteur/dossier/<id>/<jeton>/entreprises` : même lien personnel que l'espace. Le
// formulaire est déplacé ici depuis la page d'accueil ; il actualise cette page
// (`router.refresh()`), qui relit alors les déclarations de l'apporteur.
//
//   · lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404.

import type { Metadata } from "next";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import {
  assurerCodeReservation,
  lireCodesReservation,
} from "@/features/apporteurs-reseau/code-reservation-base";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lienReservationActif } from "@/features/apporteurs-reseau/interrupteur-lien-reservation";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { urlLienReservation } from "@/features/apporteurs-reseau/lien-reservation";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { TEXTES_ENTREPRISES as TEXTES_ENTREPRISES_V10 } from "../_v10/textes-v10/entreprises";
import { VueEntreprisesV10 } from "../_v10/VueEntreprisesV10";
import { VueEntreprises } from "../_vues/VueEntreprises";
import { Coquille, EcranEtat } from "../Coquille";
import { DeclarationEntreprise } from "../DeclarationEntreprise";
import { TEXTES } from "../textes";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee } from "../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes entreprises — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function EntreprisesPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{
    etat?: string;
    verification?: string;
    vue?: string;
    carnet?: string;
    ligne?: string;
    cherche?: string;
    declarer?: string;
  }>;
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
  const dossier = await lireDossierOuAccueil(id, jeton);
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "entreprises");

  // Lien personnel : interrupteur éteint = aucun appel, aucun code écrit. Allumé : seulement les déclarations
  // de CET apporteur (la liste vient de `lireDeclarationsDe(dossier.id)`) encore réservées.
  const liens: Pick<Parameters<typeof VueEntreprises>[0], "liensReservation"> =
    lienReservationActif()
      ? {
          liensReservation: async (declarations) => {
            const liens = new Map<string, string>();
            // Une réservation en vérification (date portée) garde son lien, comme une réservée.
            const reservees = declarations
              .filter(
                (d) => d.etat === "reservee" || (d.etat === "a_l_etude" && d.jusquAu !== null),
              )
              .map((d) => d.id);
            // UNE requête pour les codes déjà posés ; `assurerCodeReservation` seulement pour les manquants.
            // Une erreur sur un lien ne fait jamais tomber la page : la déclaration reste sans lien.
            const codes = await lireCodesReservation(reservees).catch(
              () => new Map<string, string>(),
            );
            for (const id of reservees) {
              const code = codes.get(id) ?? (await assurerCodeReservation(id).catch(() => null));
              if (code) liens.set(id, urlLienReservation(code));
            }
            return liens;
          },
        }
      : {};

  if (espaceV10Pour(dossier.id))
    return await VueEntreprisesV10({
      dossier,
      etat: (await searchParams)?.etat,
      contexte: {
        mode: "apporteur",
        id: dossier.id,
        jeton,
        base: `/apporteur/dossier/${dossier.id}/${jeton}`,
      },
      ...liens,
      verification: (await searchParams)?.verification,
      vue: (await searchParams)?.vue,
      carnet: (await searchParams)?.carnet,
      ligne: (await searchParams)?.ligne,
      cherche: (await searchParams)?.cherche,
      declarer: (await searchParams)?.declarer,
      declaration: (l, depuisCarnet, prerempli) => (
        <DeclarationEntreprise
          // Un autre préremplissage = un autre formulaire : ses champs gardent leur première valeur.
          key={
            prerempli?.demandeId ??
            (depuisCarnet ? `${depuisCarnet.siret}-${depuisCarnet.denomination}` : "vide")
          }
          id={dossier.id}
          jeton={jeton}
          lignesComment={l}
          confirmation={TEXTES_ENTREPRISES_V10.confirmationDeclaration}
          {...(depuisCarnet ? { depuisCarnet } : {})}
          {...(prerempli ? { prerempli } : {})}
          aideRepliee
        />
      ),
    }); // V10 : interrupteur éteint = ce fichier tel quel

  // Appelée comme une fonction (et non montée en JSX) : la page rend l'arbre déjà résolu.
  return await VueEntreprises({
    dossier,
    declaration: (lignesComment, { replie }) => (
      <DeclarationEntreprise
        id={dossier.id}
        jeton={jeton}
        lignesComment={lignesComment}
        replie={replie}
      />
    ),
    ...liens,
    contexte: {
      mode: "apporteur",
      id: dossier.id,
      jeton,
      base: `/apporteur/dossier/${dossier.id}/${jeton}`,
    },
  });
}

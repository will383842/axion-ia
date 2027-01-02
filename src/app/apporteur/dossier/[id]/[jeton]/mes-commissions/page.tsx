// « Mes commissions » : l'état de compte de l'apporteur, en LECTURE SEULE.
//
// `/apporteur/dossier/<id>/<jeton>/mes-commissions` : même lien personnel que l'espace. La page
// ne calcule rien : elle relit les montants et les états déjà écrits en base, SANS total, compteur,
// objectif ni classement. Composants SERVEUR (aucun JavaScript envoyé au navigateur).
//
//   · interrupteur éteint, lien faux ou révoqué, dossier ni signé ni résilié, mode restreint « retiré » → 404 neutre (un résilié lit en lecture seule, PR K) ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404 ;
//   · base en panne → `error.tsx` de l'espace, jamais « 0 € » par défaut.

import { peutLireSesPieces } from "@/features/apporteurs-reseau/acces-pieces";
import type { Metadata } from "next";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDemandesAccord } from "@/features/apporteurs-reseau/accord-facture-prime";
import { accordFacturePrimeActif } from "@/features/apporteurs-reseau/interrupteur-accord-facture-prime";
import {
  contratAuDixDe,
  lireEspaceCommissions,
} from "@/features/apporteurs-reseau/espace-commissions";
import type { CommissionVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { relevesDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { CartesAccordFacture, type IssueAccord } from "../_communs/CarteAccordFacture";
import { Coquille, EcranEtat } from "../Coquille";
import { TEXTES } from "../textes";
import { VueMesCommissions } from "../_vues/VueMesCommissions";
import { lireChallengesDesCommissions, VueMesCommissionsV10 } from "../_v10/VueMesCommissionsV10";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee, pageFermeeParLien } from "../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes commissions — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function MesCommissionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<{ accord?: string }>;
}) {
  const { id, jeton } = await params;
  if (!mesCommissionsActive()) return pageFermeeParLien(id, jeton, "commissions");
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
  if (!dossier || !peutLireSesPieces(dossier)) return pageFermee(jeton, dossier, "commissions");

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // Identifiant de la commission de chaque ligne, gardé côté serveur (lot 5-E8).
  const lignes = new Map<CommissionVue, string>();
  const vue = await lireEspaceCommissions(
    { id: dossier.id, regimeTva: dossier.regimeTva },
    new Date(),
    lignes,
  );
  // Seuls les relevés ENVOYÉS apparaissent ; la phrase d'annonce attend un premier relevé reçu.
  const releves = await relevesDeLEspace(dossier.id);
  // Le CADRE (menu de l'espace) n'ouvre que la branche SIGNÉE hors mode restreint : un résilié
  // garde la coquille simple, comme les autres branches.
  const sousContrat = dossier.statut === "signe" && !dossier.restreint;

  // Réglage éteint : rien n'est lu et la page est celle d'avant.
  let accord: React.ReactNode;
  if (accordFacturePrimeActif() && sousContrat) {
    const issue = (await searchParams)?.accord;
    accord = (
      <CartesAccordFacture
        demandes={await lireDemandesAccord(dossier.id)}
        id={dossier.id}
        jeton={jeton}
        issue={
          issue === "panne" || issue === "ferme" || issue === "emprunt"
            ? (issue as IssueAccord)
            : undefined
        }
      />
    );
  }

  if (espaceV10Pour(dossier.id))
    return (
      <VueMesCommissionsV10
        dossier={dossier}
        contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
        vue={vue}
        releves={releves}
        sousContrat={sousContrat}
        challenges={await lireChallengesDesCommissions(dossier.id, lignes)}
        // Seul le contrat 2.13 paie « au 10 » : illisible ou erreur, le texte actuel reste.
        contrat2_13={await contratAuDixDe(dossier.id).catch(() => false)}
        {...(accord ? { accord } : {})}
      />
    );
  return (
    <VueMesCommissions
      dossier={dossier}
      contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
      vue={vue}
      releves={releves}
      sousContrat={sousContrat}
      {...(accord ? { accord } : {})}
    />
  );
}

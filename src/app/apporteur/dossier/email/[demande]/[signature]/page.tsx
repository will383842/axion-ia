// Lot 3 du changement d'e-mail : la page des liens de l'e-mail (confirmer / « Ce n'est pas moi »).
//
// `/apporteur/dossier/email/<idDemande>/<signature>` : HORS du chemin à jeton `[id]/[jeton]` (le segment statique
// `email` l'emporte). Rendu à la demande, jamais au build (contrat `stub.invalid`). Afficher cette page n'écrit RIEN
// (les antivirus de messagerie ouvrent les liens) ; le bouton envoie un POST. Interrupteur éteint, lien rejoué,
// expiré, mal signé : UNE seule réponse neutre. Aucune adresse entière, aucun lien personnel dans le rendu.

import type { Metadata } from "next";

import { lireLienEmail } from "@/features/apporteurs-reseau/changement-email";

import { FormulaireLien } from "../../../compte/[demande]/[signature]/FormulaireLien";
import { Coquille, EcranEtat } from "../../../[id]/[jeton]/Coquille";
import { TEXTES_EMAIL as T } from "../../../[id]/[jeton]/textes-email";

import { confirmerLienEmailAction, opposerLienEmailAction } from "./actions";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Adresse e-mail — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function PageLienEmail({
  params,
}: {
  params: Promise<{ demande: string; signature: string }>;
}) {
  const { demande, signature } = await params;
  const lien = await lireLienEmail(demande, signature).catch(() => null);
  if (!lien) {
    return (
      <Coquille>
        <EcranEtat pastilleTexte="" titre={T.lienMort} ligne="" />
      </Coquille>
    );
  }
  if (lien.action === "confirmer") {
    return (
      <Coquille>
        <h1 className="font-display text-[28px]">{T.confirmerTitre}</h1>
        <p className="mt-3 text-[17px]">{T.confirmerLigne(lien.nouveauMasque)}</p>
        <div className="mt-6">
          <FormulaireLien
            action={confirmerLienEmailAction}
            demande={demande}
            signature={signature}
            libelle={T.confirmerBouton}
            fait={T.confirmeLigne}
            lienMort={T.lienMort}
          />
        </div>
      </Coquille>
    );
  }
  return (
    <Coquille>
      <h1 className="font-display text-[28px]">{T.opposerTitre}</h1>
      <p className="mt-3 text-[17px]">{T.opposerLigne}</p>
      <div className="mt-6">
        <FormulaireLien
          action={opposerLienEmailAction}
          demande={demande}
          signature={signature}
          libelle={T.opposerBouton}
          fait={T.opposeLigne}
          lienMort={T.lienMort}
        />
      </div>
    </Coquille>
  );
}

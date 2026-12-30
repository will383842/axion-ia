// La page du bouton de l'e-mail « après notre échange » : « Recevoir votre contrat ».
//
// `/apporteur/dossier/demande-contrat/<idFiche>/<signature>` : HORS du chemin à jeton
// `[id]/[jeton]` (le segment statique l'emporte), hors du proxy (`apporteur/dossier/`), jamais
// indexée, jamais en cache (`next.config.ts`). Rendu à la demande, jamais au build (contrat
// `stub.invalid`).
//
// 🔑 AFFICHER CETTE PAGE N'ÉCRIT RIEN et ne lit RIEN en base : seule la signature est vérifiée
// (un calcul), le bouton envoie un POST. Une signature invalide ou expirée montre le même écran
// neutre. Aucune donnée personnelle dans le rendu.

import type { Metadata } from "next";

import { Contrat } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/blocs/dessins";
import { Bandeau } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/dernieres/Bandeau";
import { CadreSeul } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/dernieres/CadreSeul";
import { espaceV10Actif } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { signatureDemandeValide } from "@/features/commercial-application/jeton-demande-contrat";

import { Coquille, EcranEtat } from "../../../[id]/[jeton]/Coquille";
import { FormulaireLien } from "../../../compte/[demande]/[signature]/FormulaireLien";

import { demanderContratAction } from "./actions";
import { TEXTES_DEMANDE_CONTRAT as T } from "./textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Recevoir votre contrat — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function PageDemandeContrat({
  params,
}: {
  params: Promise<{ fiche: string; signature: string }>;
}) {
  const { fiche, signature } = await params;
  if (!UUID.test(fiche) || !signatureDemandeValide(fiche, signature)) {
    return (
      <Coquille>
        <EcranEtat pastilleTexte="" titre={T.lienMort} ligne="" />
      </Coquille>
    );
  }
  if (espaceV10Actif()) {
    return (
      <CadreSeul>
        <Bandeau titre={T.titre} dessin={<Contrat />}>
          <p>{T.ligne}</p>
          <FormulaireLien
            action={demanderContratAction}
            demande={fiche}
            signature={signature}
            libelle={T.bouton}
            fait={T.merci}
            lienMort={T.lienMort}
          />
          <p>{T.engagement}</p>
        </Bandeau>
      </CadreSeul>
    );
  }
  return (
    <Coquille>
      <h1 className="font-display text-[28px]">{T.titre}</h1>
      <p className="mt-3 text-[17px]">{T.ligne}</p>
      <div className="mt-6">
        <FormulaireLien
          action={demanderContratAction}
          demande={fiche}
          signature={signature}
          libelle={T.bouton}
          fait={T.merci}
          lienMort={T.lienMort}
        />
      </div>
      <p className="mt-4 text-[15px]">{T.engagement}</p>
    </Coquille>
  );
}

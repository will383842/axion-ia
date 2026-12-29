// « Un accord à donner pour votre prime » : le lien, depuis l'accueil et le challenge, vers la carte de
// « Mes commissions ». Réglage éteint, console ou rien à donner : rien, et rien n'est lu.

import { lireDemandesAccord } from "@/features/apporteurs-reseau/accord-facture-prime";
import { accordFacturePrimeActif } from "@/features/apporteurs-reseau/interrupteur-accord-facture-prime";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { signalerErreurReseau } from "@/features/apporteurs-reseau/signaler";

import { TEXTES_ACCORD } from "../mes-commissions/textes-accord";

export async function lienAccordFacture(
  apporteurId: string,
  base: string,
): Promise<React.JSX.Element | null> {
  if (!accordFacturePrimeActif() || !mesCommissionsActive()) return null;
  try {
    const demandes = await lireDemandesAccord(apporteurId);
    if (!demandes.some((d) => d.etat === "a_donner" || d.etat === "a_verifier")) return null;
  } catch (err) {
    // Une panne ici ne casse jamais la page : la carte reste sur « Mes commissions ».
    signalerErreurReseau("accord de facturation : lien", err);
    return null;
  }
  return (
    <a
      href={`${base}/mes-commissions#accord`}
      data-lien-accord=""
      className="bg-paper border-terracotta text-terracotta-deep focus-visible:outline-terracotta mt-4 flex min-h-[56px] items-center rounded-2xl border-2 px-5 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid"
    >
      {TEXTES_ACCORD.lien} →
    </a>
  );
}

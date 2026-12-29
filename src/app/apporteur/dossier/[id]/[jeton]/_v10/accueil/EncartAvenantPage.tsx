// AC-B08 : la proposition d'avenant « Demandes reçues par votre page » n'avait aucune entrée. Un encart,
// comme pour l'option d'appel, seulement si la proposition attend ET que la personne peut l'accepter.
// Composant SERVEUR ; toute panne vaut « rien à afficher ».

import { lireAvenantPage } from "@/features/apporteurs-reseau/avenant-page/depot";
import { avenantPageEligible } from "@/features/apporteurs-reseau/avenant-page/eligibilite";
import { prisma } from "@/lib/prisma";

import { TEXTES_ENCART_AVENANT_APPEL as T } from "../../avenant-appel/EncartAvenantAppel";

export async function lireEncartAvenantPage(apporteurId: string): Promise<boolean> {
  try {
    const ligne = await lireAvenantPage(apporteurId);
    if (ligne?.statut !== "propose") return false;
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { id: true, statut: true, signatureApporteur: true },
    });
    return !!a && (await avenantPageEligible(a));
  } catch {
    return false;
  }
}

export function EncartAvenantPage({ base }: { base: string }) {
  return (
    <section
      aria-labelledby="encart-avenant-page"
      data-encart-avenant-page=""
      className="bg-paper border-border mt-4 min-w-0 rounded-2xl border p-4"
    >
      <h2 id="encart-avenant-page" className="text-[19px] font-bold break-words">
        {T.titre}
      </h2>
      <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{T.ligne}</p>
      <a
        href={`${base}/avenant-page`}
        className="bg-terracotta text-paper focus-visible:outline-terracotta mt-3 inline-flex min-h-[48px] items-center rounded-full px-6 text-[18px] font-bold focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        {T.bouton}
      </a>
    </section>
  );
}

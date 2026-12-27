/** Espace client : demander un nouveau lien (ADR 0086, lot L4). La page ne sait jamais si l'adresse est connue. */
import type { Metadata } from "next";

import { FormulaireUneFois } from "@/components/espace-client/FormulaireUneFois";
import { exigerEspaceOuvert } from "@/server/espace-client/acces/page";
import { CHEMIN_DEMANDER_ENVOI } from "@/server/espace-client/routes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Recevoir mon lien d'accès",
  robots: { index: false, follow: false },
};

export default async function DemanderAccesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ etat?: string | string[] }>;
}) {
  await exigerEspaceOuvert(params);
  const { DemanderAcces2027, etatDemande } = await import("../_v2027/Ecrans");
  return (
    <DemanderAcces2027
      etat={etatDemande((await searchParams).etat)}
      formulaire={(champs) => (
        <FormulaireUneFois action={CHEMIN_DEMANDER_ENVOI} className="flex flex-col gap-4">
          {champs}
        </FormulaireUneFois>
      )}
    />
  );
}

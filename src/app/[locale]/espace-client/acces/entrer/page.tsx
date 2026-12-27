/**
 * Espace client : « Vous entrez en tant que … » (ADR 0086, lot L4). Le jeton reste dans le cookie de
 * pré-entrée : ni l'adresse, ni la page, ni le formulaire ne le portent. Rien n'est consommé ici.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { FormulaireUneFois } from "@/components/espace-client/FormulaireUneFois";
import { verifierLien } from "@/server/espace-client/acces/liens";
import { exigerEspaceOuvert } from "@/server/espace-client/acces/page";
import {
  CHEMIN_ACCES_INVALIDE,
  CHEMIN_VALIDER,
  COOKIE_PRE_ENTREE,
} from "@/server/espace-client/routes";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Entrer dans l'espace client",
  robots: { index: false, follow: false },
};

export default async function EntrerPage({ params }: { params: Promise<{ locale: string }> }) {
  await exigerEspaceOuvert(params);
  const lien = await verifierLien((await cookies()).get(COOKIE_PRE_ENTREE)?.value);
  if (lien === null) redirect(CHEMIN_ACCES_INVALIDE);

  const { Entrer2027 } = await import("../../_v2027/Ecrans");
  return (
    <Entrer2027
      {...lien}
      formulaire={(bouton) => (
        <FormulaireUneFois action={CHEMIN_VALIDER}>{bouton}</FormulaireUneFois>
      )}
    />
  );
}

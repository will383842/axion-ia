/**
 * Espace client : accueil provisoire (ADR 0086, lot L4). Il montre qui est connecté et permet de sortir ;
 * les prestations et les documents arrivent au lot L7, après le journal (L6).
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerEspaceOuvert } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { CHEMIN_DEMANDER, CHEMIN_QUITTER, COOKIE_SESSION } from "@/server/espace-client/routes";
import { LIBELLE_ROLE_ESPACE_CLIENT } from "@/server/qualiopi/espace-client/acces-membre";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Espace client",
  robots: { index: false, follow: false },
};

export default async function EspaceClientPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  await exigerEspaceOuvert(params);
  const membre = await lireSession((await cookies()).get(COOKIE_SESSION)?.value);
  if (membre === null) redirect(`${CHEMIN_DEMANDER}?etat=session`);

  const { Accueil2027 } = await import("./_v2027/Ecrans");
  return (
    <Accueil2027
      personne={membre.personne}
      entreprise={membre.entreprise}
      role={LIBELLE_ROLE_ESPACE_CLIENT[membre.role]}
      sortie={(bouton) => (
        <form method="post" action={CHEMIN_QUITTER}>
          {bouton}
        </form>
      )}
    />
  );
}

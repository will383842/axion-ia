/**
 * Espace client : accueil (ADR 0086, lots L7 et L9), la prochaine étape, les prochaines dates, les
 * prestations. `?toutes=1` : toutes les prestations ouvertes. Lecture seule ; périmètre et rôle sont relus en base à chaque requête.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { lireMesPieces } from "@/server/espace-client/lecture/pieces";
import { lireMesPrestations } from "@/server/espace-client/lecture/prestations";
import { lireMesRencontres } from "@/server/espace-client/lecture/rencontres";
import { CHEMIN_ESPACE_CLIENT, COOKIE_SESSION } from "@/server/espace-client/routes";

import { CHEMIN_SESSION_FERMEE, EN_PANNE, lireOuPanne } from "./_lire";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Espace client",
  robots: { index: false, follow: false },
};

export default async function EspaceClientPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ toutes?: string | string[] }>;
}) {
  const espace = await exigerEspaceOuvertOuPanne(params);
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  const session =
    espace === "panne" ? EN_PANNE : await lireOuPanne("accueil", () => lireSession(jeton));
  if (!session.panne && session.valeur === null) redirect(CHEMIN_SESSION_FERMEE);

  const { AccueilEspace2027, Panne2027 } = await import("./_v2027/Espace");
  const membre = session.panne ? null : session.valeur;
  const maintenant = new Date();
  const lu = membre
    ? await lireOuPanne("accueil", () =>
        Promise.all([
          lireMesPrestations(membre),
          lireMesPieces(membre),
          lireMesRencontres(membre, maintenant),
        ]),
      )
    : null;
  if (!membre || !lu || lu.panne) {
    return <Panne2027 membre={membre} courant="accueil" reessayerHref={CHEMIN_ESPACE_CLIENT} />;
  }
  const [mesPrestations, mesPieces, mesRencontres] = lu.valeur;
  if (mesPrestations === null || mesPieces === null || mesRencontres === null) {
    redirect(CHEMIN_SESSION_FERMEE);
  }
  return (
    <AccueilEspace2027
      membre={membre}
      mesPrestations={mesPrestations}
      mesPieces={mesPieces}
      mesRencontres={mesRencontres}
      maintenant={maintenant}
      toutes={(await searchParams).toutes === "1"}
    />
  );
}

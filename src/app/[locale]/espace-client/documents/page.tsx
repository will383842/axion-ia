/**
 * Espace client : « Mes documents » (ADR 0086, lot L7). `?famille=` : un filtre ; une valeur inconnue ou interdite au
 * rôle montre tout ce que ce rôle voit. `?echec=1` : le téléchargement n'a pas abouti.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { lireMesPieces } from "@/server/espace-client/lecture/pieces";
import { familleDemandee } from "@/server/espace-client/lecture/presentation";
import { CHEMIN_DOCUMENTS } from "@/server/espace-client/lecture/types";
import { COOKIE_SESSION } from "@/server/espace-client/routes";

import { CHEMIN_SESSION_FERMEE, EN_PANNE, lireOuPanne } from "../_lire";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mes documents",
  robots: { index: false, follow: false },
};

export default async function DocumentsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ famille?: string | string[]; echec?: string | string[] }>;
}) {
  const espace = await exigerEspaceOuvertOuPanne(params);
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  const session =
    espace === "panne" ? EN_PANNE : await lireOuPanne("documents", () => lireSession(jeton));
  if (!session.panne && session.valeur === null) redirect(CHEMIN_SESSION_FERMEE);

  const { DocumentsEspace2027, Panne2027 } = await import("../_v2027/Espace");
  const membre = session.panne ? null : session.valeur;
  const lu = membre ? await lireOuPanne("documents", () => lireMesPieces(membre)) : null;
  if (!membre || !lu || lu.panne) {
    return <Panne2027 membre={membre} courant="documents" reessayerHref={CHEMIN_DOCUMENTS} />;
  }
  if (lu.valeur === null) redirect(CHEMIN_SESSION_FERMEE);
  const { famille, echec } = await searchParams;
  return (
    <DocumentsEspace2027
      membre={membre}
      mesPieces={lu.valeur}
      famille={familleDemandee(membre.role, famille)}
      echec={echec === "1"}
    />
  );
}

/**
 * Espace client : une prestation (ADR 0086, lot L7). La clé est cherchée dans les prestations de CETTE entreprise :
 * inconnue, mal formée ou d'une autre entreprise, la même page introuvable.
 */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { lireMaPrestation, lireMesPieces } from "@/server/espace-client/lecture/pieces";
import { cleDepuisAdresse, cheminPrestation } from "@/server/espace-client/lecture/types";
import { CHEMIN_ESPACE_CLIENT, COOKIE_SESSION } from "@/server/espace-client/routes";

import { CHEMIN_SESSION_FERMEE, EN_PANNE, lireOuPanne } from "../../_lire";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Ma prestation",
  robots: { index: false, follow: false },
};

export default async function PrestationPage({
  params,
}: {
  params: Promise<{ locale: string; cle: string }>;
}) {
  const espace = await exigerEspaceOuvertOuPanne(params);
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  const session =
    espace === "panne" ? EN_PANNE : await lireOuPanne("prestation", () => lireSession(jeton));
  if (!session.panne && session.valeur === null) redirect(CHEMIN_SESSION_FERMEE);

  const { cle: segment } = await params;
  const { Panne2027, PrestationEspace2027 } = await import("../../_v2027/Espace");
  const membre = session.panne ? null : session.valeur;
  const lu = membre
    ? await lireOuPanne("prestation", () =>
        Promise.all([lireMaPrestation(membre, segment), lireMesPieces(membre)]),
      )
    : null;
  if (!membre || !lu || lu.panne) {
    // L'adresse n'est reprise que si elle a la forme attendue.
    const cle = cleDepuisAdresse(segment);
    return (
      <Panne2027
        membre={membre}
        courant="accueil"
        reessayerHref={cle === null ? CHEMIN_ESPACE_CLIENT : cheminPrestation(cle)}
      />
    );
  }
  const [maPrestation, mesPieces] = lu.valeur;
  // L'accès retiré d'abord : sans périmètre, les deux lectures rendent `null`.
  if (mesPieces === null) redirect(CHEMIN_SESSION_FERMEE);
  if (maPrestation === null) notFound();
  return <PrestationEspace2027 membre={membre} maPrestation={maPrestation} mesPieces={mesPieces} />;
}

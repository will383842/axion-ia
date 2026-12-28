/** Espace client : « Mon compte » (ADR 0086, lot L7), en lecture. Inviter et retirer viennent avec le lot L10. */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { lireMonCompte } from "@/server/espace-client/lecture/compte";
import { CHEMIN_COMPTE } from "@/server/espace-client/lecture/types";
import { COOKIE_SESSION } from "@/server/espace-client/routes";

import { CHEMIN_SESSION_FERMEE, EN_PANNE, lireOuPanne } from "../_lire";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mon compte",
  robots: { index: false, follow: false },
};

export default async function ComptePage({ params }: { params: Promise<{ locale: string }> }) {
  const espace = await exigerEspaceOuvertOuPanne(params);
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  const session =
    espace === "panne" ? EN_PANNE : await lireOuPanne("compte", () => lireSession(jeton));
  if (!session.panne && session.valeur === null) redirect(CHEMIN_SESSION_FERMEE);

  const { CompteEspace2027, Panne2027 } = await import("../_v2027/Espace");
  const membre = session.panne ? null : session.valeur;
  const lu = membre ? await lireOuPanne("compte", () => lireMonCompte(membre)) : null;
  if (!membre || !lu || lu.panne) {
    return <Panne2027 membre={membre} courant="compte" reessayerHref={CHEMIN_COMPTE} />;
  }
  if (lu.valeur === null) redirect(CHEMIN_SESSION_FERMEE);
  return <CompteEspace2027 membre={membre} compte={lu.valeur} />;
}

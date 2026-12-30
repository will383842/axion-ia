/** Espace client : « À savoir ». Même garde et même interrupteur que les autres pages à session. */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { CHEMIN_A_SAVOIR, COOKIE_SESSION } from "@/server/espace-client/routes";

import { CHEMIN_SESSION_FERMEE, EN_PANNE, lireOuPanne } from "../_lire";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "À savoir",
  robots: { index: false, follow: false },
};

export default async function ASavoirPage({ params }: { params: Promise<{ locale: string }> }) {
  const espace = await exigerEspaceOuvertOuPanne(params);
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  const session =
    espace === "panne" ? EN_PANNE : await lireOuPanne("a-savoir", () => lireSession(jeton));
  if (!session.panne && session.valeur === null) redirect(CHEMIN_SESSION_FERMEE);

  const { ASavoirEspace2027, Panne2027 } = await import("../_v2027/Espace");
  const membre = session.panne ? null : session.valeur;
  if (!membre) return <Panne2027 membre={membre} reessayerHref={CHEMIN_A_SAVOIR} />;
  return <ASavoirEspace2027 membre={membre} />;
}

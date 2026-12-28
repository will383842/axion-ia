/** Espace client : « Mon compte » (ADR 0086, lots L7 et L10). Les gestes du Responsable sont des routes POST, sous `acces/`. */
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";
import { lireSession } from "@/server/espace-client/acces/session";
import { lireMonCompte } from "@/server/espace-client/lecture/compte";
import { lirePersonnes } from "@/server/espace-client/lecture/personnes";
import { CHEMIN_COMPTE } from "@/server/espace-client/lecture/types";
import { COOKIE_SESSION } from "@/server/espace-client/routes";

import { CHEMIN_SESSION_FERMEE, EN_PANNE, lireOuPanne } from "../_lire";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Mon compte",
  robots: { index: false, follow: false },
};

export default async function ComptePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const espace = await exigerEspaceOuvertOuPanne(params);
  const jeton = (await cookies()).get(COOKIE_SESSION)?.value;
  const session =
    espace === "panne" ? EN_PANNE : await lireOuPanne("compte", () => lireSession(jeton));
  if (!session.panne && session.valeur === null) redirect(CHEMIN_SESSION_FERMEE);

  const [{ Panne2027 }, { CompteEspace2027 }] = await Promise.all([
    import("../_v2027/Espace"),
    import("../_v2027/CompteEspace"),
  ]);
  const membre = session.panne ? null : session.valeur;
  // Ensemble : une liste de personnes illisible est une panne de la page, jamais une liste vide.
  const lu = membre
    ? await lireOuPanne("compte", () => Promise.all([lireMonCompte(membre), lirePersonnes(membre)]))
    : null;
  if (!membre || !lu || lu.panne) {
    return <Panne2027 membre={membre} courant="compte" reessayerHref={CHEMIN_COMPTE} />;
  }
  const [compte, mesPersonnes] = lu.valeur;
  if (compte === null) redirect(CHEMIN_SESSION_FERMEE);
  return (
    <CompteEspace2027
      membre={membre}
      compte={compte}
      mesPersonnes={mesPersonnes}
      demande={await searchParams}
    />
  );
}

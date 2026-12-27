/**
 * Espace client : lien refusé (ADR 0086, lot L4). Expiré, révoqué, déjà servi ou inconnu : même page, qui
 * ne dit pas lequel.
 */
import type { Metadata } from "next";

import { exigerEspaceOuvert } from "@/server/espace-client/acces/page";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Lien invalide",
  robots: { index: false, follow: false },
};

export default async function AccesInvalidePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ etat?: string | string[] }>;
}) {
  await exigerEspaceOuvert(params);
  const { AccesInvalide2027 } = await import("../_v2027/Ecrans");
  return <AccesInvalide2027 patientez={(await searchParams).etat === "patientez"} />;
}

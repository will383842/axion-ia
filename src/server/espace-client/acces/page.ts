/**
 * Espace client : la première ligne de toute PAGE de l'espace (ADR 0086). 404 tant qu'il est fermé.
 *
 * Réglage illisible (base en panne) : fermé aussi, donc 404. Une seule exception, les pages qui demandent
 * une session : qui présente un cookie de session bien formé voit l'écran de panne, sans aucune donnée.
 * Sans ce cookie, le 404 : la panne ne révèle pas que l'espace existe.
 */
import { cookies } from "next/headers";
import { notFound } from "next/navigation";

import { lireInterrupteur } from "../interrupteur";
import { COOKIE_SESSION } from "../routes";
import { aFormeDeJeton } from "./regles";

type Params = Promise<{ locale: string }>;

/** Pages ouvertes sans session. */
export async function exigerEspaceOuvert(params: Params): Promise<void> {
  if ((await params).locale !== "fr") notFound();
  const etat = await lireInterrupteur();
  if (etat === "eteint" || etat === "illisible") notFound();
}

/** Pages à session. `panne` : montrer l'écran de panne, sans lire ni la session ni une donnée. */
export async function exigerEspaceOuvertOuPanne(params: Params): Promise<"ouvert" | "panne"> {
  if ((await params).locale !== "fr") notFound();
  const etat = await lireInterrupteur();
  if (etat === "eteint") notFound();
  if (etat !== "illisible") return "ouvert";
  if (!aFormeDeJeton((await cookies()).get(COOKIE_SESSION)?.value)) notFound();
  return "panne";
}

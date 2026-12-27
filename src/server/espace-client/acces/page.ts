/** Espace client : la première ligne de toute PAGE de l'espace. 404 tant qu'il est fermé (ADR 0086). */
import { notFound } from "next/navigation";

import { lireEtatEspaceClient } from "../interrupteur";

export async function exigerEspaceOuvert(params: Promise<{ locale: string }>): Promise<void> {
  if ((await params).locale !== "fr") notFound();
  if ((await lireEtatEspaceClient()) === "eteint") notFound();
}

/**
 * Espace client : la porte, AU-DESSUS de `not-found.tsx`. Un `notFound()` levé ici remonte au 404 du site public,
 * comme avant : espace fermé, hors du français, ou panne sans cookie. La page « introuvable » de l'espace n'est
 * donc atteinte que par la page, qui a déjà passé cette porte et relu la session.
 */
import type { ReactNode } from "react";

import { exigerEspaceOuvertOuPanne } from "@/server/espace-client/acces/page";

export default async function PrestationGabarit({
  params,
  children,
}: {
  params: Promise<{ locale: string }>;
  children: ReactNode;
}) {
  await exigerEspaceOuvertOuPanne(params);
  return children;
}

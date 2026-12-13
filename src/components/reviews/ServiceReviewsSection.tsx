// Réexport transitoire (lot L3) : l'ancienne section « avis d'un service » est remplacée
// par `BlocAvis` (seuil de 3 avis, ordre chronologique, sans note moyenne). Garde la
// signature `serviceLine` le temps que les pages passent à `BlocAvis`.

import { BlocAvis } from "./BlocAvis";
import { porteeDeLigneService } from "@/lib/reviews/portees";
import type { ServiceSector } from "../../../prisma/generated/client";

export async function ServiceReviewsSection({ serviceLine }: { serviceLine: ServiceSector }) {
  return BlocAvis({ portee: porteeDeLigneService(serviceLine) });
}

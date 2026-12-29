import { Check, Hourglass } from "lucide-react";

import type { Etape } from "@/components/admin/ui/console/Chemin";
import { dateLisible } from "@/features/apporteurs-reseau/changement-email-regles";
import type { DemandeConsole } from "@/features/apporteurs-reseau/requetes-changements-iban";

/** Les étapes d'une demande vivante ; aucune pour une demande contestée, annulée ou expirée. */
export function etapes(d: DemandeConsole): Etape[] | null {
  if (!["a_confirmer", "confirmee", "validee", "refusee"].includes(d.statut)) return null;
  const decidee = d.statut === "validee" || d.statut === "refusee";
  const attend = d.statut === "confirmee" && !d.decidable;
  return [
    {
      mot: "Confirmée",
      etat: d.confirmeeAt ? "fait" : decidee ? "avenir" : "ici",
      ...(d.confirmeeAt ? { date: dateLisible(d.confirmeeAt) } : {}),
    },
    {
      mot: "72 heures",
      etat: d.decidable || (decidee && d.confirmeeAt) ? "fait" : attend ? "ici" : "avenir",
      icone: Hourglass,
    },
    { mot: "Décision", etat: decidee ? "fait" : d.decidable ? "ici" : "avenir", icone: Check },
  ];
}

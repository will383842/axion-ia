"use client";
// use-client: Radix Dialog (refs navigateur, portail, piège de focus) ; le corps de la fenêtre
// est chargé à l'ouverture (budget de poids des pages publiques).

import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CorpsDiffere } from "./CorpsDiffere";

const chargerContenu = () =>
  import("./AuditMethodologyContenu").then((m) => m.AuditMethodologyContenu);

/** Prend de l'avance au survol ou au focus ; un échec est repris à l'ouverture. */
function precharger(): void {
  chargerContenu().catch(() => undefined);
}

export interface AuditMethodologyDialogProps {
  readonly isFr: boolean;
}

export function AuditMethodologyDialog({ isFr }: AuditMethodologyDialogProps): ReactNode {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          onPointerEnter={precharger}
          onFocus={precharger}
          variant="terracotta"
          size="lg"
          shape="pill"
          data-cta="audit-methodology-open"
        >
          {isFr ? "Voir la méthodologie détaillée" : "See the detailed methodology"}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-5xl overflow-hidden rounded-2xl p-0">
        <div className="max-h-[88vh] overflow-y-auto p-6 sm:p-8">
          <div className="pr-10">
            <p className="text-terracotta-deep mb-2 text-[12px] font-bold tracking-[0.18em] uppercase">
              {isFr ? "Notre méthodologie d'audit" : "Our audit methodology"}
            </p>
            <DialogTitle
              className="text-fg text-[clamp(1.5rem,3.5vw,2.25rem)] leading-tight font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {isFr ? "Un audit IA rigoureux, " : "A rigorous AI audit, "}
              <span className="text-terracotta italic">{isFr ? "en 8 étapes" : "in 8 steps"}</span>
            </DialogTitle>
            <DialogDescription className="text-fg-soft mt-2 text-[14.5px] leading-relaxed">
              {isFr
                ? "Du cadrage terrain à l'adoption dans la durée — voici exactement ce qu'il se passe à chaque étape, et ce que vous obtenez à la clé."
                : "From field scoping to lasting adoption — here is exactly what happens at each step, and what you get."}
            </DialogDescription>
          </div>

          <CorpsDiffere isFr={isFr} charger={chargerContenu} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

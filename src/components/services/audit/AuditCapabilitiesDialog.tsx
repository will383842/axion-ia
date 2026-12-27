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
  import("./AuditCapabilitiesContenu").then((m) => m.AuditCapabilitiesContenu);

/** Prend de l'avance au survol ou au focus ; un échec est repris à l'ouverture. */
function precharger(): void {
  chargerContenu().catch(() => undefined);
}

export interface AuditCapabilitiesDialogProps {
  readonly isFr: boolean;
}

export function AuditCapabilitiesDialog({ isFr }: AuditCapabilitiesDialogProps): ReactNode {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          onPointerEnter={precharger}
          onFocus={precharger}
          variant="terracotta"
          size="lg"
          shape="pill"
          data-cta="audit-capabilities-open"
        >
          {isFr
            ? "Voir tout ce que l'IA peut apporter à votre entreprise"
            : "See everything AI can bring to your company"}
          <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Button>
      </DialogTrigger>

      <DialogContent className="max-w-6xl overflow-hidden rounded-2xl p-0">
        <div className="max-h-[88vh] overflow-y-auto p-6 sm:p-8">
          <div className="pr-10">
            <p className="text-terracotta-deep mb-2 text-[12px] font-bold tracking-[0.18em] uppercase">
              {isFr ? "Le champ des possibles" : "The field of possibilities"}
            </p>
            <DialogTitle
              className="text-fg text-[clamp(1.5rem,3.5vw,2.25rem)] leading-tight font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-serif)" }}
            >
              {isFr ? "Tout ce que l'IA peut " : "Everything AI can "}
              <span className="text-terracotta italic">
                {isFr ? "apporter à votre entreprise" : "bring to your company"}
              </span>
            </DialogTitle>
            <DialogDescription className="text-fg-soft mt-2 text-[14.5px] leading-relaxed">
              {isFr
                ? "De la TPE à la PME, mono-site ou multi-sites / réseau / franchises : l'IA et l'automatisation touchent toute l'entreprise — de la stratégie globale à chaque fonction. Vous n'avez pas besoin de tout : l'audit IA détermine ce qui s'applique à vous, et ce qui rapporte le plus vite."
                : "From micro-business to large enterprise, single-site or multi-site / network / franchises: AI and automation touch the whole company — from the global strategy down to every function. You don't need all of it: the AI audit determines what applies to you, and what pays off fastest."}
            </DialogDescription>
          </div>

          <CorpsDiffere isFr={isFr} charger={chargerContenu} />
        </div>
      </DialogContent>
    </Dialog>
  );
}

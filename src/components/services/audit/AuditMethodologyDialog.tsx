"use client";
// use-client: ouvre la fenêtre méthodologie (état local) ; son contenu est chargé à l'ouverture
// (budget de poids des pages publiques).

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const chargerContenu = () =>
  import("./AuditMethodologyContenu").then((m) => m.AuditMethodologyContenu);
const AuditMethodologyContenu = dynamic(chargerContenu, { ssr: false });

/** Prend de l'avance au survol ou au focus ; en cas d'échec, l'ouverture refera l'essai. */
function precharger(): void {
  chargerContenu().catch(() => undefined);
}

export interface AuditMethodologyDialogProps {
  readonly isFr: boolean;
}

export function AuditMethodologyDialog({ isFr }: AuditMethodologyDialogProps): ReactNode {
  // Une fois ouvert, le contenu reste monté : Radix gère lui-même la fermeture.
  const [dejaOuvert, setDejaOuvert] = useState(false);

  return (
    <Dialog
      onOpenChange={(ouvert) => {
        if (ouvert) setDejaOuvert(true);
      }}
    >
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
      {dejaOuvert ? <AuditMethodologyContenu isFr={isFr} /> : null}
    </Dialog>
  );
}

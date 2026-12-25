"use client";
// use-client: useFormStatus désactive le bouton pendant l'envoi (anti double-clic).

import { ArrowRight } from "lucide-react";
import { useFormStatus } from "react-dom";
import { AdminButton } from "@/components/admin/ui/AdminButton";

/** Bouton « Lancer » du formulaire rapide : désactivé tant que l'action est en vol. */
export function BoutonLancer(): React.ReactElement {
  const { pending } = useFormStatus();
  return (
    <AdminButton type="submit" iconAfter={ArrowRight} disabled={pending} aria-busy={pending}>
      {pending ? "Mise en file…" : "Lancer"}
    </AdminButton>
  );
}

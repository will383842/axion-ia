"use client";
// use-client: confirmation puis Server Action au clic. L'action est importée AU CLIC (import
// dynamique) : ni le graphe de la page ni son premier chargement n'en portent le poids.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { usePeutOuvrirPdf } from "@/components/admin/qualiopi/droits-pieces-emails";
import {
  GABARITS_A_PDF_RESERVE,
  PHRASE_GESTE_PIECE_PDF,
} from "@/server/qualiopi/emails/outbox-piece-pdf";

const OU_CHERCHER = "ZeptoMail (page E-mails envoyés, bouton ZeptoMail, onglet Processed emails)";

export const CONFIRMATION_PARTI = `Vous avez trouvé cet e-mail dans ${OU_CHERCHER}, et il n'y est pas en rebond ? Il sera noté envoyé et ne pourra plus être renvoyé depuis « À relire ».`;
export const CONFIRMATION_NON_PARTI = `Vous avez cherché cet e-mail dans ${OU_CHERCHER}, et il n'y figure pas ? Rien n'est envoyé maintenant : il revient dans « À relire », où vous pourrez l'approuver de nouveau.`;
export const MESSAGE_DEVIS_BROUILLON =
  "L'e-mail est parti mais le devis est resté en brouillon : ouvrez sa fiche. Attention : le renvoyer enverrait un second e-mail et couperait le lien du premier.";

interface Props {
  readonly id: string;
  readonly template: string;
  readonly adminPrefix: string;
  readonly desactive: boolean;
}

export function IssueInconnueBoutons({
  id,
  template,
  adminPrefix,
  desactive,
}: Props): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [fait, setFait] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [devisId, setDevisId] = useState<string | null>(null);

  function trancher(verdict: "parti" | "non_parti"): void {
    if (!window.confirm(verdict === "parti" ? CONFIRMATION_PARTI : CONFIRMATION_NON_PARTI)) return;
    setErreur(null);
    startTransition(async () => {
      try {
        const { trancherIssueOutboxAction } =
          await import("@/server/actions/qualiopi/email-outbox-issue");
        const r = await trancherIssueOutboxAction({ id, verdict });
        if ("error" in r) {
          setErreur(r.error);
          return;
        }
        setFait(
          verdict === "parti"
            ? "Noté envoyé."
            : "Noté non parti : l'e-mail est de retour dans « À relire ».",
        );
        if (r.data.devisBrouillonId !== null) setDevisId(r.data.devisBrouillonId);
        else router.refresh();
      } catch {
        setErreur("L'enregistrement a échoué. Rechargez la page.");
      }
    });
  }

  const peutOuvrirPdf = usePeutOuvrirPdf();
  const reserve = !peutOuvrirPdf && GABARITS_A_PDF_RESERVE.includes(template);
  const bloque = reserve || desactive || isPending || fait !== null;
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      <div className="flex flex-wrap gap-[var(--space-admin-2)]">
        <button
          type="button"
          className="admin-button-ghost"
          disabled={bloque}
          onClick={() => trancher("parti")}
        >
          Vérifié : parti
        </button>
        <button
          type="button"
          className="admin-button-ghost"
          disabled={bloque}
          onClick={() => trancher("non_parti")}
        >
          Vérifié : non parti
        </button>
      </div>
      {reserve && (
        <p className="m-0 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          {PHRASE_GESTE_PIECE_PDF}
        </p>
      )}
      {fait && (
        <p role="status" className="m-0 text-[length:var(--text-admin-sm)]">
          {fait}
        </p>
      )}
      {devisId && (
        <p role="alert" className="m-0 text-[length:var(--text-admin-sm)]">
          {MESSAGE_DEVIS_BROUILLON}{" "}
          <a className="underline" href={`/fr/${adminPrefix}/qualiopi/devis/${devisId}`}>
            Ouvrir la fiche du devis
          </a>
        </p>
      )}
      {erreur && (
        <p
          role="alert"
          className="m-0 text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-danger-fg)]"
        >
          {erreur}
        </p>
      )}
    </div>
  );
}

"use client";
// use-client: useActionState pour afficher le résultat de la décision.

import { useActionState } from "react";

import { useAnnonceDuResultat } from "@/components/admin/apporteurs/entreprises/ConfirmationReponse";
import { AdminButton } from "@/components/admin/ui";
import {
  refuserComplementAction,
  validerComplementAction,
  type EtatComplement,
} from "@/features/apporteurs-reseau/completer/actions";

const INITIAL: EtatComplement = { etat: "initial" };

export function DecisionComplement({ id, refusSeul }: { id: string; refusSeul?: boolean }) {
  const [valide, valider, enValidation] = useActionState(validerComplementAction, INITIAL);
  const [refuse, refuser, enRefus] = useActionState(refuserComplementAction, INITIAL);
  // La carte quitte la liste dès la décision : la réussite s'annonce dans la zone de la page.
  const valideAnnonce = useAnnonceDuResultat(valide);
  const refuseAnnonce = useAnnonceDuResultat(refuse);
  const occupe = enValidation || enRefus;
  return (
    <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
      {refusSeul ? null : (
        <form action={valider}>
          <input type="hidden" name="id" value={id} />
          <AdminButton type="submit" disabled={occupe}>
            Valider
          </AdminButton>
        </form>
      )}
      <form action={refuser}>
        <input type="hidden" name="id" value={id} />
        <AdminButton type="submit" variant="secondary" disabled={occupe}>
          Refuser
        </AdminButton>
      </form>
      {[valide, refuse].map((e, i) =>
        e.etat === "initial" || (e.etat === "ok" && (valideAnnonce || refuseAnnonce)) ? null : (
          <p key={i} role={e.etat === "erreur" ? "alert" : "status"}>
            {e.message}
          </p>
        ),
      )}
    </div>
  );
}

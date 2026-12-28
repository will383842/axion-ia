"use client";
// use-client: la touche Entrée sur une case enverrait le lot (envoi implicite du navigateur) ; elle est
// arrêtée ici. Sans JavaScript, la case reste utilisable.

import { FORMULAIRE_DU_LOT } from "./formulaire-du-lot";

/** La case d'une prime. La cocher, c'est attester le contrôle d'origine de CETTE prime. */
export function CaseDuLot({
  id,
  nom,
  nbJournees,
  montantCents,
}: {
  id: string;
  nom: string;
  nbJournees: number;
  montantCents?: number | null;
}) {
  return (
    <label className="inline-flex items-center gap-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]">
      <input
        type="checkbox"
        name="prime"
        value={`${id}:${nbJournees}:${montantCents ?? ""}`}
        form={FORMULAIRE_DU_LOT}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.preventDefault();
        }}
        aria-label={`Valider en lot la prime de ${nom} : origine contrôlée à la main`}
      />
      Origine contrôlée
    </label>
  );
}

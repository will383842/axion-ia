// Avertissement de dépense et case à cocher, à placer DANS le formulaire qui lance. Composant serveur.

import type { AvertissementDepense } from "@/server/content-gen/campaigns/confirmation-depense";

export function ConfirmationDepense({
  avertissement,
}: {
  avertissement: AvertissementDepense | null;
}) {
  if (avertissement === null) return null;
  return (
    <div className="cc-nv-alerte">
      <p role="alert">
        <strong>Cette dépense peut dépasser le budget restant.</strong>
      </p>
      <ul>
        {avertissement.phrases.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <input type="hidden" name="montantsAffiches" value={avertissement.montants} />
      <label className="cc-nv-choix">
        <input type="checkbox" name="confirmeDepense" value="oui" required />
        Je confirme cette dépense
      </label>
    </div>
  );
}

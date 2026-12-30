// Formulaire « Écarter » d'une fiche (motif obligatoire, confirmation), commun aux fiches à relire
// et aux fiches bloquées. L'action existante (`rejectReview`) revérifie le rôle et le motif.

import { ConfirmSubmitButton } from "@/components/admin/ui/ConfirmSubmitButton";
import { ecarterDepuisConsole } from "./actions";

export function Ecarter({ reviewId, titre }: { reviewId: string; titre: string }) {
  return (
    <form action={ecarterDepuisConsole} className="cc-relire-ecarter">
      <input type="hidden" name="id" value={reviewId} />
      <label htmlFor={`motif-${reviewId}`}>Motif pour écarter cette fiche</label>
      <input
        id={`motif-${reviewId}`}
        name="motif"
        type="text"
        required
        minLength={5}
        maxLength={500}
        placeholder="Motif (obligatoire)"
        className="cc-relire-motif"
      />
      <ConfirmSubmitButton
        className="cc-btn cc-btn-n cc-sm cc-relire-btn"
        confirmMessage="Écarter cette fiche ? Elle ne sera pas publiée."
        ariaLabel={`Écarter « ${titre} »`}
      >
        Écarter
      </ConfirmSubmitButton>
    </form>
  );
}

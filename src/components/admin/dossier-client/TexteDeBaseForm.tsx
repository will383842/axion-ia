"use client";
// use-client: un refus doit garder la saisie à l'écran (useActionState)

// Formulaire du texte de base de l'invitation au questionnaire. Le refus revient ici, sans
// redirection : le texte saisi reste dans les champs.

import { useActionState, type ReactNode } from "react";

import { AdminButton } from "@/components/admin/ui/AdminButton";
import { enregistrerGabaritInvitationAction } from "@/features/questionnaire-preaudit/actions";

export function TexteDeBaseForm(props: {
  /** Les valeurs enregistrées. */
  objet: string;
  corps: string;
  classeChamp: string;
  classeLibelle: string;
  /** Les champs cachés qui désignent la page. */
  children: ReactNode;
}) {
  const [retour, action, enCours] = useActionState(enregistrerGabaritInvitationAction, null);
  const saisie = retour !== null && !retour.ok ? retour.saisie : null;

  return (
    <form
      action={action}
      className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)]"
    >
      {props.children}
      <label className={props.classeLibelle} htmlFor="base_objet">
        Objet de base (vide = objet automatique daté)
      </label>
      <input
        id="base_objet"
        name="base_objet"
        defaultValue={saisie?.objet ?? props.objet}
        className={props.classeChamp}
      />
      <label className={props.classeLibelle} htmlFor="base_corps">
        Texte de base ({"{audit}"} devient la date et le lieu de l&apos;audit)
      </label>
      <textarea
        id="base_corps"
        name="base_corps"
        rows={12}
        defaultValue={saisie?.corps ?? props.corps}
        className={props.classeChamp}
      />
      {retour !== null ? (
        <p
          role={retour.ok ? "status" : "alert"}
          className={`admin-alert ${retour.ok ? "admin-alert-success" : "admin-alert-error"}`}
        >
          {retour.message}
        </p>
      ) : null}
      <div className="flex gap-[var(--space-admin-2)]">
        <AdminButton type="submit" variant="secondary" disabled={enCours}>
          Enregistrer le texte de base
        </AdminButton>
        <AdminButton
          type="submit"
          variant="secondary"
          name="reinitialiser"
          value="1"
          disabled={enCours}
        >
          Revenir au texte d&apos;origine
        </AdminButton>
      </div>
    </form>
  );
}

"use client";
// use-client: useActionState — compter, puis effacer après confirmation.

// Conformité RGPD — « Effacer des carnets » (administrateurs). Classes de la console seulement.

import { useActionState } from "react";

import { AdminSubmitButton } from "@/components/admin/ui/AdminSubmitButton";
import {
  carnetsDUnePersonneAction,
  type EtatEffacementCarnets,
} from "@/features/conformite-rgpd/actions-carnets";

export function FormulaireCarnets() {
  const [etat, action] = useActionState<EtatEffacementCarnets, FormData>(
    carnetsDUnePersonneAction,
    null,
  );
  return (
    <div className="admin-card flex flex-col gap-[var(--space-admin-3)]">
      <h3 className="text-[length:var(--text-admin-sm)] font-semibold">Effacer des carnets</h3>
      <p className="admin-help">
        Une personne demande l&apos;effacement de ses données : des apporteurs l&apos;ont peut-être
        notée. La console ne lit aucun carnet, elle donne un nombre. Sans e-mail connu, cherchez
        aussi par son téléphone, avec son nom : un numéro peut être partagé.
      </p>
      <p className="admin-help">
        Ce geste n&apos;efface rien au CRM : si un apporteur l&apos;a transmise, elle peut aussi y
        figurer. Traitez-y la demande également.
      </p>
      <form action={action} className="flex flex-wrap items-end gap-[var(--space-admin-3)]">
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span className="admin-label">Adresse e-mail</span>
          <input
            name="email"
            type="email"
            maxLength={254}
            autoComplete="off"
            className="admin-input"
          />
        </label>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span className="admin-label">Téléphone</span>
          <input
            name="telephone"
            type="tel"
            maxLength={40}
            autoComplete="off"
            className="admin-input"
          />
        </label>
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span className="admin-label">Nom de famille (avec un téléphone)</span>
          <input
            name="nom"
            type="text"
            maxLength={100}
            autoComplete="off"
            className="admin-input"
          />
        </label>
        <AdminSubmitButton>Voir combien de carnets</AdminSubmitButton>
      </form>
      {etat?.etape === "refus" ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {etat.erreur}
        </p>
      ) : null}
      {etat?.etape === "compte" ? (
        <>
          <p role="status" className="admin-alert admin-alert-info">
            {etat.nombre === 0
              ? "La personne ne figure dans aucun carnet."
              : `La personne figure dans ${etat.nombre} carnet(s).`}
            {etat.autresNoms > 0
              ? ` ${etat.autresNoms} fiche(s) portent ce numéro sous un autre nom : elles ne seront pas effacées.`
              : ""}
          </p>
          {etat.nombre > 0 ? (
            <form action={action} className="flex flex-col items-start gap-[var(--space-admin-2)]">
              <input type="hidden" name="email" value={etat.email} />
              <input type="hidden" name="telephone" value={etat.telephone} />
              <input type="hidden" name="nom" value={etat.nom} />
              <input type="hidden" name="effacer" value="oui" />
              <label className="flex items-center gap-[var(--space-admin-2)]">
                <input type="checkbox" name="confirme" value="oui" required />
                <span>Effacer sa fiche de ces carnets, sans retour possible</span>
              </label>
              <AdminSubmitButton>Effacer des carnets</AdminSubmitButton>
            </form>
          ) : null}
        </>
      ) : null}
      {etat?.etape === "efface" ? (
        <p role="status" className="admin-alert admin-alert-success">
          Fiche effacée de {etat.nombre} carnet(s). Chaque apporteur en est informé dans son espace.
          Traitez aussi la demande dans le CRM.
        </p>
      ) : null}
    </div>
  );
}

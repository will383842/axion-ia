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
        notée. Par son e-mail, la console donne un nombre. Sans e-mail connu, cherchez par son
        téléphone, avec son nom : un numéro peut être partagé, cochez alors les seules fiches qui
        parlent d&apos;elle.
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
          <span className="admin-label">Nom (avec un téléphone)</span>
          <input
            name="nom"
            type="text"
            maxLength={100}
            autoComplete="off"
            className="admin-input"
          />
        </label>
        <AdminSubmitButton>Chercher dans les carnets</AdminSubmitButton>
      </form>
      {etat?.etape === "refus" ? (
        <p role="alert" className="admin-alert admin-alert-error">
          {etat.erreur}
        </p>
      ) : null}
      {etat?.etape === "compte" ? (
        <>
          <p role="status" className="admin-alert admin-alert-info">
            {etat.parAdresse === 0 && etat.fiches.length === 0
              ? "La personne ne figure dans aucun carnet."
              : [
                  etat.parAdresse > 0
                    ? `Son adresse figure dans ${etat.parAdresse} carnet(s).`
                    : "",
                  etat.fiches.length > 0
                    ? `${etat.fiches.length} fiche(s) à ce numéro portent ce nom : cochez les siennes.`
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
            {etat.autresNoms > 0
              ? ` ${etat.autresNoms} fiche(s) portent ce numéro sous un autre nom : elles ne seront pas effacées.`
              : ""}
          </p>
          {etat.parAdresse > 0 || etat.fiches.length > 0 ? (
            <form action={action} className="flex flex-col items-start gap-[var(--space-admin-2)]">
              <input type="hidden" name="email" value={etat.email} />
              <input type="hidden" name="telephone" value={etat.telephone} />
              <input type="hidden" name="nom" value={etat.nom} />
              <input type="hidden" name="effacer" value="oui" />
              {etat.fiches.length > 0 ? (
                <fieldset className="flex flex-col gap-[var(--space-admin-2)]">
                  <legend className="admin-label">Fiches à effacer</legend>
                  {etat.fiches.map((f) => (
                    <label key={f.id} className="flex items-center gap-[var(--space-admin-2)]">
                      <input type="checkbox" name="fiche" value={f.id} />
                      <span className="[overflow-wrap:anywhere]">
                        {[f.prenom, f.nom].filter(Boolean).join(" ")}
                        {f.entreprise ? `, ${f.entreprise}` : ""}
                        {f.copieSeule ? " (copie déjà transmise : la fiche reste)" : ""}
                      </span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
              <label className="flex items-center gap-[var(--space-admin-2)]">
                <input type="checkbox" name="confirme" value="oui" required />
                <span>
                  {etat.parAdresse > 0
                    ? "Effacer les fiches à son adresse et les fiches cochées, sans retour possible"
                    : "Effacer les fiches cochées, sans retour possible"}
                </span>
              </label>
              <AdminSubmitButton variant="destructive" className="admin-button-danger">
                Effacer des carnets
              </AdminSubmitButton>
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

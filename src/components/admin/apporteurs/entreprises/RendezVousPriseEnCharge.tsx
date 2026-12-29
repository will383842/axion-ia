"use client";
// use-client: boutons « rendez-vous pris » / « tenu » / « annulé » d'une prise en charge, avec retour sans recharger.

// Prise en charge par Axion IA (contrat 2.8, art. 3.5) : le rendez-vous pris pendant les 60 jours
// suspend l'échéance ; une fois tenu, il valide la prise en charge (six mois) ; annulé ou non tenu,
// la prise en charge reprend son cours. Réservé aux admins (garde serveur dans les actions).
// Jamais d'identité d'occupant dans les messages.

import {
  rendezVousAnnulePriseEnChargeAction,
  rendezVousPrisPriseEnChargeAction,
  rendezVousTenuPriseEnChargeAction,
} from "@/features/apporteurs-reseau/actions-prise-en-charge-societe";
import type { EtatAction } from "@/features/apporteurs-reseau/actions-presentations";

import { useActionAnnoncee, useConfirmation } from "./ConfirmationReponse";

const INITIAL: EtatAction = { etat: "initial" };

export function RendezVousPriseEnCharge({
  id,
  pris,
  aujourdhuiLocal,
}: {
  id: string;
  pris: boolean;
  /** « 2026-11-24T14:30 » (heure de Paris) : valeur par défaut et plafond des champs date. */
  aujourdhuiLocal: string;
}) {
  const [etatPris, prendre, enCoursPris] = useActionAnnoncee(
    rendezVousPrisPriseEnChargeAction,
    INITIAL,
  );
  const [etatTenu, tenir, enCoursTenu] = useActionAnnoncee(
    rendezVousTenuPriseEnChargeAction,
    INITIAL,
  );
  const [etatAnnule, annuler, enCoursAnnule] = useActionAnnoncee(
    rendezVousAnnulePriseEnChargeAction,
    INITIAL,
  );
  // Dans une page qui annonce la réussite elle-même, seul un refus se dit ici.
  const annonce = useConfirmation() !== null;
  const messages = [etatPris, etatTenu, etatAnnule].filter(
    (e): e is Exclude<EtatAction, { etat: "initial" }> =>
      e.etat !== "initial" && !(annonce && e.etat === "ok"),
  );
  return (
    <span className="inline-flex flex-wrap items-end gap-[var(--space-admin-2)]">
      {pris ? (
        <>
          <form
            action={tenir}
            className="inline-flex flex-wrap items-end gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="id" value={id} />
            <label className="flex flex-col gap-1">
              Il a eu lieu le
              <input
                type="datetime-local"
                name="tenuLe"
                required
                defaultValue={aujourdhuiLocal}
                max={aujourdhuiLocal}
                className="admin-input"
              />
            </label>
            <button type="submit" className="admin-button-secondary" disabled={enCoursTenu}>
              Rendez-vous tenu
            </button>
          </form>
          <form action={annuler}>
            <input type="hidden" name="id" value={id} />
            <button type="submit" className="admin-button-secondary" disabled={enCoursAnnule}>
              Rendez-vous annulé ou non tenu
            </button>
          </form>
        </>
      ) : (
        <form
          action={prendre}
          className="inline-flex flex-wrap items-end gap-[var(--space-admin-2)]"
        >
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col gap-1">
            Pris le
            <input
              type="datetime-local"
              name="prisLe"
              required
              defaultValue={aujourdhuiLocal}
              max={aujourdhuiLocal}
              className="admin-input"
            />
          </label>
          <button type="submit" className="admin-button-secondary" disabled={enCoursPris}>
            Rendez-vous pris
          </button>
        </form>
      )}
      {messages.map((m, i) => (
        <span key={i} role={m.etat === "erreur" ? "alert" : "status"}>
          {m.message}
        </span>
      ))}
    </span>
  );
}

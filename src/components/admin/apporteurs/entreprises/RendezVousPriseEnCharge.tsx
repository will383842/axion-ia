"use client";
// use-client: boutons « rendez-vous pris » / « rendez-vous tenu » d'une prise en charge, avec retour sans recharger.

// Prise en charge par Axion IA (contrat 2.8, art. 3.5) : le rendez-vous pris pendant les 60 jours
// suspend l'échéance ; une fois tenu, il valide la prise en charge (six mois). Réservé aux admins
// (garde serveur dans les actions). Jamais d'identité d'occupant dans les messages.

import { useActionState } from "react";

import {
  rendezVousPrisPriseEnChargeAction,
  rendezVousTenuPriseEnChargeAction,
} from "@/features/apporteurs-reseau/actions-prise-en-charge-societe";
import type { EtatAction } from "@/features/apporteurs-reseau/actions-presentations";

const INITIAL: EtatAction = { etat: "initial" };

export function RendezVousPriseEnCharge({ id, pris }: { id: string; pris: boolean }) {
  const [etatPris, prendre, enCoursPris] = useActionState(
    rendezVousPrisPriseEnChargeAction,
    INITIAL,
  );
  const [etatTenu, tenir, enCoursTenu] = useActionState(rendezVousTenuPriseEnChargeAction, INITIAL);
  const messages = [etatPris, etatTenu].filter((e) => e.etat !== "initial");
  return (
    <span className="inline-flex flex-wrap items-center gap-[var(--space-admin-2)]">
      {pris ? (
        <form action={tenir}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="admin-button-secondary" disabled={enCoursTenu}>
            Rendez-vous tenu
          </button>
        </form>
      ) : (
        <form action={prendre}>
          <input type="hidden" name="id" value={id} />
          <button type="submit" className="admin-button-secondary" disabled={enCoursPris}>
            Rendez-vous pris
          </button>
        </form>
      )}
      {messages.map((m, i) => (
        <span key={i} role={m.etat === "erreur" ? "alert" : "status"}>
          {m.etat === "initial" ? null : m.message}
        </span>
      ))}
    </span>
  );
}

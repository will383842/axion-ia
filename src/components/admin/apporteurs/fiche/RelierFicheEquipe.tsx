"use client";
// use-client: choix d'une fiche et appel de l'action « Relier ».

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { FicheEquipeALier } from "@/features/apporteurs-reseau/page-equipe-console";
import { relierFicheEquipeAction } from "@/server/actions/equipe/apporteur-fiche-equipe";

const STATUT: Record<string, string> = {
  brouillon: "brouillon",
  a_valider: "en relecture",
  publie: "en ligne",
  retire: "retirée",
};

/** Relie une fiche équipe existante (créée par le questionnaire générique) à ce dossier apporteur. */
export function RelierFicheEquipe({
  apporteurId,
  candidats,
}: {
  apporteurId: string;
  candidats: readonly FicheEquipeALier[];
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [choix, setChoix] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  if (candidats.length === 0) return null;

  const relier = () => {
    if (!choix) {
      setMessage("Choisissez une fiche.");
      return;
    }
    demarrer(async () => {
      try {
        const r = await relierFicheEquipeAction({ apporteurId, membreId: choix });
        if (r.ok) router.refresh();
        else setMessage(r.erreur);
      } catch {
        setMessage("Le lien n'a pas pu être enregistré. Réessayez.");
      }
    });
  };

  return (
    <div className="mt-2 space-y-2">
      <label className="flex min-w-0 flex-wrap items-center gap-2">
        <span>Relier une fiche équipe existante</span>
        <select
          className="max-w-full min-w-0"
          value={choix}
          onChange={(e) => setChoix(e.target.value)}
          disabled={enCours}
        >
          <option value="">— choisir —</option>
          {candidats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.prenom} ({c.slug}, {STATUT[c.statut] ?? c.statut})
            </option>
          ))}
        </select>
      </label>
      <button type="button" className="admin-button-secondary" disabled={enCours} onClick={relier}>
        Relier cette fiche
      </button>
      {message ? <p role="alert">{message}</p> : null}
    </div>
  );
}

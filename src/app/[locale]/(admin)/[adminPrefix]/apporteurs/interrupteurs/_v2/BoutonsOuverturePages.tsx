"use client";
// use-client: boutons d'action et dialogue de confirmation.

import { useState, useTransition } from "react";

import { AdminButton } from "@/components/admin/ui/AdminButton";
import { useConfirmation } from "@/components/admin/ui/useConfirmation";
import { changerOuverturePagesAction } from "@/server/actions/pages-apporteurs/ouverture-auto";

export function BoutonsOuverturePages({ mode }: { mode: "arret" | "marche" }): React.ReactElement {
  const [enCours, lancer] = useTransition();
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const { demander, dialogue } = useConfirmation();

  function changer(vers: "arret" | "marche") {
    lancer(async () => {
      try {
        setRetour(await changerOuverturePagesAction(vers));
      } catch {
        setRetour({ ok: false, message: "Le réglage n'a pas pu être enregistré. Réessayez." });
      }
    });
  }

  const reprendre = () =>
    demander(
      {
        titre: "Reprendre les ouvertures ?",
        description:
          "Un groupe de pages pourra de nouveau s'ouvrir, au plus un par jour, quand toutes les conditions sont réunies. Une page ouverte reste en ligne.",
        libelleConfirmer: "Reprendre",
      },
      () => changer("marche"),
    );

  return (
    <div className="flex flex-col gap-[var(--space-admin-3,8px)]">
      {dialogue}
      <div className="flex flex-wrap gap-[var(--space-admin-3,8px)]">
        {mode === "marche" ? (
          // Immédiat : arrêter ne demande jamais de confirmation.
          <AdminButton
            variant="danger"
            size="lg"
            loading={enCours}
            onClick={() => changer("arret")}
          >
            Arrêter les ouvertures
          </AdminButton>
        ) : (
          <AdminButton size="lg" disabled={enCours} onClick={reprendre}>
            Reprendre les ouvertures
          </AdminButton>
        )}
      </div>
      {retour && (
        <p role={retour.ok ? "status" : "alert"} className="admin-meta-small">
          {retour.message}
        </p>
      )}
    </div>
  );
}

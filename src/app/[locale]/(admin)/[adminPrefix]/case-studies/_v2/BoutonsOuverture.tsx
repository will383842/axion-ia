"use client";
// use-client: boutons d'action et dialogue de confirmation.

import { useState, useTransition } from "react";

import { AdminButton } from "@/components/admin/ui/AdminButton";
import { useConfirmation } from "@/components/admin/ui/useConfirmation";
import type { ModeOuverture } from "@/lib/cas-concrets/ouverture-etat";
import { changerOuvertureAutoAction } from "@/server/actions/cas-concrets/ouverture-auto";

export function BoutonsOuverture({ mode }: { mode: ModeOuverture }): React.ReactElement {
  const [enCours, lancer] = useTransition();
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const { demander, dialogue } = useConfirmation();

  function changer(vers: ModeOuverture) {
    lancer(async () => {
      try {
        setRetour(await changerOuvertureAutoAction(vers));
      } catch {
        setRetour({ ok: false, message: "Le réglage n'a pas pu être enregistré. Réessayez." });
      }
    });
  }

  const essai = () =>
    demander(
      {
        titre: "Passer en mode essai ?",
        description:
          "Les pages seront contrôlées et un message par jour dira ce qui aurait été ouvert. Rien ne s'ouvrira.",
        libelleConfirmer: "Passer en essai",
      },
      () => changer("essai"),
    );
  const marche = () =>
    demander(
      {
        titre: "Mettre les ouvertures en marche ?",
        description:
          "Une vague pourra s'ouvrir chaque jour, à partir de 08:00, si le contrôle des pages est bon. Une page ouverte reste en ligne.",
        libelleConfirmer: "Mettre en marche",
      },
      () => changer("marche"),
    );

  return (
    <div className="flex flex-col gap-[var(--space-admin-3,8px)]">
      {dialogue}
      <div className="flex flex-wrap gap-[var(--space-admin-3,8px)]">
        {mode !== "arret" && (
          // Immédiat : arrêter ne demande jamais de confirmation.
          <AdminButton
            variant="danger"
            size="lg"
            loading={enCours}
            onClick={() => changer("arret")}
          >
            Arrêter les ouvertures
          </AdminButton>
        )}
        {mode !== "marche" && (
          <AdminButton size="lg" disabled={enCours} onClick={marche}>
            {mode === "arret" ? "Reprendre les ouvertures" : "Passer en marche"}
          </AdminButton>
        )}
        {mode !== "essai" && (
          <AdminButton variant="secondary" size="lg" disabled={enCours} onClick={essai}>
            Passer en essai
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

"use client";
// use-client: deux boutons et un menu de motifs qui appellent des actions serveur, avec message d'issue.

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import { AdminButton } from "@/components/admin/ui/AdminButton";
import { appelSurErreur } from "@/features/apporteurs-reseau/appel-sur";
import { photoARefaire, validerPhoto } from "@/server/actions/equipe/photo-apporteur";

export interface MotifPhoto {
  readonly id: string;
  readonly texte: string;
}

/**
 * Décision sur la photo d'une page d'apporteur : « Photo validée » ou « Photo à refaire » (motif fermé).
 * Les motifs viennent de `CRITERES_PHOTO` (passés par la page serveur : ce composant n'importe aucune règle).
 */
export function PhotoApporteurDecision({
  id,
  motifs,
  validee,
}: {
  id: string;
  motifs: readonly MotifPhoto[];
  validee: boolean;
}) {
  const router = useRouter();
  const [enCours, demarrer] = useTransition();
  const [motif, setMotif] = useState("");
  const [message, setMessage] = useState<{ ton: "ok" | "erreur"; texte: string } | null>(null);

  const valider = () =>
    demarrer(async () => {
      const r = await appelSurErreur(() => validerPhoto(id));
      setMessage(
        r.ok ? { ton: "ok", texte: "Photo validée." } : { ton: "erreur", texte: r.erreur },
      );
      if (r.ok) router.refresh();
    });

  const refuser = () => {
    if (!motif) {
      setMessage({
        ton: "erreur",
        texte: "Choisissez un motif avant de demander une autre photo.",
      });
      return;
    }
    demarrer(async () => {
      const r = await appelSurErreur(() => photoARefaire(id, motif));
      setMessage(
        r.ok
          ? {
              ton: r.courriel === "non-envoye" ? "erreur" : "ok",
              texte:
                r.courriel === "envoye"
                  ? "Photo retirée, e-mail envoyé à l'apporteur."
                  : r.courriel === "demain"
                    ? "Photo retirée. Un e-mail est déjà parti aujourd'hui : celui-ci partira demain à 9 h."
                    : "Photo retirée, mais l'e-mail n'est pas parti : prévenez l'apporteur.",
            }
          : { ton: "erreur", texte: r.erreur },
      );
      if (r.ok) router.refresh();
    });
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <AdminButton type="button" onClick={valider} disabled={enCours || validee}>
          {validee ? "Photo validée ✓" : "Photo validée"}
        </AdminButton>
        <label className="flex items-center gap-2">
          <span>Motif</span>
          <select value={motif} onChange={(e) => setMotif(e.target.value)} disabled={enCours}>
            <option value="">— choisir —</option>
            {motifs.map((m) => (
              <option key={m.id} value={m.id}>
                {m.texte}
              </option>
            ))}
            <option value="autre">Autre raison</option>
          </select>
        </label>
        <AdminButton type="button" variant="secondary" onClick={refuser} disabled={enCours}>
          Photo à refaire
        </AdminButton>
      </div>
      {message ? <p role={message.ton === "erreur" ? "alert" : "status"}>{message.texte}</p> : null}
    </div>
  );
}

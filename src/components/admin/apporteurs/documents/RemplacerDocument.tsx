"use client";
// use-client: choix d'un fichier et envoi (état local, useTransition + Server Action)

// Bouton « Remplacer » d'un document joint aux e-mails des apporteurs : un PDF, un clic.
// Le serveur refuse tout ce qui n'est pas un PDF ou qui est trop lourd.

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";

import { remplacerDocumentAnnexeAction } from "@/features/apporteurs-reseau/actions-documents-annexes";

export function RemplacerDocument({ documentId, nom }: { documentId: string; nom: string }) {
  const router = useRouter();
  const champ = useRef<HTMLInputElement>(null);
  const [retour, setRetour] = useState<{ ok: boolean; message: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const envoyer = (fichier: File) =>
    demarrer(async () => {
      setRetour(null);
      const donnees = new FormData();
      donnees.set("documentId", documentId);
      donnees.set("fichier", fichier);
      const r = await remplacerDocumentAnnexeAction(donnees);
      setRetour(r);
      if (r.ok) router.refresh();
      if (champ.current) champ.current.value = "";
    });

  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      <input
        ref={champ}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        aria-label={`Choisir le nouveau PDF pour ${nom}`}
        disabled={enCours}
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) envoyer(fichier);
        }}
      />
      <button
        type="button"
        className="admin-button-secondary"
        disabled={enCours}
        onClick={() => champ.current?.click()}
      >
        {enCours ? "Envoi…" : "Remplacer"}
      </button>
      {retour ? (
        <p
          role={retour.ok ? "status" : "alert"}
          className={
            retour.ok
              ? "text-[color:var(--color-admin-success)]"
              : "text-[color:var(--color-admin-destructive)]"
          }
        >
          {retour.message}
        </p>
      ) : null}
    </div>
  );
}

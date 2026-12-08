"use client";
// use-client: ouvre le dialogue de motif, appelle la Server Action et rafraîchit la page.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { interdireAdresseAction } from "@/features/admin-calendly/interdictions-actions";
import { DialogueMotif } from "./DialogueMotif";

export function BoutonInterdireAdresse({
  adresse,
}: {
  readonly adresse: string;
}): React.ReactElement {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button type="button" className="admin-button-ghost" onClick={() => setOuvert(true)}>
        Interdire cette adresse
      </button>
      <DialogueMotif
        ouvert={ouvert}
        onFermer={() => setOuvert(false)}
        titre="Interdire cette adresse"
        description="Les réservations faites à partir de maintenant avec cette adresse seront annulées, pour tous les types de rendez-vous. La personne n'est pas prévenue."
        libelleMotif="Motif (obligatoire)"
        confirmer="Interdire"
        onValider={async (motif) => {
          const r = await interdireAdresseAction(adresse, motif);
          if (!r.ok) return r.error;
          router.refresh();
          return null;
        }}
      />
    </>
  );
}

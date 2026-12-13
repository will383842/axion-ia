"use client";
// use-client: ouvre le dialogue (état local) ; le dialogue est chargé à la demande (budget de poids).

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState } from "react";

const DialogNoterAppel = dynamic(
  () => import("./DialogNoterAppel").then((m) => m.DialogNoterAppel),
  {
    ssr: false,
  },
);

export function BoutonNoterAppel({
  apporteurId,
  nom,
  nombreAppels,
}: {
  readonly apporteurId: string;
  readonly nom: string;
  readonly nombreAppels: number;
}): React.ReactElement {
  const [ouvert, setOuvert] = useState(false);
  const router = useRouter();
  return (
    <>
      <button
        type="button"
        className="admin-button admin-button-sm"
        onClick={() => setOuvert(true)}
      >
        Noter l&apos;appel
      </button>
      {ouvert ? (
        <DialogNoterAppel
          apporteurId={apporteurId}
          nom={nom}
          nombreAppels={nombreAppels}
          onClose={() => {
            setOuvert(false);
            router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

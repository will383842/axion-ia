"use client";
// use-client: bouton « Afficher » (adresse en clair à la demande) et dialogue de levée.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AdminTable, type AdminTableColumn } from "@/components/admin/ui";
import {
  afficherAdresseInterditeAction,
  leverInterdictionAction,
} from "@/features/admin-calendly/interdictions-actions";
import type { LigneInterdiction } from "@/features/admin-calendly/interdictions-format";
import { formatDateFrShort } from "@/lib/format-date-fr";
import { DialogueMotif } from "./DialogueMotif";

function Adresse({ ligne }: { readonly ligne: LigneInterdiction }): React.ReactElement {
  const [claire, setClaire] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <span>
      <span>{claire ?? ligne.adresseMasquee}</span>{" "}
      {claire === null ? (
        <button
          type="button"
          className="admin-button-ghost"
          onClick={() => {
            void afficherAdresseInterditeAction(ligne.id).then((r) => {
              if (r.ok && r.adresse) setClaire(r.adresse);
              else setErreur(r.ok ? "Adresse indisponible." : r.error);
            });
          }}
        >
          Afficher
        </button>
      ) : null}
      {erreur ? <span role="alert"> {erreur}</span> : null}
    </span>
  );
}

export function TableauInterdictions({
  lignes,
  peutEcrire,
  vue,
}: {
  readonly lignes: ReadonlyArray<LigneInterdiction>;
  readonly peutEcrire: boolean;
  readonly vue: "actives" | "levees";
}): React.ReactElement {
  const router = useRouter();
  const [aLever, setALever] = useState<LigneInterdiction | null>(null);

  const colonnes: AdminTableColumn<LigneInterdiction>[] = [
    { key: "adresse", header: "Adresse", cell: (l) => <Adresse ligne={l} /> },
    { key: "motif", header: "Motif", cell: (l) => l.motif },
    {
      key: "cree",
      header: "Interdite le",
      cell: (l) => formatDateFrShort(new Date(l.creeLe)),
    },
    { key: "par", header: "Par", cell: (l) => l.creePar ?? "—" },
  ];
  if (vue === "levees") {
    colonnes.push({
      key: "levee",
      header: "Levée",
      cell: (l) =>
        `${l.leveLe ? formatDateFrShort(new Date(l.leveLe)) : "—"}${l.levePar ? ` par ${l.levePar}` : ""} — ${l.motifLevee ?? ""}`,
    });
  }

  return (
    <>
      <AdminTable
        caption={vue === "actives" ? "Adresses interdites actives" : "Interdictions levées"}
        columns={colonnes}
        rows={lignes}
        getRowId={(l) => l.id}
        {...(vue === "actives" && peutEcrire
          ? {
              rowAction: (l: LigneInterdiction) => (
                <button type="button" className="admin-button-ghost" onClick={() => setALever(l)}>
                  Lever l&apos;interdiction
                </button>
              ),
            }
          : {})}
      />
      <DialogueMotif
        key={aLever?.id ?? "aucun"}
        ouvert={aLever !== null}
        onFermer={() => setALever(null)}
        titre="Lever l'interdiction"
        description="L'adresse pourra de nouveau réserver. L'interdiction reste dans l'historique, onglet « Levées »."
        libelleMotif="Motif de la levée (obligatoire)"
        confirmer="Lever l'interdiction"
        onValider={async (motif) => {
          if (!aLever) return "Interdiction introuvable.";
          const r = await leverInterdictionAction(aLever.id, motif);
          if (!r.ok) return r.error;
          router.refresh();
          return null;
        }}
      />
    </>
  );
}

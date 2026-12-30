"use client";
// use-client: bouton « Afficher » (adresse en clair à la demande) et dialogue de levée.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserX } from "lucide-react";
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

const levee = (l: LigneInterdiction): string =>
  `${l.leveLe ? formatDateFrShort(new Date(l.leveLe)) : "—"}${l.levePar ? ` par ${l.levePar}` : ""} — ${l.motifLevee ?? ""}`;

export function TableauInterdictions({
  lignes,
  peutEcrire,
  vue,
  dessin = false,
}: {
  /** Nouveau dessin : une ligne par adresse, mêmes informations, même geste. */
  readonly dessin?: boolean;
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
      cell: levee,
    });
  }

  return (
    <>
      {dessin ? (
        <ul
          aria-label={vue === "actives" ? "Adresses interdites actives" : "Interdictions levées"}
          className="carte divide-y divide-[color:var(--cd-trait)] overflow-hidden"
        >
          {lignes.map((l) => (
            <li
              key={l.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5"
            >
              <span
                aria-hidden="true"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]"
              >
                <UserX size={20} />
              </span>
              <div className="flex-1 basis-[200px] [overflow-wrap:anywhere]">
                <div className="text-[16px] font-semibold">
                  <Adresse ligne={l} />
                </div>
                <p className="doux">{l.motif}</p>
                <p className="doux">
                  Interdite le {formatDateFrShort(new Date(l.creeLe))}
                  {l.creePar ? ` par ${l.creePar}` : ""}
                </p>
                {vue === "levees" ? <p className="doux">Levée : {levee(l)}</p> : null}
              </div>
              {vue === "actives" && peutEcrire ? (
                <button
                  type="button"
                  className="admin-button-secondary"
                  onClick={() => setALever(l)}
                >
                  Lever l&apos;interdiction
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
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
      )}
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

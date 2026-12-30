/** « Documents envoyés aux apporteurs » au nouveau dessin (lot 6-H4) : une carte par document. */
import { Eye, FileText } from "lucide-react";

import { AdminBadge } from "@/components/admin/ui/AdminBadge";
import { tailleLisible } from "@/features/apporteurs-reseau/taille-lisible";
import { cn } from "@/lib/utils";

import { DATE, Historique, Remplacement, type Document } from "./Pieces";

export function DocumentsDessin({
  documents,
  base,
  adminPrefix,
}: {
  documents: ReadonlyArray<Document>;
  base: string;
  adminPrefix: string;
}): React.ReactElement {
  return (
    <ul className="grid gap-4 lg:grid-cols-2">
      {documents.map((d) => {
        const absent = !d.stockageIndisponible && !d.present;
        return (
          <li
            key={d.id}
            aria-label={d.nom}
            className={cn(
              "carte flex items-start gap-4 p-4 max-sm:flex-col",
              absent && "border-2! border-dashed! border-[color:var(--cd-brique)]!",
            )}
          >
            <span
              aria-hidden="true"
              className="flex h-[112px] w-[84px] shrink-0 flex-col items-center justify-center gap-2 rounded-[var(--radius-admin-md)] border border-[color:var(--cd-controle)] text-[15px] font-bold text-[color:var(--cd-brique-fonce)]"
            >
              <FileText size={28} />
              {d.versionCourante !== null ? `v${d.versionCourante}` : ""}
            </span>
            <div className="flex w-full flex-1 flex-col gap-2 [overflow-wrap:anywhere]">
              <h2>{d.nom}</h2>
              <p className="flex flex-wrap items-center gap-2">
                {d.stockageIndisponible ? (
                  <AdminBadge tone="warning">Stockage injoignable : état inconnu</AdminBadge>
                ) : d.present ? (
                  <AdminBadge tone="success">Présent sur le stockage</AdminBadge>
                ) : (
                  <AdminBadge tone="destructive">Absent du stockage : ne partira pas</AdminBadge>
                )}
                {d.taille !== null ? <span className="doux">{tailleLisible(d.taille)}</span> : null}
              </p>
              <p className="doux">
                {d.deposeLe ? `Déposé le ${DATE.format(d.deposeLe)} · ` : ""}
                {d.versionCourante !== null
                  ? `Version en cours : ${d.versionCourante}`
                  : d.versionne
                    ? "Pas encore de version numérotée"
                    : "Fichier unique, sans historique de versions"}
              </p>
              <p className="doux">Nom du fichier reçu par l&apos;apporteur : {d.nomFichier}</p>
              <div className="flex flex-wrap items-center gap-2">
                {d.present ? (
                  <a
                    className="admin-button-secondary"
                    href={`${base}/${d.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Eye size={18} aria-hidden="true" />
                    Voir / télécharger
                  </a>
                ) : null}
                <Remplacement
                  id={d.id}
                  nom={d.nom}
                  base={base}
                  libelle={absent ? "Déposer" : "Remplacer"}
                />
              </div>
              <Historique d={d} base={base} adminPrefix={adminPrefix} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

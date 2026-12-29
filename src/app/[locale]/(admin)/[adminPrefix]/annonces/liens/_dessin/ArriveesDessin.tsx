// Nouveau dessin (lot 6-H3) des liens de campagne : les campagnes qui ont amené quelqu'un.

import { Megaphone } from "lucide-react";

import type { CampagneVue } from "@/features/campagnes/campagnes-vues";
import { formatDateFr } from "@/lib/format-date-fr";

export function ArriveesDessin({
  campagnes,
}: {
  campagnes: readonly CampagneVue[];
}): React.ReactElement {
  const max = Math.max(1, ...campagnes.map((c) => c.arrivees));
  return (
    <ul aria-label="Arrivées par campagne" className="divide-y divide-[color:var(--cd-trait)]">
      {campagnes.map((c) => (
        <li
          key={`${c.source}|${c.medium}|${c.campagne}|${c.visuel}`}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
        >
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] bg-[color:var(--cd-sable)]"
          >
            <Megaphone size={20} />
          </span>
          <span className="flex-1 basis-[180px] [overflow-wrap:anywhere]">
            <span className="block text-[16px] font-semibold">
              {c.campagne ?? "Campagne non renseignée"}
            </span>
            <span className="block text-[15px] text-[color:var(--cd-doux)]">
              {c.source}, {c.visuel ?? "visuel non renseigné"}, dernière le{" "}
              {formatDateFr(c.derniereArrivee)}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="h-3 w-[220px] overflow-hidden rounded-full bg-[color:var(--cd-trait)] max-sm:w-[60%]"
          >
            <span
              className="block h-full rounded-full bg-[color:var(--cd-brique)]"
              style={{ width: `${(100 * c.arrivees) / max}%` }}
            />
          </span>
          <span className="ml-auto text-[17px] font-bold">
            {c.arrivees}
            <span className="sr-only"> arrivées</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

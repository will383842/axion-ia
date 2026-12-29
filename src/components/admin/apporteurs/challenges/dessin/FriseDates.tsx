/** Du premier jour au dernier paiement client, avec la place d'aujourd'hui. */
import { Carte } from "@/components/admin/ui/console";

import { jourCourt } from "./mots";

const jours = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function FriseDates({
  debutLe,
  finLe,
  paiementJusquAu,
  aujourdhui,
}: {
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  aujourdhui: string;
}): React.ReactElement {
  const bout = paiementJusquAu && paiementJusquAu > finLe ? paiementJusquAu : finLe;
  const total = Math.max(1, jours(bout) - jours(debutLe));
  const part = Math.min(1, Math.max(0, (jours(aujourdhui) - jours(debutLe)) / total));
  const reperes: Array<[string, string]> = [
    [debutLe, "Départ"],
    [finLe, "Fin"],
    ...(paiementJusquAu ? ([[paiementJusquAu, "Paiement limite"]] as Array<[string, string]>) : []),
  ];
  return (
    <Carte aria-label="Dates du challenge">
      <div className="h-3 rounded-full bg-[color:var(--cd-sable)]" aria-hidden="true">
        <div
          className="h-3 rounded-full bg-[color:var(--cd-brique)]"
          style={{ width: `${part * 100}%` }}
        />
      </div>
      <dl className="mt-3 flex flex-wrap justify-between gap-3">
        {reperes.map(([iso, mot]) => (
          <div key={mot}>
            <dt className="doux">{mot}</dt>
            <dd className="text-[16px] font-bold">
              {jourCourt(iso)} {iso.slice(0, 4)}
            </dd>
          </div>
        ))}
      </dl>
    </Carte>
  );
}

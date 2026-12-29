// Nouveau dessin (lot 6-H3) de la provenance : trois chiffres, une barre par source déclarée,
// puis les tableaux complets dans des replis. Aucun calcul neuf : les nombres sont ceux de
// `getAnnoncesStats`.

import { Inbox, PhoneCall, Search, Users, type LucideIcon } from "lucide-react";

import { Repli } from "@/components/admin/ui/console/Repli";
import type { AnnonceStatRow } from "@/features/admin-job-applications/annonces-stats";

function Chiffre({
  icone: Icone,
  valeur,
  mot,
  fond = "bg-[color:var(--cd-sable)]",
}: {
  icone: LucideIcon;
  fond?: string;
  valeur: number;
  mot: string;
}): React.ReactElement {
  return (
    <div className="carte flex items-center gap-4 p-4">
      <span
        aria-hidden="true"
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)] ${fond}`}
      >
        <Icone size={22} />
      </span>
      <p>
        <span className="grand block text-[32px]">{valeur}</span>
        <span className="text-[16px] font-semibold">{mot}</span>
      </p>
    </div>
  );
}

export function ProvenanceDessin({
  total,
  prioritaires,
  sansProvenance,
  canaux,
  sources,
  replis,
}: {
  total: number;
  prioritaires: number;
  sansProvenance: number;
  canaux: number;
  sources: readonly AnnonceStatRow[];
  replis: ReadonlyArray<{ titre: string; corps: React.ReactNode }>;
}): React.ReactElement {
  const max = Math.max(1, ...sources.map((s) => s.candidatures));
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Chiffre icone={Inbox} valeur={total} mot="Candidatures, 90 jours" />
        <Chiffre
          icone={PhoneCall}
          valeur={prioritaires}
          mot="Prioritaires"
          fond="bg-[color:var(--cd-ambre-doux)]"
        />
        <Chiffre
          icone={Search}
          valeur={sansProvenance}
          mot="Sans provenance"
          fond="bg-[color:var(--cd-brique-doux)] text-[color:var(--cd-brique-fonce)]"
        />
        <Chiffre icone={Users} valeur={canaux} mot="Canaux actifs" />
      </div>
      {sources.length === 0 ? null : (
        <section aria-label="Par source déclarée" className="carte p-4 sm:p-5">
          <ul className="grid gap-3">
            {sources.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="basis-[160px] text-[16px] font-semibold max-sm:basis-full">
                  {s.label}
                </span>
                <span className="flex flex-1 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="flex h-8 overflow-hidden rounded-[var(--radius-admin-md)]"
                    style={{ width: `${(85 * s.candidatures) / max}%` }}
                  >
                    <span
                      className="h-full bg-[color:var(--cd-brique)]"
                      style={{ flexGrow: s.prioritaires }}
                    />
                    <span
                      className="h-full bg-[color:var(--cd-brique-clair)]"
                      style={{ flexGrow: s.candidatures - s.prioritaires }}
                    />
                  </span>
                  <span className="font-bold">
                    {s.candidatures}
                    <span className="sr-only">, dont {s.prioritaires} prioritaires</span>
                  </span>
                </span>
                <span className="ml-auto text-right text-[16px]">
                  {s.coutParCandidature !== null ? `${s.coutParCandidature} €` : "—"}
                </span>
              </li>
            ))}
          </ul>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
            {[
              ["Prioritaires", "var(--cd-brique)"],
              ["Autres", "var(--cd-brique-clair)"],
              ["€ par candidature (— : dépense non saisie)", "white"],
            ].map(([mot, fond]) => (
              <li key={mot} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-3.5 w-3.5 rounded-[4px] border border-[color:var(--cd-controle)]"
                  style={{ background: fond }}
                />
                {mot}
              </li>
            ))}
          </ul>
        </section>
      )}
      {replis.map((r) => (
        <Repli key={r.titre} titre={r.titre}>
          {r.corps}
        </Repli>
      ))}
    </div>
  );
}

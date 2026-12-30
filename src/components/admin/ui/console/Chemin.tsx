/** Les étapes d'un parcours : faites (vert), en cours (ambre), à venir (cerclées). */
import { Check, type LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export interface Etape {
  mot: string;
  date?: string;
  etat: "fait" | "ici" | "avenir";
  icone?: LucideIcon;
}

const DIT = { fait: "(fait)", ici: "(en cours)", avenir: "(à venir)" } as const;

export function Chemin({
  etapes,
  nom,
}: {
  etapes: ReadonlyArray<Etape>;
  /** Nom du parcours, lu par les lecteurs d'écran. */
  nom: string;
}): React.ReactElement {
  return (
    <ol aria-label={nom} className="flex w-full">
      {etapes.map((e, i) => {
        const Icone = e.etat === "fait" ? Check : (e.icone ?? null);
        return (
          <li
            key={`${e.mot}-${i}`}
            {...(e.etat === "ici" ? { "aria-current": "step" as const } : {})}
            className="relative flex flex-1 flex-col items-center text-center"
          >
            {i > 0 ? (
              <span
                aria-hidden="true"
                className="absolute top-[15px] right-1/2 h-[4px] w-full"
                style={{ background: e.etat === "avenir" ? "var(--cd-trait)" : "var(--cd-vert)" }}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-[1] flex h-[34px] w-[34px] items-center justify-center rounded-full",
                e.etat === "fait" && "bg-[color:var(--cd-vert)] text-white",
                e.etat === "ici" &&
                  "bg-[color:var(--cd-ambre)] text-[color:var(--cd-texte)] outline-4 outline-[color:var(--cd-ambre-doux)]",
                e.etat === "avenir" &&
                  "border-2 border-[color:var(--cd-controle)] bg-white text-[color:var(--color-admin-fg-muted)]",
              )}
            >
              {Icone ? <Icone size={17} strokeWidth={2.6} /> : null}
            </span>
            <span className="mt-2 text-[14px] leading-tight font-semibold sm:text-[15px]">
              {e.mot}
            </span>
            {e.date ? (
              <span className="text-[14px] leading-tight text-[color:var(--cd-doux)]">
                {e.date}
              </span>
            ) : null}
            <span className="sr-only">{DIT[e.etat]}</span>
          </li>
        );
      })}
    </ol>
  );
}

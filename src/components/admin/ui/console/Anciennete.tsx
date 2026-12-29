/** Depuis combien de jours une ligne attend : sept cases, ambre dans le délai, brique au-delà. */
import { TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

const CASES = 7;

export function Anciennete({
  jours,
  delai = 3,
  grande,
}: {
  jours: number;
  /** Délai admis, en jours : au-delà, la ligne est en retard. */
  delai?: number;
  grande?: boolean;
}): React.ReactElement {
  const retard = jours > delai;
  return (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className="flex flex-1 items-end gap-[3px]">
        {Array.from({ length: CASES }, (_, i) => (
          <span
            key={i}
            data-case={i >= jours ? "vide" : i < delai ? "delai" : "retard"}
            className={cn("flex-1 rounded-[3px]", grande ? "h-[10px]" : "h-[6px]")}
            style={{
              background:
                i >= jours ? "var(--cd-trait)" : i < delai ? "var(--cd-ambre)" : "var(--cd-brique)",
            }}
          />
        ))}
      </span>
      <span
        className={cn(
          "inline-flex items-center gap-1 text-[15px] font-bold",
          retard ? "text-[color:var(--cd-brique-fonce)]" : "text-[color:var(--cd-doux)]",
        )}
      >
        {retard ? <TriangleAlert size={15} aria-hidden="true" /> : null}
        <span aria-hidden="true">{jours} j</span>
        <span className="sr-only">
          Attend depuis {jours} jour{jours > 1 ? "s" : ""}
          {retard ? `, ${jours - delai} de trop` : ""}
        </span>
      </span>
    </span>
  );
}

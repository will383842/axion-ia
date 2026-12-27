import type { ReactNode } from "react";

/** Titre H2 + une phrase + une action facultative. Serveur. */
export function EnTeteSection({
  titre,
  phrase,
  action,
  id,
}: {
  /** Pour `aria-labelledby` : jamais un second titre caché à côté. */
  id?: string;
  titre: string;
  phrase?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 id={id} className="text-fg text-[24px] leading-tight font-extrabold md:text-[28px]">
          {titre}
        </h2>
        {phrase ? <p className="text-fg-soft mt-1 text-[18px] leading-relaxed">{phrase}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

import type { ReactNode } from "react";

import { Bloc, type Fond } from "../blocs/Bloc";

// Deux replis natifs (`details`) : lisibles sans JavaScript, au clavier comme au doigt.

const RESUME =
  "flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-3 rounded-lg font-extrabold [&::-webkit-details-marker]:hidden";

function Chevron() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-6 shrink-0 group-open:rotate-180"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function Pli({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <details className="group">
      <summary className={RESUME}>
        {titre}
        <Chevron />
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

/** Une question ou une réponse : le mot court se voit, la phrase entière s'ouvre. */
export function Bulle({
  fond,
  court,
  children,
}: {
  fond: Fond;
  court: string;
  children: ReactNode;
}) {
  return (
    <Bloc fond={fond} className="justify-center">
      <Pli titre={court}>
        <p>{children}</p>
      </Pli>
    </Bloc>
  );
}

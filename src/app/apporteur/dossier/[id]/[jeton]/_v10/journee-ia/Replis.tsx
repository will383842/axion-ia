import { Fragment, type ReactNode } from "react";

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

const MARQUE = "Axion-IA.com";

/** Le nom de la marque ne se coupe jamais en fin de ligne. */
export function SansCoupure({ texte }: { texte: string }) {
  return texte.split(MARQUE).map((bout, i) => (
    <Fragment key={i}>
      {i > 0 ? <span className="whitespace-nowrap">{MARQUE}</span> : null}
      {bout}
    </Fragment>
  ));
}

export function Pli({
  titre,
  icone,
  children,
}: {
  titre: string;
  /** Décorative : le sens est dans le titre. */
  icone?: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="group">
      <summary className={RESUME}>
        {icone ? (
          <span className="flex min-w-0 items-center gap-3">
            {icone}
            <span className="min-w-0">{titre}</span>
          </span>
        ) : (
          titre
        )}
        <Chevron />
      </summary>
      <div className="pt-3">{children}</div>
    </details>
  );
}

/** Une question ou une réponse : le mot court se voit, la phrase entière s'ouvre. */
export function Bulle({
  fond,
  icone,
  court,
  children,
}: {
  fond: Fond;
  icone: ReactNode;
  court: string;
  children: ReactNode;
}) {
  return (
    <Bloc fond={fond} className="justify-center">
      <Pli titre={court} icone={icone}>
        <p>{children}</p>
      </Pli>
    </Bloc>
  );
}

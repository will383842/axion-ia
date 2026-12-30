/** Une ligne de liste qui s'ouvre sur son détail et ses gestes (<details>, aucun JavaScript). */
import { ChevronDown } from "lucide-react";

export function LigneOuvrable({
  debut,
  titre,
  sous,
  pastilles,
  bout,
  geste,
  alerte,
  children,
}: {
  debut: React.ReactNode;
  titre: React.ReactNode;
  sous: React.ReactNode;
  pastilles?: React.ReactNode;
  /** Le montant, à droite. */
  bout: React.ReactNode;
  /** Le mot du geste attendu (« Choisir »), à la place du chevron. */
  geste?: string | null;
  alerte?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <li>
      <details className="group">
        <summary
          className={`flex min-h-[64px] cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-2 hover:bg-[color:var(--cd-ivoire)] sm:px-5 [&::-webkit-details-marker]:hidden ${
            alerte ? "border-l-4 border-[color:var(--cd-brique)]" : ""
          }`}
        >
          {debut}
          <span className="flex-[1_1_12rem] [overflow-wrap:anywhere]">
            <span className="block text-[16px] leading-tight font-semibold">{titre}</span>
            <span className="block text-[15px] text-[color:var(--cd-doux)]">{sous}</span>
          </span>
          <span className="flex flex-wrap items-center gap-2">{pastilles}</span>
          <span className="ml-auto flex items-center gap-3">
            <strong className="text-[17px] whitespace-nowrap">{bout}</strong>
            {geste ? (
              <span className="admin-button-secondary min-h-[44px]">{geste}</span>
            ) : (
              <ChevronDown
                size={18}
                aria-hidden="true"
                className="shrink-0 text-[color:var(--cd-controle)] transition-transform group-open:rotate-180"
              />
            )}
          </span>
        </summary>
        <div className="flex flex-col gap-[var(--space-admin-3)] bg-[color:var(--cd-ivoire)] px-4 py-4 sm:px-5">
          {children}
        </div>
      </details>
    </li>
  );
}

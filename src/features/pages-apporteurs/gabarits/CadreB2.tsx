/** Ce que les gabarits Profil, Métier et Situation partagent : la section. */
import type { ReactNode } from "react";

import { Tete } from "../blocs/Tete";
import type { SectionPage } from "../types";

export function SectionB2({
  section,
  forme,
  visuel,
  children,
}: {
  section: SectionPage;
  forme: string;
  visuel?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      id={section.id}
      className={`aa-sec aa-sec--${section.fond} aa-s-${forme}`}
      aria-labelledby={`${section.id}-titre`}
    >
      <div className="p27-in">
        <Tete section={section} visuel={visuel} />
        {children}
      </div>
    </section>
  );
}

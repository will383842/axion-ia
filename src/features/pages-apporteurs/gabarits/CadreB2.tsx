/** Ce que les gabarits Profil, Métier et Situation partagent : la section et la fin de page. */
import type { ReactNode } from "react";

import { Appel } from "../blocs/Appel";
import { Liens } from "../blocs/Liens";
import { Mention } from "../blocs/Mention";
import { PremierClient } from "../blocs/PremierClient";
import { Questions } from "../blocs/Questions";
import { Titre } from "../blocs/Titre";
import type { SectionPage } from "../types";
import type { ProprietesGabarit } from "./Page";

export function SectionB2({
  section: s,
  forme,
  suite,
  children,
}: {
  section: SectionPage;
  forme: string;
  /** Ce qui vient juste après la section. */
  suite: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <section
        id={s.id}
        className={`aa-sec aa-sec--${s.fond} aa-s-${forme}`}
        aria-labelledby={`${s.id}-titre`}
      >
        <div className="p27-in">
          <div className="aa-tete">
            <Titre niveau={2} id={`${s.id}-titre`} texte={s.intertitre} accent={s.accent} />
            {s.chapo ? <p className="aa-chapo">{s.chapo}</p> : null}
          </div>
          {children}
        </div>
      </section>
      {suite}
    </>
  );
}

export function FinDePage({ ctx, entree }: ProprietesGabarit) {
  const { page } = ctx;
  return (
    <>
      <PremierClient page={page} />
      <Questions intertitre={page.questionsIntertitre ?? ""} questions={page.questions} />
      <Liens liens={page.liens} ouvertes={ctx.ouvertes} cas={ctx.cas} />
      <Appel {...page.appel} depuis={entree.depuis} />
      {entree.droit ? <Mention /> : null}
    </>
  );
}

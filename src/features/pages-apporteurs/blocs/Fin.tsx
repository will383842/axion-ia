/** Fin commune aux gabarits b1 : questions, liens, appel, et la mention des pages [D]. */
import type { EntreeRegistre } from "../types";
import { Appel } from "./Appel";
import type { Contexte } from "./Bloc";
import { Liens } from "./Liens";
import { Mention } from "./Mention";
import { Questions } from "./Questions";

export function Fin({ ctx, entree }: { ctx: Contexte; entree: EntreeRegistre }) {
  const { page } = ctx;
  return (
    <>
      <Questions intertitre={page.questionsIntertitre ?? ""} questions={page.questions} />
      <Liens liens={page.liens} ouvertes={ctx.ouvertes} cas={ctx.cas} />
      <Appel {...page.appel} depuis={entree.depuis} />
      {entree.droit ? <Mention /> : null}
    </>
  );
}

/** Gabarit « Argent » (pages 1 et 61) : le montant sur un reçu, puis la preuve, le calcul et les conditions. */
import { Appel } from "../blocs/Appel";
import { Hero } from "../blocs/Hero";
import { Illustration } from "../blocs/Illustration";
import { Liens } from "../blocs/Liens";
import { Mention } from "../blocs/Mention";
import { PremierClient } from "../blocs/PremierClient";
import { Questions } from "../blocs/Questions";
import { Sections } from "../blocs/Sections";
import type { ProprietesGabarit } from "./Page";

export default function Argent({ ctx, entree }: ProprietesGabarit) {
  const { page, c } = ctx;
  return (
    <>
      <Hero
        c={ctx.c}
        page={page}
        entree={entree}
        visuel={<Illustration mots={page.illustration.mots ?? []} c={c} />}
      />
      <Sections ctx={ctx} />
      <PremierClient page={page} />
      <Questions intertitre={page.questionsIntertitre ?? ""} questions={page.questions} />
      <Liens liens={page.liens} ouvertes={ctx.ouvertes} cas={ctx.cas} />
      <Appel {...page.appel} depuis={entree.depuis} />
      {entree.droit ? <Mention /> : null}
    </>
  );
}

/** Gabarit « Argent » (pages 1 et 61) : le montant sur un reçu, puis la preuve, le calcul et les conditions. */
import { Trame } from "../blocs/Corps";
import { Hero } from "../blocs/Hero";
import { Illustration } from "../blocs/Illustration";
import { sectionsDe } from "../blocs/Sections";
import type { ProprietesGabarit } from "./Page";

export default function Argent({ ctx, entree }: ProprietesGabarit) {
  const { page, c } = ctx;
  const recu = c.affiches ? <Illustration mots={page.illustration.mots ?? []} c={c} /> : null;
  return (
    <>
      <Hero c={c} page={page} entree={entree} />
      <Trame ctx={ctx} entree={entree} sections={sectionsDe(ctx, recu)} />
    </>
  );
}

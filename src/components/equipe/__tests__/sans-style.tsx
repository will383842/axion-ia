import type { ReactElement } from "react";
import { render } from "@testing-library/react";

/** Rendu sans la feuille en ligne de la fiche : son texte CSS n'est pas du texte de la page. */
export function renderSansStyle(ui: ReactElement) {
  const r = render(ui);
  r.container.querySelectorAll("style").forEach((s) => s.remove());
  return r;
}

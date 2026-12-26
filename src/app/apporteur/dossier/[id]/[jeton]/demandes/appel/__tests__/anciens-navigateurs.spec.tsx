// Sans le sélecteur CSS `:has`, les champs révélés par une réponse doivent rester visibles.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { FeuilleContact } from "../FeuilleContact";
import { FeuilleEssai } from "../FeuilleEssai";

const action = async () => {};
const REPLI = "not-supports-[selector(:has(a))]:grid";
const conteneursRevelateurs = (h: string) =>
  [...h.matchAll(/class="([^"]*group-has-[^"]*)"/g)].map((m) => m[1] ?? "");

describe("champs révélés : anciens navigateurs", () => {
  const cas = [
    ["contact", <FeuilleContact key="c" action={action} demandeId="d1" cleEnvoi="c" />, 2],
    [
      "essai",
      <FeuilleEssai key="e" action={action} demandeId="d1" cleEnvoi="c" prolongationsVues={0} />,
      1,
    ],
  ] as const;
  it.each(cas)("feuille %s : chaque champ caché a son repli visible", (_n, noeud, attendus) => {
    const classes = conteneursRevelateurs(renderToStaticMarkup(noeud));
    expect(classes).toHaveLength(attendus);
    for (const c of classes) expect(c.split(" ")).toContain(REPLI);
  });
});

// @vitest-environment jsdom
// Console V10, liste des apporteurs : après un clic sur un lien, le même formulaire reste affiché ;
// il doit redire les critères de la NOUVELLE adresse.
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";

import { lireCriteres } from "@/components/admin/apporteurs/v10/criteres-liste";
import { OutilsListeV10 } from "@/components/admin/apporteurs/v10/OutilsListeV10";

const vues = { liste: [], enregistrer: async () => undefined, retirer: async () => undefined };
const outils = (sp: Record<string, string>) => (
  <OutilsListeV10
    base="/fr/console/apporteurs"
    adminPrefix="console"
    onglet="actifs"
    criteres={lireCriteres(sp)}
    identiteSeulement={false}
    vues={vues}
  />
);

describe("formulaire de la liste", () => {
  it("suit l'adresse : filtre effacé puis tri choisi par un lien", async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const boite = document.createElement("div");
    const racine = createRoot(boite);
    const liste = (nom: string) => boite.querySelector<HTMLSelectElement>(`select[name=${nom}]`)!;

    await act(async () => racine.render(outils({ tva: "assujetti" })));
    expect(liste("tva").value).toBe("assujetti");
    await act(async () => racine.render(outils({ tri: "a_verser" })));
    expect(liste("tva").value).toBe("");
    expect(liste("tri").value).toBe("a_verser");
    await act(async () => racine.unmount());
  });
});

// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/server/email/rebond-dur", () => ({
  adressesEnRebondDur: vi.fn(async (a: string[]) =>
    a.map((x) => x.toLowerCase()).includes("morte@exemple.fr")
      ? new Set(["morte@exemple.fr"])
      : new Set<string>(),
  ),
}));

import { AdresseEnErreur, AdresseEnErreurServeur } from "./AdresseEnErreur";

describe("AdresseEnErreur", () => {
  it("affiche « adresse en erreur » quand actif", () => {
    expect(renderToStaticMarkup(<AdresseEnErreur actif />)).toContain("adresse en erreur");
  });
  it("n'affiche rien sinon", () => {
    expect(renderToStaticMarkup(<AdresseEnErreur actif={false} />)).toBe("");
  });
  it("version serveur : pastille pour une adresse en rebond dur, casse ignorée", async () => {
    const el = await AdresseEnErreurServeur({ adresse: "Morte@Exemple.fr" });
    expect(renderToStaticMarkup(el as React.ReactElement)).toContain("adresse en erreur");
  });
  it("version serveur : rien pour une adresse saine ou absente", async () => {
    expect(await AdresseEnErreurServeur({ adresse: "vivante@exemple.fr" })).toMatchObject({
      props: { actif: false },
    });
    expect(await AdresseEnErreurServeur({ adresse: null })).toBeNull();
  });
});

// @vitest-environment node
import { describe, expect, it } from "vitest";

import { FAMILLES_AUTORISEES, chargerPolices } from "../polices";
import { parcourir } from "../contraste";

import { arbresDeToutes } from "./aide";

describe("polices : Manrope et Fraunces, rien d'autre (charte § 7)", () => {
  it("chargerPolices() : Manrope 400 / 700 / 800 et Fraunces italique, en cache mémoire", async () => {
    const polices = await chargerPolices();
    expect(polices.map((p) => `${p.name} ${p.weight} ${p.style}`).sort()).toEqual([
      "Fraunces 400 italic",
      "Manrope 400 normal",
      "Manrope 700 normal",
      "Manrope 800 normal",
    ]);
    expect(polices.every((p) => p.data.length > 10_000)).toBe(true);
    expect(await chargerPolices()).toBe(polices);
  });

  it("l'arbre n'utilise que ces familles, et jamais une police interdite", async () => {
    const vues = new Set<string>();
    for (const r of await arbresDeToutes()) {
      parcourir(r.arbre, (n) => {
        const f = n.props?.style?.fontFamily;
        if (typeof f === "string") vues.add(f);
      });
    }
    expect(vues.size).toBeGreaterThan(0);
    for (const f of vues) expect(FAMILLES_AUTORISEES as readonly string[], f).toContain(f);
    expect([...vues].join(" ")).not.toMatch(/inter|montserrat|poppins|playfair|georgia/i);
  });

  it("le mot d'accent est en Fraunces italique, tout le reste en Manrope", async () => {
    for (const r of await arbresDeToutes()) {
      parcourir(r.arbre, (n) => {
        const s = n.props?.style;
        if (s?.fontFamily === "Fraunces") expect(s.fontStyle, `${r.role}/${r.nom}`).toBe("italic");
      });
    }
  });
});

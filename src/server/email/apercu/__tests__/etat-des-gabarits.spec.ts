// I0b-S1 — un gabarit qui ne part pas n'est jamais « actif », et les décomptes ont une source.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EMAIL_TEMPLATE_NAMES } from "@/lib/email/templates";
import { NOMS_GABARITS_DORMANTS } from "@/lib/email/gabarits-dormants";
import { TEXTES_FORMATEURS_A_VALIDER } from "@/server/email/textes-formateurs-a-valider";
import { CATALOGUE, NOMS_GABARITS, etatGabarit } from "../catalogue";

afterEach(() => {
  vi.doUnmock("@/lib/email/gabarits-dormants");
  vi.resetModules();
});

describe("etatGabarit", () => {
  it.each(["payment-link", ...NOMS_GABARITS_DORMANTS])("%s est en sommeil", (nom) => {
    expect(etatGabarit(nom as keyof typeof CATALOGUE, null)).toBe("en-sommeil");
  });

  it("un nom inscrit en sommeil l'est même si sa fiche a une source", async () => {
    expect(CATALOGUE["contact-confirmed"].source).not.toBeNull();
    vi.resetModules();
    vi.doMock("@/lib/email/gabarits-dormants", () => ({
      NOMS_GABARITS_DORMANTS: ["contact-confirmed"],
    }));
    const frais = await import("../catalogue");
    expect(frais.etatGabarit("contact-confirmed", null)).toBe("en-sommeil");
  });

  it("un texte aux formateurs non validé est en attente de validation", () => {
    const nom = TEXTES_FORMATEURS_A_VALIDER.find(
      (t) => CATALOGUE[t.gabarit as keyof typeof CATALOGUE].source !== null,
    )!.gabarit as keyof typeof CATALOGUE;
    expect(etatGabarit(nom, false)).toBe("en-attente-de-validation");
    expect(etatGabarit(nom, true)).toBe("actif");
  });

  it("le registre des noms et celui des rendus forment le même ensemble", () => {
    expect([...NOMS_GABARITS].sort()).toEqual([...EMAIL_TEMPLATE_NAMES].sort());
  });

  it("« E-mails envoyés » compte sur la même source que la page des gabarits", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/emails-envoyes/page.tsx"),
      "utf8",
    );
    expect(page).not.toContain("EMAIL_TEMPLATE_NAMES");
    expect(page).toContain("nbGabaritsDeclares={NOMS_GABARITS.length}");
  });
});

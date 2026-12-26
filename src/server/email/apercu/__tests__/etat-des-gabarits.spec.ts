// I0b-S1 — un gabarit qui ne part pas n'est jamais « actif », et les décomptes ont une source.
import { GABARITS_FINANCEMENT_TIERS_EN_SOMMEIL as ENDORMIS } from "@/server/qualiopi/financements/sommeil";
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

describe("gabarits de financement tiers (sommeil selon la certification)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([...ENDORMIS])("%s : en sommeil sans certification, actif avec", async (nom) => {
    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "false");
    vi.resetModules();
    const sans = await import("../catalogue");
    expect(sans.etatGabarit(nom, null)).toBe("en-sommeil");
    expect(sans.DORMANTS).toContain(nom);

    vi.stubEnv("QUALIOPI_CERTIFICATION_OBTENUE", "true");
    vi.resetModules();
    const avec = await import("../catalogue");
    expect(avec.etatGabarit(nom, null)).toBe("actif");
    expect(avec.DORMANTS).not.toContain(nom);
  });
});

describe("e-mail écrit à la main (en sommeil tant que l'interrupteur est éteint)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it.each([undefined, "false"])("EMAIL_MANUEL_ACTIF=%s : en sommeil", (valeur) => {
    vi.stubEnv("EMAIL_MANUEL_ACTIF", valeur);
    expect(etatGabarit("email-manuel", null)).toBe("en-sommeil");
  });

  it("allumé : actif", () => {
    vi.stubEnv("EMAIL_MANUEL_ACTIF", "true");
    expect(etatGabarit("email-manuel", null)).toBe("actif");
  });
});

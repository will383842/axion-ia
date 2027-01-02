/**
 * /fr/catalogue est en ligne (REFONTE-562). L'adresse est imprimée : elle répond, sans dépendre de la certification
 * ni de l'affichage des prix, et l'ancien feuilletoir y mène.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { afterEach, describe, expect, it, vi } from "vitest";

const { choix } = vi.hoisted(() => ({ choix: { nouvelle: true } }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async (_id: string, locale: string) => locale === "fr" && choix.nouvelle,
  avecApercu: (_id: string, meta: unknown) => meta,
}));
vi.mock("../_v2027/Corps", () => ({ CorpsCatalogue2027: () => null }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
  permanentRedirect: (url: string) => {
    throw new Error(`PERMANENT:${url}`);
  },
}));

import { RESSOURCES_PIED } from "@/components/nav/v2027/nav-registre";
import { REFONTE } from "@/lib/refonte/pages";
import Page, { revalidate } from "../page";

const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (source: string) => RegExp;
};

const params = (locale: string) => ({ params: Promise.resolve({ locale }) });

afterEach(() => {
  choix.nouvelle = true;
});

describe("/fr/catalogue", () => {
  it("la clé est allumée et /fr rend la page", async () => {
    expect(REFONTE.pages.catalogue).toBe("nouvelle");
    await expect(Page(params("fr"))).resolves.toBeTruthy();
  });

  it("/en renvoie vers /fr/catalogue en permanent", async () => {
    await expect(Page(params("en"))).rejects.toThrow("PERMANENT:/fr/catalogue");
  });

  it("retour arrière : clé éteinte, renvoi vers /fr/formations", async () => {
    choix.nouvelle = false;
    await expect(Page(params("fr"))).rejects.toThrow("REDIRECT:/fr/formations");
  });

  it("page régénérée, sans dépendance à la certification ni aux prix", () => {
    expect(revalidate).toBe(3600);
    const source = readFileSync(join(process.cwd(), "src/app/[locale]/catalogue/page.tsx"), "utf8");
    expect(source).not.toMatch(
      /force-dynamic|isQualiopiCertificationObtenue|PRIX_PUBLICS|@\/content\/pricing/,
    );
  });

  it("l'ancien feuilletoir mène à la page, sans boucle", async () => {
    const config = (await import("../../../../../next.config")).default as {
      redirects: () => Promise<Array<{ source: string; destination: string }>>;
    };
    const regles = await config.redirects();
    const regle = (chemin: string) => regles.find((r) => pathToRegexp(r.source).test(chemin));
    for (const c of ["/catalogue/index.html", "/catalogue/pages-web/p01.jpg"]) {
      expect(regle(c)?.destination, c).toBe("/fr/catalogue");
    }
    expect(regle("/fr/catalogue")).toBeUndefined();
  });

  it("le pied du site porte le lien, en français seulement", () => {
    const lien = RESSOURCES_PIED.find((l) => l.href === "/catalogue");
    expect(lien).toMatchObject({ fr: "Catalogue 2027", frSeulement: true });
  });
});

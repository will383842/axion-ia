// @vitest-environment node
// Env serveur (t3-env) lue par buildOrganizationJsonLd : inaccessible sous jsdom.
import { describe, expect, it } from "vitest";
import { buildOrganizationJsonLd } from "@/lib/seo";

function chaines(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => chaines(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => chaines(x, out));
  return out;
}

describe("JSON-LD Organization : nom et adresse du siège", () => {
  const org = buildOrganizationJsonLd({ locale: "fr" }) as unknown as {
    name: string;
    legalName: string;
    address: Record<string, string>;
  };

  it("name vaut Axion-IA.com, legalName reste AXION IA SAS", () => {
    expect(org.name).toBe("Axion-IA.com");
    expect(org.legalName).toBe("AXION IA SAS");
  });

  it("address porte les 4 champs postaux", () => {
    expect(org.address.streetAddress).toBe("11 Avenue Paul Verlaine");
    expect(org.address.postalCode).toBe("38100");
    expect(org.address.addressLocality).toBe("Grenoble");
    expect(org.address.addressCountry).toBe("FR");
  });

  it("aucune chaîne du JSON-LD ne contient « boite » ni « boîte »", () => {
    for (const locale of ["fr", "en"] as const) {
      const tout = chaines(buildOrganizationJsonLd({ locale }));
      expect(tout.filter((c) => /bo[iî]te/i.test(c))).toEqual([]);
    }
  });
});

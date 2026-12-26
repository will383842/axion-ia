// @vitest-environment node
/** `/fr/fr/…` et `/FR/…` : une seule 301 jusqu'à la destination finale, paramètres conservés. */
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response("page", { status: 200 }),
}));

import proxy from "@/proxy";

const ev = { waitUntil: () => undefined } as never;
const appeler = async (chemin: string) =>
  (await proxy(new NextRequest(`https://axion-ia.com${chemin}`), ev)) as Response;

describe("proxy : préfixe de langue doublé ou en majuscules", () => {
  it.each([
    ["/fr/fr", "/fr"],
    ["/fr/fr/blog/x", "/fr/blog/x"],
    ["/fr/fr/fr/blog/x", "/fr/blog/x"],
    ["/FR", "/fr"],
    ["/FR/blog/x", "/fr/blog/x"],
    ["/Fr/blog/x", "/fr/blog/x"],
    ["/fr/FR/blog/x", "/fr/blog/x"],
    ["/fr/fr/blog/x?utm_source=a&b=1", "/fr/blog/x?utm_source=a&b=1"],
    ["/FR/blog?page=2&b=1", "/fr/blog/page/2?b=1"],
    // Destination finale tout de suite : aucune chaîne.
    ["/fr/fr/interventions", "/fr/formations"],
    ["/fr/fr/blog/audit-ia-grenoble-guide", "/fr/blog/cabinet-audit-ia-grenoble-faq"],
    ["/fr/fr/faq/eti-grands-comptes", "/fr/faq"],
    ["/fr/fr/blog/auteur/manon", "/fr/equipe/williams"],
  ])("%s → 301 %s", async (depart, arrivee) => {
    const res = await appeler(depart);
    expect(res.status).toBe(301);
    const l = new URL(res.headers.get("location") ?? "");
    expect(l.pathname + l.search).toBe(arrivee);
  });

  it("/en/x : règle inchangée (301 vers le FR)", async () => {
    const res = await appeler("/en/x");
    expect(res.status).toBe(301);
    expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/fr/x");
  });

  it.each(["/fr", "/fr/x", "/fr/blog/fr/fr", "/fr/x/fr/fr/y", "/fr/france-ia"])(
    "%s n'est pas touchée",
    async (chemin) => {
      expect((await appeler(chemin)).status).toBe(200);
    },
  );
});

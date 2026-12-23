import { describe, expect, it } from "vitest";
import { reponseMaintenance } from "../reponse";

const ON = { MAINTENANCE_SITE: "true", ADMIN_URL_PREFIX: "console-factice" };
const pour = (chemin: string, env: Record<string, string> = ON) =>
  reponseMaintenance(new URL(`https://axion-ia.com${chemin}`), env);

describe("R16 : mode maintenance", () => {
  it.each(["", "false", "1", "TRUE"])("interrupteur « %s » : éteint", (v) => {
    expect(pour("/fr", { MAINTENANCE_SITE: v })).toBeNull();
  });

  it("allumé : 503, Retry-After, jamais mis en cache ni vide", async () => {
    const r = pour("/fr/audit")!;
    expect(r.status).toBe(503);
    expect(r.headers.get("retry-after")).toBe("600");
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("content-type")).toContain("text/html");
    const corps = await r.text();
    expect(corps).toContain("Axion-IA.com");
    expect(corps).toContain("maintenance");
  });

  it("durée réglable ; une valeur absurde retombe sur 600", () => {
    expect(
      pour("/fr", { ...ON, MAINTENANCE_RETRY_APRES_S: "1800" })!.headers.get("retry-after"),
    ).toBe("1800");
    expect(pour("/fr", { ...ON, MAINTENANCE_RETRY_APRES_S: "x" })!.headers.get("retry-after")).toBe(
      "600",
    );
  });

  it("restent servis : santé, robots.txt et console", () => {
    for (const c of ["/api/healthz", "/robots.txt", "/fr/console-factice", "/fr/console-factice/x"])
      expect(pour(c)).toBeNull();
    expect(pour("/fr/console-factice-bis")?.status).toBe(503);
  });
});

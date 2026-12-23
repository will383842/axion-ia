import { describe, expect, it, vi } from "vitest";
import { alertesDomaine } from "../../alertes/detecteurs";
import { caaAutorise, releverDomaine, type DepsDomaine } from "../domaine";

const T = new Date("2026-12-23T08:00:00Z");
const rdap = (expire: string) => ({
  events: [{ eventAction: "expiration", eventDate: expire }],
  status: ["client transfer prohibited"],
  secureDNS: { delegationSigned: true },
});
const deps = (expire = "2027-05-07T00:00:00Z"): DepsDomaine => ({
  fetchImpl: vi.fn(async () => new Response(JSON.stringify(rdap(expire)))) as typeof fetch,
  ns: async () => ["a.ns.cloudflare.com", "b.ns.cloudflare.com"],
  caa: async () => [{ issue: "letsencrypt.org" }],
  emetteur: async () => "Let's Encrypt",
});

describe("domaine (R7)", () => {
  it("lit l'expiration, les serveurs de noms, le DS et le CAA", async () => {
    expect(await releverDomaine("axion-ia.com", null, T, deps())).toMatchObject({
      etat: "ok",
      releveLe: "2026-12-23",
      expire: "2027-05-07",
      ns: "cloudflare",
      ds: true,
      caa: "autorise",
    });
  });

  it("relu chaque semaine seulement", async () => {
    const d = deps();
    const un = await releverDomaine("axion-ia.com", null, T, d);
    await releverDomaine("axion-ia.com", un, new Date("2026-12-26T08:00:00Z"), d);
    expect(d.fetchImpl).toHaveBeenCalledTimes(1);
    await releverDomaine("axion-ia.com", un, new Date("2026-12-30T08:00:00Z"), d);
    expect(d.fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("source en panne = indisponible, l'expiration connue est gardée", async () => {
    const un = await releverDomaine("axion-ia.com", null, T, deps());
    const panne = await releverDomaine("axion-ia.com", un, new Date("2027-01-05T00:00:00Z"), {
      ...deps(),
      fetchImpl: (async () => {
        throw new Error("réseau");
      }) as typeof fetch,
    });
    expect(panne).toMatchObject({ etat: "indisponible", expire: "2027-05-07", ds: null });
  });

  it("CAA : émetteur exclu, absent, inconnu", () => {
    expect(caaAutorise([{ issue: "digicert.com" }], "Let's Encrypt")).toBe("exclut");
    expect(
      caaAutorise([{ issue: "pki.goog; x=1" }, { issuewild: ";" }], "Google Trust Services"),
    ).toBe("exclut");
    expect(caaAutorise([{ iodef: "mailto:x@y.z" }], "Let's Encrypt")).toBe("absent");
    expect(caaAutorise([{ issue: "digicert.com" }], "Autorité inconnue")).toBe("indetermine");
  });

  it("alerte à 60, 30 et 7 jours (J-29 grave), rien avant", async () => {
    const a = async (expire: string) =>
      alertesDomaine(await releverDomaine("axion-ia.com", null, T, deps(expire)), T);
    expect(await a("2027-05-07T00:00:00Z")).toEqual([]);
    expect((await a("2027-02-15T00:00:00Z")).map((x) => x.cle)).toEqual(["domaine-expire-60"]);
    const j29 = await a("2027-01-21T12:00:00Z");
    expect(j29.map((x) => [x.cle, x.grave])).toEqual([["domaine-expire-30", true]]);
    expect((await a("2026-12-28T00:00:00Z"))[0]?.cle).toBe("domaine-expire-7");
    expect(alertesDomaine(null, T)).toEqual([]);
  });
});

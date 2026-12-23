import { describe, expect, it } from "vitest";
import { alertesHote } from "../../alertes/detecteurs";
import type { InstantaneHote } from "../tache";

const T = new Date("2026-12-23T08:00:00Z");
const ok = { etat: "ok" } as const;
const base: InstantaneHote = {
  leJour: "2026-12-23",
  etat: "ok",
  robots: { etat: "ok", octets: 10, sitemaps: 1, ajoutees: 0 },
  dns: { etat: "ok", a: 2, aaaa: 2 },
  connexion: { etat: "ok", tlsMs: 40, headMs: 90, statut: 200 },
  redirections: { httpVersHttps: ok, wwwVersApex: ok, httpWwwVersApex: ok },
  propriete: { etat: "ok", permissionLevel: "siteFullUser" },
};
const cles = (i: InstantaneHote | null) => alertesHote(i, T).map((a) => a.cle);

describe("alertes de l'hôte (R6)", () => {
  it("ne dit rien d'un hôte sain, absent, vieux ou illisible", () => {
    expect(cles(base)).toEqual([]);
    expect(cles(null)).toEqual([]);
    expect(
      cles({ ...base, leJour: "2026-12-10", dns: { etat: "ecart", motif: "aucune_adresse" } }),
    ).toEqual([]);
    expect(
      cles({ ...base, robots: { etat: "indisponible" }, dns: { etat: "indisponible" } }),
    ).toEqual([]);
  });

  it("signale robots, robot bloqué, DNS, redirection, droit perdu et TLS lent", () => {
    const i: InstantaneHote = {
      ...base,
      robots: { etat: "ecart", motifs: ["different", "robot_bloque"], robotsBloques: ["GPTBot"] },
      dns: { etat: "ecart", motif: "aucune_adresse" },
      connexion: { etat: "ok", tlsMs: 4000, headMs: 90, statut: 200 },
      redirections: {
        ...base.redirections,
        httpWwwVersApex: { etat: "ecart", motif: "destination" },
      },
      propriete: { etat: "ecart", motif: "droit_insuffisant" },
    };
    expect(cles(i)).toEqual([
      "hote-robots",
      "hote-robot-bloque",
      "hote-dns",
      "hote-redirection",
      "hote-propriete",
      "hote-tls-lent",
    ]);
    expect(alertesHote(i, T).find((a) => a.cle === "hote-dns")?.grave).toBe(true);
  });
});

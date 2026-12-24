// Le second serveur des essais « Visibilité » est construit avec l'adresse du site réel : il ne doit
// pouvoir ni l'appeler, ni appeler un service payant, ni hériter de l'interrupteur des redirections.
import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

import { envServeurAllume } from "../../e2e/fixtures/visibilite-serveur";

describe("second serveur des essais : hors ligne", () => {
  it("redirections forcées éteintes, même allumées dans l'environnement de la suite", () => {
    const env = envServeurAllume({ SEO_REDIRECTIONS_ENABLED: "true", NODE_ENV: "test" });
    expect(env["SEO_REDIRECTIONS_ENABLED"]).toBe("false");
  });

  it("chaque fichier d'essais garde son propre port, avec la même garde hors ligne", () => {
    const env = envServeurAllume({ NODE_ENV: "test" }, 3199);
    expect(env["PORT"]).toBe("3199");
    expect(env["NODE_OPTIONS"]).toContain("hors-ligne.cjs");
  });

  it("un fetch vers le dehors est refusé avant tout réseau, la machine locale reste permise", () => {
    const env = envServeurAllume({ ...process.env, NODE_OPTIONS: "" });
    const script = `
      const essai = (u) => fetch(u).then(() => "parti", (e) => String(e.cause?.message ?? e.message));
      Promise.all(["https://axion-ia.com/fr", "https://api.anthropic.com/v1/messages", new URL("https://axion-ia.com/"),
        new Request("https://api.openai.com/v1"), "http://127.0.0.1:1/"].map(essai))
        .then((r) => console.log(JSON.stringify(r)));
    `;
    const r = JSON.parse(
      execFileSync(process.execPath, ["-e", script], { env, encoding: "utf8" }),
    ) as string[];
    for (const refus of r.slice(0, 4)) expect(refus).toContain("essais : appel extérieur refusé");
    expect(r[4]).not.toContain("appel extérieur refusé");
  });
});

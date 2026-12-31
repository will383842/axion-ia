// Un lien de désabonnement déjà parti (`/fr/desabonnement?token=…`) doit atteindre la
// route qui lit le jeton. La page, elle, l'ignore.
import { describe, expect, it } from "vitest";

import { reglesDeRedirection } from "@/lib/redirections/regles-next";

const regles = reglesDeRedirection([]).filter((r) => r.destination === "/api/unsubscribe");

describe("anciens liens de désabonnement", () => {
  it("la page avec `token` est renvoyée vers la route, dans les deux langues, sans mémoire", () => {
    expect(regles.map((r) => r.source)).toEqual(
      expect.arrayContaining([
        "/fr/:page(desabonnement|unsubscribe)",
        "/en/:page(desabonnement|unsubscribe)",
      ]),
    );
    for (const r of regles) expect(r).toMatchObject({ statusCode: 307 });
  });
  it("SEULEMENT avec `token` : la page de résultat, sans paramètre, reste servie", () => {
    expect(regles.length).toBeGreaterThan(0);
    for (const r of regles) {
      expect((r as { has?: unknown }).has).toEqual([{ type: "query", key: "token" }]);
    }
  });
});

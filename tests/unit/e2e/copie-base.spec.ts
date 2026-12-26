// @vitest-environment node
import { describe, expect, it } from "vitest";

import { restaurationReussie } from "../../e2e/fixtures/copie-base";

const refus = `pg_restore: error: could not execute query: ERROR:  unrecognized configuration parameter "transaction_timeout"
Command was: SET transaction_timeout = 0;
`;
const bilan = (n: number): string => `pg_restore: warning: errors ignored on restore: ${n}\n`;
const vraie = `pg_restore: error: could not execute query: ERROR:  type "vector" does not exist
Command was: CREATE TABLE public.x (v public.vector);
`;

describe("copie de la base du banc : seul le réglage inconnu du serveur 16 est admis", () => {
  it("client de la même version, ou client récent devant un serveur 16", () => {
    expect(restaurationReussie(0, "")).toBe(true);
    expect(restaurationReussie(1, `${refus}\n${bilan(1)}`)).toBe(true);
  });

  it.each([
    ["une vraie erreur seule", 1, vraie + bilan(1)],
    ["une vraie erreur à côté du refus admis", 1, refus + vraie + bilan(2)],
    ["une vraie erreur avant le refus admis", 1, vraie + refus + bilan(2)],
    ["un bilan qui compte plus d'erreurs", 1, refus + bilan(2)],
    ["un arrêt en cours de copie", 1, refus],
    ["une sortie sans message", 1, ""],
    ["un processus tué", null, refus + bilan(1)],
  ])("refuse : %s", (_nom, code, erreurs) => {
    expect(restaurationReussie(code, erreurs)).toBe(false);
  });
});

/** AUD-L5b-6 : un lot de vérification web doit passer sous la borne par appel. Aucun appel. */
import { describe, expect, it } from "vitest";
import { fraisFixesMaxUsd } from "../../clients/claude-search";
import { PLAFOND_APPEL_USD } from "../blog-claude-plafonds";

describe("borne par appel", () => {
  it("un lot tient sous la borne par appel", () => {
    expect(fraisFixesMaxUsd() + 0.1).toBeLessThan(PLAFOND_APPEL_USD);
  });
});

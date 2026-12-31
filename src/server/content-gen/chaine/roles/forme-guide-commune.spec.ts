/** Guide, how-to et calculateur, chaîne comprise : la page numérote des `<h2>` « Étape n ». */
import { describe, expect, it } from "vitest";
import { CONSIGNE_FORME_GUIDE } from "./strateg-brief";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";
import { consigneFormeCorps } from "../../plan-365/type-du-titre";
import { CONFIGS_PHASE8_POUR_TEST } from "../../generators/v7-phase8-generators";

describe("forme commune des guides", () => {
  it.each(["how_to_x_in_y", "calculator_roi"])("%s demande des <h2> « Étape n »", (type) => {
    expect(CONFIGS_PHASE8_POUR_TEST[type]!.userPromptFocusSection).toContain("<h2>Étape 1 : verbe");
  });

  it("le titre du plan et la chaîne demandent la même forme", () => {
    expect(consigneFormeCorps("guide")).toContain("<h2>Étape 1 : verbe d'action");
    expect(CONSIGNE_FORME_GUIDE).toContain("« Étape 1 : verbe d'action");
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("sauf le « Étape n : »");
  });
});

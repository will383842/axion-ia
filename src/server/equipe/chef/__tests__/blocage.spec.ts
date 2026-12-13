import { describe, expect, it } from "vitest";

import {
  COUT_ETAPE_ESTIME_USD,
  COUT_PAGE_MAX_USD,
  CYCLES_CHEF_MAX,
} from "@/server/equipe/examen/bornes";

import {
  causeDe,
  causeDuMotif,
  coutPageAcceptable,
  etiquetteBlocage,
  motifBlocage,
} from "../blocage";
import { reprisDeConstats } from "../executer";

describe("blocage du chef (lot 6)", () => {
  it("bornes figées : décision de Will (2 cycles, 5 $ par page)", () => {
    expect(CYCLES_CHEF_MAX).toBe(2);
    expect(COUT_PAGE_MAX_USD).toBe(5);
  });

  it("le motif se relit en cause ; une cause inconnue de l'application devient « examen »", () => {
    expect(causeDuMotif(motifBlocage("photo"))).toBe("photo");
    expect(causeDuMotif("prete")).toBeNull();
    expect(causeDuMotif(null)).toBeNull();
    expect(causeDuMotif("bloquee_inconnue")).toBeNull();
    expect(causeDe("indexation")).toBe("indexation");
    expect(causeDe("autre_chose")).toBe("examen");
  });

  it("étiquette de la console", () => {
    expect(etiquetteBlocage("photo")).toBe("Bloquée par l'équipe IA : la photo");
  });

  it("plafond de coût d'une page : l'estimation de la prochaine étape compte", () => {
    expect(coutPageAcceptable(0.4, COUT_ETAPE_ESTIME_USD, COUT_PAGE_MAX_USD)).toBe(true);
    expect(coutPageAcceptable(4, COUT_ETAPE_ESTIME_USD, COUT_PAGE_MAX_USD)).toBe(true);
    expect(coutPageAcceptable(4.1, COUT_ETAPE_ESTIME_USD, COUT_PAGE_MAX_USD)).toBe(false);
  });

  it("constats : valeurs abîmées ramenées à zéro, cycles bornés", () => {
    expect(reprisDeConstats(null)).toEqual({ cycles: 0, coutUsd: 0, repris: false });
    expect(reprisDeConstats({ cyclesDejaFaits: 99, coutDejaUsd: -1, repris: true })).toEqual({
      cycles: CYCLES_CHEF_MAX,
      coutUsd: 0,
      repris: true,
    });
  });
});

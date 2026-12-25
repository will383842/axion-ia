// Les valeurs de `controle` lues par l'affichage (`examen-commission.ts`, recopiées à dessein : ce module est
// atteint par le worker) sont celles que l'équipe ÉCRIT. L'écrivain n'est importé qu'ici, jamais dans le code.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { CONTROLE_EN_EXAMEN as ECRIT_EN_EXAMEN } from "@/server/equipe/demandes/appel-equipe";
import {
  CONTROLE_COHERENT as ECRIT_COHERENT,
  CONTROLE_NON_RETENUE as ECRIT_NON_RETENUE,
} from "@/server/equipe/demandes/examen-appel";

import { CONTROLE_EN_EXAMEN, CONTROLE_MAINTENU, CONTROLE_NON_RETENU } from "../examen-commission";

describe("constantes de l'examen : lecture = écriture", () => {
  it("« en examen » lu est « en examen » écrit", () => {
    expect(CONTROLE_EN_EXAMEN).toBe(ECRIT_EN_EXAMEN);
  });
  it("« maintenu » lu est « cohérent » écrit à la clôture", () => {
    expect(CONTROLE_MAINTENU).toBe(ECRIT_COHERENT);
  });
  it("« non retenu » lu est « non retenue » écrit à la clôture", () => {
    expect(CONTROLE_NON_RETENU).toBe(ECRIT_NON_RETENUE);
  });
});

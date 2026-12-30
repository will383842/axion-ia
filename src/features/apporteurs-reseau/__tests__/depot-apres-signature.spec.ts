// Dossier signé : une identité ou une RC pro refusée se redépose ; le RIB jamais ; rien d'autre.
import { describe, expect, it } from "vitest";

import { piecesDemandees, piecesDeposables } from "../signature-regles";

const piece = (type: "identite" | "rib" | "rc_pro", statut: "conforme" | "a_retransmettre") => ({
  type,
  statut,
});

const deposables = (pieces: ReturnType<typeof piece>[], statut: "signe" | "a_verifier" = "signe") =>
  piecesDeposables(statut, { demandees: piecesDemandees({ statut, pieces }) });

describe("dépôt après la signature", () => {
  it("rien de refusé : les attestations seulement (inchangé)", () => {
    expect(deposables([piece("identite", "conforme"), piece("rc_pro", "conforme")])).toEqual([
      "vigilance",
      "immatriculation",
    ]);
  });

  it("identité et RC pro refusées : redéposables", () => {
    expect(
      deposables([piece("identite", "a_retransmettre"), piece("rc_pro", "a_retransmettre")]),
    ).toEqual(["vigilance", "immatriculation", "identite", "rc_pro"]);
  });

  it("RIB refusé : jamais un dépôt", () => {
    expect(deposables([piece("rib", "a_retransmettre")])).not.toContain("rib");
  });
});

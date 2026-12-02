import { describe, expect, it } from "vitest";

import { blocageKbis, piecesARenvoyer, piecesDeposables } from "../signature-regles";

const p = (type: string, statut: string) => ({ type, statut }) as never;

describe("piecesARenvoyer", () => {
  it("liste les pièces à retransmettre, ordre stable, sans doublon", () => {
    expect(
      piecesARenvoyer({
        pieces: [
          p("rc_pro", "a_retransmettre"),
          p("identite", "a_retransmettre"),
          p("rib", "conforme"),
        ],
        registreIndisponible: false,
      }),
    ).toEqual(["identite", "rc_pro"]);
  });

  it("marqueur sans Kbis : le Kbis est demandé en plus", () => {
    expect(
      piecesARenvoyer({ pieces: [p("identite", "a_retransmettre")], registreIndisponible: true }),
    ).toEqual(["identite", "immatriculation"]);
  });

  it("marqueur, Kbis déposé ou conforme : pas redemandé", () => {
    for (const statut of ["deposee", "conforme"])
      expect(
        piecesARenvoyer({ pieces: [p("immatriculation", statut)], registreIndisponible: true }),
      ).toEqual([]);
  });

  it("Kbis à retransmettre + marqueur : une seule fois", () => {
    expect(
      piecesARenvoyer({
        pieces: [p("immatriculation", "a_retransmettre")],
        registreIndisponible: true,
      }),
    ).toEqual(["immatriculation"]);
  });

  it("sans marqueur ni pièce à retransmettre : rien", () => {
    expect(
      piecesARenvoyer({ pieces: [p("rib", "conforme")], registreIndisponible: false }),
    ).toEqual([]);
  });
});

describe("blocageKbis", () => {
  const MSG =
    "Registre indisponible : contresignature impossible tant que l'extrait Kbis n'est pas reçu et jugé conforme. Cliquez « Demander les pièces ».";
  it("marqueur sans Kbis conforme : message", () => {
    expect(
      blocageKbis({ pieces: [p("immatriculation", "deposee")], registreIndisponible: true }),
    ).toBe(MSG);
  });
  it("Kbis conforme ou pas de marqueur : null", () => {
    expect(
      blocageKbis({ pieces: [p("immatriculation", "conforme")], registreIndisponible: true }),
    ).toBeNull();
    expect(blocageKbis({ pieces: [], registreIndisponible: false })).toBeNull();
  });
});

describe("piecesDeposables à l'état a_verifier", () => {
  it("rien par défaut, les pièces demandées filtrées sinon", () => {
    expect(piecesDeposables("a_verifier")).toEqual([]);
    expect(
      piecesDeposables("a_verifier", ["identite", "immatriculation", "vigilance", "identite"]),
    ).toEqual(["identite", "immatriculation"]);
  });
  it("les autres états sont inchangés", () => {
    expect(piecesDeposables("signe", ["identite"])).toEqual(["vigilance", "immatriculation"]);
    expect(piecesDeposables("modifiable")).toEqual(["identite", "rib", "rc_pro"]);
  });
});

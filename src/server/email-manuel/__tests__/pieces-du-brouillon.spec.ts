// @vitest-environment node
//
// Ce que le composeur liste : toute pièce qui bloquerait l'envoi, pour qu'on puisse la retirer.
import { describe, expect, it, vi } from "vitest";

const findMany = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({ prisma: { emailManuelPieceJointe: { findMany } } }));

import { piecesAEnvoyer, piecesDuBrouillon } from "../pieces-envoi";

const ligne = (id: string, statut: string, antivirus: string | null) => ({
  id,
  nomFichier: `${id}.pdf`,
  tailleOctets: 1,
  statut,
  antivirus,
});

describe("pièces du brouillon", () => {
  it("rend aussi les pièces en attente ou en contrôle, marquées « pas prêtes »", async () => {
    findMany.mockResolvedValue([
      ligne("a", "acceptee", "sain"),
      ligne("b", "attendue", null),
      ligne("c", "controle", null),
    ]);
    const rendues = await piecesDuBrouillon("e1");
    expect(rendues.map((p) => [p.id, p.prete])).toEqual([
      ["a", true],
      ["b", false],
      ["c", false],
    ]);
    // Les mêmes statuts que l'envoi : rien ne peut le bloquer sans être listé.
    await piecesAEnvoyer("e1");
    expect(findMany.mock.calls[0]![0].where).toEqual(findMany.mock.calls[1]![0].where);
  });
});

/** Les textes affichés avant une contresignature sont ceux de la version scellée, sans copie. */
import { describe, expect, it } from "vitest";

import { mentionContresignature, mentionContresignatureLot } from "./mention-contresignature";
import { mentionCompleteDocument } from "./mentions-document";

const ORG = "Organisme Essai";

describe("mentionContresignature", () => {
  it("le texte de la partie « organisme », dans la version courante", () => {
    const m = mentionContresignature({ type: "convention", numero: "AXI-DOC-1" }, ORG);
    expect(m).toEqual({
      version: "doc-v4",
      textes: mentionCompleteDocument(
        "axionia",
        { pieceLibelle: "convention de formation", pieceNumero: "AXI-DOC-1", organisme: ORG },
        true,
      ),
    });
    expect(m?.textes[0]).toMatch(/^Pour Organisme Essai, j'accepte .* et je la conclus\.$/);
  });

  it("un devis se désigne par son propre numéro", () => {
    const m = mentionContresignature(
      { type: "devis", numero: "AXI-DOC-2", numeroDevis: "AXI-DEV-2" },
      ORG,
    );
    expect(m?.textes[0]).toContain("le devis n° AXI-DEV-2");
  });

  it("pièce que l'organisme ne signe pas, ou qui ne se signe pas : aucune mention", () => {
    expect(mentionContresignature({ type: "autorisation_captation", numero: "1" }, ORG)).toBeNull();
    expect(mentionContresignature({ type: "facture", numero: "1" }, ORG)).toBeNull();
  });
});

describe("mentionContresignatureLot", () => {
  it("l'attestation de chaque pièce, puis les textes communs une seule fois", () => {
    const pieces = [
      { type: "convention", numero: "AXI-DOC-1" },
      { type: "lettre_mission", numero: "AXI-DOC-2" },
    ];
    const [a, b] = pieces.map((p) => mentionContresignature(p, ORG)!);
    expect(mentionContresignatureLot(pieces, ORG)).toEqual({
      version: "doc-v4",
      textes: [a!.textes[0], b!.textes[0], ...a!.textes.slice(1)],
    });
  });

  it("lot vide : aucune mention", () => {
    expect(mentionContresignatureLot([], ORG)).toBeNull();
  });
});

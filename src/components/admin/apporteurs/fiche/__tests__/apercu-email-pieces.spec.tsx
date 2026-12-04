import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));

import { ApercuEmail, type EmailApercu } from "../ApercuEmail";

const base = {
  sujet: "Votre contrat",
  html: "",
  destinataire: "a@b.fr",
  apercu: {} as EmailApercu["apercu"],
};

describe("aperçu d'e-mail : « Ce qui part avec cet e-mail »", () => {
  it("affiche chaque pièce, sa taille et le repère rouge d'une annexe absente", () => {
    render(
      <ApercuEmail
        email={{
          ...base,
          pieces: {
            pieces: [
              {
                nom: "Contrat signé des deux parties",
                fichier: "c.pdf",
                taille: null,
                etat: "partira",
              },
              { nom: "Livret", fichier: "l.pdf", taille: 1_572_864, etat: "partira" },
              {
                nom: "Fiche Loi IA",
                fichier: "f.pdf",
                taille: null,
                etat: "absente",
                precision: "absente du stockage : ne partira pas",
              },
            ],
          },
        }}
        libelleEnvoyer="Envoyer"
        occupe={false}
        onEnvoyer={() => undefined}
        onAnnuler={() => undefined}
      />,
    );
    expect(screen.getByText("Ce qui part avec cet e-mail")).toBeInTheDocument();
    expect(screen.getByText("Livret")).toBeInTheDocument();
    expect(screen.getByText(/1,5 Mo/)).toBeInTheDocument();
    expect(screen.getByText("absente du stockage : ne partira pas")).toBeInTheDocument();
    const absente = screen.getByText("Fiche Loi IA").closest("li");
    expect(absente?.getAttribute("data-etat")).toBe("absente");
  });

  it("sans pièce : « Aucune pièce jointe. »", () => {
    render(
      <ApercuEmail
        email={{ ...base, pieces: { pieces: [] } }}
        libelleEnvoyer="Envoyer"
        occupe={false}
        onEnvoyer={() => undefined}
        onAnnuler={() => undefined}
      />,
    );
    expect(screen.getByText("Aucune pièce jointe.")).toBeInTheDocument();
  });
});

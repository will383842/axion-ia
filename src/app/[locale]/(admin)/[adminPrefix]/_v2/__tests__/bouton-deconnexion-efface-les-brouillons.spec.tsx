/**
 * Les deux boutons « Déconnexion » de la console effacent les brouillons de réponse du
 * navigateur (relecture PR 3580, N4) : celui de la barre latérale et celui du tableau de bord.
 */
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { BoutonDeconnexion } from "../BoutonDeconnexion";

afterEach(cleanup);

describe("bouton « Déconnexion » du tableau de bord", () => {
  it("efface tous les brouillons avant de se déconnecter, et seulement eux", () => {
    window.localStorage.setItem("reponse-brouillon:a", "{}");
    window.localStorage.setItem("reponse-brouillon:b", "{}");
    window.localStorage.setItem("autre-cle", "garde");
    render(<BoutonDeconnexion logoutAction={async () => {}} />);
    fireEvent.submit(screen.getByRole("button", { name: "Déconnexion" }).closest("form")!);
    expect(window.localStorage.getItem("reponse-brouillon:a")).toBeNull();
    expect(window.localStorage.getItem("reponse-brouillon:b")).toBeNull();
    expect(window.localStorage.getItem("autre-cle")).toBe("garde");
  });

  it("le tableau de bord et la barre latérale passent tous deux par l'effacement", () => {
    const tableau = readFileSync(resolve(__dirname, "../DashboardV2.tsx"), "utf8");
    expect(tableau).toContain("<BoutonDeconnexion");
    expect(tableau).not.toContain("<form action={logoutAction}");
    const barre = readFileSync(
      resolve(process.cwd(), "src/components/admin/ui/AdminSidebarNav.tsx"),
      "utf8",
    );
    expect(barre).toContain("onSubmit={effacerTousLesBrouillons}");
  });
});

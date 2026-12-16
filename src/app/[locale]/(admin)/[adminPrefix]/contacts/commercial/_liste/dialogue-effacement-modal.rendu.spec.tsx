// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { DialogEffacementCandidats } from "./DialogEffacementCandidats";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
});

describe("DialogEffacementCandidats — rendu modal", () => {
  it("est rendu dans <body> (portail), hors de son parent, et ouvert par showModal", () => {
    const racine = document.createElement("div");
    racine.className = "admin-layout-v2";
    document.body.appendChild(racine);
    const { container } = render(
      <table>
        <tbody>
          <tr>
            <td>
              <DialogEffacementCandidats
                open
                onOpenChange={() => undefined}
                titre="Supprimer définitivement 2 fiches ?"
                onConfirm={async () => null}
              />
            </td>
          </tr>
        </tbody>
      </table>,
      { container: racine.appendChild(document.createElement("div")) },
    );
    const dialogue = screen.getByRole("dialog", { hidden: true });
    expect(container.contains(dialogue)).toBe(false);
    // Dans la racine de la console (jetons `--*-admin-*` définis), pas sur <body> (boîte sans fond).
    expect(dialogue.parentElement).toBe(racine);
    expect(dialogue.closest(".admin-layout-v2")).not.toBeNull();
    expect(dialogue.className).toContain("admin-confirm-modal");
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();
  });
});

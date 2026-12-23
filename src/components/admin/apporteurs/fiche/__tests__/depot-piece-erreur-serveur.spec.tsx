import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ depot: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  deposerPieceAdminAction: (fd: unknown) => h.depot(fd),
}));

import { DeposerPieceAdmin } from "../DeposerPieceAdmin";

afterEach(() => vi.unstubAllGlobals());
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

async function deposer() {
  const u = userEvent.setup();
  const { container } = render(
    <DeposerPieceAdmin apporteurId={ID} cible={{ type: "rib" }} typeFige="rib" />,
  );
  const champ = container.querySelectorAll('input[type="file"]')[1] as HTMLInputElement;
  await u.upload(champ, new File(["x"], "rib.pdf", { type: "application/pdf" }));
}

describe("DeposerPieceAdmin : le message dit la vraie cause", () => {
  it("erreur du serveur (en ligne) : pas « Connexion perdue », pas de détail", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    h.depot.mockRejectedValue(new Error("détail technique secret"));
    await deposer();
    const m = await screen.findByRole("alert");
    expect(m).not.toHaveTextContent(/connexion perdue/i);
    expect(m).not.toHaveTextContent(/secret/);
    expect(m).toHaveTextContent(/serveur/i);
  });

  it("hors ligne : « Connexion perdue » reste dit, car c'est vrai", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    h.depot.mockRejectedValue(new TypeError("Failed to fetch"));
    await deposer();
    expect(await screen.findByRole("alert")).toHaveTextContent(/connexion/i);
  });
});

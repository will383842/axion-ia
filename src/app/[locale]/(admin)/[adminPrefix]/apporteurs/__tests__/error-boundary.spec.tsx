import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/observability/sentry-client-lazy", () => ({
  capturerErreurDeFrontiere: vi.fn(async () => undefined),
}));

import ErreurApporteurs from "../error";

describe("apporteurs/error.tsx", () => {
  it("message exact en français, sans le détail de l'erreur, avec « Réessayer »", () => {
    const reset = vi.fn();
    render(
      <ErreurApporteurs
        error={Object.assign(new Error("secret SQL"), { digest: "d1" })}
        reset={reset}
      />,
    );
    expect(screen.getByRole("heading", { name: /apporteurs/i })).toBeInTheDocument();
    expect(screen.queryByText(/secret SQL/)).toBeNull();
    expect(screen.queryByText(/connexion perdue/i)).toBeNull();
    screen.getByRole("button", { name: "Réessayer" }).click();
    expect(reset).toHaveBeenCalled();
  });
});

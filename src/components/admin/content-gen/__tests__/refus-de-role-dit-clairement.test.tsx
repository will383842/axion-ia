// @vitest-environment jsdom
// Défaut relevé à l'écran : un lecteur tombait sur « Une erreur est survenue… incident signalé ».
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const capture = vi.fn();
vi.mock("@/lib/observability/sentry-client-lazy", () => ({
  capturerErreurDeFrontiere: (...a: unknown[]) => capture(...a),
}));
vi.mock("next/navigation", () => ({ useParams: () => ({ adminPrefix: "pfx" }) }));
vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "u1", email: "l@test.local", role: "reader" } }),
}));

import Frontiere from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/error";
import { requireAdmin } from "@/server/actions/content-gen/_auth";

describe("refus de rôle dans le générateur", () => {
  it("le serveur marque le refus, l'écran le dit sans le signaler comme panne", async () => {
    const erreur = (await requireAdmin().catch((e: unknown) => e)) as Error & { digest?: string };
    expect(erreur.message).toBe("forbidden");

    render(<Frontiere error={erreur} reset={() => {}} />);

    expect(screen.getByText("Cet écran ne vous est pas ouvert")).toBeTruthy();
    expect(screen.getByText(/réservée aux éditeurs et aux administrateurs/)).toBeTruthy();
    expect(screen.queryByText("Une erreur est survenue dans la console")).toBeNull();
    expect(capture).not.toHaveBeenCalled();
  });

  it("une vraie panne reste signalée", () => {
    render(<Frontiere error={new Error("panne")} reset={() => {}} />);
    expect(screen.getByText("Une erreur est survenue dans la console")).toBeTruthy();
    expect(capture).toHaveBeenCalledOnce();
  });
});

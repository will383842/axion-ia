import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { AuditCapabilitiesDialog } from "@/components/services/audit/AuditCapabilitiesDialog";
import { AuditMethodologyDialog } from "@/components/services/audit/AuditMethodologyDialog";

afterEach(cleanup);

const CAS = [
  [
    "AuditMethodologyDialog",
    AuditMethodologyDialog,
    "Voir la méthodologie détaillée",
    /en 8 étapes/,
  ],
  [
    "AuditCapabilitiesDialog",
    AuditCapabilitiesDialog,
    "Voir tout ce que l'IA peut",
    /Tout ce que l'IA peut/,
  ],
] as const;

describe.each(CAS)("%s", (nom, Fenetre, bouton, titre) => {
  it("ouvre son contenu au clic, et le referme avec Échap", async () => {
    render(<Fenetre isFr />);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: new RegExp(bouton) }));
    const fenetre = await screen.findByRole("dialog", { name: titre }, { timeout: 5000 });

    fireEvent.keyDown(fenetre, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("n'importe son contenu qu'à la demande", () => {
    const source = readFileSync(
      join(process.cwd(), "src/components/services/audit", `${nom}.tsx`),
      "utf8",
    );
    expect(source).not.toMatch(/^import .*Contenu/m);
    expect(source).toMatch(/import\("\.\/\w+Contenu"\)/);
  });
});

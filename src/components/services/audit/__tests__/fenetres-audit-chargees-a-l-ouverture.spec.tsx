import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuditCapabilitiesDialog } from "@/components/services/audit/AuditCapabilitiesDialog";
import { AuditMethodologyDialog } from "@/components/services/audit/AuditMethodologyDialog";
import { CorpsDiffere } from "@/components/services/audit/CorpsDiffere";

afterEach(cleanup);

const CAS = [
  ["AuditMethodologyDialog", AuditMethodologyDialog, "Voir la méthodologie détaillée", 8],
  ["AuditCapabilitiesDialog", AuditCapabilitiesDialog, "Voir tout ce que l'IA peut", 3],
] as const;

describe.each(CAS)("%s", (nom, Fenetre, bouton, titresAuMoins) => {
  it("s'ouvre dès le clic, puis reçoit son contenu, et se referme avec Échap", async () => {
    render(<Fenetre isFr />);
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: new RegExp(bouton) }));
    const fenetre = screen.getByRole("dialog");

    const titres = await screen.findAllByRole("heading", { level: 3 }, { timeout: 5000 });
    expect(titres.length).toBeGreaterThanOrEqual(titresAuMoins);

    fireEvent.keyDown(fenetre, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("n'importe son contenu qu'à la demande", () => {
    const source = readFileSync(
      join(process.cwd(), "src/components/services/audit", `${nom}.tsx`),
      "utf8",
    );
    expect(source).not.toMatch(/from "[^"]*Contenu"/);
    expect(source).toMatch(/import\("\.\/\w+Contenu"\)/);
  });
});

describe("CorpsDiffere", () => {
  it("dit l'échec dans la fenêtre et permet de réessayer", async () => {
    const charger = vi
      .fn<() => Promise<() => React.ReactElement>>()
      .mockRejectedValueOnce(new Error("réseau coupé"))
      .mockResolvedValueOnce(() => <p>Contenu arrivé</p>);
    render(<CorpsDiffere isFr charger={charger} />);

    fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));

    expect(await screen.findByText("Contenu arrivé")).toBeTruthy();
    expect(charger).toHaveBeenCalledTimes(2);
  });

  it("après un second échec (site mis à jour entre-temps), propose de recharger la page", async () => {
    const charger = vi
      .fn<() => Promise<() => React.ReactElement>>()
      .mockRejectedValue(new Error("fichier disparu"));
    render(<CorpsDiffere isFr charger={charger} />);

    fireEvent.click(await screen.findByRole("button", { name: "Réessayer" }));

    expect(await screen.findByText(/Rechargez la page/)).toBeTruthy();
  });

  it("à la réouverture, le contenu déjà reçu s'affiche tout de suite", async () => {
    function ContenuArrive() {
      return <p>Contenu arrivé</p>;
    }
    const charger = async () => ContenuArrive;
    const { unmount } = render(<CorpsDiffere isFr charger={charger} />);
    await screen.findByText("Contenu arrivé");
    unmount();

    render(<CorpsDiffere isFr charger={charger} />);
    expect(screen.getByText("Contenu arrivé")).toBeTruthy();
    expect(screen.queryByText("Chargement…")).toBeNull();
  });
});

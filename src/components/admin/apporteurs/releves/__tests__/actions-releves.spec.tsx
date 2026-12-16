/** Lot 8 — chaque bouton des relevés appelle bien son action serveur, avec les bons champs. */
import { render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  preparer: vi.fn(),
  recalculer: vi.fn(),
  ecarter: vi.fn(),
  retablir: vi.fn(),
  envoyerTous: vi.fn(),
  renvoyer: vi.fn(),
  rectificatif: vi.fn(),
  relais: (f: (fd: FormData) => unknown) => async (_e: unknown, fd: FormData) => f(fd),
}));

vi.mock("@/features/apporteurs-reseau/releve-mensuel/actions-preparation", () => ({
  preparerRelevesAction: h.relais((fd) => h.preparer(fd)),
  recalculerReleveAction: h.relais((fd) => h.recalculer(fd)),
  ecarterReleveAction: h.relais((fd) => h.ecarter(fd)),
  retablirReleveAction: h.relais((fd) => h.retablir(fd)),
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/actions-envoi", () => ({
  envoyerATousAction: h.relais((fd) => h.envoyerTous(fd)),
  renvoyerEchecsAction: h.relais((fd) => h.renvoyer(fd)),
  envoyerRectificatifAction: h.relais((fd) => h.rectificatif(fd)),
}));

import { ActionsLigneReleve, BoutonPreparer } from "../ActionsPreparation";
import { BoutonEnvoyerATous } from "../BoutonEnvoyerATous";

const champ = (fd: FormData, k: string) => fd.get(k);

beforeEach(() => {
  vi.clearAllMocks();
  for (const [k, m] of Object.entries(h))
    if (k !== "relais")
      (m as ReturnType<typeof vi.fn>).mockResolvedValue({ etat: "ok", message: "Fait." });
});

describe("Relevés — boutons reliés à leur action", () => {
  it("Préparer appelle preparerRelevesAction avec la période", async () => {
    render(<BoutonPreparer periode="2026-10" libelleMois="octobre 2026" />);
    await userEvent.click(screen.getByRole("button", { name: /Préparer les relevés/ }));
    await waitFor(() => expect(h.preparer).toHaveBeenCalledTimes(1));
    expect(champ(h.preparer.mock.calls[0]![0], "periode")).toBe("2026-10");
  });

  it("Envoyer à tout le monde appelle envoyerATousAction avec la confirmation saisie", async () => {
    render(
      <BoutonEnvoyerATous
        periode="2026-10"
        libelleMois="octobre 2026"
        aEnvoyer={2}
        dejaEnvoyes={0}
        echecs={0}
        bloque={false}
        toutEnvoyeLe={null}
      />,
    );
    await userEvent.type(screen.getByLabelText(/Saisir 2026-10 pour confirmer/), "2026-10");
    await userEvent.click(
      screen.getByRole("button", { name: /Envoyer les relevés à tout le monde/ }),
    );
    await waitFor(() => expect(h.envoyerTous).toHaveBeenCalledTimes(1));
    const fd = h.envoyerTous.mock.calls[0]![0];
    expect(champ(fd, "periode")).toBe("2026-10");
    expect(champ(fd, "confirmation")).toBe("2026-10");
  });

  it("Renvoyer les échecs appelle renvoyerEchecsAction", async () => {
    render(
      <BoutonEnvoyerATous
        periode="2026-10"
        libelleMois="octobre 2026"
        aEnvoyer={0}
        dejaEnvoyes={1}
        echecs={1}
        bloque={false}
        toutEnvoyeLe={null}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Renvoyer les échecs" }));
    await waitFor(() => expect(h.renvoyer).toHaveBeenCalledTimes(1));
    expect(champ(h.renvoyer.mock.calls[0]![0], "periode")).toBe("2026-10");
  });

  it("une fois tout parti, un message d'état (role=status) remplace le bouton désactivé", () => {
    render(
      <BoutonEnvoyerATous
        periode="2026-10"
        libelleMois="octobre 2026"
        aEnvoyer={0}
        dejaEnvoyes={2}
        echecs={0}
        bloque={false}
        toutEnvoyeLe="03/11/2026 10:00"
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("sont partis le 03/11/2026");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("Recalculer, Écarter (avec motif), Rétablir et Rectificatif appellent leur action", async () => {
    const u = userEvent.setup();
    const { unmount } = render(
      <ActionsLigneReleve id="r1" periode="2026-10" statut="prepare" rang={0} jamaisPris />,
    );
    await u.click(screen.getByRole("button", { name: "Recalculer" }));
    await waitFor(() => expect(h.recalculer).toHaveBeenCalledTimes(1));
    expect(champ(h.recalculer.mock.calls[0]![0], "id")).toBe("r1");
    await u.type(screen.getByLabelText("Motif de l'écart"), "Doublon");
    await u.click(screen.getByRole("button", { name: "Écarter" }));
    await waitFor(() => expect(h.ecarter).toHaveBeenCalledTimes(1));
    expect(champ(h.ecarter.mock.calls[0]![0], "motif")).toBe("Doublon");
    unmount();

    const b = render(
      <ActionsLigneReleve id="r2" periode="2026-10" statut="ecarte" rang={0} jamaisPris />,
    );
    await u.click(screen.getByRole("button", { name: "Rétablir" }));
    await waitFor(() => expect(h.retablir).toHaveBeenCalledTimes(1));
    b.unmount();

    render(<ActionsLigneReleve id="r3" periode="2026-10" statut="echec" rang={1} />);
    await u.type(screen.getByLabelText(/pour confirmer l'envoi du rectificatif/), "2026-10");
    await u.click(screen.getByRole("button", { name: "Envoyer ce rectificatif" }));
    await waitFor(() => expect(h.rectificatif).toHaveBeenCalledTimes(1));
    expect(champ(h.rectificatif.mock.calls[0]![0], "id")).toBe("r3");
  });

  it("le graphique n'emploie plus le bleu", async () => {
    const { SerieDouzeMois } = await import("../SerieDouzeMois");
    const { container } = render(
      <SerieDouzeMois
        points={[{ periode: "2026-10", facturesHtCents: 100, source: "releves" } as never]}
      />,
    );
    expect(container.innerHTML).not.toContain("admin-info");
    expect(container.innerHTML).toContain("admin-accent");
    expect(container.textContent).not.toMatch(/Bleu/);
  });
});

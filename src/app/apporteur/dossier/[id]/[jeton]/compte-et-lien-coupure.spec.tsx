/**
 * AU14 : « Mon compte bancaire » et les liens reçus par e-mail. Une action qui LÈVE (réseau coupé,
 * panne) laisse l'écran en place avec un message, et ne déclare jamais mort un lien encore valable.
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ demander: vi.fn(), annuler: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("./actions-compte", () => ({
  demanderChangementCompteAction: h.demander,
  annulerChangementCompteAction: h.annuler,
}));

import { MESSAGE_ERREUR_SERVEUR, MESSAGE_HORS_LIGNE } from "@/features/apporteurs-reseau/appel-sur";

import { FormulaireLien } from "../../compte/[demande]/[signature]/FormulaireLien";
import { MonCompteBancaire } from "./MonCompteBancaire";
import { TEXTES_COMPTE as T } from "./textes-compte";

beforeEach(() => vi.clearAllMocks());
afterEach(() => vi.unstubAllGlobals());
const enLigne = (onLine: boolean) => vi.stubGlobal("navigator", { ...navigator, onLine });
const panne = () => new Error("détail technique secret");

describe("Mon compte bancaire", () => {
  it.each([
    ["coupure", () => h.demander.mockRejectedValue(panne()), MESSAGE_ERREUR_SERVEUR],
    [
      "refus du serveur",
      () => h.demander.mockResolvedValue({ ok: false, message: "IBAN refusé." }),
      "IBAN refusé.",
    ],
  ])(
    "demande, %s : ça se dit, l'IBAN et le RIB restent saisis",
    async (_cas, preparer, message) => {
      enLigne(true);
      preparer();
      const u = userEvent.setup();
      const { container } = render(
        <MonCompteBancaire
          id="i"
          jeton="j"
          vue={{ etat: "normal", fin4: "1234", demandeId: null }}
        />,
      );
      await u.click(screen.getByRole("button", { name: T.changer }));
      await u.type(screen.getByLabelText(T.formIban), "FR00");
      const rib = container.querySelector<HTMLInputElement>('input[type="file"]')!;
      await u.upload(rib, new File(["x"], "rib.pdf", { type: "application/pdf" }));
      // jsdom ne reconnaît pas le fichier déposé dans un champ obligatoire : on envoie le formulaire même.
      fireEvent.submit(container.querySelector("form")!);
      expect(await screen.findByRole("alert")).toHaveTextContent(message);
      await waitFor(() => expect(screen.getByRole("button", { name: T.envoyer })).toBeEnabled());
      expect(screen.getByLabelText(T.formIban)).toHaveValue("FR00");
      expect(rib.files).toHaveLength(1);
      expect(container.textContent).not.toContain("secret");
      expect(h.refresh).not.toHaveBeenCalled();
    },
  );

  it("annulation hors ligne : « Connexion perdue », rien n'est annoncé comme annulé", async () => {
    enLigne(false);
    h.annuler.mockRejectedValue(panne());
    const u = userEvent.setup();
    render(
      <MonCompteBancaire
        id="i"
        jeton="j"
        vue={{ etat: "a-confirmer", fin4: "1234", demandeId: "d" }}
      />,
    );
    await u.click(screen.getByRole("button", { name: T.annuler }));
    expect(await screen.findByRole("alert")).toHaveTextContent(MESSAGE_HORS_LIGNE);
    expect(h.refresh).not.toHaveBeenCalled();
  });
});

describe("Lien reçu par e-mail", () => {
  const rendre = (action: (fd: FormData) => Promise<{ ok: true } | { ok: false }>) =>
    render(<FormulaireLien action={action} demande="d" signature="s" libelle="Oui" fait="Fait." />);

  it("panne : on invite à réessayer, le lien n'est PAS déclaré mort, et le second essai passe", async () => {
    enLigne(true);
    const action = vi.fn().mockRejectedValueOnce(panne()).mockResolvedValueOnce({ ok: true });
    const u = userEvent.setup();
    rendre(action);
    await u.click(screen.getByRole("button", { name: "Oui" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(MESSAGE_ERREUR_SERVEUR);
    expect(screen.queryByText(T.lienMort)).toBeNull();
    await u.click(screen.getByRole("button", { name: "Oui" }));
    expect(await screen.findByText("Fait.")).toBeInTheDocument();
  });

  it("refus normal : le lien est bien dit mort (inchangé)", async () => {
    const u = userEvent.setup();
    rendre(async () => ({ ok: false }));
    await u.click(screen.getByRole("button", { name: "Oui" }));
    expect(await screen.findByText(T.lienMort)).toBeInTheDocument();
  });
});

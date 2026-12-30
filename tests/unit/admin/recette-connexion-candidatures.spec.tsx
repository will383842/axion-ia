/**
 * Défauts vus à la recette de la console : connexion et candidatures (G2 à G6, D1).
 * La mise en page (G4, D1) se constate au navigateur ; ce fichier tient la structure qui la porte.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ signIn: vi.fn() }));
vi.mock("@/features/admin-auth/actions", () => ({ signInAction: m.signIn }));

import { LoginForm } from "@/app/[locale]/(admin)/[adminPrefix]/login/LoginForm";
import { PhotoApercu } from "@/app/[locale]/(admin)/[adminPrefix]/contacts/candidatures/[id]/PhotoApercu";
import { refusOuverture } from "@/server/careers/refus-ouverture";
import { motifPourLeCandidat } from "@/lib/careers/videos";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("connexion : les saisies restent à l'écran du second code", () => {
  it("garde e-mail et mot de passe, sans les écrire ailleurs", async () => {
    m.signIn.mockResolvedValue({ ok: false, error: "Code 2FA requis.", requires2FA: true });
    const local = vi.spyOn(Storage.prototype, "setItem");
    const { container } = render(<LoginForm />);
    const email = screen.getByLabelText("Email") as HTMLInputElement;
    const mdp = screen.getByLabelText("Mot de passe") as HTMLInputElement;
    fireEvent.change(email, { target: { value: "essai@exemple-fictif.fr" } });
    fireEvent.change(mdp, { target: { value: "mot-de-passe-fictif" } });
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
    await screen.findByLabelText("Code 2FA (6 chiffres)");
    expect(email.value).toBe("essai@exemple-fictif.fr");
    expect(mdp.value).toBe("mot-de-passe-fictif");
    expect(local).not.toHaveBeenCalled();
    expect(window.location.href).not.toContain("fictif");
    local.mockRestore();
  });
});

describe("connexion : le mot de passe ne s'efface pas et ne reste pas à découvert", () => {
  const champs = () => ({
    email: screen.getByLabelText("Email") as HTMLInputElement,
    mdp: screen.getByLabelText("Mot de passe") as HTMLInputElement,
  });
  const envoyer = async (container: HTMLElement) => {
    await act(async () => {
      fireEvent.submit(container.querySelector("form")!);
    });
  };

  it("une saisie faite sans que React l'ait vue survit à « Afficher »", () => {
    render(<LoginForm />);
    const { email, mdp } = champs();
    // Gestionnaire de mots de passe, ou frappe avant la fin du chargement : aucun événement.
    email.value = "essai@exemple-fictif.fr";
    mdp.value = "mot-de-passe-fictif";
    fireEvent.click(screen.getByRole("button", { name: "Afficher le mot de passe" }));
    expect(email.value).toBe("essai@exemple-fictif.fr");
    expect(mdp.value).toBe("mot-de-passe-fictif");
  });

  it("à l'envoi : masqué de nouveau, jamais écrit dans la page, code refusé vidé", async () => {
    m.signIn.mockReset();
    m.signIn.mockResolvedValue({ ok: false, error: "Code 2FA requis.", requires2FA: true });
    const { container } = render(<LoginForm />);
    const { email, mdp } = champs();
    fireEvent.change(email, { target: { value: "essai@exemple-fictif.fr" } });
    fireEvent.change(mdp, { target: { value: "mot-de-passe-fictif" } });
    fireEvent.click(screen.getByRole("button", { name: "Afficher le mot de passe" }));
    await envoyer(container);
    const code = (await screen.findByLabelText("Code 2FA (6 chiffres)")) as HTMLInputElement;
    expect(mdp.type).toBe("password");
    expect(mdp.getAttribute("value")).toBeNull();
    expect(mdp.value).toBe("mot-de-passe-fictif");

    m.signIn.mockResolvedValue({ ok: false, error: "Code refusé.", requires2FA: true });
    fireEvent.change(code, { target: { value: "000000" } });
    await envoyer(container);
    await screen.findByText("Code refusé.");
    const envoye = m.signIn.mock.calls.at(-1)![1] as FormData;
    expect(envoye.get("password")).toBe("mot-de-passe-fictif");
    expect(envoye.get("totp")).toBe("000000");
    expect(code.value).toBe("");
    expect(mdp.value).toBe("mot-de-passe-fictif");
  });
});

describe("refus de l'antivirus : une page lisible au téléphone", () => {
  it.each([
    ["infecte", 409, "L'antivirus a refusé ce fichier"],
    ["muet", 503, "réessayez dans quelques minutes"],
  ] as const)("%s : page HTML adaptée, code %i", async (etat, code, phrase) => {
    const r = refusOuverture(etat);
    expect(r.status).toBe(code);
    expect(r.headers.get("Content-Type")).toBe("text/html; charset=utf-8");
    expect(r.headers.get("Cache-Control")).toBe("private, no-store");
    expect(r.headers.get("X-Content-Type-Options")).toBe("nosniff");
    const html = await r.text();
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain('name="viewport" content="width=device-width, initial-scale=1"');
    expect(html).toContain(phrase);
    expect(html).not.toContain("<script");
  });
});

describe("photo refusée : une explication à la place de l'image cassée", () => {
  it("si l'image échoue, la phrase remplace l'image", async () => {
    const { container } = render(<PhotoApercu href="/x/photo" alt="Photo de candidature" />);
    fireEvent.error(container.querySelector("img")!);
    await waitFor(() => expect(container.querySelector("img")).toBeNull());
    expect(screen.getByText("Photo non affichée : ouvrez-la pour voir pourquoi.")).toBeTruthy();
  });
});

describe("vidéo refusée : le motif sans nom technique", () => {
  it("retire le nom de la signature", () => {
    expect(motifPourLeCandidat("Refusée par l'antivirus (Essai-Signature (x)).")).toBe(
      "Refusée par l'antivirus : choisissez un autre fichier.",
    );
  });
  it("laisse les autres motifs tels quels", () => {
    const motif = "Ce fichier n'est pas une vidéo MP4, MOV ou WebM.";
    expect(motifPourLeCandidat(motif)).toBe(motif);
    expect(motifPourLeCandidat(null)).toBeNull();
  });

  it("le motif est écrit sous la ligne, pas seulement au survol", async () => {
    vi.stubGlobal("fetch", async () =>
      Response.json({
        ok: true,
        videos: [
          {
            id: "v1",
            nomOriginal: "montage.mp4",
            taille: 1000,
            octetsRecus: 1000,
            statut: "rejetee",
            motifRejet: "Refusée par l'antivirus : choisissez un autre fichier.",
          },
        ],
      }),
    );
    const { DeposerVideos } = await import("@/components/forms/DeposerVideos");
    render(<DeposerVideos jeton="jeton-fictif" />);
    expect(
      await screen.findByText("Refusée par l'antivirus : choisissez un autre fichier."),
    ).toBeTruthy();
  });
});

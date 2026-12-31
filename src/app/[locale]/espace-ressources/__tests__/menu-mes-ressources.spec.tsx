// « Mes ressources » demande une session de la console : l'entrée n'apparaît qu'à qui l'a.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ auth: vi.fn(), nouvelle: vi.fn() }));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("@/lib/refonte/choix", () => ({ pageNouvelle: m.nouvelle }));
vi.mock("@/server/ressources/guard", () => ({
  requireRecipient: async () => ({ recipientId: "r1", email: "a@exemple-fictif.fr", nom: null }),
}));
vi.mock("@/server/ressources/queries", () => ({ listDocumentsForRecipientEmail: async () => [] }));
vi.mock("@/components/espace-ressources/RessourcesLogoutButton", () => ({
  RessourcesLogoutButton: () => <button type="button">Quitter</button>,
}));

import { MesRessources2027 } from "@/app/[locale]/mes-ressources/_v2027/MesRessources";

import RessourcesPage from "../page";

const LIEN = 'href="/fr/mes-ressources"';
const rendre = async () => renderToStaticMarkup(await RessourcesPage());

describe("menu de l'espace ressources", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    m.nouvelle.mockResolvedValue(true);
  });

  it("connexion par e-mail seule : pas d'entrée « Mes ressources »", async () => {
    m.auth.mockResolvedValue(null);
    const html = await rendre();
    expect(html).not.toContain(LIEN);
    expect(html).toContain('href="/fr/espace-ressources"');
  });

  it("session de la console : les deux entrées", async () => {
    m.auth.mockResolvedValue({ user: { email: "a@exemple-fictif.fr" } });
    const html = await rendre();
    expect(html).toContain(LIEN);
    expect(html).toContain('href="/fr/espace-ressources"');
  });

  it("lecture de la session en panne : la page s'affiche, sans l'entrée", async () => {
    m.auth.mockRejectedValue(new Error("base injoignable"));
    expect(await rendre()).not.toContain(LIEN);
  });

  it("ancien habillage : aucun lien vers « Mes ressources »", async () => {
    m.nouvelle.mockResolvedValue(false);
    m.auth.mockResolvedValue({ user: { email: "a@exemple-fictif.fr" } });
    expect(await rendre()).not.toContain(LIEN);
  });

  it("sur « Mes ressources », l'entrée reste et est marquée courante", () => {
    const html = renderToStaticMarkup(<MesRessources2027 personne={null} ressources={[]} />);
    // REFONTE-519 : l'entrée porte un picto, et le menu existe en barre latérale et en onglets : une seule courante
    // de chaque côté, et c'est « Mes ressources ».
    const courantes = [...html.matchAll(/<a[^>]*aria-current="page"[^>]*>([\s\S]*?)<\/a>/g)].map(
      (m) => m[1]!.replace(/<[^>]+>/g, ""),
    );
    expect(courantes).toEqual(["Mes ressources", "Mes ressources"]);
  });
});

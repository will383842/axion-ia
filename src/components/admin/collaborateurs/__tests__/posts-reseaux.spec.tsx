// G7 : posts d'une page en console — états en mots, bandeau tant qu'un post paru n'est pas coché.
import { render } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/collaborateurs", () => ({
  marquerPostRetireAction: async () => {},
}));

import { PostsReseaux, postsARetirer } from "../PostsReseaux";
import type { LignePost } from "@/server/equipe/posts/lecture";

const ligne = (o: Partial<LignePost> = {}): LignePost => ({
  id: "22222222-2222-4222-8222-222222222222",
  reseau: "linkedin",
  etat: "publie",
  prevuLe: new Date("2026-12-10T08:00:00Z"),
  publieLe: new Date("2026-12-10T08:01:00Z"),
  lienPublic: "https://www.linkedin.com/feed/update/1",
  retireAMainLe: null,
  ...o,
});

const rendre = (lignes: LignePost[], enLigne: boolean) =>
  render(
    <PostsReseaux
      memberId="m1"
      locale="fr"
      adminPrefix="gestion"
      enLigne={enLigne}
      lignes={lignes}
    />,
  );

describe("PostsReseaux", () => {
  it("états écrits en mots, dates en JJ/MM/AAAA", () => {
    const etats: Array<[string, string]> = [
      ["a_valider", "à valider dans le calendrier du Studio"],
      ["programme", "programmé"],
      ["publie", "paru"],
      ["retire_studio", "retiré par le Studio"],
      ["archive", "annulé"],
      ["echec", "en échec"],
    ];
    const { container } = rendre(
      etats.map(([etat], i) =>
        ligne({ id: `00000000-0000-4000-8000-00000000000${i}`, etat, lienPublic: null }),
      ),
      true,
    );
    for (const [, mots] of etats) expect(container.textContent).toContain(mots);
    expect(container.textContent).toContain("10/12/2026");
    expect(container.textContent).not.toMatch(/a_valider|retire_studio/);
  });

  it("page en ligne : aucun bandeau, même avec un post paru", () => {
    const { container } = rendre([ligne()], true);
    expect(container.querySelector("[data-bandeau]")).toBeNull();
    expect(container.querySelector("form")).toBeNull();
  });

  it("page retirée, post paru non coché : bandeau, lien et bouton « Je l'ai retiré »", () => {
    const { container } = rendre([ligne()], false);
    expect(container.textContent).toContain("Posts déjà parus à retirer à la main : 1");
    const form = container.querySelector("[data-bandeau] form");
    expect(form).not.toBeNull();
    expect(container.textContent).toContain("Je l'ai retiré");
    expect(container.querySelector('[data-bandeau] a[href^="https://"]')).not.toBeNull();
  });

  it("le bandeau disparaît quand tout est coché ; date écrite dans le tableau", () => {
    const { container } = rendre(
      [ligne({ retireAMainLe: new Date("2026-12-12T09:00:00Z") })],
      false,
    );
    expect(container.querySelector("[data-bandeau]")).toBeNull();
    expect(container.textContent).toContain("retiré à la main le 12/12/2026");
  });

  it("compte : seuls les posts parus non cochés d'une page hors ligne", () => {
    const l = [ligne(), ligne({ etat: "programme" }), ligne({ retireAMainLe: new Date() })];
    expect(postsARetirer(l, false)).toHaveLength(1);
    expect(postsARetirer(l, true)).toHaveLength(0);
  });

  it("lien non https : jamais cliquable", () => {
    const { container } = rendre([ligne({ lienPublic: "javascript:alert(1)" })], false);
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
  });

  it("aucun mot interdit, serveur seulement", () => {
    const src = readFileSync("src/components/admin/collaborateurs/PostsReseaux.tsx", "utf8");
    expect(src).not.toContain('"use client"');
    expect(src).not.toMatch(/useState|useActionState|<textarea/);
    expect(src).not.toMatch(/apporteur d.affaires|indépendant|freelance/i);
  });
});

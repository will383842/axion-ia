/** Renvoyer un devis : la fiche dit ce que devient l'ancien lien, avec et sans validation. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("avertissement du renvoi", () => {
  it("la fiche et le bouton disent ce que devient l'ancien lien, avec et sans validation", () => {
    const boutons = readFileSync(
      join(process.cwd(), "src/components/admin/qualiopi/DevisLifecycleButtons.tsx"),
      "utf8",
    );
    expect(boutons).toContain("avertissement-renvoi-lien");
    // Le texte est coupé sur plusieurs lignes dans le JSX : on le lit à plat.
    const aPlat = boutons.replace(/&apos;/g, "'").replace(/\s+/g, " ");
    expect(aPlat).toContain("Avec validation, l'ancien reste valable jusqu'au départ réel");
    expect(aPlat).toContain("sans validation, il est remplacé au clic, et rendu si rien");
    expect(aPlat).not.toContain("désactive dès maintenant");
    const page = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/devis/[id]/page.tsx"),
      "utf8",
    );
    expect(page).toContain("Avec validation, l'ancien reste valable jusqu'au départ réel");
    expect(page).toContain("sans validation, il est remplacé au clic, et rendu si rien");
    expect(page).not.toContain("IMMÉDIATEMENT");
  });

  it("la fiche lit le choix du client du sceau (choixImprimable), jamais de devis.choixRetenu", () => {
    const page = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/devis/[id]/page.tsx"),
      "utf8",
    );
    expect(page).toContain("<ChoixClientSigne");
    expect(page).toContain("choixImprimable(");
    expect(page).not.toContain("devis.choixRetenu");
  });
});

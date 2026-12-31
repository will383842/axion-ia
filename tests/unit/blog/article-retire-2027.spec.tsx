// @vitest-environment node
// Article archivé ou retiré : dessin 2027, même texte, mêmes consignes aux moteurs.
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/i18n/navigation", () => ({ getPathname: () => "/fr/blog" }));

import { Tombstone2027 } from "@/components/content-gen/Tombstone2027";

const rendre = (reason: "archived" | "rolled_back") =>
  renderToStaticMarkup(
    <Tombstone2027
      title="Un article retiré"
      reason={reason}
      backHref="/blog"
      backLabel="Voir tous les articles"
    />,
  );

describe("Tombstone2027", () => {
  it("article archivé : dessin 2027, même texte, noindex, retour au blog", () => {
    const html = rendre("archived");
    for (const attendu of [
      'data-refonte="2027"',
      '<meta name="robots" content="noindex, nofollow"/>',
      "Ressource indisponible",
      "Un article retiré</h1>",
      "a été archivée et n&#x27;est plus disponible publiquement.",
      "un contenu que nous ne maintenons plus",
      'href="/fr/blog"',
      "Voir tous les articles →",
    ]) {
      expect(html).toContain(attendu);
    }
  });

  it("article retiré pour le moment : le message du retrait", () => {
    expect(rendre("rolled_back")).toContain("retirée temporairement");
  });
});

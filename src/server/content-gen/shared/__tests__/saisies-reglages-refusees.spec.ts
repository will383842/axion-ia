// Défauts trouvés à l'écran sur les réglages : page d'erreur sur une saisie invalide, champ vidé = 0.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { refusDeSaisie } from "@/server/actions/content-gen/_refus-saisie";
import { nombreSaisi } from "../champ-numerique-reglage";
import { lireRepartition } from "../lire-repartition";
import { assertEditorialKeys, assertSum100 } from "../editorial-mix-rules";

describe("saisies des réglages", () => {
  it("un champ vidé garde la valeur en vigueur, jamais 0", () => {
    expect(nombreSaisi("", 70)).toBe(70);
    expect(nombreSaisi(null, 70)).toBe(70);
    expect(nombreSaisi("0", 70)).toBe(0);
    expect(nombreSaisi("1,5", 70)).toBe(1.5);
  });

  it("une répartition illisible est refusée par une phrase", () => {
    for (const brut of ["pas du json", "[1]", "null", '{"a":"10"}', ""]) {
      expect(lireRepartition(brut).ok).toBe(false);
    }
    expect(lireRepartition('{"blog_article": 100}')).toEqual({
      ok: true,
      valeur: { blog_article: 100 },
    });
  });

  it("somme et type interdit se disent en français", () => {
    const refus = (f: () => void): string => {
      try {
        f();
        return "";
      } catch (e) {
        return refusDeSaisie(e);
      }
    };
    expect(refus(() => assertSum100({ a: 3 }, "distribution"))).toBe(
      "La somme des poids doit faire 100 (ici : 3).",
    );
    expect(refus(() => assertEditorialKeys({ landing_ville: 100 }, "distribution"))).toContain(
      "« landing_ville »",
    );
  });
});

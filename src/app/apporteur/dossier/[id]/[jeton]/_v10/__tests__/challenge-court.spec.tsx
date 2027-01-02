// Le challenge en bref de l'Accueil dit la même chose que la page du challenge. Montants INVENTÉS.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { ChallengeCourt } from "../accueil/ChallengeCourt";
import type { ChallengeVu } from "../challenge/lecture";
import { APPORTEUR, BASE, DECEMBRE, ecran, ligne, vu } from "./demo/jeux-challenge";

const texte = (s: string) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/\s+/g, " ");
const court = (c: ChallengeVu | null) =>
  texte(
    renderToStaticMarkup(
      <ChallengeCourt
        vue={c?.vue ?? DECEMBRE}
        c={c}
        contexte={{ mode: "apporteur", id: APPORTEUR, jeton: "jeton-essai", base: BASE }}
      />,
    ),
  );
const page = (c: ChallengeVu) =>
  texte(renderToStaticMarkup(ecran({ c, affiche: null })).split("<details")[0]!);
const prime = (etat: string, p = {}) => ligne({ prime: { etat } as never, ...p });

describe("challenge en bref", () => {
  it.each([
    ["en cours", vu(), true, "En cours"],
    ["à venir", vu({ moment: "a_venir" }), true, "À venir"],
    ["fini", vu({ moment: "fini" }), false, "Période terminée le 31 décembre 2026"],
    [
      "arrêté",
      vu({ moment: "fini", arreteLe: "2026-12-15" }),
      false,
      "Challenge arrêté le 15 décembre 2026",
    ],
    ["non retenue", vu({ avancement: prime("non_retenue") }), false, "Prime non retenue"],
    [
      "en vérification",
      vu({ moment: "fini", avancement: prime("en_verification") }),
      false,
      "Prime en cours de vérification",
    ],
  ] as const)("%s : la prime publiée suit la page du challenge", (_n, c, publiee, dit) => {
    expect(court(c).includes("1 234 €")).toBe(publiee);
    expect(page(c).includes("1 234 €")).toBe(publiee);
    // Lot D (G2) : « Le règlement fait foi. » est écrit une fois sous les challenges de l'Accueil, plus
    // dans chaque carte (`accueil-sans-trou.spec.tsx`).
    expect(court(c)).toContain(dit);
    expect(court(c)).toContain("Voir le challenge");
  });

  it("montant corrigé : le total enregistré, jamais la prime publiée", () => {
    const c = vu({
      moment: "fini",
      avancement: prime("validee", { totalEnregistreHtCents: 5000, corrigee: true }),
    });
    expect(court(c)).toContain("Prime en tout : 50 € HT");
    expect(court(c)).not.toContain("1 234 €");
    expect(page(c)).toContain("50 €");
  });

  it("suivi éteint : la règle publiée seule", () => {
    expect(court(null)).toContain("1 234 €");
    expect(court(null)).not.toContain("En cours");
  });
});

// @vitest-environment node
/**
 * L'affiche à un seul niveau téléchargée depuis la console porte la même mention « Réservé » que dans
 * l'espace, et le libellé de l'annonce ne parle plus de « prime exceptionnelle ».
 */
import { describe, expect, it } from "vitest";

import { LIBELLE_TEMPLATE_EMAIL } from "@/server/email/outbox-policy";

import { modeleAffiche } from "../challenge-affiche";
import { MENTION_RESERVE } from "../challenge-affiche-paliers";
import type { ChallengeConsole } from "../challenge-donnees";
import { vueDeChallenge } from "../challenge-vue-console";
import { libelleGabaritApporteur } from "../libelle-gabarit";

const challenge = (plus: Partial<ChallengeConsole> = {}) =>
  ({
    id: "c1",
    titre: "Challenge A",
    produit: "journee-ia",
    seuil: 3,
    primeHtCents: 11_100,
    debutLe: "2031-06-01",
    finLe: "2031-06-30",
    paiementJusquAu: "2031-09-30",
    reglement: "Règlement d'essai.",
    affiche: null,
    ...plus,
  }) as ChallengeConsole;

const rendu = (c: ChallengeConsole) => JSON.stringify(modeleAffiche(vueDeChallenge(c)));

describe("affiche de la console, un seul niveau", () => {
  it("réservé : la mention de l'espace", () => {
    expect(rendu(challenge({ reserve: true }))).toContain(MENTION_RESERVE);
  });
  it("non réservé : aucune mention", () => {
    expect(rendu(challenge())).not.toContain("Réservé");
  });
});

describe("le libellé de l'annonce", () => {
  it("« Annonce d'un challenge » dans les deux consoles", () => {
    expect(LIBELLE_TEMPLATE_EMAIL["apporteur-challenge-annonce"]).toBe("Annonce d'un challenge");
    expect(libelleGabaritApporteur("apporteur-challenge-annonce")).toBe("Annonce d'un challenge");
  });
});

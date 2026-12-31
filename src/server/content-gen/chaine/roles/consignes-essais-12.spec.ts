/**
 * Essais 11 et 12 : présence des consignes données au stratège, au rédacteur, à l'expert et au
 * collecteur. Consignes seulement : aucun contrôle nouveau.
 */
import { describe, expect, it } from "vitest";
import { SEUILS_GEO } from "../../porte-qualite/criteres/geo";
import { SYSTEM_COLLECTEUR } from "./collecteur-faits";
import { SYSTEM_EXPERT } from "./expert-critique";
import { PROMPT_REDACTEUR_SYSTEME } from "./redacteur";
import { SYSTEM_STRATEG } from "./strateg-brief";

describe("consignes au rédacteur", () => {
  it.each([
    "S'il ne donne qu'un titre d'article ou de chapitre, n'en tire aucune conséquence",
    "avec ses conditions et ses seuils",
    "le cas de départ et le cas proposé",
    "« Exemple type, non tiré d'un client réel. »",
    "« si votre atelier… » ou « vérifiez si… »",
    "un effet au conditionnel ou lié à une condition",
    "Toute source nommée porte son lien du dossier, FAQ comprise",
    "Seulement s'il en restait alors moins de 3, garde-la, une seule au plus",
    "la réponse est courte, sous un autre angle",
    "ni le mot « seul »",
    "ce qu'Axion-IA.com prend ensuite en charge",
    "40 à 60 mots (vise 50)",
  ])("%s", (attendu) => {
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(attendu);
  });

  it("vise le minimum de FAQ que compte le contrôle (G2), sans consigne contraire", () => {
    const { faqMin, faqMax } = SEUILS_GEO;
    expect(PROMPT_REDACTEUR_SYSTEME).toContain(`${faqMin} à ${faqMax} questions`);
    expect(PROMPT_REDACTEUR_SYSTEME).toContain("moins de 3, garde-la");
    expect(SYSTEM_STRATEG).toContain("pour atteindre 3, UNE question");
    expect(PROMPT_REDACTEUR_SYSTEME).not.toContain("tant qu'il en reste 4");
  });

  it("ne demande plus un geste que le dirigeant fait seul", () => {
    expect(PROMPT_REDACTEUR_SYSTEME).not.toContain("fait seul");
  });
});

describe("consignes au stratège, à l'expert et au collecteur", () => {
  it("le stratège prévoit les deux cas, une FAQ neuve et rien sur un simple titre de loi", () => {
    expect(SYSTEM_STRATEG).toContain("deux cas dans un même tableau");
    expect(SYSTEM_STRATEG).toContain("ni un H2 ni une réponse du plan");
    expect(SYSTEM_STRATEG).toContain("ne tire ni H2 ni angle");
  });

  it("l'expert signale en remarque de forme, sans nouveau motif d'abandon", () => {
    expect(SYSTEM_EXPERT).toContain("remarques de forme");
    expect(SYSTEM_EXPERT).toContain("réponse courte sous un autre angle est admise");
    expect(SYSTEM_EXPERT).toContain("ne justifient jamais « abandonner »");
  });

  it("le collecteur cherche le texte officiel en premier", () => {
    expect(SYSTEM_COLLECTEUR).toContain("EN PREMIER le texte officiel");
  });
});

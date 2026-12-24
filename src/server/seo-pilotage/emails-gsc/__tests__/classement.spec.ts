import { describe, expect, it } from "vitest";
import { classer, nommeNotreSite } from "../classement";

describe("O12 : classement par règles fixes", () => {
  it.each([
    ["Problèmes de sécurité détectés sur https://axion-ia.com/", "", "securite"],
    ["Security issues detected on axion-ia.com", "", "securite"],
    ["Contenu piraté détecté sur https://axion-ia.com/", "", "securite"],
    ["Social engineering content detected on axion-ia.com", "", "securite"],
    ["Action manuelle appliquée à https://axion-ia.com/", "", "action_manuelle"],
    ["Manual action applied to axion-ia.com", "", "action_manuelle"],
    ["Unnatural links to your site", "", "action_manuelle"],
    [
      "Message pour axion-ia.com",
      "Google a appliqué une ACTION MANUELLE au site",
      "action_manuelle",
    ],
    ["Vos performances de novembre", "Clics et affichages du mois", "autre"],
    ["Nouveau problème d'indexation détecté", "Certaines pages ne sont pas indexées", "autre"],
    ["Problème d'expérience utilisateur : Signaux Web essentiels", "", "autre"],
    // Rien de reconnu, ni grave ni courant : à signaler, jamais rangé « autre » en silence.
    ["", "", "inconnu"],
    ["Votre site ne respecte pas nos consignes", "", "inconnu"],
    ["Nouveau propriétaire pour https://axion-ia.com/", "", "inconnu"],
    ["Message pour https://axion-ia.com/", "Vos performances et votre indexation", "inconnu"],
  ])("%s → %s", (objet, resume, attendu) => {
    expect(classer(objet, resume)).toBe(attendu);
  });

  it("reste rapide sur un texte énorme", () => {
    const debut = Date.now();
    expect(classer("a ".repeat(2_000_000), "regles ".repeat(500_000))).toBe("inconnu");
    expect(Date.now() - debut).toBeLessThan(1_500);
  });

  it("reconnaît notre domaine, pas un domaine qui lui ressemble", () => {
    expect(nommeNotreSite("sur https://axion-ia.com/", "")).toBe(true);
    expect(nommeNotreSite("sur www.axion-ia.com", "")).toBe(true);
    expect(nommeNotreSite("sur axion-ia.com.", "")).toBe(true);
    for (const t of ["axion-ia.com.example.net", "faux-axion-ia.com", "axion-ia.community", ""]) {
      expect(nommeNotreSite(t, "")).toBe(false);
    }
  });
});

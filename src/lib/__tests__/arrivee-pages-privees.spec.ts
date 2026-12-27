// @vitest-environment node

/**
 * C7a — `pa` ne doit JAMAIS porter un jeton secret ni une page privée (verdict Opus, point 1).
 * Une famille de pages par ligne : portail, espace formateur, équipe, avis, attestation, RGPD…
 */
import { describe, expect, it } from "vitest";
import { cheminArriveeEstPublic, normaliserCheminArrivee } from "../arrivee";

const JETON = "aB3dE5fG7hJ9kL2mN4pQ6rS8tUvWx";

describe("pa — jamais une page privée ni porteuse d'un jeton secret", () => {
  it.each([
    ["portail (signature)", `/fr/portail/signer/${JETON}`],
    ["portail (émargement)", `/fr/portail/emarger/${JETON}`],
    ["portail (présence)", `/portail/presence/${JETON}`],
    ["portail (enquête)", `/fr/portail/enquete/${JETON}`],
    ["espace formateur", `/fr/espace-formateur/mission/${JETON}`],
    ["espace ressources", "/fr/espace-ressources/connexion/abc"],
    ["questionnaire équipe", `/fr/equipe/questionnaire/${JETON}`],
    ["retrait équipe", `/fr/equipe/retrait/${JETON}`],
    ["avis à donner", "/fr/avis/donner/12/abc"],
    ["avis collaborateur", "/fr/avis/collaborateur/12/abc"],
    ["attestation", `/fr/verifier-attestation/${JETON}`],
    ["RGPD", "/fr/rgpd/export"],
    ["désinscription", "/fr/desinscription/xyz"],
    ["mes données", "/fr/mes-donnees"],
    ["espace client, accueil", "/fr/espace-client"],
    ["espace client, sans langue", "/espace-client/documents"],
    // Sans chiffre ni forme de jeton : seule la liste des pages privées peut l'arrêter.
    ["espace client, jeton sans chiffre", "/fr/espace-client/acces/valeurInventeeSansChiffre"],
  ])("refuse %s", (_famille, chemin) => {
    expect(normaliserCheminArrivee(chemin)).toBeNull();
  });

  it("refuse un segment qui ressemble à un jeton, même sur une route inconnue", () => {
    expect(normaliserCheminArrivee(`/fr/nouvelle-route/${JETON}`)).toBeNull();
    expect(normaliserCheminArrivee("/fr/x/0123456789abcdef01234567")).toBeNull();
    expect(normaliserCheminArrivee("/fr/x/123e4567-e89b-12d3-a456-426614174000")).toBeNull();
  });

  it("refuse la console, dont le préfixe est secret", () => {
    expect(cheminArriveeEstPublic("/fr/prefixe-console/clients", "prefixe-console")).toBe(false);
    expect(cheminArriveeEstPublic("/fr/blog", "prefixe-console")).toBe(true);
  });

  it("garde les pages publiques de prospection, racines publiques de avis et equipe comprises", () => {
    for (const p of [
      "/",
      "/fr",
      "/fr/appel",
      "/fr/contact",
      "/fr/blog/un-article-tres-long-avec-des-mots-dans-son-adresse-2026",
      "/fr/avis",
      "/fr/equipe",
      "/fr/equipe/une-personne",
      "/fr/audit/lyon",
      "/fr/espace-client-presentation",
    ]) {
      expect(normaliserCheminArrivee(p), p).toBe(p);
    }
  });
});

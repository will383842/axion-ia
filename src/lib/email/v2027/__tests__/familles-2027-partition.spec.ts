/**
 * Partition des noms d'envoi entre les huit familles 2027 (lot E0).
 *
 * `EMAIL_TEMPLATE_NAMES` n'est JAMAIS recopié : chaque nom du registre doit avoir UNE famille, et un nom
 * nouveau sans famille rougit ici (puis on l'ajoute à `familles.ts`, avec le gabarit qui l'émet).
 */
import { describe, expect, it } from "vitest";
import { NOMS_GABARITS_DORMANTS } from "../../gabarits-dormants";
import { EMAIL_TEMPLATE_NAMES } from "../../templates";
import { GABARITS_FORMATEUR_INDEPENDANT } from "../../templates/formateur-independant-textes";
import { FAMILLE_PAR_NOM, famille2027, nomsDeLaFamille, PREFIXE_FORMATEUR } from "../familles";
import { FAMILLES_EMAIL_2027 } from "../interrupteur";

describe("familles 2027", () => {
  it("chaque nom d'envoi du registre a une famille (un nom nouveau sans famille rougit)", () => {
    const sans = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === null);
    expect(
      sans,
      `Nom(s) sans famille 2027 : ${sans.join(", ")}. Ajoutez-les à familles.ts.`,
    ).toEqual([]);
  });

  it("la table ne cite aucun nom inconnu du registre", () => {
    const connus = new Set<string>(EMAIL_TEMPLATE_NAMES);
    expect(Object.keys(FAMILLE_PAR_NOM).filter((n) => !connus.has(n))).toEqual([]);
  });

  it("les 53 formateurs indépendants vont à l'équipe, et la règle de préfixe n'avale rien d'autre", () => {
    expect(GABARITS_FORMATEUR_INDEPENDANT.length).toBeGreaterThanOrEqual(53);
    for (const n of GABARITS_FORMATEUR_INDEPENDANT) expect(famille2027(n), n).toBe("equipe");
    const prefixes = EMAIL_TEMPLATE_NAMES.filter((n) => n.startsWith(PREFIXE_FORMATEUR));
    for (const n of prefixes) expect(famille2027(n), n).toBe("equipe");
  });

  it("`demande-garde` : les 6 noms collaborateur suivent les apporteurs, les 2 noms client le transactionnel", () => {
    const garde = EMAIL_TEMPLATE_NAMES.filter((n) => n.startsWith("garde-"));
    expect(garde).toHaveLength(8);
    for (const n of garde) {
      expect(famille2027(n), n).toBe(
        n.startsWith("garde-client-") ? "transactionnel" : "apporteurs",
      );
    }
  });

  it("chaque famille a au moins un nom, et tous les `apporteur-*` sont dans la famille apporteurs", () => {
    for (const f of FAMILLES_EMAIL_2027) {
      const dansRegistre = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === f);
      expect(dansRegistre.length, f).toBeGreaterThan(0);
    }
    // Seule exception du plan § 1.2 : la déclaration reçue est une alerte INTERNE (équipe), famille 07.
    const interne = new Set(["apporteur-declaration-recue"]);
    for (const n of EMAIL_TEMPLATE_NAMES.filter(
      (x) => x.startsWith("apporteur-") && !interne.has(x),
    )) {
      expect(famille2027(n), n).toBe("apporteurs");
    }
    expect(famille2027("apporteur-declaration-recue")).toBe("alertes");
    expect(nomsDeLaFamille("alertes").length).toBeGreaterThan(0);
  });

  it("les gabarits dormants sont classés par motif : jamais cités dans la table (gardes des dormants)", () => {
    for (const n of NOMS_GABARITS_DORMANTS) {
      expect(Object.keys(FAMILLE_PAR_NOM), n).not.toContain(n);
      expect(famille2027(n), n).not.toBeNull();
    }
    expect(famille2027(NOMS_GABARITS_DORMANTS[0] ?? "")).not.toBeNull();
  });

  it("un nom inconnu (émis par une application plus récente) n'a pas de famille", () => {
    expect(famille2027("nom-que-ce-worker-ne-connait-pas")).toBeNull();
  });
});

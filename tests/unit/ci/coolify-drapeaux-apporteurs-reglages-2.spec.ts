// Réglages apporteurs restants : posables, lisibles, éteints par défaut, et refus d'une mauvaise cible
// (le vrai script de validation est joué avec bash ; aucun workflow n'est lancé, rien n'est écrit).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const lire = readFileSync(".github/workflows/coolify-lire-drapeaux.yml", "utf8");
const exemple = readFileSync(".env.example", "utf8");
// La liste des clés lisibles (ligne `cles=`), quel que soit leur ordre.
const lisibles: string[] = JSON.parse(/^\s*cles='(\[.*\])'\s*$/m.exec(lire)?.[1] ?? "[]");
// La liste blanche du motif `case` qui accepte une clé avant toute écriture.
const acceptees = /^\s*(RESERVATION_DIRECTE_ACTIVE\|\S+)\) ;;$/m.exec(poser)?.[1]?.split("|") ?? [];

const debut = poser.indexOf("      - name: Valider la valeur\n");
const bloc = poser.slice(debut, poser.indexOf("\n      - name: ", debut + 10));
const script = bloc
  .slice(bloc.indexOf("        run: |\n") + "        run: |\n".length)
  .split("\n")
  .map((l) => l.slice(10))
  .join("\n");

/** Joue « Valider la valeur » ; `valeur` passe par le faux événement, comme dans GitHub. */
function valider(cle: string, cible: string, valeur: string): number | null {
  return spawnSync("bash", ["-c", `jq() { printf '%s\\n' "$VALEUR_DEMANDEE"; }\n${script}`], {
    env: {
      NODE_ENV: "test",
      PATH: process.env.PATH,
      CLE: cle,
      CIBLE: cible,
      CONFIRMER_EXTINCTION: "false",
      GITHUB_EVENT_PATH: "/dev/null",
      VALEUR_DEMANDEE: valeur,
    },
    encoding: "utf8",
  }).status;
}

const SITE = [
  "APPORTEUR_EFFACEMENT_CONSOLE_ENABLED",
  "APPORTEUR_KIT_IMPRIMER_ENABLED",
  "APPORTEUR_GUIDES_ENABLED",
  "APPORTEUR_OUTILS_COMMUNICATION_ENABLED",
  "APPORTEURS_EMAIL_PRIME_VALIDEE_ENABLED",
  "APPORTEUR_ANNUAIRE_ENABLED",
  "APPORTEUR_VERIFIER_ENABLED",
  "APPORTEUR_COMPLETER_ENABLED",
  "APPORTEURS_CONTRAT_2_13",
];
const LES_DEUX = [
  "CRM_SYNC_RESEAU_ETAPES_ENABLED",
  "CRM_SYNC_RESEAU_EMPREINTES_ENABLED",
  "CRM_SYNC_RESEAU_CANDIDATS_ENABLED",
  "CRM_SYNC_RESEAU_NOMS_ENABLED",
  "CRM_SYNC_RESEAU_NOMS_RETIRER_ENABLED",
  "APPORTEUR_VERSEMENT_MENSUEL_ENABLED",
  "APPORTEUR_CARNET_ENABLED",
  "APPORTEUR_CARNET_TRANSMISSION_ENABLED",
  "APPORTEUR_COMPLETER_ENVOI_ENABLED",
  "APPORTEUR_CHALLENGES_COOPTATION_ENABLED",
  "APPORTEUR_CHALLENGES_NATURE_ENABLED",
];
const PLAFONDS = ["APPORTEUR_ANNUAIRE_PLAFOND", "APPORTEUR_VERIFIER_PLAFOND"];
const DATE = "CRM_RESEAU_INFORMES_DEPUIS";
const CIBLES = ["site", "worker", "les-deux"];

describe.each([
  ...SITE.map((cle) => [cle, "site", "true"] as const),
  ...LES_DEUX.map((cle) => [cle, "les-deux", "true"] as const),
  [DATE, "les-deux", "2026-12-28T09:00:00Z"] as const,
  ...PLAFONDS.map((cle) => [cle, "site", "20"] as const),
])("réglage Coolify %s", (cle, cible, valeur) => {
  it("est posable, lisible et dans l'exemple d'environnement", () => {
    expect(poser).toMatch(new RegExp(`^\\s+- "${cle}"$`, "m"));
    expect(acceptees).toContain(cle);
    expect(lisibles.filter((c) => c === cle)).toHaveLength(1);
    expect(exemple).toMatch(
      new RegExp(`^${cle}=${cle === DATE || PLAFONDS.includes(cle) ? "[0-9]*" : "false"}$`, "m"),
    );
  });

  it(`accepté sur « ${cible} », refusé ailleurs`, () => {
    for (const c of CIBLES) expect(valider(cle, c, valeur), c).toBe(c === cible ? 0 : 1);
  });
});

describe("valeurs refusées", () => {
  it("un drapeau n'accepte que true ou false", () => {
    expect(valider("APPORTEUR_GUIDES_ENABLED", "site", "oui")).toBe(1);
  });

  it("un plafond : entier de 1 à 9999, ou vide", () => {
    for (const cle of PLAFONDS) {
      expect(valider(cle, "site", ""), cle).toBe(0);
      for (const v of ["0", "-1", "10000", "true", "1.5"])
        expect(valider(cle, "site", v), v).toBe(1);
    }
  });

  it("la date de la mention : UTC « Z », réelle, pas dans l'avenir", () => {
    for (const v of ["true", "", "2026-12-28", "2026-13-40T00:00:00Z", "2099-01-01T00:00:00Z"])
      expect(valider(DATE, "les-deux", v), v).toBe(1);
  });
});

// Clés jamais affichées par la lecture : « présent » ou « absent » seulement.
const masquees: string[] = JSON.parse(/(\["[^\]]*\]) as \$secrets/.exec(lire)?.[1] ?? "[]");

describe("adresse du CRM et pièges", () => {
  it.each([
    "CRM_RESEAU_LIEN_BASE_URL",
    "APPORTEUR_PAIEMENT_TELEGRAM_ADMINS",
    "TELEGRAM_CHAT_ID_PAIEMENTS_APPORTEURS",
  ])("%s se lit en « présent » seulement", (cle) => {
    expect(lisibles).toContain(cle);
    expect(masquees).toContain(cle);
    expect(acceptees).not.toContain(cle);
  });

  it("chaque interrupteur du registre de la console est lisible", () => {
    const registre = readFileSync(
      "src/features/apporteurs-reseau/console/interrupteurs-registre.ts",
      "utf8",
    );
    const noms = [...registre.matchAll(/nom: "([A-Z0-9_]+)"/g)].map((m) => m[1]!);
    expect(noms.length).toBeGreaterThan(50);
    expect(noms.filter((n) => !lisibles.includes(n))).toEqual([]);
  });

  it("l'adresse d'essai des e-mails et la purge ne sont jamais posables", () => {
    for (const cle of ["APPORTEUR_EMAILS_ESSAI_ADRESSE", "APPORTEURS_PURGE_RGPD"])
      expect(acceptees).not.toContain(cle);
    expect(lisibles).not.toContain("APPORTEUR_EMAILS_ESSAI_ADRESSE");
  });
});

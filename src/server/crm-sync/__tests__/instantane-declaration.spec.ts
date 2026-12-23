import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import {
  instantaneDeclaration,
  type AnomalieDeclaration,
  type ContenuDeclaration,
  type EntreeDeclaration,
} from "../instantane-declaration";

const PRESENTATION = "11111111-2222-4333-8444-555555555555";
const APPORTEUR = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const EMIS_LE = new Date("2026-12-23T12:00:00.000Z");
const EFFACE = "[erased-rgpd-art17]";
// Numéros d'exemple, clé de contrôle juste.
const SIREN = "732829320";
const SIRET = "73282932000074";

const entree = (surcharge: Partial<EntreeDeclaration> = {}): EntreeDeclaration => ({
  presentationId: PRESENTATION,
  apporteurId: APPORTEUR,
  siren: SIREN,
  siret: SIRET,
  denomination: "Entreprise Inventée",
  adresse: "1 rue Fictive 00000 Villetest",
  personneNom: "Prénomtest Nomtest",
  personnePrenom: "Prénomtest",
  personneNomFamille: "Nomtest",
  personneEmail: "personne@exemple.invalid",
  personneTelephone: "00 00 00 00 00",
  personneFonction: "Fonction inventée",
  ...surcharge,
});

function contenu(surcharge: Partial<EntreeDeclaration> = {}, emisLe = EMIS_LE): ContenuDeclaration {
  const r = instantaneDeclaration(entree(surcharge), emisLe);
  if ("anomalie" in r) throw new Error(`anomalie inattendue sur ${r.anomalie.champ}`);
  return r;
}

function anomalie(surcharge: Partial<EntreeDeclaration>, emisLe = EMIS_LE): AnomalieDeclaration {
  const r = instantaneDeclaration(entree(surcharge), emisLe);
  if (!("anomalie" in r)) throw new Error("anomalie attendue");
  return r.anomalie;
}

describe("corps d'une déclaration", () => {
  it("clés fermées, dans un ordre stable", () => {
    const r = contenu();
    expect(r.corpsJson).toBe(
      `{"apporteur_ref":"site:apporteur:${APPORTEUR}",` +
        `"declaration_ref":"site:presentation:${PRESENTATION}",` +
        `"emis_le":"2026-12-23T12:00:00.000Z",` +
        `"information_version":"information-article-14/v5",` +
        `"entreprise":{"siren":"${SIREN}","siret":"${SIRET}","denomination":"Entreprise Inventée",` +
        `"address":"1 rue Fictive 00000 Villetest"},` +
        `"contact":{"prenom":"Prénomtest","nom":"Nomtest","email":"personne@exemple.invalid",` +
        `"telephone":"00 00 00 00 00","fonction":"Fonction inventée"}}`,
    );
    expect(JSON.stringify(r.corps)).toBe(r.corpsJson);
  });

  it.each([null, undefined, "", "1234", "99999999900074", "7328293200007A"])(
    "siret omis s'il n'est pas connu, pas de 14 chiffres ou d'un autre SIREN (%s)",
    (siret) => {
      expect(contenu({ siret }).corps.entreprise).not.toHaveProperty("siret");
    },
  );

  it("coupe denomination à 200, address à 300, fonction à 100", () => {
    const { corps } = contenu({
      denomination: "d".repeat(250),
      adresse: "a".repeat(350),
      personneFonction: "f".repeat(150),
    });
    expect(corps.entreprise.denomination).toBe("d".repeat(200));
    expect(corps.entreprise.address).toBe("a".repeat(300));
    expect(corps.contact.fonction).toBe("f".repeat(100));
  });

  it("coupe le nom à 100, entier ou séparé, et le prénom aussi", () => {
    const entier = contenu({
      personneNom: "n".repeat(150),
      personnePrenom: null,
      personneNomFamille: null,
    });
    expect(entier.corps.contact.nom).toBe("n".repeat(100));
    const separes = contenu({
      personnePrenom: "p".repeat(101),
      personneNomFamille: "n".repeat(101),
    });
    expect(separes.corps.contact.prenom).toBe("p".repeat(100));
    expect(separes.corps.contact.nom).toBe("n".repeat(100));
  });

  it.each([
    ["paire de substitution", "😀"],
    ["emoji composé", "👨‍👩‍👧"],
    ["lettre et accent combinant", "é".normalize("NFD")],
  ])("ne coupe pas un caractère composé : %s", (_nom, car) => {
    const { corps } = contenu({ personneFonction: "f".repeat(99) + car });
    expect(corps.contact.fonction).toBe("f".repeat(99));
  });

  it("ne devine ni postcode ni city", () => {
    expect(Object.keys(contenu().corps.entreprise)).toEqual([
      "siren",
      "siret",
      "denomination",
      "address",
    ]);
  });

  it.each([
    { personnePrenom: null, personneNomFamille: null },
    { personnePrenom: "Prénomtest", personneNomFamille: "  " },
    { personnePrenom: undefined, personneNomFamille: "Nomtest" },
  ])("sans prénom et nom séparés : nom entier, prenom omis (%o)", (surcharge) => {
    const { contact } = contenu(surcharge).corps;
    expect(contact.nom).toBe("Prénomtest Nomtest");
    expect(contact).not.toHaveProperty("prenom");
  });

  it("telephone omis au-delà de 30 caractères, jamais coupé", () => {
    expect(contenu({ personneTelephone: "0".repeat(30) }).corps.contact.telephone).toBe(
      "0".repeat(30),
    );
    expect(contenu({ personneTelephone: "0".repeat(31) }).corps.contact).not.toHaveProperty(
      "telephone",
    );
  });

  it.each([null, undefined, "", "   "])("valeur absente ou vide omise (%o)", (vide) => {
    const r = contenu({
      siret: vide,
      adresse: vide,
      personnePrenom: vide,
      personneTelephone: vide,
      personneFonction: vide,
    });
    expect(Object.keys(r.corps.entreprise)).toEqual(["siren", "denomination"]);
    expect(Object.keys(r.corps.contact)).toEqual(["nom", "email"]);
    expect(r.corpsJson).not.toMatch(/null|""/);
  });
});

describe("clé d'idempotence", () => {
  it("porte l'uuid de la présentation et le sha256 du corps exact", () => {
    const r = contenu();
    const empreinte = createHash("sha256").update(r.corpsJson, "utf8").digest("hex").slice(0, 32);
    expect(r.cleIdempotence).toBe(`site-rd:${PRESENTATION}:${empreinte}`);
  });

  it("même entrée et même emisLe : même corps, même clé ; sinon une autre clé", () => {
    expect(contenu()).toEqual(contenu());
    const plusTard = contenu({}, new Date("2026-12-23T12:00:00.001Z"));
    expect(plusTard.cleIdempotence).not.toBe(contenu().cleIdempotence);
  });
});

const TEXTES = [
  "presentationId",
  "apporteurId",
  "siren",
  "siret",
  "denomination",
  "adresse",
  "personneNom",
  "personnePrenom",
  "personneNomFamille",
  "personneEmail",
  "personneTelephone",
  "personneFonction",
] as const;

describe("anomalies : rien à envoyer", () => {
  it("la marque d'effacement testée est bien celle du site", () => {
    const source = readFileSync(join(process.cwd(), "src/lib/rgpd-erase.ts"), "utf8");
    expect(source).toContain(`export const ERASED_PLACEHOLDER = "${EFFACE}";`);
  });

  it.each(TEXTES)("valeur effacée dans %s", (champ) => {
    expect(anomalie({ [champ]: EFFACE })).toEqual({ motif: "effacee", champ });
  });

  it.each(TEXTES)("valeur illisible dans %s", (champ) => {
    expect(anomalie({ [champ]: `x ${PII_DECRYPT_PLACEHOLDER}` })).toEqual({
      motif: "illisible",
      champ,
    });
  });

  it.each(["enc:v1:abc", "enc:v2:abc"])("valeur restée chiffrée (%s)", (valeur) => {
    for (const champ of ["personneNom", "personneEmail", "personneTelephone"] as const)
      expect(anomalie({ [champ]: valeur })).toEqual({ motif: "illisible", champ });
  });

  it.each([
    "sans-arobase.invalid",
    "deux..points@exemple.invalid",
    ".debut@exemple.invalid",
    "fin.@exemple.invalid",
    "personne@exemple",
    "prenom,nom@exemple.invalid",
    "<personne@exemple.invalid>",
    "personne(note)@exemple.invalid",
    "personne@-exemple.invalid",
    "personne@exemple;autre.invalid",
    "person\u200bne@exemple.invalid",
    "personne\u007f@exemple.invalid",
    "personne€@exemple.invalid",
    `personne@${"a".repeat(64)}.invalid`,
    `${"a".repeat(240)}@exemple.invalid`,
  ])("e-mail refusé avant l'envoi (%s)", (personneEmail) => {
    expect(anomalie({ personneEmail })).toEqual({ motif: "invalide", champ: "personneEmail" });
  });

  it("domaine accentué accepté, forme composée ou décomposée", () => {
    for (const forme of ["NFC", "NFD"] as const) {
      const personneEmail = "personne@société.invalid".normalize(forme);
      expect(contenu({ personneEmail }).corps.contact.email).toBe(personneEmail);
    }
  });

  it("e-mail courant accepté, avec point, plus et sous-domaine", () => {
    const personneEmail = "prenom.nom+essai@sous.exemple.invalid";
    expect(contenu({ personneEmail }).corps.contact.email).toBe(personneEmail);
  });

  it.each([
    ["siren", "123456789"],
    ["siren", "12345"],
    ["presentationId", "pas-un-uuid"],
    ["apporteurId", ""],
  ] as const)("%s invalide (%s)", (champ, valeur) => {
    expect(anomalie({ [champ]: valeur })).toEqual({ motif: "invalide", champ });
  });

  it.each([
    ["denomination", { denomination: "  " }],
    ["personneNom", { personneNom: "", personnePrenom: null, personneNomFamille: null }],
    ["personneEmail", { personneEmail: " " }],
  ] as const)("%s vide", (champ, surcharge) => {
    expect(anomalie(surcharge)).toEqual({ motif: "vide", champ });
  });

  it("date invalide", () => {
    expect(anomalie({}, new Date("pas une date"))).toEqual({ motif: "invalide", champ: "emisLe" });
  });

  it("l'anomalie nomme le champ, jamais sa valeur", () => {
    const a = anomalie({ siren: "SENTINELLE" });
    expect(JSON.stringify(a)).not.toContain("SENTINELLE");
  });
});

describe("rien d'autre ne sort", () => {
  it("besoin, note, montant, commission et texte libre n'entrent pas dans le corps", () => {
    const intrus = {
      besoin: "SENTINELLE-besoin",
      note: "SENTINELLE-note",
      montant: "SENTINELLE-montant",
      commission: "SENTINELLE-commission",
      texteLibre: "SENTINELLE-libre",
    };
    const r = instantaneDeclaration({ ...entree(), ...intrus } as EntreeDeclaration, EMIS_LE);
    expect(JSON.stringify(r)).not.toContain("SENTINELLE");
    // @ts-expect-error — le type d'entrée n'accepte pas ces champs.
    const refuse: EntreeDeclaration = { ...entree(), besoin: "x" };
    expect(refuse).toBeDefined();
  });

  it("compatible worker : deux dépendances pures, aucun server-only, aucun journal", () => {
    const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
    const code = lire("src/server/crm-sync/instantane-declaration.ts");
    expect([...code.matchAll(/from "([^"]+)"/g)].map((m) => m[1]).sort()).toEqual([
      "@/lib/pii-crypto",
      "@/lib/siret",
      "node:crypto",
    ]);
    for (const f of ["src/lib/pii-crypto.ts", "src/lib/siret.ts"])
      expect(lire(f)).not.toMatch(/import\s+["']server-only["']|from\s+["'](@\/|\.)/);
    expect(code).not.toMatch(/console\.|server-only["']/);
  });
});

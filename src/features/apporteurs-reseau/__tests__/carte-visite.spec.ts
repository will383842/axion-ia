import { describe, expect, it } from "vitest";

import { formulesInterdites } from "../challenge-textes-interdits";
import type { DossierVue } from "../donnees";
import {
  formaterTelephone,
  identiteCarteDe,
  mettreEmail,
  modeleCarte,
  tailleNom,
} from "../carte-visite";
import { LIBELLES_CARTE } from "../carte-visite-libelles";

const SENT = {
  siren: "SENT-SIREN-123456789",
  siret: "SENT-SIRET-12345678900011",
  adresse: "SENT-ADRESSE 12 rue du Test",
  ibanMasque: "SENT-IBAN-FR76XXXX",
  numeroTva: "SENT-TVA-FR12345678901",
  denomination: "SENT-DENOMINATION SAS",
  codeNaf: "SENT-NAF-6201Z",
  declarations: { SENT_CLE: "SENT-DECLARATION" },
  id: "SENT-ID-6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
};
const dossier = (o: Partial<DossierVue> = {}): DossierVue =>
  ({
    statut: "signe",
    versionLien: 1,
    prenom: "Lea",
    nom: "Marchand",
    email: "lea@exemple.test",
    telephone: "0612345678",
    ...SENT,
    ibanSaisi: true,
    regimeTva: null,
    statutJuridique: null,
    registreIndisponible: false,
    dernierMessage: null,
    signeParApporteurAt: null,
    signeParSocieteAt: null,
    contratSigneSha256: null,
    aContratSigne: false,
    pieces: [],
    ...o,
  }) as unknown as DossierVue;

const ctx = {
  palette: "neutre",
  accord: "m",
  pageEnLigne: false,
  urlQr: "https://axion-ia.com/c/abcdefghjk",
} as const;
const tout = (m: unknown) => JSON.stringify(m);

describe("données personnelles", () => {
  it("identiteCarteDe copie exactement 4 champs", () => {
    expect(Object.keys(identiteCarteDe(dossier())).sort()).toEqual([
      "email",
      "nom",
      "prenom",
      "telephone",
    ]);
  });
  it("le modèle ne contient AUCUNE sentinelle ni l'id", () => {
    const s = tout(modeleCarte(identiteCarteDe(dossier()), ctx));
    for (const v of ["SENT-", "SENT_CLE", "6f1c2a3b"]) expect(s).not.toContain(v);
  });
  it("URL du QR : exactement celle de l'appelant, sans « ? » ni slug", () => {
    const m = modeleCarte(identiteCarteDe(dossier()), ctx);
    expect(m.urlQr).toBe("https://axion-ia.com/c/abcdefghjk");
    expect(m.urlQr).not.toContain("?");
  });
});

describe("textes", () => {
  const m = modeleCarte(identiteCarteDe(dossier()), ctx);
  const f = modeleCarte(identiteCarteDe(dossier()), { ...ctx, accord: "f" });
  it("mention m / f", () => {
    expect(m.mention).toBe("Collaborateur Axion-IA.com");
    expect(f.mention).toBe("Collaboratrice Axion-IA.com");
  });
  it("« Axion-IA.com » en entier, jamais « Axion-IA » seul ; ni « ! », ni formule, ni lieu, ni somme", () => {
    const textes = Object.values(LIBELLES_CARTE).join(" ") + tout(m);
    expect(textes.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA/);
    expect(textes).not.toMatch(/!|Grenoble|€|\d+\s?euros?/i);
    expect(formulesInterdites(Object.values(LIBELLES_CARTE).join(" "))).toEqual([]);
  });
  it("pastille du QR : « Ma page » si la page est en ligne, sinon « Axion-IA.com »", () => {
    expect(modeleCarte(identiteCarteDe(dossier()), { ...ctx, pageEnLigne: true }).libelleQr).toBe(
      "Ma page web",
    );
    expect(m.libelleQr).toBe("Axion-IA.com");
  });
  it("téléphone vide : pas de ligne", () => {
    expect(modeleCarte(identiteCarteDe(dossier({ telephone: null })), ctx).telephone).toBeNull();
    expect(modeleCarte(identiteCarteDe(dossier({ telephone: "  " })), ctx).telephone).toBeNull();
  });
  it("prénom et nom complets toujours présents", () => {
    expect(m.prenomLignes.join("")).toBe("Lea");
    expect(m.nomLignes.join(" ")).toBe("Marchand");
  });
});

describe("noms et e-mails longs", () => {
  it("taille du nom : 13, 11 puis 9,5", () => {
    expect(tailleNom("Marchand")).toBe(13);
    expect(tailleNom("Delorme-Marchand")).toBe(11);
    expect(tailleNom("Della Chiesa-Montmorency")).toBe(9.5);
  });
  it("« Marie-Gabrielle » : prénom réduit et coupé au trait d'union", () => {
    const m = modeleCarte(identiteCarteDe(dossier({ prenom: "Marie-Gabrielle" })), ctx);
    expect(m.taillePrenom).toBeLessThan(22);
    expect(m.prenomLignes).toEqual(["Marie-", "Gabrielle"]);
  });
  it("« Della Chiesa-Montmorency » : taille réduite, texte intact", () => {
    const m = modeleCarte(identiteCarteDe(dossier({ nom: "Della Chiesa-Montmorency" })), ctx);
    expect(m.tailleNom).toBeLessThan(13);
    expect(m.nomLignes.join("").replace(/\s/g, "")).toBe("DellaChiesa-Montmorency");
  });
  it("e-mail de 45 signes : jamais tronqué, coupé à « @ »", () => {
    const e = `${"prenom.nom.tres.long".padEnd(20, "x")}${"y".repeat(10)}@exemple-entreprise.test`;
    expect(e.length).toBeGreaterThanOrEqual(45);
    const r = mettreEmail(e);
    expect(r.lignes.join("")).toBe(e);
    expect(r.lignes.at(-1)?.startsWith("@")).toBe(true);
    // Aucune ligne ne dépasse la colonne de 40 mm (≈ 29 signes à 7 pt) : l'e-mail ne passe plus sous le QR.
    for (const l of r.lignes.filter((x) => !x.startsWith("@")))
      expect(l.length).toBeLessThanOrEqual(26);
  });
  it("identifiant très long : coupé au séparateur le plus proche du milieu, sans rien perdre", () => {
    const e = "marie-charlotte.de-villeneuve-montmorency@cabinet-conseil-exemple.test";
    const r = mettreEmail(e);
    expect(r.lignes).toEqual([
      "marie-charlotte.de-",
      "villeneuve-montmorency",
      "@cabinet-conseil-exemple.test",
    ]);
    expect(r.lignes.join("")).toBe(e);
  });
  it("e-mail : 8 pt, puis 7 pt au-delà de 30", () => {
    expect(mettreEmail("a@b.test").taille).toBe(8);
    expect(mettreEmail(`${"a".repeat(26)}@b.test`).taille).toBe(7);
  });
});

describe("formaterTelephone", () => {
  it.each([
    ["0612345678", "06 12 34 56 78"],
    ["06.12.34.56.78", "06 12 34 56 78"],
    ["+33612345678", "+33 6 12 34 56 78"],
    ["+32 470 12 34 56", "+32 470 12 34 56"],
    ["", null],
  ])("%j → %j", (a, b) => expect(formaterTelephone(a)).toBe(b));
});

describe("monogramme de l'arche", () => {
  it("l'initiale du prénom, en capitale ; jamais de photo", () => {
    const m = modeleCarte(
      { prenom: "élodie", nom: "Durand", telephone: null, email: "e@x.test" },
      { palette: "neutre", accord: "f", pageEnLigne: false, urlQr: "https://axion-ia.com/c/x" },
    );
    expect(m.initiale).toBe("É");
  });
});

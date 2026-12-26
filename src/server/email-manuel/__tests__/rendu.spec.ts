// @vitest-environment node
//
// Règles du texte saisi : adresses web comptées, premier contact, texte vide.
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { adressesWeb, corpsSansTexte } from "@/lib/email-manuel/composeur";
import { rendreEmailManuel, type EntreeRendu } from "../rendu";

beforeEach(() => {
  vi.stubEnv("OPPOSITION_JETON_SECRET", "secret-de-test-assez-long-pour-le-hmac-0123456789");
});

const BASE: EntreeRendu = {
  objet: "Suite à notre échange",
  corpsSource: "Bonjour Camille,\n\nMerci pour votre temps.",
  signature: "L'équipe Axion-IA.com",
  destinataire: "camille@exemple-fictif.fr",
};

describe("adresses web du texte", () => {
  it.each([
    ["[ici](https://a.example/x)", 1],
    ["voir https://a.example/x. Puis www.b.example !", 2],
    ["voir exemple.fr/page et autre-site.com", 2],
    ["https://exemple.fr et www.exemple.fr/", 1],
    ["écrire à camille@exemple.fr ou jean.co@exemple.fr", 0],
    ["L'équipe Axion-IA.com", 0],
    ["axion-ia.com/fr/appel", 1],
    ["à 9 h, p. ex. demain.", 0],
  ])("%s → %i", (texte, n) => {
    expect(adressesWeb(texte)).toHaveLength(n);
  });
});

describe("corps sans texte", () => {
  it.each(["", "Bonjour,", "Bonjour Camille,\n\n", "Bonjour Madame Martin,\n\n  \n"])(
    "%j est sans texte",
    (c) => expect(corpsSansTexte(c)).toBe(true),
  );
  it.each(["Merci.", "Bonjour Camille,\n\nMerci."])("%j porte un texte", (c) =>
    expect(corpsSansTexte(c)).toBe(false),
  );
});

describe("premier contact", () => {
  const premier = { ...BASE, premierContact: true, origineAdresse: "une rencontre" };

  it("sans destinataire : refusé", async () => {
    await expect(rendreEmailManuel({ ...premier, destinataire: " " })).rejects.toThrow(
      /sans destinataire/,
    );
  });
  it.each([undefined, "", "  "])("sans origine (%j) : refusé", async (origineAdresse) => {
    await expect(rendreEmailManuel({ ...premier, origineAdresse })).rejects.toThrow(/d'où vient/);
  });
  it.each(["https://annuaire.example", "annuaire.fr", "le site Axion-IA.com"])(
    "origine avec une adresse web (%s) : refusée",
    async (origineAdresse) => {
      await expect(rendreEmailManuel({ ...premier, origineAdresse })).rejects.toThrow(
        /adresse web/,
      );
    },
  );
  it("une adresse web au premier contact, deux ensuite", async () => {
    const corpsSource = "Bonjour,\n\nhttps://a.example et https://b.example";
    await expect(rendreEmailManuel({ ...premier, corpsSource })).rejects.toThrow(/une seule/);
    await expect(rendreEmailManuel({ ...BASE, corpsSource })).resolves.toBeDefined();
    await expect(
      rendreEmailManuel({ ...BASE, corpsSource: `${corpsSource} et https://c.example` }),
    ).rejects.toThrow(/2 adresses/);
  });
  it("dit la conservation, l'effacement et la CNIL ; « Vos droits » tient en deux paragraphes", async () => {
    const r = await rendreEmailManuel(premier);
    const bloc = r.texte.slice(r.texte.indexOf("Pourquoi vous recevez"));
    expect(bloc).toMatch(/Combien de temps/);
    expect(bloc).toMatch(/l'effacement de vos données/);
    expect(bloc).toContain("CNIL");
    const droits = [...r.html.matchAll(/<p[^>]*>(.*?)<\/p>/gs)].map((m) => m[1]!);
    expect(droits.filter((p) => /opposer à nos messages|CNIL/.test(p))).toHaveLength(2);
  });
});

describe("réglages et menus", () => {
  const lire = (f: string) => readFileSync(path.join(process.cwd(), f), "utf8");

  it("nom d'expéditeur et signature par défaut portent « .com »", () => {
    const env = lire("src/env.ts");
    expect(env).toContain('.default("Axion-IA.com")');
    expect(env).toContain('.default("L\'équipe Axion-IA.com")');
  });
  it("le gabarit n'est pas proposé dans le menu des règles d'envoi", () => {
    const page = lire("src/app/[locale]/(admin)/[adminPrefix]/qualiopi/emails/page.tsx");
    const liste = /const TEMPLATES_REGLABLES[\s\S]*?;/.exec(page)![0];
    expect(liste).toContain('t !== "email-manuel"');
  });
});

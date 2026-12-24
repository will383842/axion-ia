/**
 * Les gabarits saluent avec `prenom` : un émetteur qui l'oublie ferait retomber
 * l'e-mail sur « Bonjour, » sans que rien ne le dise. Garde sur le source : chaque
 * charge qui porte le stagiaire ou le contact porte aussi de quoi le saluer.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { identiteContact } from "../identite-contact";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const compter = (s: string, re: RegExp) => [...s.matchAll(re)].length;

describe("chaque envoi aux stagiaires porte le prénom", () => {
  it.each([
    ["src/server/qualiopi/notifications/notifications-service.ts", 8],
    ["src/server/actions/qualiopi/portail.ts", 1],
    ["src/server/qualiopi/portail/portail-service.ts", 1],
    ["src/server/qualiopi/emargement/envoi-liens.ts", 1],
    ["src/server/qualiopi/confirmation-presence/envois.ts", 1],
  ])("%s : %i charge(s) nom + prénom", (fichier, attendu) => {
    expect(compter(lire(fichier), /stagiairePrenomNom: [^\n]+,\n\s+prenom: /g)).toBe(attendu);
  });

  it("aménagements : le récapitulatif au stagiaire porte son prénom", () => {
    expect(lire("src/server/qualiopi/adaptation/automatique/remises.ts")).toContain(
      "{ ...commun, prenom: i.trainee.prenom }",
    );
  });

  it.each([
    ["src/server/qualiopi/notifications/notifications-service.ts", 2],
    ["src/server/qualiopi/positionnement/temps2.ts", 1],
    ["src/server/qualiopi/confirmation-presence/envois.ts", 1],
  ])("%s : %i charge(s) au contact du client", (fichier, attendu) => {
    expect(compter(lire(fichier), /\.\.\.identiteContact\(/g)).toBe(attendu);
  });

  it("identiteContact : champs de la fiche client, un champ vide est omis", () => {
    expect(
      identiteContact({
        contactCivilite: "madame",
        contactPrenom: "Alex",
        contactNomFamille: "Martin",
      }),
    ).toEqual({ civilite: "madame", prenom: "Alex", nomFamille: "Martin" });
    expect(identiteContact({ contactCivilite: null, contactPrenom: "" })).toEqual({});
  });
});

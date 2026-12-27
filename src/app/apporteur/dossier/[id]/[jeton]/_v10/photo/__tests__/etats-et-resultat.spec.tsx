// DS-18 : les 9 états de « Ma photo » ont un titre et un message sobres ; l'adresse de résultat est en listes fermées.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MESSAGE_ACTE_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/message-signature";
import { ETATS_PHOTO_ESPACE } from "@/server/equipe/photo-auto/etats";

import { TEXTES_PHOTO_V10, TITRE_ETAT } from "../../textes-v10/photo";
import { CarteEtat, messageEtat } from "../EtatsPhoto";
import { adresseResultat, lireResultat } from "../../../_communs/resultat-photo";

const INTERDITS = [/!/, /il vous reste/i, /plus que/i, /encore \d/i, /bravo/i, /Axion-IA(?!\.com)/];

describe("9 états", () => {
  for (const etat of ETATS_PHOTO_ESPACE) {
    it(`${etat} : titre, message, aucun texte interdit`, () => {
      const html = renderToStaticMarkup(
        <CarteEtat etat={etat} motif={null} note={null} pagePubliee />,
      );
      const texte = html.replace(/<[^>]+>/g, " ");
      expect(TITRE_ETAT[etat].length).toBeGreaterThan(3);
      expect(
        messageEtat({ etat, motif: null, note: null, pagePubliee: true }).length,
      ).toBeGreaterThan(10);
      for (const re of INTERDITS) expect(texte).not.toMatch(re);
    });
  }
  it("à refaire : le motif parle, et la photo actuelle reste en place", () => {
    const t = messageEtat({
      etat: "a_refaire",
      motif: "plusieurs_visages",
      note: null,
      pagePubliee: false,
    });
    expect(t).toContain("plusieurs visages");
    expect(t).toContain("Votre photo actuelle reste en place");
  });
  it("sans page publique, la page publique n'est pas citée", () => {
    const t = messageEtat({
      etat: "mise_a_jour_partout",
      motif: null,
      note: null,
      pagePubliee: false,
    });
    expect(t).not.toContain("page publique");
  });
  it("aucun texte ne parle de la carte de visite avec une photo", () => {
    expect(TEXTES_PHOTO_V10.intro).toContain("jamais sur votre carte de visite");
  });
});

describe("résultat dans l'adresse", () => {
  it("valeurs hors liste ignorées", () => {
    expect(lireResultat({ r: "<script>", m: "x", n: "y" })).toEqual({
      etat: null,
      motif: null,
      note: null,
    });
    expect(lireResultat({ r: ["a_refaire"] }).etat).toBeNull();
  });
  it("acte réservé à l'apporteur : la note voyage et la phrase s'affiche", () => {
    const u = adresseResultat("/b", { etat: "verification_indisponible", note: "emprunt" });
    const lu = lireResultat(Object.fromEntries(new URL(u, "http://x").searchParams));
    expect(lu.note).toBe("emprunt");
    expect(messageEtat({ etat: lu.etat!, motif: null, note: lu.note, pagePubliee: false })).toBe(
      MESSAGE_ACTE_EMPRUNT,
    );
  });
  it("aller-retour", () => {
    const u = adresseResultat("/b", { etat: "a_refaire", motif: "floue" });
    const q = Object.fromEntries(new URL(u, "http://x").searchParams);
    expect(lireResultat(q)).toEqual({ etat: "a_refaire", motif: "floue", note: null });
  });
});

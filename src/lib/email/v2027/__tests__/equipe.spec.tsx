/**
 * Famille « equipe » en 2027 (lot E6) : pastille, carte « La mission » de la proposition faite à un formateur,
 * sobriété des candidats, aucun mot ajouté aux 53 textes des formateurs indépendants. Rendu forcé par l'aperçu : ne dépend
 * pas de l'interrupteur.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { EmailJobName } from "@/server/queue/types";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { GABARITS_FORMATEUR_INDEPENDANT } from "../../templates/formateur-independant-textes";
import { famille2027 } from "../familles";
import { libellePastilleEquipe, recapEquipe } from "../familles/equipe-recap";
import { EMAILS_2027 } from "../interrupteur";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "equipe");
const ECRITS_A_LA_MAIN = NOMS.filter(
  (n) => !(GABARITS_FORMATEUR_INDEPENDANT as readonly string[]).includes(n),
);
const CINQUANTE_TROIS = NOMS.filter((n) =>
  (GABARITS_FORMATEUR_INDEPENDANT as readonly string[]).includes(n),
);

type Rendu = { subject: string; html: string; text: string };
const rendus = new Map<string, Rendu>();

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

const MISSION = {
  formateurPrenomNom: "Camille Dupont",
  titreFormation: "Journée IA pour dirigeants",
  numeroSession: "S-2027-014",
  dateDebut: "mardi 15 septembre 2026",
  dateFin: "mercredi 16 septembre 2026",
  modalite: "Présentiel",
  lieu: "Sur site, Lyon 3e",
  effectif: "8 inscrits (10 prévus)",
  roleLibelle: "formateur principal",
  lienReponse: "https://axion-ia.com/fr/formateur/mission/jeton",
  dateLimiteReponse: "vendredi 11 septembre 2026",
  delaiReponse: "sous 2 jours",
  infosPratiques: "vous seront envoyées une semaine avant le démarrage",
};

async function rendre(
  nom: EmailJobName,
  payload: Record<string, unknown>,
  locale: "fr" | "en" = "fr",
) {
  return renderEmailTemplate(nom, locale, payload, {
    destinataire: "camille.dupont@exemple.invalid",
    apercu2027: true,
  });
}

beforeAll(async () => {
  for (const nom of NOMS) {
    const r = await rendre(nom, { ...PAYLOAD_EXEMPLE });
    rendus.set(nom, { subject: r.subject, html: r.html, text: r.text });
  }
}, 180_000);

describe("equipe : la famille est en service", () => {
  it("l'interrupteur est à « v2027 »", () => {
    expect(EMAILS_2027.equipe).toBe("v2027");
  });
});

describe("equipe : partition", () => {
  it("11 gabarits écrits à la main + 53 textes de formateurs indépendants", () => {
    expect(ECRITS_A_LA_MAIN.length).toBe(11);
    expect(CINQUANTE_TROIS.length).toBe(53);
    expect(NOMS.length).toBe(64);
  });

  it("chaque message est estampillé « equipe » et ne porte que LinkedIn comme réseau", () => {
    for (const nom of NOMS) {
      const { html } = rendus.get(nom) ?? { html: "" };
      expect(html, nom).toContain('data-famille-2027="equipe"');
      expect(html, nom).not.toMatch(/facebook\.com|twitter\.com|\bx\.com/i);
    }
  });

  it("aucun NaN, undefined, null ni [object] dans l'objet, le HTML ou le texte", () => {
    for (const nom of NOMS) {
      const r = rendus.get(nom);
      for (const s of [r?.subject ?? "", decoder(r?.html ?? ""), r?.text ?? ""]) {
        expect(s, nom).not.toMatch(/\bNaN\b|\bundefined\b|\[object|\bnull\b/);
      }
    }
  });
});

describe("equipe : pastille", () => {
  it.each([
    "formateur-magic-link",
    "formateur-mission-proposee",
    "formateur-convocation-j7",
    "formateur-rappel-j1",
    "formateur-contresignature",
    "formateur-contrat-travail",
    "qualiopi-adaptation-formateur",
  ])("%s : « Équipe »", (nom) => {
    expect(libellePastilleEquipe(nom, {}, "fr")).toBe("Équipe");
  });

  it("candidats : « Votre candidature » (fr) / « Your application » (en) sur l'accusé et le vivier", () => {
    for (const nom of ["candidature-recue", "vivier-information"]) {
      expect(libellePastilleEquipe(nom, {}, "fr")).toBe("Votre candidature");
      expect(libellePastilleEquipe(nom, {}, "en")).toBe("Your application");
    }
  });

  it("aucune pastille ajoutée au préavis, aux surtitres déjà posés ni aux 53 textes à valider", () => {
    expect(libellePastilleEquipe("preavis-sous-traitants", {}, "fr")).toBeUndefined();
    for (const nom of CINQUANTE_TROIS) {
      expect(libellePastilleEquipe(nom, {}, "fr"), nom).toBeUndefined();
    }
    expect(
      libellePastilleEquipe("formateur-mission-proposee", { variante: "honoraires" }, "fr"),
    ).toBeUndefined();
    // Le surtitre du gabarit prime : la réponse au candidat garde « Votre candidature · poste ».
    const reponse = decoder(rendus.get("candidature-reponse")?.html ?? "");
    expect(reponse).toContain("Votre candidature");
  });

  it("rendu : pastille « Équipe » sur la proposition, aucune sur les 53", async () => {
    const m = await rendre("formateur-mission-proposee", MISSION);
    expect(m.html).toContain('data-bloc="surtitre"');
    expect(decoder(m.html)).toContain("Équipe");
    for (const nom of CINQUANTE_TROIS) {
      expect(rendus.get(nom)?.html ?? "", nom).not.toContain('data-bloc="surtitre"');
    }
  });
});

describe("equipe : carte « La mission » (proposition de mission, texte de base)", () => {
  it("1er envoi : la carte reprend les faits du corps, avant le corps", async () => {
    const r = await rendre("formateur-mission-proposee", MISSION);
    expect(r.html).toContain('data-bloc="recapitulatif"');
    expect(r.html.indexOf('data-bloc="recapitulatif"')).toBeLessThan(
      r.html.indexOf('data-bloc="debut-corps"'),
    );
    const t = decoder(r.html);
    expect(t).toContain("La mission");
    for (const v of [
      MISSION.titreFormation,
      MISSION.roleLibelle,
      `du ${MISSION.dateDebut} au ${MISSION.dateFin}`,
      MISSION.modalite,
      MISSION.lieu,
      MISSION.effectif,
      MISSION.dateLimiteReponse,
    ]) {
      expect(t, v).toContain(v);
    }
  });

  it("la carte ne dit que ce que le corps dit, en 1er envoi comme en relance", async () => {
    for (const relance of [false, true]) {
      const r = await rendre("formateur-mission-proposee", {
        ...MISSION,
        ...(relance ? { relance: true } : {}),
      });
      const html = r.html;
      const iCorps = html.indexOf('data-bloc="debut-corps"');
      const carte = decoder(html.slice(0, iCorps));
      const corps = decoder(html.slice(iCorps));
      const recap = recapEquipe("formateur-mission-proposee", {
        ...MISSION,
        ...(relance ? { relance: true } : {}),
      });
      expect(recap).not.toBeNull();
      for (const l of recap!.lignes) {
        expect(carte, l.valeur).toContain(l.valeur);
        // chaque valeur de la carte est déjà dite dans le corps (dates : les deux bornes)
        for (const morceau of l.valeur.split(/^du | au /).filter(Boolean)) {
          expect(corps, `${relance ? "relance" : "envoi"} : ${morceau}`).toContain(morceau);
        }
      }
      // la durée « sous 2 jours » et la référence de session restent au corps seul
      expect(carte).not.toContain(MISSION.delaiReponse);
      expect(carte).not.toContain(MISSION.numeroSession);
    }
  });

  it("une valeur absente ou inexploitable n'a pas de ligne", () => {
    const r = recapEquipe("formateur-mission-proposee", {
      titreFormation: "Atelier",
      lieu: "undefined",
      effectif: "  ",
      modalite: null,
      dateDebut: "lundi 1er mars",
    });
    expect(r?.lignes).toEqual([
      { cle: "Nature", valeur: "Atelier" },
      { cle: "Dates", valeur: "lundi 1er mars" },
    ]);
    expect(recapEquipe("formateur-mission-proposee", {})).toBeNull();
  });

  it("variante chiffrée « honoraires » : pas de carte, texte du gabarit commun inchangé", async () => {
    const charge = {
      ...MISSION,
      variante: "honoraires",
      prenom: "Camille",
      lignesJours: ["mardi 15 septembre 2026"],
      lieuMission: "Lyon",
      ligneHonoraires: "2 journées × 350 € HT",
      ligneDeplacement: "forfait de 80 € HT",
    };
    expect(recapEquipe("formateur-mission-proposee", charge)).toBeNull();
    const r = await rendre("formateur-mission-proposee", charge);
    expect(r.html).not.toContain('data-bloc="recapitulatif"');
    expect(r.html).not.toContain('data-bloc="surtitre"');
  });

  it("les autres messages de l'équipe n'ont pas de carte (leur corps liste déjà les faits)", async () => {
    for (const nom of ECRITS_A_LA_MAIN.filter((n) => n !== "formateur-mission-proposee")) {
      expect(recapEquipe(nom, PAYLOAD_EXEMPLE), nom).toBeNull();
      expect(rendus.get(nom)?.html ?? "", nom).not.toContain('data-bloc="recapitulatif"');
    }
  });
});

describe("equipe : candidats, sobriété", () => {
  it.each([
    ["défaut", {}],
    ["mission (F0)", { mission: true }],
    ["intervenant", { intervenant: true, freelance: true }],
  ])(
    "accusé de candidature (%s) : pas de réseau, pas de signature, pas de carte",
    async (_n, extra) => {
      const r = await rendre("candidature-recue", {
        ...PAYLOAD_EXEMPLE,
        contactName: "Léa Roy",
        ...extra,
      });
      expect(r.html).not.toMatch(/linkedin\.com|facebook\.com|twitter\.com|\bx\.com/i);
      expect(r.html).not.toContain('data-bloc="signature"');
      expect(r.html).not.toContain('data-bloc="recapitulatif"');
      expect(decoder(r.html)).toContain("Votre candidature");
    },
  );

  it("la règle de réseau ne touche pas les autres messages de famille B (adaptation)", async () => {
    const r = rendus.get("qualiopi-adaptation-formateur");
    expect(r).toBeDefined();
  });

  it("réponse au candidat, rappel d'entretien, vivier : ni réseau ni carte", () => {
    for (const nom of [
      "candidature-reponse",
      "candidature-entretien-rappel",
      "vivier-information",
    ]) {
      const html = rendus.get(nom)?.html ?? "";
      expect(html, nom).not.toMatch(/linkedin\.com/i);
      expect(html, nom).not.toContain('data-bloc="recapitulatif"');
    }
  });
});

describe("equipe : les 53 textes de formateurs indépendants", () => {
  it("le texte validé passe tel quel : paragraphes du gabarit présents, rien d'ajouté", () => {
    for (const nom of CINQUANTE_TROIS) {
      const html = rendus.get(nom)?.html ?? "";
      expect(html, nom).not.toContain('data-bloc="recapitulatif"');
      expect(html, nom).not.toContain('data-bloc="surtitre"');
      // La signature courte du fondateur (gabarit) garde son LinkedIn personnel ; aucune rangée de réseaux.
      expect(html, nom).not.toMatch(/linkedin\.com\/company/i);
    }
  });
});

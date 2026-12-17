/**
 * Famille « rendez-vous » en 2027 (lot E2) : carte « Votre échange » tirée de la charge déjà formatée, pastille
 * « Rendez-vous », jamais « Diagnostic IA », aucun NaN ni « undefined ». L'interrupteur reste « ancienne » : on
 * rend en aperçu.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { EmailJobName } from "@/server/queue/types";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { EMAIL_TEMPLATE_NAMES, renderEmailTemplate } from "../../templates";
import { corpsParagraphes } from "../../templates/__tests__/regles-chassis";
import { famille2027 } from "../familles";
import { recapRendezVous } from "../familles/rendez-vous-recap";
import { EMAILS_2027 } from "../interrupteur";
import { adressesDuHtml } from "./regles-delivrabilite";

const NOMS = EMAIL_TEMPLATE_NAMES.filter((n) => famille2027(n) === "rendez-vous");

type Charge = Record<string, unknown>;
const base: Charge = {
  prenom: "Camille",
  date: "jeudi 22 octobre",
  heure: "11:00",
  dureeMinutes: 45,
  cancelUrl: "https://axion-ia.com/fr/rdv/annuler/abc",
  rescheduleUrl: "https://axion-ia.com/fr/rdv/reporter/abc",
};
const CAS: ReadonlyArray<{ id: string; nom: EmailJobName; charge: Charge }> = [
  {
    id: "appel-j1",
    nom: "appel-rappel-j1",
    charge: {
      ...base,
      moment: "j1",
      format: "visio",
      lieu: "https://meet.google.com/abc-defg-hij",
    },
  },
  {
    id: "appel-h1",
    nom: "appel-rappel",
    charge: {
      ...base,
      moment: "h1",
      format: "visio",
      lieu: "https://meet.google.com/abc-defg-hij",
    },
  },
  {
    id: "appel-sans-moment",
    nom: "appel-rappel",
    charge: { ...base, format: "visio", lieu: "https://meet.google.com/abc-defg-hij" },
  },
  {
    id: "appel-confirmation",
    nom: "appel-confirme",
    charge: {
      ...base,
      moment: "confirmation",
      format: "visio",
      lieu: "https://meet.google.com/abc-defg-hij",
    },
  },
  {
    id: "appel-diagnostic",
    nom: "appel-confirme",
    charge: {
      ...base,
      moment: "confirmation",
      typeRendezVous: "diagnostic",
      format: "visio",
      lieu: "https://meet.google.com/abc-defg-hij",
    },
  },
  {
    id: "salon-confirme",
    nom: "rdv-salon-confirme",
    charge: { ...base, moment: "confirmation", salon: "gofab" },
  },
  { id: "salon-j2", nom: "rdv-salon-rappel-j2", charge: { ...base, moment: "j2", salon: "gofab" } },
  { id: "salon-j1", nom: "rdv-salon-rappel-j1", charge: { ...base, moment: "j1", salon: "gofab" } },
  {
    id: "rencontre",
    nom: "rencontre-invitation",
    charge: {
      titre: "Point",
      debutIso: "2026-10-23T08:30:00.000Z",
      dureeMin: 30,
      lienVisio: "https://meet.google.com/abc-defg-hij",
    },
  },
  {
    id: "questionnaire",
    nom: "questionnaire-avant-audit",
    charge: {
      prenom: "Camille",
      lien: "https://axion-ia.com/fr/questionnaire/abc",
      auditTexte: "vendredi 6 novembre à 8 h 30",
      auditCourt: "6 novembre",
      lieuAudit: "dans vos locaux",
    },
  },
  {
    id: "questionnaire-relance",
    nom: "questionnaire-avant-audit-relance",
    charge: {
      rang: 1,
      prenom: "Camille",
      lien: "https://axion-ia.com/fr/questionnaire/abc",
      auditTexte: "vendredi 6 novembre à 8 h 30",
      auditCourt: "6 novembre",
    },
  },
];
const AVEC_CARTE = [
  "appel-j1",
  "appel-h1",
  "appel-sans-moment",
  "salon-confirme",
  "salon-j2",
  "salon-j1",
  "rencontre",
  "questionnaire",
  "questionnaire-relance",
];
const rendus = new Map<string, { subject: string; html: string; text: string }>();
const rendusExemple = new Map<string, { subject: string; html: string; text: string }>();

beforeAll(async () => {
  for (const cas of CAS) {
    const r = await renderEmailTemplate(
      cas.nom,
      "fr",
      { ...PAYLOAD_EXEMPLE, ...cas.charge },
      { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
    );
    rendus.set(cas.id, { subject: r.subject, html: r.html, text: r.text });
  }
  for (const nom of NOMS) {
    const r = await renderEmailTemplate(
      nom,
      "fr",
      { ...PAYLOAD_EXEMPLE },
      { destinataire: "camille.dupont@exemple.invalid", apercu2027: true },
    );
    rendusExemple.set(nom, { subject: r.subject, html: r.html, text: r.text });
  }
}, 120_000);

const decoder = (s: string): string =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;|\u00a0|\u202f/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();

describe("rendez-vous : l'interrupteur reste éteint", () => {
  it("la famille est « ancienne »", () => {
    expect(EMAILS_2027["rendez-vous"]).toBe("ancienne");
  });
});

describe("rendez-vous : chaque message rendu en 2027", () => {
  it("la famille compte ses 13 noms", () => {
    expect(NOMS.length).toBe(13);
  });

  it("estampille de famille, pastille « Rendez-vous » quand le gabarit n'en pose pas", () => {
    for (const nom of NOMS) {
      expect(rendusExemple.get(nom)?.html, nom).toContain('data-famille-2027="rendez-vous"');
    }
    expect(decoder(rendus.get("salon-j2")?.html ?? "")).toContain("Rendez-vous");
    expect(rendus.get("salon-j2")?.html).toContain('data-bloc="surtitre"');
  });

  it("aucun « Diagnostic IA » dans la pastille ni dans la carte, même si le gabarit l'écrit encore", () => {
    for (const cas of CAS) {
      const html = rendus.get(cas.id)?.html ?? "";
      const pastille = /data-bloc="surtitre"[^>]*>([^<]*)</.exec(html)?.[1] ?? "";
      expect(pastille, cas.id).not.toMatch(/diagnostic\s+ia/i);
      const carte = /data-bloc="recapitulatif"[\s\S]*?<\/table>/.exec(html)?.[0] ?? "";
      expect(decoder(carte), cas.id).not.toMatch(/diagnostic\s+ia/i);
    }
    // Depuis EC, le gabarit dit lui-même « Échange gratuit » (plus de « Diagnostic IA gratuit ») : la pastille propre au gabarit est gardée ;
    // le repli « Rendez-vous » ne joue que si un gabarit ré-écrit « Diagnostic IA » (couvert par HABILLAGE_RENDEZ_VOUS).
    const diag = rendus.get("appel-diagnostic")?.html ?? "";
    expect(/data-bloc="surtitre"[^>]*>([^<]*)</.exec(diag)?.[1]).toBe("Échange gratuit");
  });

  it("aucun réseau autre que LinkedIn", () => {
    for (const cas of CAS) {
      expect(rendus.get(cas.id)?.html, cas.id).not.toMatch(/facebook\.com|twitter\.com|\bx\.com/i);
    }
  });

  it("aucun NaN, undefined, null ni [object] dans l'objet, le HTML ou le texte", () => {
    for (const nom of NOMS) {
      const r = rendusExemple.get(nom);
      for (const s of [r?.subject ?? "", decoder(r?.html ?? ""), r?.text ?? ""]) {
        expect(s, nom).not.toMatch(/\bNaN\b|\bundefined\b|\[object|\bnull\b/);
      }
    }
  });

  it("les rendez-vous datés portent la carte, reprise mot pour mot de la charge", () => {
    for (const id of AVEC_CARTE) {
      const r = rendus.get(id);
      expect(r?.html, id).toContain('data-bloc="recapitulatif"');
      expect(r?.text, id).toMatch(/Votre échange|Votre rendez-vous/);
    }
    const j1 = decoder(rendus.get("appel-j1")?.html ?? "");
    expect(j1).toContain("Votre échange");
    expect(j1).toContain("45 minutes");
    expect(j1).toContain("En visioconférence");
    const confirme = decoder(rendus.get("salon-confirme")?.html ?? "");
    expect(confirme).toContain("jeudi 22 octobre à 11:00");
    const q = decoder(rendus.get("questionnaire")?.html ?? "");
    expect(q).toContain("vendredi 6 novembre à 8 h 30");
    expect(q).toContain("dans vos locaux");
  });

  it("la confirmation d'un appel garde son récapitulatif de gabarit, sans second bloc", () => {
    for (const id of ["appel-confirmation", "appel-diagnostic"]) {
      expect(rendus.get(id)?.html, id).not.toContain('data-bloc="recapitulatif"');
    }
  });

  it("J-1 et H-1 ne répètent pas la date que le gabarit tait", () => {
    for (const id of ["appel-j1", "appel-h1", "salon-j1"]) {
      const carte =
        /data-bloc="recapitulatif"[\s\S]*?<\/table>\s*<\/td>/.exec(
          rendus.get(id)?.html ?? "",
        )?.[0] ?? "";
      expect(decoder(carte), id).not.toContain("jeudi 22 octobre");
      expect(decoder(carte), id).toContain("11:00");
    }
  });

  it("jamais de ligne « Avec » (aucune charge ne nomme la personne) ni de promesse de durée ajoutée", () => {
    for (const id of AVEC_CARTE) {
      const carte =
        /data-bloc="recapitulatif"[\s\S]*?<\/table>\s*<\/td>/.exec(
          rendus.get(id)?.html ?? "",
        )?.[0] ?? "";
      expect(decoder(carte), id).not.toMatch(/\bAvec\b|valable|jours|heures après/i);
    }
  });

  it("la carte n'ajoute aucun lien et le corps du gabarit reste", () => {
    for (const id of AVEC_CARTE) {
      const html = rendus.get(id)?.html ?? "";
      expect(new Set(adressesDuHtml(html)).size, id).toBeLessThanOrEqual(9);
      expect(corpsParagraphes(html).length, id).toBeGreaterThan(0);
    }
  });

  it("le lien « Ne plus recevoir » est gardé sur les messages de service", () => {
    for (const id of ["appel-j1", "salon-confirme", "appel-confirmation"]) {
      expect(rendus.get(id)?.html, id).toContain("/api/unsubscribe");
    }
  });

  it("les messages sans rendez-vous daté n'ont aucun bloc ajouté", () => {
    for (const nom of [
      "rappel-confirme",
      "visio-email-suivi",
      "questionnaire-avant-audit-confirmation",
      "questionnaire-relance-equipe",
    ]) {
      expect(rendusExemple.get(nom)?.html, nom).not.toContain('data-bloc="recapitulatif"');
    }
  });
});

describe("recapRendezVous : valeurs telles que posées par l'émetteur", () => {
  it("salon : date et heure jointes par « à », durée de la charge, jamais les 20 minutes par défaut du gabarit", () => {
    const r = recapRendezVous("rdv-salon-rappel-j2", { ...base, moment: "j2" }, "fr");
    expect(r?.titre).toBe("Votre rendez-vous");
    expect(r?.lignes).toEqual([
      { cle: "Quand", valeur: "jeudi 22 octobre à 11:00" },
      { cle: "Durée", valeur: "45 minutes" },
    ]);
    const sans = recapRendezVous("rdv-salon-confirme", { heure: "11:00" }, "fr");
    expect(sans?.lignes).toEqual([{ cle: "Heure", valeur: "11:00" }]);
  });

  it("appel : le lieu physique est repris tel que posé, le canal inconnu n'est pas deviné", () => {
    const place = recapRendezVous(
      "appel-rappel-j1",
      { heure: "11:00", moment: "j1", format: "sur_place", lieu: "12 rue de l'Exemple, Grenoble" },
      "fr",
    );
    expect(place?.lignes).toContainEqual({ cle: "Où", valeur: "12 rue de l'Exemple, Grenoble" });
    const tel = recapRendezVous(
      "appel-rappel-j1",
      { heure: "11:00", moment: "j1", format: "telephone", lieu: "+33 6 00 00 00 00" },
      "fr",
    );
    expect(tel?.lignes).toContainEqual({ cle: "Où", valeur: "Par téléphone" });
    expect(JSON.stringify(tel)).not.toContain("+33");
    const inconnu = recapRendezVous(
      "appel-rappel-j1",
      { heure: "11:00", moment: "j1", format: "inconnu" },
      "fr",
    );
    expect(inconnu?.lignes.some((l) => l.cle === "Où")).toBe(false);
  });

  it("jamais de NaN, undefined, durée nulle ni chaîne vide : la ligne est omise ; rien = pas de bloc", () => {
    const r = recapRendezVous(
      "appel-rappel",
      { heure: "NaN", date: "  ", dureeMinutes: Number.NaN, moment: "h1" },
      "fr",
    );
    expect(r).toBeNull();
    expect(
      recapRendezVous("appel-rappel", { heure: "11:00", dureeMinutes: 0 }, "fr")?.lignes,
    ).toEqual([{ cle: "Heure", valeur: "11:00" }]);
  });

  it("rencontre : date lue par le formateur du gabarit, durée de la charge, canal que le corps dit", () => {
    const r = recapRendezVous(
      "rencontre-invitation",
      { debutIso: "2026-10-23T08:30:00.000Z", dureeMin: 30 },
      "fr",
    );
    expect(r?.lignes[0]).toEqual({ cle: "Quand", valeur: "vendredi 23 octobre à 10 h 30" });
    expect(r?.lignes).toContainEqual({ cle: "Durée", valeur: "30 minutes" });
    expect(
      recapRendezVous("rencontre-invitation", { debutIso: "pas une date" }, "fr")?.lignes,
    ).toEqual([{ cle: "Où", valeur: "Visioconférence Google Meet" }]);
  });

  it("les autres noms et les noms inconnus n'ont aucun récapitulatif", () => {
    expect(recapRendezVous("rappel-confirme", base, "fr")).toBeNull();
    expect(recapRendezVous("visio-email-suivi", base, "fr")).toBeNull();
    expect(recapRendezVous("appel-confirme", { ...base, moment: "confirmation" }, "fr")).toBeNull();
    expect(recapRendezVous("nom-inconnu", base, "fr")).toBeNull();
  });

  it("la version anglaise reprend les mêmes valeurs", () => {
    const r = recapRendezVous("rdv-salon-rappel-j2", { ...base, moment: "j2" }, "en");
    expect(r?.titre).toBe("Your appointment");
    expect(r?.lignes[0]?.valeur).toBe("jeudi 22 octobre at 11:00");
  });
});

describe("questionnaires : la carte ne dit que ce que le corps dit", () => {
  const base = { auditTexte: "vendredi 6 novembre à 8 h 30", lieuAudit: "dans vos locaux" };
  it("relance rang 1 : date seule", () => {
    const r = recapRendezVous("questionnaire-avant-audit-relance", { ...base, rang: 1 }, "fr");
    expect(r?.lignes.map((l) => l.cle)).toEqual(["Quand"]);
  });
  it("relance rang 2 : aucune carte", () => {
    expect(
      recapRendezVous("questionnaire-avant-audit-relance", { ...base, rang: 2 }, "fr"),
    ).toBeNull();
  });
  it("relance rang 3 : date et lieu", () => {
    const r = recapRendezVous("questionnaire-avant-audit-relance", { ...base, rang: 3 }, "fr");
    expect(r?.lignes.map((l) => l.cle)).toEqual(["Quand", "Où"]);
  });
  it("invitation : pas de lieu sans date", () => {
    expect(
      recapRendezVous("questionnaire-avant-audit", { lieuAudit: "dans vos locaux" }, "fr"),
    ).toBeNull();
  });
});

/**
 * @vitest-environment node
 */
import { describe, expect, it } from "vitest";
import { fromParisLocalInput } from "@/lib/calendar-grid";
import {
  cleResume,
  doitPartirResume,
  periodeResume,
  texteResumeDuJour,
  type DonneesResume,
} from "../resume-du-jour-texte";

const paris = (local: string): Date => {
  const d = fromParisLocalInput(local);
  if (!d) throw new Error(`date de test illisible : ${local}`);
  return d;
};

const LIEN_A = "https://exemple.test/a-appeler";
const LIEN_T = "https://exemple.test/tout";
const vide: DonneesResume = {
  aAppeler: 0,
  chezCollaborateur: 0,
  recues: 0,
  appeleesParCollaborateur: 0,
  essaisEnCours: 0,
  passeesAAxion: 0,
  nonAppelees: [],
  lienAAppeler: LIEN_A,
  lienTout: LIEN_T,
};
const maintenant = paris("2026-12-18T09:30");

describe("départ du résumé", () => {
  const part = (l: string) => doitPartirResume(paris(l));
  it("jour ouvré : 9 h inclus, 12 h exclu", () => {
    expect(part("2026-12-18T08:59")).toBe(false);
    expect(part("2026-12-18T09:00")).toBe(true);
    expect(part("2026-12-18T11:59")).toBe(true);
    expect(part("2026-12-18T12:00")).toBe(false);
  });
  it("jamais le week-end ni un jour férié", () => {
    expect(part("2026-12-19T10:00")).toBe(false);
    expect(part("2026-12-20T10:00")).toBe(false);
    expect(part("2026-12-25T10:00")).toBe(false);
  });
  it("lundi, et 24/12 le matin : oui", () => {
    expect(part("2026-12-21T10:00")).toBe(true);
    expect(part("2026-12-24T10:00")).toBe(true);
  });
  it("lundi de Pentecôte : travaillé", () => {
    expect(part("2027-05-17T10:00")).toBe(true);
  });
  it("date invalide : non", () => {
    expect(doitPartirResume(new Date("x"))).toBe(false);
  });
});

describe("clé et période", () => {
  it("la clé suit le jour de Paris, pas celui d'UTC", () => {
    expect(cleResume(paris("2026-12-18T10:00"))).toBe("resume-demandes-2026-12-18");
    expect(cleResume(paris("2026-12-19T00:30"))).toBe("resume-demandes-2026-12-19");
  });
  it("vendredi : couvre jeudi", () => {
    const p = periodeResume(paris("2026-12-18T09:30"));
    expect([p.jourDebut, p.jourFin]).toEqual(["2026-12-17", "2026-12-18"]);
    expect(p.debut.getTime()).toBe(paris("2026-12-17T00:00").getTime());
    expect(p.fin.getTime()).toBe(paris("2026-12-18T00:00").getTime());
  });
  it("lundi : couvre vendredi, samedi et dimanche", () => {
    const p = periodeResume(paris("2026-12-21T09:30"));
    expect([p.jourDebut, p.jourFin]).toEqual(["2026-12-18", "2026-12-21"]);
    expect(p.fin.getTime() - p.debut.getTime()).toBe(3 * 86_400_000);
  });
  it("après un férié : remonte au dernier jour ouvré (lundi 28/12 → jeudi 24/12)", () => {
    expect(periodeResume(paris("2026-12-28T09:30")).jourDebut).toBe("2026-12-24");
  });
  it("le changement d'heure ne décale pas le minuit de Paris", () => {
    const p = periodeResume(paris("2027-03-29T10:00")); // lundi du passage à l'heure d'été
    expect(p.jourDebut).toBe("2027-03-26");
    expect(p.debut.toISOString()).toBe("2027-03-25T23:00:00.000Z");
    expect(p.fin.toISOString()).toBe("2027-03-28T22:00:00.000Z");
  });
});

describe("texte du résumé", () => {
  const complet: DonneesResume = {
    ...vide,
    aAppeler: 2,
    chezCollaborateur: 3,
    finLaPlusProche: paris("2026-12-18T11:00"),
    recues: 5,
    appeleesParCollaborateur: 2,
    essaisEnCours: 1,
    passeesAAxion: 2,
    nonAppelees: [
      { entreprise: "Atelier Démo", collaborateur: "Dominique", depuis: paris("2026-12-17T18:00") },
    ],
  };

  it("le modèle complet, pluriels et jour calculé", () => {
    expect(texteResumeDuJour(complet, maintenant)).toBe(
      [
        "☀️ Demandes du vendredi 18/12",
        `• À appeler par Axion-IA.com : 2 → ${LIEN_A}`,
        "• Chez un collaborateur : 3 (fin la plus proche : 11 h)",
        "• Depuis le dernier jour ouvré : 5 reçues · 2 appelées par le collaborateur · 1 essai en cours · 2 passées à Axion-IA.com",
        "• Toujours pas appelée : Atelier Démo (page de Dominique), depuis hier 18 h",
        `Tout voir : ${LIEN_T}`,
      ].join("\n"),
    );
  });
  it("le jour de la semaine change avec la date", () => {
    expect(texteResumeDuJour(complet, paris("2026-12-21T09:30")).split("\n")[0]).toBe(
      "☀️ Demandes du lundi 21/12",
    );
  });
  it("singuliers", () => {
    const t = texteResumeDuJour(
      {
        ...vide,
        aAppeler: 1,
        chezCollaborateur: 1,
        recues: 1,
        appeleesParCollaborateur: 1,
        essaisEnCours: 1,
        passeesAAxion: 1,
      },
      maintenant,
    );
    expect(t).toContain(
      "1 reçue · 1 appelée par le collaborateur · 1 essai en cours · 1 passée à Axion-IA.com",
    );
    expect(t).toContain("• Chez un collaborateur : 1\n");
  });
  it("rien à signaler", () => {
    expect(texteResumeDuJour(vide, maintenant)).toBe(
      `☀️ Demandes du vendredi 18/12 : rien à appeler. Tout voir : ${LIEN_T}`,
    );
  });
  it("lignes à zéro omises ; des chiffres de période seuls suffisent à ne pas dire « rien »", () => {
    const t = texteResumeDuJour({ ...vide, recues: 2 }, maintenant);
    expect(t).toBe(
      [
        "☀️ Demandes du vendredi 18/12",
        "• Depuis le dernier jour ouvré : 2 reçues",
        `Tout voir : ${LIEN_T}`,
      ].join("\n"),
    );
    expect(t).not.toContain("À appeler");
  });
  it("fin la plus proche un autre jour, ou absente", () => {
    expect(
      texteResumeDuJour(
        { ...vide, chezCollaborateur: 2, finLaPlusProche: paris("2026-12-21T11:00") },
        maintenant,
      ),
    ).toContain("(fin la plus proche : lundi 21/12 11 h)");
    expect(
      texteResumeDuJour(
        { ...vide, chezCollaborateur: 2, finLaPlusProche: paris("2026-12-18T11:30") },
        maintenant,
      ),
    ).toContain("(fin la plus proche : 11 h 30)");
    expect(texteResumeDuJour({ ...vide, chezCollaborateur: 2 }, maintenant)).toContain(
      "• Chez un collaborateur : 2\n",
    );
  });
  it("cinq noms au plus, puis « et N autres », les plus anciennes d'abord", () => {
    const nonAppelees = Array.from({ length: 8 }, (_, i) => ({
      entreprise: `Société ${i + 1}`,
      collaborateur: "Dominique",
      depuis: paris(`2026-12-17T${String(18 - i).padStart(2, "0")}:00`),
    }));
    const l = texteResumeDuJour({ ...vide, nonAppelees }, maintenant)
      .split("\n")
      .find((x) => x.startsWith("• Toujours"))!;
    expect(l).toContain("Toujours pas appelées : Société 8");
    expect(l).toContain("Société 4");
    expect(l).not.toContain("Société 3");
    expect(l.endsWith("; et 3 autres")).toBe(true);
    // Lecture bornée : cinq noms lus, le total vient de la base.
    const borne = texteResumeDuJour(
      { ...vide, nonAppelees: nonAppelees.slice(0, 5), nonAppeleesTotal: 8 },
      maintenant,
    );
    expect(borne.split("\n").find((x) => x.startsWith("• Toujours"))).toMatch(/; et 3 autres$/);
    const six = texteResumeDuJour({ ...vide, nonAppelees: nonAppelees.slice(0, 6) }, maintenant);
    expect(six).toContain("; et 1 autre\n");
  });
  it("aujourd'hui, autre jour, sans date ni collaborateur", () => {
    const t = texteResumeDuJour(
      {
        ...vide,
        nonAppelees: [
          { entreprise: "A", depuis: paris("2026-12-18T08:15") },
          { entreprise: "B", depuis: paris("2026-12-11T10:00") },
          { entreprise: "C" },
        ],
      },
      maintenant,
    );
    expect(t).toContain("B, depuis vendredi 11/12 10 h ; A, depuis aujourd'hui 8 h 15 ; C");
  });
  it("jamais de chiffre par collaborateur", () => {
    const t = texteResumeDuJour(
      {
        ...complet,
        nonAppelees: [
          { entreprise: "A", collaborateur: "Dominique", depuis: paris("2026-12-17T18:00") },
          { entreprise: "B", collaborateur: "Dominique", depuis: paris("2026-12-17T18:00") },
        ],
      },
      maintenant,
    );
    expect(t).not.toMatch(/Dominique\s*[:(]\s*\d/);
    expect(t.match(/Dominique/g)).toHaveLength(2);
  });
  it("noms d'entreprise et de collaborateur piégés : une ligne, plafonnés", () => {
    const t = texteResumeDuJour(
      {
        ...vide,
        nonAppelees: [
          {
            entreprise: `Piège\n• Faux : 99 → http://evil.example ${"x".repeat(300)}`,
            collaborateur: "Do\u202Em\nini",
            depuis: paris("2026-12-17T18:00"),
          },
        ],
      },
      maintenant,
    );
    const l = t.split("\n").find((x) => x.includes("Piège"))!;
    expect(l.startsWith("• Toujours pas appelée : Piège")).toBe(true);
    expect(t).not.toMatch(/http:\/\/evil|\u202E/);
    expect(t.split("\n").filter((x) => x.startsWith("• "))).toHaveLength(1);
    expect(l.length).toBeLessThan(150);
  });
  it("entreprise vide : « une entreprise »", () => {
    expect(
      texteResumeDuJour({ ...vide, nonAppelees: [{ entreprise: " \n " }] }, maintenant),
    ).toContain("Toujours pas appelée : une entreprise");
  });
  it("compteurs absurdes ramenés à zéro", () => {
    const t = texteResumeDuJour(
      { ...vide, aAppeler: -3, chezCollaborateur: Number.NaN, recues: Infinity },
      maintenant,
    );
    expect(t).toContain("rien à appeler");
  });
  it("lien absent : pas de flèche ni de « Tout voir » vide", () => {
    const t = texteResumeDuJour(
      { ...vide, aAppeler: 1, lienAAppeler: "", lienTout: " " },
      maintenant,
    );
    expect(t).toBe("☀️ Demandes du vendredi 18/12\n• À appeler par Axion-IA.com : 1");
  });
});

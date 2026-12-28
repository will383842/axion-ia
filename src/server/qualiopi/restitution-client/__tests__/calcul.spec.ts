import { describe, expect, it } from "vitest";

import {
  construirePerimetre,
  type FicheLue,
} from "@/server/qualiopi/espace-client/perimetre-espace-client";

import {
  calculerRestitution,
  collecteClose,
  inscriptionsRetenues,
  joursDepuisLaFin,
  type Entreprise,
  type InscriptionMesuree,
} from "../calcul";

const LE = (jour: string) => new Date(`${jour}T08:00:00Z`);
const fiche = (id: string): FicheLue => ({
  id,
  type: "entreprise",
  siren: null,
  passageEnEntrepriseLe: null,
});
const entreprise = (id: string, ficheDeTest = false): Entreprise => ({
  clientId: id,
  perimetre: construirePerimetre(fiche(id), [], null, [])!,
  ficheDeTest,
});
const A = entreprise("A");
const B = entreprise("B");

type Questionnaire = InscriptionMesuree["questionnaires"][number];
const reponse = (noteGlobale: number | null, plus: Partial<Questionnaire> = {}): Questionnaire => ({
  type: "satisfaction_chaud",
  envoyeAt: LE("2027-03-02"),
  reponduAt: LE("2027-03-03"),
  origineReponse: "stagiaire",
  noteGlobale,
  ...plus,
});

const INTRA = { interEntreprises: false, clientId: "A", financementType: null };
const INTER = { interEntreprises: true, clientId: null, financementType: null };
let n = 0;
const inscrit = (plus: Partial<InscriptionMesuree> = {}): InscriptionMesuree => ({
  id: `i${++n}`,
  sessionId: "s",
  traineeId: `t${n}`,
  clientId: null,
  financementType: null,
  createdAt: LE("2027-02-01"),
  session: INTRA,
  trainee: { deletedAt: null },
  facturesFormation: [],
  statut: "presente",
  estTestInterne: false,
  tauxPresencePct: 80,
  questionnaires: [reponse(4)],
  ...plus,
});
const fois = (combien: number, plus: Partial<InscriptionMesuree> = {}) =>
  Array.from({ length: combien }, () => inscrit(plus));

const MASQUEE = {
  clientId: "A",
  presencePct: null,
  presenceEffectif: null,
  satisfactionDixiemes: null,
  satisfactionEffectif: null,
};
const PUBLIEE = {
  clientId: "A",
  presencePct: 80,
  presenceEffectif: 5,
  satisfactionDixiemes: 40,
  satisfactionEffectif: 5,
};

describe("le seuil porte sur les valeurs mesurées, chaque chiffre à part", () => {
  it("4 : masqué ; 5 et 6 : publiés", () => {
    expect(calculerRestitution(A, fois(4))).toEqual(MASQUEE);
    expect(calculerRestitution(A, fois(5))).toEqual(PUBLIEE);
    expect(calculerRestitution(A, fois(6))).toEqual({
      ...PUBLIEE,
      presenceEffectif: 6,
      satisfactionEffectif: 6,
    });
  });

  it("5 inscrits dont 4 mesurés : masqué", () => {
    const cinquieme = inscrit({ tauxPresencePct: null, questionnaires: [] });
    expect(calculerRestitution(A, [...fois(4), cinquieme])).toEqual(MASQUEE);
  });

  it("présence publiée et satisfaction masquée sur la même ligne", () => {
    const muet = inscrit({ questionnaires: [reponse(null, { reponduAt: null })] });
    expect(calculerRestitution(A, [...fois(4), muet])).toEqual({
      ...MASQUEE,
      presencePct: 80,
      presenceEffectif: 5,
    });
  });

  it("aucune inscription visible : aucune ligne, pas même masquée", () => {
    expect(calculerRestitution(B, fois(5))).toBeNull();
    expect(calculerRestitution(A, [])).toBeNull();
    expect(calculerRestitution(A, [inscrit({ statut: "abandon" })])).toEqual(MASQUEE);
  });
});

describe("qui ne compte pas", () => {
  it.each<[string, Partial<InscriptionMesuree>]>([
    ["abandon", { statut: "abandon" }],
    ["exclu", { statut: "exclu" }],
    ["stagiaire effacé", { trainee: { deletedAt: LE("2027-03-10") } }],
    ["inscription d'essai", { estTestInterne: true }],
    ["CPF", { financementType: "cpf" }],
    ["facturée au stagiaire", { facturesFormation: [{ destinataire: "stagiaire" }] }],
    ["autre employeur", { clientId: "B" }],
  ])("%s : ni présence, ni note", (_cas, plus) => {
    expect(calculerRestitution(A, [...fois(4), inscrit(plus)])).toEqual(MASQUEE);
    // Sa valeur ne déplace pas la moyenne des autres.
    const extreme = inscrit({ ...plus, tauxPresencePct: 5, questionnaires: [reponse(1)] });
    expect(calculerRestitution(A, [...fois(5), extreme])).toEqual(PUBLIEE);
  });

  it.each<[string, Questionnaire[]]>([
    ["saisie par l'organisme", [reponse(1, { origineReponse: "organisme" })]],
    ["origine non tracée", [reponse(1, { origineReponse: null })]],
    ["pas encore répondue", [reponse(1, { reponduAt: null })]],
    ["à froid", [reponse(1, { type: "satisfaction_froid" })]],
    ["sans note", [reponse(null)]],
    ["aucun questionnaire", []],
  ])("réponse %s : la présence compte, pas la note", (_cas, questionnaires) => {
    expect(calculerRestitution(A, [...fois(4), inscrit({ questionnaires })])).toEqual({
      ...MASQUEE,
      presencePct: 80,
      presenceEffectif: 5,
    });
  });

  it("une fiche de test compte ses inscriptions d'essai", () => {
    expect(calculerRestitution(entreprise("A", true), fois(5, { estTestInterne: true }))).toEqual(
      PUBLIEE,
    );
  });
});

describe("session inter", () => {
  it("5 de A, 4 de B, 1 sans employeur : A publiée, B masquée, l'inconnu nulle part", () => {
    const tous = [
      ...fois(5, { session: INTER, clientId: "A" }),
      ...fois(4, { session: INTER, clientId: "B" }),
      inscrit({ session: INTER, tauxPresencePct: 5, questionnaires: [reponse(1)] }),
    ];
    expect(calculerRestitution(A, tous)).toEqual(PUBLIEE);
    expect(calculerRestitution(B, tous)).toEqual({ ...MASQUEE, clientId: "B" });
    expect([A, B].flatMap((e) => inscriptionsRetenues(e, tous))).toHaveLength(9);
  });
});

describe("bornes et arrondis", () => {
  const avec = (taux: number, note: number) =>
    calculerRestitution(A, fois(5, { tauxPresencePct: taux, questionnaires: [reponse(note)] }));

  it("un résultat parfait, ou nul, s'arrête à la borne", () => {
    expect(avec(100, 5)).toMatchObject({ presencePct: 95, satisfactionDixiemes: 48 });
    expect(avec(0, 1)).toMatchObject({ presencePct: 5, satisfactionDixiemes: 12 });
  });

  const notes = (valeurs: number[]) =>
    calculerRestitution(
      A,
      valeurs.map((v) => inscrit({ questionnaires: [reponse(v)] })),
    )?.satisfactionDixiemes;

  it("4,75 : 4,7, car « 4,8 ou plus » serait faux ; 4,8 et 4,84 : 4,8 ; 4,35 : 4,4", () => {
    expect(notes([5, 5, 5, 4, 5, 5, 5, 4])).toBe(47);
    expect(notes([5, 5, 5, 5, 4])).toBe(48);
    expect(notes([...Array<number>(21).fill(5), ...Array<number>(4).fill(4)])).toBe(48);
    expect(notes([...Array<number>(7).fill(5), ...Array<number>(13).fill(4)])).toBe(44);
  });

  it("présence : l'entier le plus proche", () => {
    const cinq = [87, 87, 87, 88, 88].map((t) => inscrit({ tauxPresencePct: t }));
    expect(calculerRestitution(A, cinq)?.presencePct).toBe(87);
  });

  it.each([
    ["94,6 : 94, car « 95 % ou plus » serait faux", [94, 94, 95, 95, 95], 94],
    ["95 tout juste : 95", [95, 95, 95, 95, 95], 95],
    ["5,4 : 6, car « 5 % ou moins » serait faux", [5, 5, 5, 6, 6], 6],
    ["5 tout juste : 5", [5, 5, 5, 5, 5], 5],
  ])("présence près d'une borne, %s", (_cas, taux, attendu) => {
    const cinq = taux.map((t) => inscrit({ tauxPresencePct: t }));
    expect(calculerRestitution(A, cinq)?.presencePct).toBe(attendu);
  });
});

describe("les délais", () => {
  const FIN = LE("2027-03-01");
  const J = (jours: number) => new Date(FIN.getTime() + jours * 86_400_000);
  const envoye = (envoyeAt: Date | null) =>
    fois(1, { questionnaires: [reponse(null, { reponduAt: null, envoyeAt })] });

  it("courent depuis le plus tardif de la fin et du passage à « réalisée »", () => {
    expect(joursDepuisLaFin(FIN, J(1), J(30))).toBe(29);
    expect(joursDepuisLaFin(FIN, J(-1), J(30))).toBe(30);
    expect(joursDepuisLaFin(FIN, J(28), J(30))).toBe(2);
  });

  it("passage sans date : on ne sait pas, on attend", () => {
    expect(joursDepuisLaFin(FIN, null, J(400))).toBeNull();
  });

  it("J+29 : non ; J+30 : oui", () => {
    expect(collecteClose(29, fois(5), J(29))).toBe(false);
    expect(collecteClose(30, fois(5), J(30))).toBe(true);
  });

  it("sans réponse : envoyé depuis 13 jours, non ; 14 jours, oui", () => {
    expect(collecteClose(40, envoye(J(27)), J(40))).toBe(false);
    expect(collecteClose(40, envoye(J(26)), J(40))).toBe(true);
  });

  it("jamais envoyé, ou aucun questionnaire : on attend J+90", () => {
    for (const retenues of [envoye(null), fois(1, { questionnaires: [] })]) {
      expect(collecteClose(89, retenues, J(89))).toBe(false);
      expect(collecteClose(90, retenues, J(90))).toBe(true);
    }
  });

  it("une réponse saisie par l'organisme clôt la collecte, même si sa note ne compte pas", () => {
    const saisie = fois(1, { questionnaires: [reponse(2, { origineReponse: "organisme" })] });
    expect(collecteClose(30, saisie, J(30))).toBe(true);
  });
});

/**
 * Une facture par CRÉANCE — et le reste à charge redevient facturable.
 *
 * Les deux défauts fermés, trouvés par la vérification de bout en bout du 16/08 :
 *
 * 1. en subrogation, le destinataire était ÉCRASÉ à « opco » : impossible
 *    d'émettre la seconde facture, celle du reste à charge à l'entreprise ;
 * 2. aucune facture n'était rattachée à son dossier, ce qui rendait le pont
 *    encaissement → dossier inopérant.
 *
 * La règle métier n'a jamais été douteuse (plan, Lot 8, étape 6) : **l'OPCO
 * paie sa part, le client le reste à charge**. Ce qui manquait était le chemin.
 */

import { describe, expect, it } from "vitest";
import {
  choisirCreancePourFacture,
  destinatairesFacturables,
  imputerFacturesAvantReport,
  type CreanceFacturable,
  type FactureAvantReport,
} from "./facture-par-creance";

function creance(patch: Partial<CreanceFacturable> = {}): CreanceFacturable {
  return {
    id: "cr-1",
    payeurType: "entreprise",
    payeurNom: "Acme",
    montantAttenduCents: 100000,
    factureFormationId: null,
    ...patch,
  };
}

/** Un dossier subrogé typique : l'OPCO couvre 200 €, l'entreprise doit 100 €. */
const DOSSIER_SUBROGE: CreanceFacturable[] = [
  creance({
    id: "cr-opco",
    payeurType: "opco_subroge",
    payeurNom: "Atlas",
    montantAttenduCents: 20000,
  }),
  creance({
    id: "cr-ent",
    payeurType: "entreprise",
    payeurNom: "Acme",
    montantAttenduCents: 10000,
  }),
];

describe("🔴 le reste à charge est facturable à l'entreprise, même en subrogation", () => {
  it("choisir « entreprise » rend la créance de l'entreprise", () => {
    const r = choisirCreancePourFacture(DOSSIER_SUBROGE, "entreprise");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.creance.payeurNom).toBe("Acme");
    expect(r.montantHtCents).toBe(10000);
  });

  it("choisir « opco » rend la créance de l'OPCO, pour SA part seulement", () => {
    // 🔴 Le montant vient de la créance, pas de la session. Facturer le total à
    // l'OPCO puis le reste à l'entreprise réclamerait deux fois la même somme.
    const r = choisirCreancePourFacture(DOSSIER_SUBROGE, "opco");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.montantHtCents).toBe(20000);
  });

  it("les DEUX destinataires sont proposés — c'est ce qui rend les deux factures possibles", () => {
    expect(destinatairesFacturables(DOSSIER_SUBROGE).sort()).toEqual(["entreprise", "opco"]);
  });

  it("la somme des deux créances égale le dû total — rien n'est réclamé deux fois", () => {
    const opco = choisirCreancePourFacture(DOSSIER_SUBROGE, "opco");
    const ent = choisirCreancePourFacture(DOSSIER_SUBROGE, "entreprise");
    expect(opco.ok && ent.ok && opco.montantHtCents + ent.montantHtCents).toBe(30000);
  });
});

describe("🔴 on ne facture pas un débiteur que le dossier ne reconnaît pas", () => {
  it("refuse « opco » sur un dossier sans créance OPCO — le trou « opco sans subrogation »", () => {
    const r = choisirCreancePourFacture([creance()], "opco");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toBe("destinataire_inconnu");
  });

  it("le refus NOMME les débiteurs réels au lieu de dire « invalide »", () => {
    const r = choisirCreancePourFacture(DOSSIER_SUBROGE, "stagiaire");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    // Un refus qui dit seulement « destinataire invalide » laisse chercher.
    expect(r.message).toContain("Atlas");
    expect(r.message).toContain("Acme");
  });
});

describe("🔴 anti-double-émission : chaque facture consomme un numéro LÉGAL", () => {
  it("refuse une créance déjà facturée", () => {
    const r = choisirCreancePourFacture([creance({ factureFormationId: "f-1" })], "entreprise");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toBe("deja_facturee");
  });

  it("une créance déjà facturée sort des destinataires proposés", () => {
    const partiel = [
      creance({
        id: "cr-opco",
        payeurType: "opco_subroge",
        payeurNom: "Atlas",
        factureFormationId: "f-1",
      }),
      creance({ id: "cr-ent", payeurType: "entreprise", payeurNom: "Acme" }),
    ];
    // Proposer un choix qui sera refusé au clic est la définition d'un écran
    // qui ment.
    expect(destinatairesFacturables(partiel)).toEqual(["entreprise"]);
  });

  it("mais une SECONDE créance du même type reste facturable", () => {
    // Deux employeurs distincts en inter-entreprises : facturer l'un ne doit
    // pas bloquer l'autre.
    const inter = [
      creance({ id: "a", payeurNom: "Acme", factureFormationId: "f-1" }),
      creance({ id: "b", payeurNom: "Beta" }),
    ];
    const r = choisirCreancePourFacture(inter, "entreprise");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.creance.id).toBe("b");
  });
});

describe("les cas où l'on ne facture pas", () => {
  it("une créance NULLE ne se facture pas — rien à encaisser", () => {
    // Subrogation totale : le reste à charge est nul, la ligne est conservée
    // pour que le dossier ait toujours un débiteur, mais l'émettre produirait
    // une facture à zéro.
    const r = choisirCreancePourFacture([creance({ montantAttenduCents: 0 })], "entreprise");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toBe("montant_nul");
  });

  it("🔴 aucun dossier → `aucune_creance`, PAS une erreur", () => {
    // Un dossier peut légitimement ne pas exister : financement direct, affaire
    // antérieure au mécanisme. L'appelant retombe alors sur le comportement
    // historique — refuser ici bloquerait une émission licite.
    const r = choisirCreancePourFacture([], "entreprise");
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.raison).toBe("aucune_creance");
  });

  it("aucun destinataire proposé quand tout est facturé ou nul", () => {
    expect(
      destinatairesFacturables([
        creance({ factureFormationId: "f-1" }),
        creance({ id: "z", montantAttenduCents: 0 }),
      ]),
    ).toEqual([]);
  });
});

describe("la correspondance créance → destinataire est un-pour-un", () => {
  it.each([
    ["opco_subroge", "opco"],
    ["entreprise", "entreprise"],
    ["france_travail", "france_travail"],
    ["stagiaire", "stagiaire"],
  ] as const)("%s → %s", (payeurType, destinataire) => {
    const r = choisirCreancePourFacture([creance({ payeurType })], destinataire);
    expect(r.ok, `${payeurType} n'a pas résolu vers ${destinataire}`).toBe(true);
  });
});

describe("factures émises avant un report : quelle créance du nouveau dossier couvrent-elles ?", () => {
  const ancienne = (patch: Partial<FactureAvantReport> = {}): FactureAvantReport => ({
    id: "f-1",
    numero: "F-1",
    sessionId: "s-1",
    montantHtCents: 20000,
    destinataireNom: "Acme",
    dossierPayeurs: [{ payeurType: "opco_subroge", payeurNom: "OPCO (à préciser)" }],
    ...patch,
  });

  it("seul payeur de son type : reconnu même si son nom a changé ; l'autre créance reste libre", () => {
    const { creances, imputees } = imputerFacturesAvantReport(DOSSIER_SUBROGE, [ancienne()]);
    expect([...imputees]).toEqual(["f-1"]);
    const refus = choisirCreancePourFacture(creances, "opco");
    expect(refus).toMatchObject({ ok: false, raison: "deja_facturee" });
    expect(refus).toHaveProperty("message", expect.stringMatching(/F-1.*avoir total/));
    expect(choisirCreancePourFacture(creances, "entreprise").ok).toBe(true);
    // Le dossier lu n'est pas modifié.
    expect(DOSSIER_SUBROGE.every((c) => c.factureFormationId === null)).toBe(true);
  });

  it("plusieurs entreprises : seule celle qui porte le nom est couverte", () => {
    const dossier = [creance({ id: "a", payeurNom: "A" }), creance({ id: "b", payeurNom: "B" })];
    const de = (payeurNom: string) =>
      ancienne({ dossierPayeurs: [{ payeurType: "entreprise", payeurNom }] });
    const r = choisirCreancePourFacture(
      imputerFacturesAvantReport(dossier, [de("A")]).creances,
      "entreprise",
    );
    expect(r).toMatchObject({ ok: true, creance: { id: "b" } });
    expect(imputerFacturesAvantReport(dossier, [de("C")]).imputees.size).toBe(0);
  });

  it("facture globale ou de place, ou payeur absent du nouveau dossier : non imputée", () => {
    const { creances, imputees } = imputerFacturesAvantReport(DOSSIER_SUBROGE, [
      ancienne({ dossierPayeurs: [] }),
      ancienne({
        id: "f-2",
        dossierPayeurs: [{ payeurType: "france_travail", payeurNom: "France Travail" }],
      }),
    ]);
    expect(imputees.size).toBe(0);
    expect(creances).toEqual(DOSSIER_SUBROGE);
  });

  it("factures du devis : la part de l'entreprise, sauf si leur total la dépasse", () => {
    const duDevis = (id: string, montantHtCents: number) =>
      ancienne({ id, sessionId: null, dossierPayeurs: [], montantHtCents });
    expect(imputerFacturesAvantReport(DOSSIER_SUBROGE, [duDevis("d", 10000)]).imputees.size).toBe(
      1,
    );
    expect(
      imputerFacturesAvantReport(DOSSIER_SUBROGE, [duDevis("d", 6000), duDevis("e", 6000)]).imputees
        .size,
    ).toBe(0);
  });

  it("facture du devis : le refus renvoie vers le devis et ne parle pas de report", () => {
    const { creances } = imputerFacturesAvantReport(DOSSIER_SUBROGE, [
      ancienne({
        id: "d",
        numero: "F-D",
        sessionId: null,
        dossierPayeurs: [],
        montantHtCents: 3000,
      }),
      ancienne({
        id: "e",
        numero: "F-E",
        sessionId: null,
        dossierPayeurs: [],
        montantHtCents: 3000,
      }),
    ]);
    const refus = choisirCreancePourFacture(creances, "entreprise") as { message: string };
    expect(refus.message).toMatch(/F-D, F-E.*depuis le devis.*avoir total/);
    expect(refus.message).not.toMatch(/report/);
  });

  const avoir = (ht: number, patch: { statut?: string; gesteCommercial?: boolean } = {}) => ({
    statut: "emise",
    montantHtCents: -ht,
    gesteCommercial: false,
    ...patch,
  });
  it.each([
    ["au montant de la part", 20000, [], true],
    ["un centime de plus", 20001, [], false],
    ["ramenée à la part par un avoir partiel", 30000, [avoir(10000)], true],
    ["avoir annulé", 30000, [avoir(10000, { statut: "annulee" })], false],
    [
      "geste commercial : la vente reste entière",
      30000,
      [avoir(10000, { gesteCommercial: true })],
      false,
    ],
  ])("part OPCO de 200 €, facture %s", (_n, montantHtCents, avoirs, imputee) => {
    const { imputees } = imputerFacturesAvantReport(DOSSIER_SUBROGE, [
      ancienne({ montantHtCents, avoirs }),
    ]);
    expect(imputees.size).toBe(imputee ? 1 : 0);
  });

  it("plusieurs factures pour la même part : c'est leur somme qui compte", () => {
    const deux = [6000, 6000].map((montantHtCents, i) =>
      ancienne({
        id: `f-${i}`,
        montantHtCents,
        ...(i === 0
          ? { sessionId: null, dossierPayeurs: [] }
          : { dossierPayeurs: [{ payeurType: "entreprise" as const, payeurNom: "Acme" }] }),
      }),
    );
    expect(imputerFacturesAvantReport(DOSSIER_SUBROGE, deux).imputees.size).toBe(0);
    expect(imputerFacturesAvantReport(DOSSIER_SUBROGE, deux.slice(0, 1)).imputees.size).toBe(1);
  });
});

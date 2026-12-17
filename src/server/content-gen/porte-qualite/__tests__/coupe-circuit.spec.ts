import { describe, expect, it, vi } from "vitest";
import { CLE_PLAFOND_SECURITE } from "../plafond-securite";
import {
  CLE_ACTIONS_MANUELLES,
  CLE_COUPE_CIRCUIT,
  CLE_FAUTE_DOCTRINE_PUBLIEE,
  ETAT_COUPE_CIRCUIT_INACTIF,
  INDICATEURS_VIDES,
  actionManuelleFraiche,
  configPlafondReleve,
  configRearmement,
  construireVueCoupeCircuit,
  evaluerCoupeCircuit,
  evaluerRelevementPlafond,
  executerVerificationCoupeCircuit,
  fusionnerEvaluation,
  indicateursDepuisCohortes,
  lireActionManuelle,
  lireEtatCoupeCircuit,
  lireFauteDoctrinePubliee,
  motifsAAlerter,
  rearmementRefuse,
  verifierPlafondAttendu,
  type CodeMotifCoupe,
  type CohortePorte,
  type DepsVerificationCoupeCircuit,
  type EtatCoupeCircuit,
  type IndicateursPilotage,
} from "../coupe-circuit";

const MAINTENANT = new Date("2026-11-28T10:00:00Z");

/** Tous les indicateurs conformes : le relèvement est proposé. */
const BONS_INDICATEURS: IndicateursPilotage = Object.freeze({
  indexation28jPct: 80,
  haussePartExploreeNonIndexeePts: 0,
  perteImpressionsPagesAnciennesPct: 0,
  vagueDePublicationsDansLes21Jours: false,
  actionManuelleSignalee: false,
  tauxDerogationPct: 2,
  fauteDoctrinePubliee: false,
  partExploreeNonIndexeePct: 10,
  partPagesAvecImpression28jPct: 60,
  evolutionImpressionsParPagePct: 5,
  clicsEtPosition: "stable",
  citationsIa: "hausse",
  evolutionImpressionsPagesAnciennesPct: 0,
  actionManuelleOuMessageQualite: false,
  tauxRefusPct: 5,
  tauxRefusEnBaisse: true,
});

const etatInactif = (): EtatCoupeCircuit => ({
  ...ETAT_COUPE_CIRCUIT_INACTIF,
});

describe("coupe-circuit : chaque condition de la conception § 10.3", () => {
  it("aucun indicateur disponible : ne déclenche rien (null n'est pas 0)", () => {
    expect(evaluerCoupeCircuit(INDICATEURS_VIDES)).toEqual({ declenche: false, motifs: [] });
    expect(evaluerCoupeCircuit(BONS_INDICATEURS)).toEqual({ declenche: false, motifs: [] });
  });

  it("indexation de la cohorte à 28 jours sous 50 %", () => {
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, indexation28jPct: 49.9 })).toEqual({
      declenche: true,
      motifs: ["indexation_sous_50"],
    });
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, indexation28jPct: 50 }).declenche).toBe(
      false,
    );
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, indexation28jPct: null }).declenche).toBe(
      false,
    );
  });

  it("« Explorée, non indexée » gagne plus de 15 points en une semaine", () => {
    expect(
      evaluerCoupeCircuit({ ...BONS_INDICATEURS, haussePartExploreeNonIndexeePts: 15.1 }),
    ).toEqual({ declenche: true, motifs: ["exploree_non_indexee_hausse_15"] });
    expect(
      evaluerCoupeCircuit({ ...BONS_INDICATEURS, haussePartExploreeNonIndexeePts: 15 }).declenche,
    ).toBe(false);
  });

  it("pages anciennes : perte > 25 % seulement dans les 21 jours après une vague", () => {
    expect(
      evaluerCoupeCircuit({
        ...BONS_INDICATEURS,
        perteImpressionsPagesAnciennesPct: 25.1,
        vagueDePublicationsDansLes21Jours: true,
      }),
    ).toEqual({ declenche: true, motifs: ["pages_anciennes_perte_25"] });
    expect(
      evaluerCoupeCircuit({
        ...BONS_INDICATEURS,
        perteImpressionsPagesAnciennesPct: 25.1,
        vagueDePublicationsDansLes21Jours: false,
      }).declenche,
    ).toBe(false);
    expect(
      evaluerCoupeCircuit({
        ...BONS_INDICATEURS,
        perteImpressionsPagesAnciennesPct: 25.1,
        vagueDePublicationsDansLes21Jours: null,
      }).declenche,
    ).toBe(false);
  });

  it("action manuelle signalée par Will", () => {
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, actionManuelleSignalee: true })).toEqual({
      declenche: true,
      motifs: ["action_manuelle"],
    });
    expect(
      evaluerCoupeCircuit({ ...BONS_INDICATEURS, actionManuelleSignalee: null }).declenche,
    ).toBe(false);
  });

  it("taux de dérogation supérieur à 10 %", () => {
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, tauxDerogationPct: 10.1 })).toEqual({
      declenche: true,
      motifs: ["derogations_superieures_10"],
    });
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, tauxDerogationPct: 10 }).declenche).toBe(
      false,
    );
  });

  it("faute de doctrine atteinte du public", () => {
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, fauteDoctrinePubliee: true })).toEqual({
      declenche: true,
      motifs: ["doctrine_publiee"],
    });
    expect(evaluerCoupeCircuit({ ...BONS_INDICATEURS, fauteDoctrinePubliee: null }).declenche).toBe(
      false,
    );
  });

  it("plusieurs motifs à la fois, dans l'ordre stable du registre", () => {
    const r = evaluerCoupeCircuit({
      ...BONS_INDICATEURS,
      fauteDoctrinePubliee: true,
      indexation28jPct: 20,
      tauxDerogationPct: 30,
    });
    expect(r).toEqual({
      declenche: true,
      motifs: ["doctrine_publiee", "indexation_sous_50", "derogations_superieures_10"],
    });
  });
});

describe("proposition de relèvement : toutes les conditions § 10.2", () => {
  const evaluer = (surcharge: Partial<IndicateursPilotage> = {}, actif = false) =>
    evaluerRelevementPlafond({
      indicateurs: { ...BONS_INDICATEURS, ...surcharge },
      plafondActuel: 3,
      coupeCircuitActif: actif,
    });

  it("tout est vert : propose un pas prudent (+1)", () => {
    const r = evaluer();
    expect(r.propose).toBe(true);
    expect(r.plafondPropose).toBe(4);
    expect(r.regles.every((x) => x.statut === "ok")).toBe(true);
  });

  it("un indicateur sous son seuil suffit à refuser la proposition", () => {
    const cas: ReadonlyArray<readonly [string, Partial<IndicateursPilotage>]> = [
      ["indexation", { indexation28jPct: 69.9 }],
      ["explorée non indexée", { partExploreeNonIndexeePct: 20.1 }],
      ["pages avec impression", { partPagesAvecImpression28jPct: 49.9 }],
      ["impressions par page", { evolutionImpressionsParPagePct: -30.1 }],
      ["clics et position", { clicsEtPosition: "insuffisant" }],
      ["citations IA", { citationsIa: "insuffisant" }],
      ["pages anciennes", { evolutionImpressionsPagesAnciennesPct: -15.1 }],
      ["action manuelle", { actionManuelleOuMessageQualite: true }],
      ["dérogations", { tauxDerogationPct: 5.1 }],
      ["refus trop haut", { tauxRefusPct: 20.1 }],
      ["refus pas en baisse", { tauxRefusEnBaisse: false }],
    ];
    for (const [libelle, surcharge] of cas) {
      const r = evaluer(surcharge);
      expect(r.propose, libelle).toBe(false);
    }
  });

  it("un indicateur indisponible n'est jamais « conforme »", () => {
    const cas: ReadonlyArray<readonly [string, Partial<IndicateursPilotage>]> = [
      ["indexation", { indexation28jPct: null }],
      ["explorée non indexée", { partExploreeNonIndexeePct: null }],
      ["pages avec impression", { partPagesAvecImpression28jPct: null }],
      ["impressions par page", { evolutionImpressionsParPagePct: null }],
      ["clics", { clicsEtPosition: null }],
      ["citations", { citationsIa: null }],
      ["pages anciennes", { evolutionImpressionsPagesAnciennesPct: null }],
      ["action manuelle", { actionManuelleOuMessageQualite: null }],
      ["dérogations", { tauxDerogationPct: null }],
      ["refus", { tauxRefusPct: null }],
    ];
    for (const [libelle, surcharge] of cas) {
      const r = evaluer(surcharge);
      expect(r.propose, libelle).toBe(false);
      expect(
        r.regles.some((x) => x.statut === "indisponible"),
        libelle,
      ).toBe(true);
    }
  });

  it("un coupe-circuit actif interdit le relèvement", () => {
    expect(evaluer({}, true).propose).toBe(false);
  });

  it("« pas assez de données » s'affiche en clair et bloque", () => {
    const r = evaluer({ clicsEtPosition: "insuffisant" });
    const regle = r.regles.find((x) => x.code === "clics_position");
    expect(regle?.observe).toBe("pas assez de données");
    expect(regle?.statut).toBe("indisponible");
  });

  it("les bornes exactes sont conformes (70 %, 20 %, 50 %, -30 %, -15 %, 5 %)", () => {
    const r = evaluerRelevementPlafond({
      indicateurs: {
        ...BONS_INDICATEURS,
        indexation28jPct: 70,
        partExploreeNonIndexeePct: 20,
        partPagesAvecImpression28jPct: 50,
        evolutionImpressionsParPagePct: -30,
        evolutionImpressionsPagesAnciennesPct: -15,
        tauxDerogationPct: 5,
        tauxRefusPct: 20,
      },
      plafondActuel: 3,
      coupeCircuitActif: false,
    });
    expect(r.propose).toBe(true);
  });
});

describe("lecture des cohortes (Q12) : null quand la donnée manque", () => {
  // La cohorte de référence (2026-11-23) a exactement 28 jours le 2026-12-21.
  const MAINTENANT_COHORTES = new Date("2026-12-21T00:00:00Z");
  const cohorte = (surcharge: Partial<CohortePorte>): CohortePorte => ({
    semaine: new Date("2026-11-23T00:00:00Z"),
    publies: 100,
    indexes28j: 70,
    impressions: 1000,
    derogations: 3,
    ...surcharge,
  });

  it("calcule l'indexation et le taux de dérogation de la dernière cohorte", () => {
    const i = indicateursDepuisCohortes([cohorte({})], MAINTENANT_COHORTES);
    expect(i.indexation28jPct).toBe(70);
    expect(i.tauxDerogationPct).toBe(3);
  });

  it("trie par semaine : la plus récente d'abord, même si l'entrée n'est pas triée", () => {
    const i = indicateursDepuisCohortes(
      [
        cohorte({ semaine: new Date("2026-11-16T00:00:00Z"), indexes28j: 10 }),
        cohorte({ semaine: new Date("2026-11-23T00:00:00Z"), indexes28j: 90 }),
      ],
      MAINTENANT_COHORTES,
    );
    expect(i.indexation28jPct).toBe(90);
  });

  it("ignore une cohorte récente qui n'a pas encore atteint 28 jours", () => {
    const i = indicateursDepuisCohortes(
      [
        cohorte({ semaine: new Date("2026-11-16T00:00:00Z"), indexes28j: 60 }),
        cohorte({ semaine: new Date("2026-11-23T00:00:00Z"), indexes28j: null }),
      ],
      MAINTENANT_COHORTES,
    );
    expect(i.indexation28jPct).toBe(60);
  });

  it("ignore une cohorte de moins de 28 jours même si indexes28j vaut 0", () => {
    const maintenant = new Date("2026-11-28T00:00:00Z");
    // Publiée il y a 5 jours : un 0 explicite ne prouve pas encore l'indexation.
    const recente = cohorte({ semaine: new Date("2026-11-23T00:00:00Z"), indexes28j: 0 });
    const seule = indicateursDepuisCohortes([recente], maintenant);
    expect(seule.indexation28jPct).toBeNull();
    expect(evaluerCoupeCircuit(seule)).toEqual({ declenche: false, motifs: [] });

    // Une cohorte arrivée à 28 jours révolus reste, elle, prise en compte.
    const ancienne = cohorte({ semaine: new Date("2026-10-31T00:00:00Z"), indexes28j: 80 });
    const melange = indicateursDepuisCohortes([recente, ancienne], maintenant);
    expect(melange.indexation28jPct).toBe(80);
  });

  it("à 28 jours révolus, indexes28j = 0 compte et déclenche le seuil", () => {
    const i = indicateursDepuisCohortes(
      [cohorte({ semaine: new Date("2026-10-31T00:00:00Z"), indexes28j: 0 })],
      new Date("2026-11-28T00:00:00Z"),
    );
    expect(i.indexation28jPct).toBe(0);
    expect(evaluerCoupeCircuit(i)).toEqual({ declenche: true, motifs: ["indexation_sous_50"] });
  });

  it("impressions par page indexée : évolution vs cohorte précédente", () => {
    const i = indicateursDepuisCohortes(
      [
        cohorte({ semaine: new Date("2026-11-16T00:00:00Z"), indexes28j: 50, impressions: 500 }),
        cohorte({ semaine: new Date("2026-11-23T00:00:00Z"), indexes28j: 100, impressions: 2000 }),
      ],
      MAINTENANT_COHORTES,
    );
    // 20 impressions/page contre 10 : +100 %.
    expect(i.evolutionImpressionsParPagePct).toBe(100);
  });

  it("publies absent ou nul : null, jamais 0", () => {
    const sansPublies = indicateursDepuisCohortes(
      [cohorte({ publies: null })],
      MAINTENANT_COHORTES,
    );
    const sansDenominateur = indicateursDepuisCohortes(
      [cohorte({ publies: 0 })],
      MAINTENANT_COHORTES,
    );
    expect(sansPublies.indexation28jPct).toBeNull();
    expect(sansDenominateur.indexation28jPct).toBeNull();
    expect(indicateursDepuisCohortes([], MAINTENANT_COHORTES)).toEqual(INDICATEURS_VIDES);
  });

  it("les indicateurs absents du modèle restent indisponibles", () => {
    const i = indicateursDepuisCohortes([cohorte({})], MAINTENANT_COHORTES);
    expect(i.partExploreeNonIndexeePct).toBeNull();
    expect(i.partPagesAvecImpression28jPct).toBeNull();
    expect(i.clicsEtPosition).toBeNull();
    expect(i.citationsIa).toBeNull();
    expect(i.fauteDoctrinePubliee).toBeNull();
  });
});

describe("état du coupe-circuit stocké", () => {
  it("absent = éteint ; illisible = indisponible, jamais « éteint » par erreur", () => {
    expect(lireEtatCoupeCircuit(null)).toEqual({
      etat: "ok",
      valeur: ETAT_COUPE_CIRCUIT_INACTIF,
    });
    expect(lireEtatCoupeCircuit({})).toEqual({ etat: "ok", valeur: ETAT_COUPE_CIRCUIT_INACTIF });
    expect(lireEtatCoupeCircuit("x").etat).toBe("indisponible");
    expect(lireEtatCoupeCircuit({ actif: "oui" }).etat).toBe("indisponible");
  });

  it("relit l'état et filtre les motifs inconnus", () => {
    const r = lireEtatCoupeCircuit({
      actif: true,
      motifs: ["indexation_sous_50", "inconnu"],
      depuis: "2026-11-20T10:00:00.000Z",
      alertes: { indexation_sous_50: "2026-11-20T10:00:00.000Z", inconnu: "x" },
      rearmeLe: null,
      rearmePar: null,
    });
    if (r.etat !== "ok") throw new Error("attendu ok");
    expect(r.valeur.actif).toBe(true);
    expect(r.valeur.motifs).toEqual(["indexation_sous_50"]);
    expect(r.valeur.alertes).toEqual({ indexation_sous_50: "2026-11-20T10:00:00.000Z" });
  });

  it("le coupe-circuit ne se réarme jamais tout seul : un état actif reste actif", () => {
    const actif: EtatCoupeCircuit = {
      ...etatInactif(),
      actif: true,
      motifs: ["indexation_sous_50"],
      depuis: "2026-11-20T10:00:00.000Z",
    };
    const fusion = fusionnerEvaluation(actif, { declenche: false, motifs: [] }, MAINTENANT);
    expect(fusion).toBe(actif);
    expect(fusion.actif).toBe(true);
  });

  it("un déclenchement fixe la date et conserve la première date de déclenchement", () => {
    const premiere = fusionnerEvaluation(
      etatInactif(),
      { declenche: true, motifs: ["indexation_sous_50"] },
      MAINTENANT,
    );
    expect(premiere.actif).toBe(true);
    expect(premiere.depuis).toBe(MAINTENANT.toISOString());
    const suivante = fusionnerEvaluation(
      premiere,
      { declenche: true, motifs: ["derogations_superieures_10"] },
      new Date("2026-12-10T10:00:00Z"),
    );
    expect(suivante.depuis).toBe(MAINTENANT.toISOString());
    expect(suivante.motifs).toEqual(["derogations_superieures_10"]);
  });
});

describe("alerte unique : 30 jours par motif, pas de rafale", () => {
  it("aucune alerte connue : tous les motifs sont à alerter", () => {
    expect(motifsAAlerter(["indexation_sous_50", "action_manuelle"], {}, MAINTENANT)).toEqual([
      "indexation_sous_50",
      "action_manuelle",
    ]);
  });

  it("un motif alerté il y a moins de 30 jours est tu", () => {
    expect(
      motifsAAlerter(
        ["indexation_sous_50"],
        { indexation_sous_50: new Date("2026-11-20T10:00:00Z").toISOString() },
        MAINTENANT,
      ),
    ).toEqual([]);
  });

  it("un motif alerté il y a plus de 30 jours repart", () => {
    expect(
      motifsAAlerter(
        ["indexation_sous_50"],
        { indexation_sous_50: new Date("2026-10-28T09:00:00Z").toISOString() },
        MAINTENANT,
      ),
    ).toEqual(["indexation_sous_50"]);
  });

  it("chaque motif a son propre compteur ; un horodatage illisible est re-alerté", () => {
    expect(
      motifsAAlerter(
        ["indexation_sous_50", "action_manuelle", "doctrine_publiee"],
        { indexation_sous_50: MAINTENANT.toISOString(), action_manuelle: "n'importe quoi" },
        MAINTENANT,
      ),
    ).toEqual(["action_manuelle", "doctrine_publiee"]);
  });
});

describe("relèvement et réarmement : écritures minimales", () => {
  const resultat = evaluerRelevementPlafond({
    indicateurs: BONS_INDICATEURS,
    plafondActuel: 3,
    coupeCircuitActif: false,
  });

  it("le relèvement mémorise l'ancien plafond et préserve les autres clés", () => {
    const config = configPlafondReleve(
      { plafondJour: 3, capaciteRelectureJour: 4, budgetJourUsd: 10 },
      resultat,
    );
    expect(config).toEqual({
      plafondJour: 4,
      plafondPrecedent: 3,
      capaciteRelectureJour: 4,
      budgetJourUsd: 10,
    });
  });

  it("aucun relèvement sans proposition", () => {
    const refuse = evaluerRelevementPlafond({
      indicateurs: { ...BONS_INDICATEURS, indexation28jPct: 10 },
      plafondActuel: 3,
      coupeCircuitActif: false,
    });
    expect(configPlafondReleve({ plafondJour: 3 }, refuse)).toBeNull();
  });

  it("le réarmement lève la pause et remet l'anti-rafale à zéro", () => {
    const actif: EtatCoupeCircuit = {
      ...etatInactif(),
      actif: true,
      motifs: ["indexation_sous_50"],
      depuis: "2026-11-20T10:00:00.000Z",
      alertes: { indexation_sous_50: "2026-11-20T10:00:00.000Z" },
    };
    const rearme = configRearmement(actif, MAINTENANT, "will@axion-ia.com");
    expect(rearme.actif).toBe(false);
    expect(rearme.motifs).toEqual([]);
    expect(rearme.depuis).toBeNull();
    expect(rearme.rearmeLe).toBe(MAINTENANT.toISOString());
    expect(rearme.rearmePar).toBe("will@axion-ia.com");
    // Un nouveau déclenchement après réarmement doit pouvoir alerter de nouveau.
    expect(rearme.alertes).toEqual({});
  });

  it("le réarmement refuse tant qu'une action manuelle reste signalée", () => {
    const signalee = {
      etat: "ok" as const,
      valeur: { signalee: true, verifieLe: "2026-11-27T10:00:00Z", note: null },
    };
    expect(rearmementRefuse(signalee, false)).toMatch(/encore signalée/);
    expect(rearmementRefuse(signalee, true)).toBeNull();
    expect(
      rearmementRefuse(
        { etat: "ok", valeur: { signalee: false, verifieLe: null, note: null } },
        false,
      ),
    ).toBeNull();
    // État illisible = échec fermé : il faut cocher la confirmation.
    expect(rearmementRefuse({ etat: "indisponible", raison: "panne" }, false)).toMatch(
      /indisponible/,
    );
  });

  it("le plafond affiché doit correspondre à celui de la base (double envoi)", () => {
    expect(verifierPlafondAttendu(3, 3)).toBeNull();
    expect(verifierPlafondAttendu(3, 4)).toMatch(/changé depuis l’affichage/);
    expect(verifierPlafondAttendu(null, 3)).toMatch(/manquant ou invalide/);
    expect(verifierPlafondAttendu(3, null)).toMatch(/indisponible/);
  });
});

describe("action manuelle Google (D6)", () => {
  it("absente = inconnue, pas « aucune »", () => {
    expect(lireActionManuelle(null)).toEqual({
      etat: "ok",
      valeur: { signalee: null, verifieLe: null, note: null },
    });
    expect(lireActionManuelle({ actionSignalee: "non" }).etat).toBe("indisponible");
  });

  it("une confirmation n'est fraîche que 7 jours", () => {
    expect(actionManuelleFraiche("2026-11-22T10:00:00Z", MAINTENANT)).toBe(true);
    expect(actionManuelleFraiche("2026-11-20T09:59:59Z", MAINTENANT)).toBe(false);
    expect(actionManuelleFraiche(null, MAINTENANT)).toBe(false);
    expect(actionManuelleFraiche("n'importe quoi", MAINTENANT)).toBe(false);
  });

  it("l'état de faute de doctrine est lu, absent = non évalué", () => {
    expect(lireFauteDoctrinePubliee({ publiee: true })).toBe(true);
    expect(lireFauteDoctrinePubliee({ publiee: "oui" })).toBeNull();
    expect(lireFauteDoctrinePubliee(null)).toBeNull();
  });
});

describe("vue de console : null s'affiche indisponible, jamais conforme", () => {
  const actionFraiche = {
    etat: "ok" as const,
    valeur: { signalee: false, verifieLe: "2026-11-27T10:00:00Z", note: null },
  };

  it("une confirmation fraîche permet la proposition", () => {
    const vue = construireVueCoupeCircuit({
      interrupteurActif: true,
      etat: { etat: "ok", valeur: etatInactif() },
      actionManuelle: actionFraiche,
      indicateurs: BONS_INDICATEURS,
      plafondActuel: 3,
      maintenant: MAINTENANT,
    });
    expect(vue.actionManuelle.etat === "ok" && vue.indicateurs.actionManuelleOuMessageQualite).toBe(
      false,
    );
    expect(vue.relevement?.propose).toBe(true);
  });

  it("une confirmation périmée bloque le relèvement", () => {
    const vue = construireVueCoupeCircuit({
      interrupteurActif: true,
      etat: { etat: "ok", valeur: etatInactif() },
      actionManuelle: {
        etat: "ok",
        valeur: { signalee: false, verifieLe: "2026-11-01T10:00:00Z", note: null },
      },
      indicateurs: BONS_INDICATEURS,
      plafondActuel: 3,
      maintenant: MAINTENANT,
    });
    expect(vue.indicateurs.actionManuelleOuMessageQualite).toBeNull();
    expect(vue.relevement?.propose).toBe(false);
  });

  it("état du coupe-circuit ou plafond indisponible : aucune proposition", () => {
    expect(
      construireVueCoupeCircuit({
        interrupteurActif: true,
        etat: { etat: "indisponible", raison: "x" },
        actionManuelle: actionFraiche,
        indicateurs: BONS_INDICATEURS,
        plafondActuel: 3,
        maintenant: MAINTENANT,
      }).relevement,
    ).toBeNull();
    expect(
      construireVueCoupeCircuit({
        interrupteurActif: true,
        etat: { etat: "ok", valeur: etatInactif() },
        actionManuelle: actionFraiche,
        indicateurs: BONS_INDICATEURS,
        plafondActuel: null,
        maintenant: MAINTENANT,
      }).relevement,
    ).toBeNull();
  });
});

describe("exécution : interrupteur éteint, déclenchement et anti-rafale", () => {
  const cohorteBasse: CohortePorte = {
    // 28 jours révolus avant MAINTENANT (2026-11-28) : la fenêtre est écoulée.
    semaine: new Date("2026-10-31T00:00:00Z"),
    publies: 100,
    indexes28j: 40,
    impressions: 1000,
    derogations: 0,
  };

  function preparer(surcharge: Partial<DepsVerificationCoupeCircuit> = {}) {
    const configs: Record<string, unknown> = {
      [CLE_COUPE_CIRCUIT]: null,
      [CLE_ACTIONS_MANUELLES]: null,
      [CLE_FAUTE_DOCTRINE_PUBLIEE]: null,
      [CLE_PLAFOND_SECURITE]: { plafondJour: 5, plafondPrecedent: 3 },
    };
    const ecritures: Array<{ cle: string; valeur: unknown }> = [];
    const notifierDefaut = vi.fn(async (_motifs: ReadonlyArray<CodeMotifCoupe>) => true);
    const deps: DepsVerificationCoupeCircuit = {
      actif: true,
      lireConfig: vi.fn(async (cle: string) => configs[cle] ?? null),
      ecrireConfig: vi.fn(async (cle: string, valeur: unknown) => {
        ecritures.push({ cle, valeur });
        configs[cle] = valeur;
      }),
      lireCohortes: vi.fn(async () => [cohorteBasse]),
      notifier: notifierDefaut,
      maintenant: () => MAINTENANT,
      journal: vi.fn(),
      ...surcharge,
    };
    return {
      deps,
      configs,
      ecritures,
      notifier: deps.notifier as unknown as typeof notifierDefaut,
    };
  }

  it("interrupteur éteint : aucune lecture, aucune écriture, aucune alerte", async () => {
    const { deps, notifier } = preparer({ actif: false });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("eteint");
    expect(deps.lireConfig).not.toHaveBeenCalled();
    expect(deps.ecrireConfig).not.toHaveBeenCalled();
    expect(notifier).not.toHaveBeenCalled();
  });

  it("indexation sous 50 % : déclenche, écrit l'état et envoie UNE alerte", async () => {
    const { deps, configs, ecritures, notifier } = preparer();
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("declenche");
    expect(r.alertesEnvoyees).toEqual(["indexation_sous_50"]);
    expect(notifier).toHaveBeenCalledTimes(1);
    expect(notifier).toHaveBeenCalledWith(["indexation_sous_50"], null);
    const etatEcrit = ecritures.find((e) => e.cle === CLE_COUPE_CIRCUIT);
    expect(etatEcrit?.valeur).toMatchObject({
      actif: true,
      motifs: ["indexation_sous_50"],
      depuis: MAINTENANT.toISOString(),
    });
    expect(configs[CLE_COUPE_CIRCUIT]).toMatchObject({ actif: true });
    // Retour au plafond précédent (5 → 3).
    const plafondEcrit = ecritures.find((e) => e.cle === CLE_PLAFOND_SECURITE);
    expect(plafondEcrit?.valeur).toMatchObject({ plafondJour: 3, plafondPrecedent: 3 });
  });

  it("plusieurs motifs = UNE seule alerte groupée (pas de rafale)", async () => {
    const { deps, notifier } = preparer({
      lireConfig: vi.fn(async (cle: string) => {
        if (cle === CLE_COUPE_CIRCUIT) return null;
        if (cle === CLE_FAUTE_DOCTRINE_PUBLIEE) return { publiee: true };
        if (cle === CLE_PLAFOND_SECURITE) return { plafondJour: 3 };
        return null;
      }),
      lireCohortes: vi.fn(async () => [{ ...cohorteBasse, derogations: 30 }]),
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("declenche");
    expect(notifier).toHaveBeenCalledTimes(1);
    expect(notifier.mock.calls[0]?.[0]).toHaveLength(3);
    expect(r.alertesEnvoyees).toHaveLength(3);
  });

  it("transmet la date de réarmement : un nouvel épisode peut alerter", async () => {
    const { deps, notifier } = preparer({
      lireConfig: vi.fn(async (cle: string) => {
        if (cle === CLE_COUPE_CIRCUIT) {
          return {
            actif: true,
            motifs: ["indexation_sous_50"],
            depuis: null,
            alertes: {},
            rearmeLe: "2026-11-27T10:00:00.000Z",
            rearmePar: "will@axion-ia.com",
          };
        }
        if (cle === CLE_PLAFOND_SECURITE) return { plafondJour: 3 };
        return null;
      }),
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("declenche");
    expect(notifier).toHaveBeenCalledWith(["indexation_sous_50"], "2026-11-27T10:00:00.000Z");
  });

  it("une seconde évaluation le même jour n'alerte pas de nouveau", async () => {
    const { deps, notifier } = preparer();
    await executerVerificationCoupeCircuit(deps);
    expect(notifier).toHaveBeenCalledTimes(1);
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("declenche");
    expect(r.alertesEnvoyees).toEqual([]);
    expect(notifier).toHaveBeenCalledTimes(1);
  });

  it("après 30 jours, le même motif peut alerter de nouveau", async () => {
    const { deps, notifier } = preparer();
    await executerVerificationCoupeCircuit(deps);
    expect(notifier).toHaveBeenCalledTimes(1);
    const plusTard = new Date("2026-12-29T10:00:00Z");
    const depsPlusTard: DepsVerificationCoupeCircuit = {
      ...deps,
      maintenant: () => plusTard,
    };
    await executerVerificationCoupeCircuit(depsPlusTard);
    expect(notifier).toHaveBeenCalledTimes(2);
  });

  it("un échec d'envoi ne mémorise pas l'alerte : la prochaine passe réessaie", async () => {
    const { deps, notifier } = preparer({ notifier: vi.fn(async () => false) });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.alertesEnvoyees).toEqual([]);
    await executerVerificationCoupeCircuit(deps);
    expect(notifier).toHaveBeenCalledTimes(2);
  });

  it("une action manuelle signalée déclenche immédiatement le coupe-circuit", async () => {
    const { deps, notifier } = preparer({
      lireConfig: vi.fn(async (cle: string) => {
        if (cle === CLE_ACTIONS_MANUELLES) return { actionSignalee: true, verifieLe: "2026-11-28" };
        if (cle === CLE_PLAFOND_SECURITE) return { plafondJour: 3 };
        return null;
      }),
      // Indicateurs de cohorte conformes : seul le signal manuel déclenche.
      lireCohortes: vi.fn(async () => [{ ...cohorteBasse, indexes28j: 90, derogations: 0 }]),
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("declenche");
    expect(r.etat?.motifs).toEqual(["action_manuelle"]);
    expect(notifier).toHaveBeenCalledWith(["action_manuelle"], null);
  });

  it("sans déclenchement : aucune écriture et un coupe-circuit déjà actif reste actif", async () => {
    const { deps, ecritures } = preparer({
      lireConfig: vi.fn(async (cle: string) => {
        if (cle === CLE_COUPE_CIRCUIT)
          return { actif: true, motifs: ["indexation_sous_50"], depuis: "2026-11-01T10:00:00Z" };
        if (cle === CLE_PLAFOND_SECURITE) return { plafondJour: 3 };
        return null;
      }),
      lireCohortes: vi.fn(async () => [{ ...cohorteBasse, indexes28j: 95, derogations: 0 }]),
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("sans_declenchement");
    expect(r.etat?.actif).toBe(true);
    // Seule la date de dernière vérification réussie est écrite ; l'état reste actif.
    expect(ecritures).toHaveLength(1);
    expect(ecritures[0]?.valeur).toMatchObject({
      actif: true,
      derniereVerificationOk: MAINTENANT.toISOString(),
    });
  });

  it("cohortes en erreur : indisponible, journal et UNE alerte « vérification impossible »", async () => {
    const notifierIndisponible = vi.fn(async () => true);
    const { deps, notifier, ecritures } = preparer({
      lireCohortes: vi.fn(async () => Promise.reject(new Error("db"))),
      notifierIndisponible,
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("indisponible");
    expect(deps.journal).toHaveBeenCalledWith("porte_coupe_circuit_cohortes_indisponibles");
    expect(notifierIndisponible).toHaveBeenCalledTimes(1);
    expect(notifierIndisponible).toHaveBeenCalledWith(["cohortes"], "2026-11-28");
    expect(notifier).not.toHaveBeenCalled();
    expect(ecritures).toEqual([]);
  });

  it("lecture de la faute de doctrine en erreur : indisponible + une seule alerte", async () => {
    const notifierIndisponible = vi.fn(async () => true);
    const { deps, ecritures } = preparer({
      lireConfig: vi.fn(async (cle: string) => {
        if (cle === CLE_FAUTE_DOCTRINE_PUBLIEE) throw new Error("db");
        return null;
      }),
      lireCohortes: vi.fn(async () => [{ ...cohorteBasse, indexes28j: 95 }]),
      notifierIndisponible,
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("indisponible");
    expect(notifierIndisponible).toHaveBeenCalledTimes(1);
    expect(notifierIndisponible).toHaveBeenCalledWith(["faute_doctrine"], "2026-11-28");
    expect(ecritures).toEqual([]);
  });

  it("faute de doctrine ABSENTE (clé vide) : comportement actuel, sans alerte d'indisponibilité", async () => {
    const notifierIndisponible = vi.fn(async () => true);
    const { deps } = preparer({
      lireCohortes: vi.fn(async () => [{ ...cohorteBasse, indexes28j: 95 }]),
      notifierIndisponible,
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("sans_declenchement");
    expect(notifierIndisponible).not.toHaveBeenCalled();
  });

  it("source en erreur mais motif déjà constaté : le déclenchement garde la priorité", async () => {
    const notifierIndisponible = vi.fn(async () => true);
    const { deps, notifier } = preparer({
      lireConfig: vi.fn(async (cle: string) => {
        if (cle === CLE_ACTIONS_MANUELLES) throw new Error("db");
        return null;
      }),
      notifierIndisponible,
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("declenche");
    expect(notifier).toHaveBeenCalledTimes(1);
    expect(r.etat?.derniereVerificationOk).toBeUndefined();
  });

  it("enregistre derniereVerificationOk quand toutes les sources sont lues", async () => {
    const { deps, ecritures } = preparer({
      lireCohortes: vi.fn(async () => [{ ...cohorteBasse, indexes28j: 95 }]),
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("sans_declenchement");
    expect(ecritures[0]?.valeur).toMatchObject({
      derniereVerificationOk: MAINTENANT.toISOString(),
    });
  });

  it("un état du coupe-circuit illisible rend l'évaluation indisponible sans écrire", async () => {
    const { deps, ecritures } = preparer({
      lireConfig: vi.fn(async () => "illisible"),
    });
    const r = await executerVerificationCoupeCircuit(deps);
    expect(r.issue).toBe("indisponible");
    expect(ecritures).toEqual([]);
  });
});

describe("B1 — pas de relèvement réglable", () => {
  const evaluer = (pas?: number) =>
    evaluerRelevementPlafond({
      indicateurs: BONS_INDICATEURS,
      plafondActuel: 3,
      coupeCircuitActif: false,
      pas,
    });
  it("sans pas : +1 ; avec pas 5 : +5 ; pas invalide : +1", () => {
    expect(evaluer().plafondPropose).toBe(4);
    expect(evaluer(5).plafondPropose).toBe(8);
    expect(evaluer(0).plafondPropose).toBe(4);
    expect(evaluer(2.5).plafondPropose).toBe(4);
  });
  it("un indicateur sous son seuil bloque quel que soit le pas", () => {
    const r = evaluerRelevementPlafond({
      indicateurs: { ...BONS_INDICATEURS, indexation28jPct: 10 },
      plafondActuel: 3,
      coupeCircuitActif: false,
      pas: 50,
    });
    expect(r.propose).toBe(false);
  });
});

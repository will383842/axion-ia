/**
 * Tests — alertes/catalogue.ts (T15 AGENT A).
 *
 * Vérifie : exhaustivité du catalogue (27 codes), cohérence niveau/resolutionAuto,
 * niveauFromSpec (mapping spec→enum), types corrects.
 * Module PUR : aucun mock requis.
 */

import { describe, it, expect } from "vitest";
import { ALERTE_CATALOGUE, niveauFromSpec } from "./catalogue";
import type { AlerteNiveau } from "../../../../prisma/generated/client";

// ─────────────────────────────────────────────────────────────────────────────
// Codes attendus (SPEC_PART2 §6.5 + CONTRAT-T15.md)
// ─────────────────────────────────────────────────────────────────────────────

const CODES_ATTENDUS: string[] = [
  "referent_handicap_absent",
  // Ajouté 2026-08-04 : la déclaration d'un besoin d'adaptation depuis le
  // portail n'atteignait la console par AUCUN chemin (Telegram seul). Seule
  // entrée du catalogue née d'un GESTE et non du balayage quotidien — d'où son
  // `resolutionAuto: false`, verrouillé par `besoin-adaptation.spec.ts`.
  "besoin_adaptation_declare",
  // Ajouté 2026-09-15 : fermée à la main, l'alerte ci-dessus ne laissait AUCUNE
  // trace de la réponse de l'organisme (ind. 10). Celle-ci relit l'état et se
  // referme dès que la réponse est consignée sur l'inscription.
  "adaptation_reponse_non_consignee",
  // Chantier QNC, L04 (2026-10-17) — cas d'adaptation complexe (fermé par la
  // seule réponse écrite du référent) et examen d'aménagements jugés inutiles.
  "adaptation_cas_complexe",
  "adaptation_utilite_a_examiner",
  // Chantier QNC, L04 — positionnements retenus faute de convention signée.
  "positionnement_retenu_sans_convention",
  "categories_certifiees_non_renseignees",
  // Ajouté 2026-08-23 (recette du jour d'audit). Constaté À L'ÉCRAN sur
  // `/qualiopi/mode-auditeur` : « 1 formation certifiante avec code RS/RNCP »
  // présentée comme preuve de l'indicateur 1, pendant que 3, 7 ⭐ et 16 ⭐ sont
  // déclarés « non applicables ». Deux colonnes indépendantes répondent à la
  // même question, et une seule des deux a une porte d'entrée.
  "catalogue_certifiant_incoherent",
  "cloture_trace_presence_incomplete",
  "email_rebond_dur",
  "email_plainte_spam",
  "webhook_zeptomail_non_reconnu",
  "report_accord_financement_a_refaire",
  // Ajoutés 2026-08-19 (audit E2E, `D5-4-01`). Ces quatre codes étaient ÉMIS par
  // le balayage depuis leur écriture et ABSENTS de ce catalogue — donc sans
  // guichet (ils n'arrivaient dans AUCUNE boîte, rangés en `sansGuichet` par
  // `envoi-groupe.ts`) et sans résolution automatique (ouverts pour toujours,
  // même après régularisation).
  //
  // 🔑 Ils ne pouvaient pas être détectés : la garde de `routage.spec.ts`
  // construisait son ensemble EN FILTRANT sur l'appartenance à ce catalogue,
  // puis testait l'appartenance à ce catalogue. Vide par construction. Corrigée
  // dans le même commit — l'extraction part désormais de la position syntaxique
  // `code:` et couvre le ternaire des deux codes URSSAF.
  "vigilance_urssaf_absente",
  "vigilance_urssaf_perimee",
  "vigilance_urssaf_expire_j30",
  "vigilance_seuil_approche",
  "kit_sorties_non_pretes",
  "responsable_qualite_absent",
  "facture_mentions_legales_absentes",
  // SPEC_PART5 §A.2, écrite le 2026-08-05 : la colonne `derniereVerifCoherenceAt`
  // existait depuis T1 sans qu'aucune règle ne surveille son ancienneté.
  "offres_site_non_verifiees",
  // Cycle commercial (2026-08-05). Les 3 premiers réparent un bug latent :
  // émis par l'évaluateur depuis le 2026-08-01 mais hors catalogue → jamais
  // auto-résolus. Les 2 derniers = SPEC_PART5 §D.10 (échéance de validité).
  "devis_sans_reponse",
  "signature_en_attente",
  "signature_contreseing_du",
  // 🔴 2026-09-05 — le filet du défaut le plus silencieux du domaine : une
  // pièce intégralement signée dont l'exemplaire n'est jamais parti. Les
  // quatre surfaces de rattrapage filtrent sur `en_attente|partielle` ; une
  // pièce COMPLÈTE en sort, et le succès de la signature éteignait le seul
  // signal qui restait.
  "exemplaire_signe_non_transmis",
  "devis_expire_j7",
  "devis_expire",
  // Déblocages du parcours vente (2026-08-05) : l'étape suivante attend
  // l'admin — notifiés par email interne, pas seulement affichés.
  "devis_signe_convention",
  "moteur_assemble_a_publier",
  "emails_en_attente_validation",
  "emargement_manquant",
  "session_sans_formateur",
  // Ajouté 2026-07-20 : comble l'angle mort où une session non émargée restait
  // bloquée en `en_cours` sans qu'aucune alerte ne se lève (R03 exige `realisee`,
  // que la clôture auto refuse justement de poser sans émargement).
  "session_bloquee_en_cours",
  "session_sans_dispositif_emargement",
  // Les liens SONT partis et personne n'a signe : l'angle mort que les trois
  // autres regles laissaient ouvert, et que le cron de 06:00 ouvrait lui-meme.
  "emargement_aucune_signature",
  // 🔴 2026-09-05 (audit du moteur, trou n°9) — les quatre règles d'émargement
  // ne savaient compter que jusqu'à ZÉRO : onze inscrits sur douze ayant signé,
  // le douzième était invisible jusqu'à la clôture.
  "emargement_partiel",
  "rappel_j7_non_envoye",
  "journee_sans_creneaux",
  // Phase « Tout pour animer » (2026-08-05) : le slot `diaporama` du kit (LE
  // .pptx projeté) n'est pas déposé pour une session qui démarre sous 7 jours.
  // Jamais levée pour une formation sans kit résolvable (sur-mesure, dupliquée).
  "diaporama_manquant_session",
  // Lot 1 §1.4 — les deux seules étapes du parcours d'un dossier qui n'avaient
  // AUCUN code d'alerte (les douze autres en avaient déjà un).
  "positionnement_sans_reponse",
  "suivi_froid_manquant",
  "satisfaction_manquante",
  "evaluation_acquis_manquante",
  "attestation_non_envoyee",
  // 2e relecture A09 (audit initial 2026-09-14) : ce que le cron n'émet pas
  // (0 h suivie, exclu/abandon sans taux) et l'évaluation saisie après une
  // attestation « non réalisée » n'avaient aucune surface.
  "attestation_non_emise_automatiquement",
  "attestation_sans_evaluation_evaluee_depuis",
  // Lot 8B — fin de session : certificat de réalisation et avis du financeur manquants.
  "certificat_realisation_manquant",
  "avis_financeur_manquant",
  "convention_non_validee_avant_session",
  "satisfaction_sous_seuil",
  "reclamation_sans_reponse_j15",
  "reclamation_accuse_en_retard",
  "reclamation_reponse_echeance_proche",
  "reclamation_reponse_en_retard",
  "qualiopi_expire_j90",
  "qualiopi_expire_j30",
  "qualiopi_expire",
  "bpf_a_deposer_j60",
  "bpf_a_deposer_j30",
  "bpf_a_deposer_j7",
  "bpf_en_retard",
  "veille_inactive_j45",
  "cv_formateur_perime",
  "sous_traitant_qualiopi_expire_j60",
  "sous_traitant_qualiopi_expire",
  // Vigilance sous-traitance — art. 4 et 8 de la procédure signée. [2026-08-03]
  "sous_traitant_contrat_cadre_manquant",
  "sous_traitant_rc_pro_absente",
  "sous_traitant_rc_pro_expiree",
  "sous_traitant_rc_pro_expire_j60",
  "sous_traitant_verification_annuelle_due",
  "sous_traitant_incidents_repetes",
  "opco_sans_accord",
  "opco_formation_demarree_sans_accord",
  "convention_tripartite_manquante",
  "convention_formation_manquante",
  "bareme_opco_perime",
  // Chantier OPCO A3 : facture à l'OPCO à émettre avant la date limite.
  "delai_facturation_opco",
  // Chantier OPCO A6 : dépôt de la demande de prise en charge à faire.
  "depot_opco_a_faire",
  // INT-T65-A : convention sous condition suspensive OPCO.
  "condition_suspensive_opco",
  // Lot OPCO A5 : veille mensuelle de l'état des fonds des OPCO.
  "etat_fonds_perime",
  // Lot A4 — devis ou session OPCO à venir sans barème applicable (branche × taille).
  "aucun_bareme_opco",
  // Lot A7c — manques n°5 et n°8 de la critique de complétude du chantier OPCO.
  "subrogation_incompatible_regime",
  "fonds_opco_suspendus_session",
  "donnees_opco_incompletes",
  // Lot OPCO A8 — suivi de l'entreprise qui dépose.
  "entreprise_a_appeler_depot",
  "entreprise_a_appeler_reponse_opco",
  "opco_refus_a_traiter",
  // Conservé au catalogue bien qu'il ne soit PLUS émis (le palier J30 est couvert
  // par une relance proposée) : sans son entrée, les alertes déjà en base ne
  // s'auto-résoudraient jamais. Cf. `catalogue.ts`.
  "facture_impayee_j30",
  "facture_impayee_j60",
  // Recouvrement 2026-08-02 — filet de sécurité + suivi des relances envoyées.
  "facture_sans_echeance",
  "relance_sans_effet",
  // Suivi des dossiers de financement (2026-07-31) — `echeanceFinanceurAt`
  // existait au schéma sans aucun consommateur : financeur en retard ou dossier
  // envoyé sans réponse ne déclenchaient rien.
  "dossier_financement_sans_reponse",
  "financeur_paiement_en_retard",
  "job_ia_echoue",
  "suppression_rgpd_j30",
  "revue_trimestrielle_a_faire",
  // Chaîne d'envoi d'e-mails (audit du 2026-08-16). Comme
  // `besoin_adaptation_declare`, ces deux codes naissent d'un cron DISTINCT
  // (`formation-crons.email-sante`) et non du balayage d'`evaluerAlertes()` —
  // d'où leur `resolutionAuto: false`, sans quoi le premier
  // `synchroniserAlertes` venu les résoudrait avant que quiconque les ait lus.
  "emails_en_echec",
  // 2026-09-17 — le critère de SÉRIE, ajouté après 43 h de panne muette.
  // `emails_en_echec` ci-dessus compte un TAUX (3 échecs / 6 h) et reste donc
  // aveugle sous 0,5 échec par heure, quelle que soit la durée de la panne.
  // Celui-ci compte des échecs CONSÉCUTIFS : indépendant du volume.
  "emails_echecs_consecutifs",
  "emails_bloques_en_file",
  // W1-S2 : veille des réponses écrites à la main et configuration Redis (même sonde).
  "reponses_envoi_bloque",
  "reponses_envoi_interrompu",
  "redis_config_risque",
  // Lot 6 : veille des e-mails écrits à la main (même sonde).
  "emails_manuels_interrompus",
  // Ajoutés le 2026-08-31 : la sonde levait CINQ codes, ce catalogue en
  // connaissait deux. Les trois autres arrivaient en console sans niveau ni
  // guichet. La liste ci-dessus reste tenue à la main — c'est sa faiblesse ;
  // `la-sonde-et-le-catalogue-ne-divergent-pas.spec.ts` la compense en
  // dérivant la liste attendue de la sonde elle-même.
  "emails_sante_non_mesurable",
  "emails_rebonds",
  "emails_rebonds_non_detectes",
  // Lot 3 (audit e-mails 2026-09-02) : le balayage horaire des e-mails restés
  // « approuvés » sans être partis.
  "emails_approuves_abandonnes",
  "emails_envoi_incertain",
  // W1-S6 : envois abandonnés à la durée maximale.
  "emails_abandonnes_issue_inconnue",
  // Cycle de vie du formateur sur une session (2026-09-03).
  "formateur_mission_refusee",
  "formateur_mission_sans_reponse",
  // Recette du 2026-09-03 : la proposition EXPIRÉE ne levait rien du tout.
  "formateur_mission_expiree",
  "formateur_desistement_lettre_signee",
  "formateur_indisponible_sur_session",
  // Recette du 2026-09-04 : la convocation partait muette sur la manière d'entrer.
  "session_contact_sur_place_absent",
  // Recette du 2026-09-04 : le délai de réponse du formateur n'existait pas.
  // `sans_reponse` prévient qu'on attend ; `sans_reponse_delai` constate qu'on
  // n'attend plus et que la session est libre. Le geste diffère : appeler d'un
  // côté, réaffecter de l'autre.
  "formateur_mission_sans_reponse_delai",
  "formateur_message_apres_delai",
  "formateur_non_habilite_assigne",
  // 🔴 2026-09-05 (audit du moteur, trou n°1) — LE SEUL RISQUE 100 % MUET. Sept
  // codes couvrent le formateur qui ne répond pas ; aucun ne couvrait celui qui
  // répond OUI puis se désiste. Le fait n'existe qu'au registre des incidents,
  // lu par la seule règle des incidents RÉPÉTÉS (≥2 sur 24 mois).
  "formateur_desiste_session",
  // D8 (2026-09-06) — la désactivation d'un formateur ne retirait pas ses
  // affectations : la garde d'habilitation protège l'entrée, jamais le stock.
  "formateur_desactive_encore_affecte",
  // D10 (2026-09-06) — le code n'avait rien prévu pour prévenir les stagiaires
  // d'un changement de formateur. Alerte, pas envoi automatique.
  "stagiaires_non_prevenus_changement_formateur",
  // Trou n°11, partie tenable : la RC pro est une colonne de TOUS les
  // formateurs, mais seuls les sous-traitants étaient surveillés. L'ABSENCE
  // reste non signalée hors sous-traitance — aucun statut ne l'exige, et une
  // alerte qu'aucun geste ne ferme n'est pas une alerte.
  "formateur_rc_pro_expiree",
  "formateur_rc_pro_expire_j60",
  // Trous n°2, 3 et 12 : la convocation du stagiaire, le lien de visio et
  // l'effectif vendu n'étaient lus par AUCUNE règle du balayage.
  "convocation_stagiaire_manquante",
  "session_distanciel_sans_lien",
  // 🔴 I17-01 (audit initial Qualiopi, 2026-09-14) — une session sans lieu
  // imprimait EN SILENCE l'adresse de l'organisme sur convention, convocation
  // et émargement.
  "session_sans_lieu",
  "effectif_depasse",
  // Trou n°10 : toute la chaîne de recouvrement part d'une facture qui EXISTE.
  "session_realisee_non_facturee",
  // 🔴 2026-09-15 — la facture est générée automatiquement le lendemain de la
  // session ; ce que l'automate refuse ou rate ne doit pas se taire.
  "facture_auto_non_emise",
  // 🔴 2026-09-09 — les sept codes de facturation surveillaient tous l'argent
  // qu'on nous doit ; aucun ne surveillait l'argent qu'on doit. Un relevé
  // d'honoraires échu n'avait AUCUNE surface : le seul rappel était le formateur.
  // 🔴 2026-09-10 — l'état le plus dangereux du circuit d'autofacturation :
  // la pièce existe, le relevé dit « Facture reçue », et le formateur ignore
  // qu'elle existe. Aucun délai de contestation n'a couru.
  "autofacture_non_transmise",
  "releve_formateur_echu",
  // Vérification 2, V2-A-2 : les journées des intervenants d'un organisme, à la main.
  "honoraires_organisme_a_traiter",
  // 🔴 2026-09-12 — depuis que l'émission est AUTOMATIQUE, un relevé validé dont
  // la facture n'a pas pu partir ne laisse plus aucune trace : personne
  // n'attend de bouton. L'alerte porte la liste COMPLÈTE des manques.
  "autofacture_a_emettre",
  "contrat_cdd_non_remis",
  // 🔴 Trou n°5 — CINQ CODES ÉMIS SANS ENTRÉE ICI, le défaut du 2026-08-05
  // revenu. Sans entrée : pas de guichet (`sansGuichet`, aucune boîte) et
  // absence de `codesAutoResolution` (ouvertes pour toujours). Tous levés hors
  // du balayage, donc tous `resolutionAuto: false` — garde `routage.spec.ts`.
  "email_corbeille_indisponible",
  "apporteur_email_argent_non_parti",
  "apporteur_email_argent_renvoi_abandonne",
  "apporteur_changement_iban_confirme",
  "apporteur_contrat_demande",
  "apporteur_changement_iban_oppose",
  "email_envois_retardes_limite",
  "espace_client_plafond_liens",
  "espace_client_perimetre_refuse",
  "positionnement_hors_delai",
  "devis_relance_retenue_lien",
  "email_retenu_rebond_dur",
  "email_retenu_desabonne",
  "email_retenu_oppose",
  // Décision du 11/11/2026 : demande d'effacement → mise à l'écart, alerte cloche.
  "email_retenu_ecarte_effacement",
  "rgpd_effacement_a_traiter",
  // Chantier visio, PR 4 (correction anti-doublon A3) : les pannes du balayage
  // du dossier client, levées hors du balayage quotidien.
  "visio.balayage_en_panne",
  "visio.rendez_vous_a_classer",
  "visio.doublon_possible",
  "visio.fiche_de_message_efface",
  "visio.fiche_demande_refus_porte",
  "visio.fiche_demande_bilan_essai",
  // Chantier visio, PR 5 (anti-doublon A3) : les pannes techniques de
  // l'enregistreur passent par ce catalogue, plus par une table à part.
  "visio.temoin_cle",
  // (« visio.jeton_expire_j14 » et « _j3 » retirés le 02/10 : le jeton
  // n'expire plus, décision de Williams.)
  "visio.extension_silencieuse",
  "visio.extension_trop_ancienne",
  "visio.fenetre_tardive",
  // Chantier visio, PR 6 : le circuit du compte rendu.
  "visio.circuit_suspendu",
  "visio.etape_sans_gestionnaire",
  "visio.etape_en_echec",
  "visio.schema_en_retard",
  "visio.demande_d_arret",
  "visio.compte_rendu_a_valider",
  "visio.audio_non_purge",
  "visio.reponse_attendue",
  // Qualiopi ind. 27 (audit du 16/10) — échéances du registre des sous-traitants
  // indépendants tenu par l'outil, derrière `formateurs.alertes_registre_sous_traitants`.
  "sous_traitant_registre_piece_expiree",
  "sous_traitant_registre_piece_a_echeance",
  "sous_traitant_registre_controle_en_retard",
  "sous_traitant_registre_correction_echue",
  // Qualiopi ind. 21 (NC majeure) — suivi de la qualité pédagogique des intervenants
  // externes dans la durée. Balayés (`regle-suivi-qualite-formateurs.ts`), tous
  // `resolutionAuto: true` : ils se referment quand la grille ou la décision est saisie.
  "fi_observation_manquante",
  "fi_observation_insuffisante",
  "fi_evaluation_mission_a_saisir",
  "fi_evaluation_mission_manquante",
  "fi_entretien_a_prevoir",
  "fi_missions_suspendues",
  "fi_reevaluation_a_prevoir",
  "fi_reevaluation_echue",
  "fi_cv_declare_perime",
  // QNC L12 (O13) — un voyant ne passe au vert qu'avec une trace réelle.
  "voyant_ind_04_sans_trace",
  "voyant_ind_06_sans_trace",
  "voyant_ind_09_sans_trace",
  "voyant_ind_10_sans_trace",
  "voyant_ind_11_sans_trace",
  "voyant_ind_12_sans_trace",
  "voyant_ind_17_sans_trace",
  "voyant_ind_19_sans_trace",
  "voyant_ind_21_sans_trace",
  "voyant_ind_23_sans_trace",
  "voyant_ind_26_sans_trace",
  "voyant_ind_27_sans_trace",
  "voyant_ind_30_sans_trace",
  "voyant_ind_31_sans_trace",
];

const NIVEAUX_VALIDES: AlerteNiveau[] = ["info", "important", "critique"];

// ─────────────────────────────────────────────────────────────────────────────
// Tests catalogue
// ─────────────────────────────────────────────────────────────────────────────

describe("ALERTE_CATALOGUE", () => {
  it("contient exactement les codes attendus", () => {
    const codesPresents = Object.keys(ALERTE_CATALOGUE).sort();
    const codesAttendus = [...CODES_ATTENDUS].sort();
    expect(codesPresents).toEqual(codesAttendus);
  });

  it("chaque entrée a un niveau valide", () => {
    for (const [code, entry] of Object.entries(ALERTE_CATALOGUE)) {
      expect(NIVEAUX_VALIDES, `${code} niveau invalide`).toContain(entry.niveau);
    }
  });

  it("chaque entrée a un titre non-vide", () => {
    for (const [code, entry] of Object.entries(ALERTE_CATALOGUE)) {
      expect(entry.titre, `${code} titre vide`).toBeTruthy();
      expect(entry.titre.length, `${code} titre trop court`).toBeGreaterThan(3);
    }
  });

  it("resolutionAuto est un booléen pour chaque entrée", () => {
    for (const [code, entry] of Object.entries(ALERTE_CATALOGUE)) {
      expect(typeof entry.resolutionAuto, `${code} resolutionAuto n'est pas un booléen`).toBe(
        "boolean",
      );
    }
  });

  // Vérifications niveau SPEC §6.5
  it("referent_handicap_absent est critique", () => {
    expect(ALERTE_CATALOGUE["referent_handicap_absent"]?.niveau).toBe("critique");
  });

  it("emargement_manquant est critique", () => {
    expect(ALERTE_CATALOGUE["emargement_manquant"]?.niveau).toBe("critique");
  });

  it("evaluation_acquis_manquante est critique", () => {
    expect(ALERTE_CATALOGUE["evaluation_acquis_manquante"]?.niveau).toBe("critique");
  });

  it("satisfaction_manquante est important", () => {
    expect(ALERTE_CATALOGUE["satisfaction_manquante"]?.niveau).toBe("important");
  });

  it("attestation_non_envoyee est important", () => {
    expect(ALERTE_CATALOGUE["attestation_non_envoyee"]?.niveau).toBe("important");
  });

  it("reclamation_sans_reponse_j15 est critique", () => {
    expect(ALERTE_CATALOGUE["reclamation_sans_reponse_j15"]?.niveau).toBe("critique");
  });

  it("qualiopi_expire est critique", () => {
    expect(ALERTE_CATALOGUE["qualiopi_expire"]?.niveau).toBe("critique");
  });

  it("qualiopi_expire_j30 est critique", () => {
    expect(ALERTE_CATALOGUE["qualiopi_expire_j30"]?.niveau).toBe("critique");
  });

  it("qualiopi_expire_j90 est important", () => {
    expect(ALERTE_CATALOGUE["qualiopi_expire_j90"]?.niveau).toBe("important");
  });

  it("bpf_en_retard est critique", () => {
    expect(ALERTE_CATALOGUE["bpf_en_retard"]?.niveau).toBe("critique");
  });

  it("bpf_a_deposer_j60 est info", () => {
    expect(ALERTE_CATALOGUE["bpf_a_deposer_j60"]?.niveau).toBe("info");
  });

  // 🔴 2026-09-05 — recalibré de `info` à `important`. Ce témoin disait
  // l'inverse depuis l'origine, et il gardait donc le défaut : l'article 12.3
  // du RGPD donne UN MOIS pour répondre, et cette alerte ne se lève qu'APRÈS.
  // Le délai n'est pas « bientôt atteint », il est dépassé — le manquement est
  // constitué et opposable. `info` le rangeait à côté d'un devis expiré.
  it("suppression_rgpd_j30 est important — le délai légal est DÉJÀ dépassé", () => {
    expect(ALERTE_CATALOGUE["suppression_rgpd_j30"]?.niveau).toBe("important");
  });

  // Témoin discriminant : `info` existe toujours et reste le bon niveau pour ce
  // qui n'est pas encore dû. Sans lui, une recalibration en masse de tout le
  // catalogue vers `important` passerait le test ci-dessus sans rien prouver.
  it("bpf_a_deposer_j60 reste info — l'échéance, elle, n'est PAS dépassée", () => {
    expect(ALERTE_CATALOGUE["bpf_a_deposer_j60"]?.niveau).toBe("info");
  });

  // 🔴 Les cinq codes levés HORS du balayage quotidien. `synchroniserAlertes`
  // ne les verra jamais parmi les candidates : à `resolutionAuto: true`, il les
  // résoudrait au premier tour, avant que quiconque les ait lus. C'est le
  // défaut que `routage.spec.ts` garde par dérivation ; ici on le nomme.
  it.each([
    "email_corbeille_indisponible",
    "espace_client_perimetre_refuse",
    "espace_client_plafond_liens",
    "positionnement_hors_delai",
    "devis_relance_retenue_lien",
    "email_retenu_rebond_dur",
    "email_retenu_desabonne",
    "email_retenu_oppose",
    "email_retenu_ecarte_effacement",
    "rgpd_effacement_a_traiter",
    "visio.balayage_en_panne",
    "visio.rendez_vous_a_classer",
    "visio.doublon_possible",
    "visio.fiche_de_message_efface",
    "visio.fiche_demande_refus_porte",
    "visio.fiche_demande_bilan_essai",
  ])("%s — levé hors balayage, donc jamais auto-résolu, et le motif est écrit", (code) => {
    const entree = ALERTE_CATALOGUE[code];
    expect(entree, `« ${code} » est émis par le code mais absent du catalogue`).toBeDefined();
    expect(entree?.resolutionAuto).toBe(false);
    expect(entree?.resolutionAuto === false ? entree.motifSansResolutionAuto : "").toMatch(/\S/);
  });

  // Vérifications resolutionAuto SPEC §6.5
  it("referent_handicap_absent a resolutionAuto=true", () => {
    expect(ALERTE_CATALOGUE["referent_handicap_absent"]?.resolutionAuto).toBe(true);
  });

  it("emargement_manquant a resolutionAuto=true", () => {
    expect(ALERTE_CATALOGUE["emargement_manquant"]?.resolutionAuto).toBe(true);
  });

  it("reclamation_sans_reponse_j15 a resolutionAuto=true", () => {
    expect(ALERTE_CATALOGUE["reclamation_sans_reponse_j15"]?.resolutionAuto).toBe(true);
  });

  // 🔴 2026-09-15 — décision de Will, écart déclaré à SPEC_PART2 §6.5 : une
  // réponse enregistrée referme l'alerte (cf. `catalogue.ts` et
  // `une-alerte-se-ferme-quand-sa-cause-disparait.spec.ts`).
  it("satisfaction_manquante a resolutionAuto=true", () => {
    expect(ALERTE_CATALOGUE["satisfaction_manquante"]?.resolutionAuto).toBe(true);
  });

  it("evaluation_acquis_manquante a resolutionAuto=false", () => {
    expect(ALERTE_CATALOGUE["evaluation_acquis_manquante"]?.resolutionAuto).toBe(false);
  });

  it("qualiopi_expire a resolutionAuto=false", () => {
    expect(ALERTE_CATALOGUE["qualiopi_expire"]?.resolutionAuto).toBe(false);
  });

  it("qualiopi_expire_j30 a resolutionAuto=true", () => {
    expect(ALERTE_CATALOGUE["qualiopi_expire_j30"]?.resolutionAuto).toBe(true);
  });

  it("bpf_a_deposer_j60 a resolutionAuto=true", () => {
    expect(ALERTE_CATALOGUE["bpf_a_deposer_j60"]?.resolutionAuto).toBe(true);
  });

  it("suppression_rgpd_j30 a resolutionAuto=false", () => {
    expect(ALERTE_CATALOGUE["suppression_rgpd_j30"]?.resolutionAuto).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Tests niveauFromSpec
// ─────────────────────────────────────────────────────────────────────────────

describe("niveauFromSpec", () => {
  it("CRITIQUE → critique", () => {
    expect(niveauFromSpec("CRITIQUE")).toBe("critique");
  });

  it("IMPORTANT → important", () => {
    expect(niveauFromSpec("IMPORTANT")).toBe("important");
  });

  it("INFO → info", () => {
    expect(niveauFromSpec("INFO")).toBe("info");
  });

  it("insensible à la casse", () => {
    expect(niveauFromSpec("critique")).toBe("critique");
    expect(niveauFromSpec("Critique")).toBe("critique");
    expect(niveauFromSpec("important")).toBe("important");
    expect(niveauFromSpec("Important")).toBe("important");
    expect(niveauFromSpec("info")).toBe("info");
  });

  it("valeur inconnue → info (fallback)", () => {
    expect(niveauFromSpec("INCONNU")).toBe("info");
    expect(niveauFromSpec("")).toBe("info");
    expect(niveauFromSpec("URGENT")).toBe("info");
  });
});

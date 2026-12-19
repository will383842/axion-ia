/**
 * [E2] Décision d'informer le collaborateur d'une demande venue de sa page (module PUR).
 * Prise une seule fois, côté application, jamais dans le worker. Dans le doute : aucune coordonnée.
 */

export type Informe =
  | "avec_coordonnees"
  | "sans_coordonnees_deja_suivie"
  | "sans_coordonnees_sans_siret"
  | "non_envoye_pause"
  | "non_envoye_accord_manquant"
  | "non_envoye_interrupteur"
  /** La page est provisoire (« Ma page » pas encore validée) : tout reste chez Axion-IA.com. */
  | "non_envoye_page_provisoire"
  | "non_envoye_opposition"
  /** L'entreprise qui écrit est celle du collaborateur lui-même (même SIREN) : tout reste chez Axion-IA.com. */
  | "non_envoye_meme_entreprise"
  /** Le dossier du collaborateur n'est plus actif (résilié, retiré…) : tout reste chez Axion-IA.com. */
  | "non_envoye_dossier_inactif"
  | "non_envoye_erreur";

export interface EntreeDecision {
  interrupteurInformer: boolean;
  /**
   * La demande vient d'une page PROVISOIRE (conception « page provisoire », D7 et D18) : la personne n'a pas validé
   * « Ma page », elle ne reçoit ni la demande ni les coordonnées ; Axion-IA.com répond seule.
   */
  pageProvisoire?: boolean;
  reglage: "active" | "pause";
  accordV2: boolean;
  opposeCollaborateur: boolean;
  siret: string | null;
  /** `null` = contrôle impossible : compte comme « non libre ». */
  entrepriseLibre: boolean | null;
  /**
   * Le dossier du collaborateur est-il encore actif (`collaborateurSollicitable`) ? `null` = lecture en échec : échec
   * FERMÉ (`non_envoye_erreur`). Absent : non contrôlé (seuls des appelants de test l'omettent).
   */
  dossierActif?: boolean | null;
  /**
   * L'entreprise qui écrit est-elle celle du collaborateur (`memeEntrepriseQueLApporteur`) ? `null` = lecture en échec :
   * échec FERMÉ (`non_envoye_erreur`). Absent : non contrôlé (seuls des appelants de test l'omettent).
   */
  memeEntreprise?: boolean | null;
}

/**
 * `non_envoye_erreur` n'est rendu ici que pour une lecture en échec du dossier du collaborateur ; sinon ce motif est posé
 * à l'envoi (E4b).
 */
export function decisionInformation(e: EntreeDecision): {
  motif: Informe;
  avecCoordonnees: boolean;
} {
  if (!e.interrupteurInformer) return { motif: "non_envoye_interrupteur", avecCoordonnees: false };
  // Juste après l'interrupteur, avant la pause, l'accord et l'opposition : une page provisoire ne transmet jamais.
  if (e.pageProvisoire === true)
    return { motif: "non_envoye_page_provisoire", avecCoordonnees: false };
  // Contrôles valables pour TOUS les régimes (ancien, garde, appel) : dossier plus actif, ou entreprise du collaborateur
  // lui-même. Rien n'est transmis, aucune offre ; la demande reste chez Axion-IA.com. Lecture en échec : fermé.
  if (e.dossierActif === null || e.memeEntreprise === null)
    return { motif: "non_envoye_erreur", avecCoordonnees: false };
  if (e.dossierActif === false)
    return { motif: "non_envoye_dossier_inactif", avecCoordonnees: false };
  if (e.memeEntreprise === true)
    return { motif: "non_envoye_meme_entreprise", avecCoordonnees: false };
  if (e.reglage === "pause") return { motif: "non_envoye_pause", avecCoordonnees: false };
  if (!e.accordV2) return { motif: "non_envoye_accord_manquant", avecCoordonnees: false };
  if (e.opposeCollaborateur) return { motif: "non_envoye_opposition", avecCoordonnees: false };
  if (e.siret === null || e.siret === "") {
    return { motif: "sans_coordonnees_sans_siret", avecCoordonnees: false };
  }
  if (e.entrepriseLibre !== true) {
    return { motif: "sans_coordonnees_deja_suivie", avecCoordonnees: false };
  }
  return { motif: "avec_coordonnees", avecCoordonnees: true };
}

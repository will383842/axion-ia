/**
 * Les FAITS de la loi européenne sur l'IA (règlement (UE) 2024/1689, modifié par le règlement (UE) 2026/1744),
 * en UN seul endroit : toute fiche, tout e-mail et tout PDF « Loi IA » les lit ici (dates, plafonds de sanction,
 * date de mise à jour). Les sources et la vérification sont dans `VERIFICATION-LOI-IA.md` (branche des maquettes).
 *
 * Changer un fait = changer CETTE constante, puis relancer les tests : `loi-ia-faits.spec.ts` compare la fiche
 * S04 et la version neutre à ces valeurs et rougit au moindre écart. Information générale, pas un conseil juridique.
 */
export const LOI_IA_FAITS = {
  /** Le jour où les faits ont été relus sur les sources officielles (ce n'est PAS la date d'impression). */
  miseAJour: "09/12/2026",
  /** Le texte, tel qu'on le cite en source. */
  texte: "règlement (UE) 2024/1689 modifié par le règlement (UE) 2026/1744",
  /** Dates (jj/mm/aaaa). */
  dates: {
    /** Pratiques interdites (art. 5) et maîtrise de l'IA (art. 4). */
    interdictionsEtMaitrise: "02/02/2025",
    /** Modèles d'IA à usage général et gouvernance. */
    usageGeneral: "02/08/2025",
    /** Application générale, dont la transparence (art. 50). */
    applicationGenerale: "02/08/2026",
    /** Marquage technique des contenus générés : outils déjà sur le marché (obligation de l'éditeur, art. 50 §2). */
    marquageOutilsExistants: "02/12/2026",
    /** Usages sensibles (annexe III : tri de CV, évaluation des salariés, crédit aux particuliers). */
    usagesSensibles: "02/12/2027",
    /** Produits réglementés (annexe I : machines, dispositifs médicaux). */
    produitsReglementes: "02/08/2028",
  },
  /** Plafonds de sanction (art. 99) ; pour une PME, le plus faible des deux montants. */
  sanctions: {
    pratiquesInterdites: { millionsEuros: 35, pourcent: 7 },
    autresObligations: { millionsEuros: 15, pourcent: 3 },
  },
} as const;

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

/** « 02/12/2027 » → « 2 décembre 2027 ». */
export function dateEnToutesLettres(jjmmaaaa: string): string {
  const [j, m, a] = jjmmaaaa.split("/");
  const mois = MOIS[Number(m) - 1];
  if (!j || !m || !a || !mois) throw new Error(`date invalide : ${jjmmaaaa}`);
  return `${Number(j)}${Number(j) === 1 ? "er" : ""} ${mois} ${a}`;
}

const { pratiquesInterdites: P, autresObligations: A } = LOI_IA_FAITS.sanctions;

/** Premier plafond, en gros sur la fiche : les pratiques interdites. */
export const LOI_IA_SANCTIONS_INTERDITES = `Pratiques interdites : jusqu’à ${P.millionsEuros} M€ ou ${P.pourcent} % du chiffre d’affaires mondial.`;

/** Suite de la ligne des sanctions, en petit : autres obligations, PME, usages sensibles. */
export const LOI_IA_SANCTIONS_SUITE = `Autres obligations, dont la transparence : jusqu’à ${A.millionsEuros} M€ ou ${A.pourcent} %. Pour une PME, le montant le plus faible des deux. Les règles pour les usages sensibles s’appliquent à partir du ${dateEnToutesLettres(LOI_IA_FAITS.dates.usagesSensibles)}.`;

/** La ligne des sanctions entière (les deux morceaux mis bout à bout). */
export const LOI_IA_SANCTIONS = `${LOI_IA_SANCTIONS_INTERDITES} ${LOI_IA_SANCTIONS_SUITE}`;

/** Le marquage technique des contenus générés (art. 50 §2) est l'affaire de l'éditeur de l'outil, pas de l'entreprise. */
export const LOI_IA_NOTE_MARQUAGE = `Le marquage technique des contenus générés par IA est une obligation de l’éditeur de l’outil, au plus tard le ${dateEnToutesLettres(LOI_IA_FAITS.dates.marquageOutilsExistants)} pour les outils déjà sur le marché.`;

/** La mention en petit au pied de la fiche : information générale, date de mise à jour, texte cité. */
export const LOI_IA_MENTION = `Information générale, à jour au ${LOI_IA_FAITS.miseAJour}, ne remplace pas un conseil juridique. Sources : ${LOI_IA_FAITS.texte}.`;

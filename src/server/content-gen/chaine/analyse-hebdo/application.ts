/**
 * Application des propositions de l'analyste (C15, conception § 7.4). Orchestration PURE :
 * la base, l'horloge et l'audit sont INJECTÉS par `PortsApplication`.
 *
 * Règles :
 *  - rien ne s'applique seul : une proposition doit être `a_relire` et l'appel vient de la console ;
 *  - UN changement à la fois : au plus 2 applications actives par semaine, et au plus 1 changement
 *    de prompt actif par rôle (une application annulée ne compte plus) ;
 *  - une proposition `prompt` passe par `ContentTemplate` : snapshot PRE-édition dans
 *    `ContentTemplateHistory`, puis écriture. Le retour arrière restaure ce snapshot, à condition
 *    que le gabarit n'ait pas bougé depuis (sinon on refuse plutôt que d'écraser un travail récent) ;
 *  - `ContentGenAuditLog` reçoit chaque décision.
 */

export interface PropositionRow {
  readonly id: string;
  readonly semaine: Date;
  readonly type: string;
  readonly role: string | null;
  readonly constat: string;
  readonly hypothese: string;
  readonly changement: string;
  readonly statut: string;
  readonly templateVersionRef: string | null;
  readonly resultatMesure: unknown;
}

export interface GabaritRow {
  readonly id: string;
  readonly slug: string;
  readonly systemPrompt: string;
}

export interface SnapshotRow {
  readonly systemPrompt: string | null;
  readonly userPromptTemplate: string | null;
  readonly outputSchemaZod: string | null;
  readonly defaultModel: string | null;
  readonly defaultTemperature: string | null;
  readonly defaultMaxTokens: number | null;
}

export interface AppliqueeRow {
  readonly id: string;
  readonly semaine: Date;
  readonly role: string | null;
  readonly gabaritSlug: string | null;
  readonly retourArriere: boolean;
}

export interface StatutChange {
  readonly statut: string;
  readonly decidePar: string;
  readonly decideLe: Date;
  readonly templateVersionRef?: string | null;
  readonly resultatMesure?: unknown;
}

/**
 * Opérations exécutables DANS une transaction. `changerStatutSi` porte la condition de statut
 * (`updateMany … where statut = attendu`) : son booléen dit si cette exécution a réservé la ligne.
 * Les autres méthodes écrivent le gabarit au sein de la même transaction.
 */
export interface PortsTransaction {
  readonly changerStatutSi: (
    id: string,
    statutAttendu: string,
    data: StatutChange,
  ) => Promise<boolean>;
  readonly changerStatut: (id: string, data: StatutChange) => Promise<void>;
  readonly creerSnapshot: (gabaritId: string, changedBy: string) => Promise<string>;
  readonly ecrireGabarit: (gabaritId: string, systemPrompt: string) => Promise<void>;
  readonly restaurerSnapshot: (
    gabaritId: string,
    snapshot: SnapshotRow,
    changedBy: string,
  ) => Promise<void>;
}

export interface AuditInput {
  readonly action: string;
  readonly settingKey: string;
  readonly oldValue?: unknown;
  readonly newValue?: unknown;
  readonly description: string;
  readonly actorEmail: string;
}

export interface PortsApplication {
  readonly chargerProposition: (id: string) => Promise<PropositionRow | null>;
  readonly changerStatut: (
    id: string,
    data: {
      readonly statut: string;
      readonly decidePar: string;
      readonly decideLe: Date;
      readonly templateVersionRef?: string | null;
      readonly resultatMesure?: unknown;
    },
  ) => Promise<void>;
  readonly listerAppliquees: () => Promise<ReadonlyArray<AppliqueeRow>>;
  readonly lireGabarit: (slug: string) => Promise<GabaritRow | null>;
  readonly verifierPrompt: (
    prompt: string,
  ) => Promise<{ readonly ok: true } | { readonly ok: false; readonly raison: string }>;
  readonly creerSnapshot: (gabaritId: string, changedBy: string) => Promise<string>;
  readonly ecrireGabarit: (gabaritId: string, systemPrompt: string) => Promise<void>;
  readonly lireSnapshot: (id: string) => Promise<SnapshotRow | null>;
  readonly restaurerSnapshot: (
    gabaritId: string,
    snapshot: SnapshotRow,
    changedBy: string,
  ) => Promise<void>;
  readonly journaliserAudit: (input: AuditInput) => Promise<void>;
  /** Exécute un bloc dans une transaction unique : tout ou rien. */
  readonly enTransaction: <T>(fn: (tx: PortsTransaction) => Promise<T>) => Promise<T>;
  readonly maintenant: () => Date;
}

export type StatutDecision = "appliquee" | "refusee" | "reportee";

export type ResultatDecision =
  | {
      readonly ok: true;
      readonly statut: StatutDecision;
      readonly templateVersionRef: string | null;
    }
  | { readonly ok: false; readonly raison: string };

const MAX_APPLICATIONS_SEMAINE = 2;

const refus = (raison: string): ResultatDecision => ({ ok: false, raison });

function objet(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

/** Gabarit visé, mémorisé dans `resultatMesure` à la création (aucune colonne dédiée au schéma). */
export function gabaritSlugDe(resultatMesure: unknown): string | null {
  const slug = objet(resultatMesure)?.["gabaritSlug"];
  return typeof slug === "string" && slug.length > 0 ? slug : null;
}

export function aRetourArriere(resultatMesure: unknown): boolean {
  return objet(objet(resultatMesure)?.["retourArriere"]) !== null;
}

function fusionner(existant: unknown, ajout: Record<string, unknown>): Record<string, unknown> {
  return { ...(objet(existant) ?? {}), ...ajout };
}

function memeSemaine(a: Date, b: Date): boolean {
  return a.getTime() === b.getTime();
}

function roleDe(p: { readonly role: string | null; readonly gabaritSlug: string | null }): string {
  return (p.role?.trim() || p.gabaritSlug?.trim() || "").toLowerCase();
}

function auditDe(
  p: PropositionRow,
  action: string,
  description: string,
  decidePar: string,
  oldValue: unknown,
  newValue: unknown,
): AuditInput {
  return {
    action,
    settingKey: `contenu_proposition:${p.id}`,
    oldValue,
    newValue,
    description,
    actorEmail: decidePar,
  };
}

/**
 * Applique une proposition `a_relire`. Pour un type `prompt`, la cible est le gabarit mémorisé
 * dans `resultatMesure.gabaritSlug` ; `changement` est le prompt système complet.
 */
export async function appliquerProposition(
  id: string,
  decidePar: string,
  ports: PortsApplication,
): Promise<ResultatDecision> {
  const p = await ports.chargerProposition(id);
  if (!p) return refus("Proposition introuvable");
  if (p.statut !== "a_relire") return refus("Cette proposition n'est plus à relire");

  const decideLe = ports.maintenant();
  // « Un changement à la fois » se lit à l'échelle de la semaine : une semaine porte au plus
  // 2 applications, et au plus 1 prompt par rôle. La semaine suivante peut proposer la suite,
  // une fois l'effet observé (critère d'évaluation de la proposition).
  const actives = (await ports.listerAppliquees()).filter(
    (a) => !a.retourArriere && memeSemaine(a.semaine, p.semaine),
  );
  if (actives.length >= MAX_APPLICATIONS_SEMAINE) {
    return refus(`Déjà ${MAX_APPLICATIONS_SEMAINE} changements appliqués cette semaine`);
  }

  if (p.type !== "prompt") {
    // Une seule écriture conditionnelle : si une autre exécution a déjà traité la ligne, count = 0.
    const appliquee = await ports.enTransaction((tx) =>
      tx.changerStatutSi(id, "a_relire", {
        statut: "appliquee",
        decidePar,
        decideLe,
        resultatMesure: fusionner(p.resultatMesure, {
          appliqueLe: decideLe.toISOString(),
          appliquePar: decidePar,
        }),
      }),
    );
    if (!appliquee) return refus("Cette proposition a déjà été traitée");
    await ports.journaliserAudit(
      auditDe(
        p,
        "chaine.proposition.appliquee",
        "Proposition de la semaine marquée appliquée depuis la console.",
        decidePar,
        { statut: p.statut },
        { statut: "appliquee", type: p.type },
      ),
    );
    return { ok: true, statut: "appliquee", templateVersionRef: null };
  }

  const slug = gabaritSlugDe(p.resultatMesure);
  if (!slug) return refus("Cette proposition ne désigne aucun gabarit");
  const role = roleDe({ role: p.role, gabaritSlug: slug });
  if (
    actives.some(
      (a) => a.id !== p.id && roleDe({ role: a.role, gabaritSlug: a.gabaritSlug }) === role,
    )
  ) {
    return refus("Un changement est déjà actif pour ce rôle");
  }

  const gabarit = await ports.lireGabarit(slug);
  if (!gabarit) return refus(`Gabarit introuvable : ${slug}`);
  const verif = await ports.verifierPrompt(p.changement);
  if (!verif.ok) return refus(`Prompt refusé (${verif.raison})`);

  // TOUT ou RIEN : réservation conditionnelle de la proposition, snapshot AVANT l'écriture
  // (c'est lui qui rend le retour arrière possible), écriture du gabarit, puis statut final et
  // `templateVersionRef`. La version (max + 1) est calculée dans la même transaction. Si une
  // autre exécution a déjà réservé la ligne, `changerStatutSi` renvoie faux et rien n'est écrit.
  const issue = await ports.enTransaction(
    async (
      tx,
    ): Promise<
      | { readonly ok: true; readonly snapshotId: string }
      | { readonly ok: false; readonly raison: string }
    > => {
      const reserve = await tx.changerStatutSi(id, "a_relire", {
        statut: "appliquee",
        decidePar,
        decideLe,
      });
      if (!reserve) return { ok: false, raison: "Cette proposition a déjà été traitée" };
      const snapshotId = await tx.creerSnapshot(gabarit.id, decidePar);
      await tx.ecrireGabarit(gabarit.id, p.changement);
      await tx.changerStatut(id, {
        statut: "appliquee",
        decidePar,
        decideLe,
        templateVersionRef: snapshotId,
        resultatMesure: fusionner(p.resultatMesure, {
          appliqueLe: decideLe.toISOString(),
          appliquePar: decidePar,
        }),
      });
      return { ok: true, snapshotId };
    },
  );
  if (!issue.ok) return refus(issue.raison);
  await ports.journaliserAudit(
    auditDe(
      p,
      "chaine.proposition.appliquee",
      `Prompt du gabarit ${slug} remplacé après validation humaine.`,
      decidePar,
      { statut: p.statut, gabaritSlug: slug, version: gabarit.systemPrompt },
      { statut: "appliquee", gabaritSlug: slug, version: p.changement },
    ),
  );
  return { ok: true, statut: "appliquee", templateVersionRef: issue.snapshotId };
}

async function deciderSansApplication(
  id: string,
  decidePar: string,
  ports: PortsApplication,
  statut: "refusee" | "reportee",
): Promise<ResultatDecision> {
  const p = await ports.chargerProposition(id);
  if (!p) return refus("Proposition introuvable");
  if (p.statut !== "a_relire") return refus("Cette proposition n'est plus à relire");
  const decideLe = ports.maintenant();
  await ports.changerStatut(id, { statut, decidePar, decideLe });
  await ports.journaliserAudit(
    auditDe(
      p,
      `chaine.proposition.${statut === "refusee" ? "refusee" : "reportee"}`,
      statut === "refusee"
        ? "Proposition refusée par un humain."
        : "Proposition reportée par un humain.",
      decidePar,
      { statut: p.statut },
      { statut },
    ),
  );
  return { ok: true, statut, templateVersionRef: p.templateVersionRef };
}

export const refuserProposition = (
  id: string,
  decidePar: string,
  ports: PortsApplication,
): Promise<ResultatDecision> => deciderSansApplication(id, decidePar, ports, "refusee");

export const reporterProposition = (
  id: string,
  decidePar: string,
  ports: PortsApplication,
): Promise<ResultatDecision> => deciderSansApplication(id, decidePar, ports, "reportee");

/**
 * Retour arrière d'un changement de prompt appliqué : restaure le snapshot PRE-édition.
 * Refusé si le gabarit a changé depuis l'application (on n'écrase pas un travail plus récent).
 */
export async function retourArriereProposition(
  id: string,
  decidePar: string,
  ports: PortsApplication,
): Promise<ResultatDecision> {
  const p = await ports.chargerProposition(id);
  if (!p) return refus("Proposition introuvable");
  if (p.statut !== "appliquee") return refus("Seule une proposition appliquée peut être annulée");
  if (p.type !== "prompt" || !p.templateVersionRef) {
    return refus("Cette proposition n'est pas un changement de prompt versionné");
  }
  const slug = gabaritSlugDe(p.resultatMesure);
  if (!slug) return refus("Cette proposition ne désigne aucun gabarit");
  const snapshot = await ports.lireSnapshot(p.templateVersionRef);
  if (!snapshot || snapshot.systemPrompt === null) {
    return refus("La version précédente du gabarit est introuvable");
  }
  const gabarit = await ports.lireGabarit(slug);
  if (!gabarit) return refus(`Gabarit introuvable : ${slug}`);
  if (gabarit.systemPrompt !== p.changement) {
    return refus("Le gabarit a changé depuis l'application : retour arrière refusé");
  }

  const decideLe = ports.maintenant();
  // TOUT ou RIEN, avec la même condition de statut que l'application : une seule exécution peut
  // annuler, et un échec au milieu laisse le gabarit et la proposition intacts.
  const issue = await ports.enTransaction(
    async (
      tx,
    ): Promise<{ readonly ok: true } | { readonly ok: false; readonly raison: string }> => {
      const reserve = await tx.changerStatutSi(id, "appliquee", {
        statut: "reportee",
        decidePar,
        decideLe,
      });
      if (!reserve) return { ok: false, raison: "Cette proposition a déjà été traitée" };
      // Traçabilité append-only : on fige aussi l'état que l'on quitte avant de restaurer.
      const snapshotActuel = await tx.creerSnapshot(gabarit.id, decidePar);
      await tx.restaurerSnapshot(gabarit.id, snapshot, decidePar);
      await tx.changerStatut(id, {
        statut: "reportee",
        decidePar,
        decideLe,
        resultatMesure: fusionner(p.resultatMesure, {
          retourArriere: {
            le: decideLe.toISOString(),
            par: decidePar,
            snapshotAvantRetour: snapshotActuel,
          },
        }),
      });
      return { ok: true };
    },
  );
  if (!issue.ok) return refus(issue.raison);
  await ports.journaliserAudit(
    auditDe(
      p,
      "chaine.proposition.retour-arriere",
      `Retour arrière du prompt du gabarit ${slug} après décision humaine.`,
      decidePar,
      { statut: p.statut, gabaritSlug: slug, version: p.changement },
      { statut: "reportee", gabaritSlug: slug, version: snapshot.systemPrompt },
    ),
  );
  return { ok: true, statut: "reportee", templateVersionRef: p.templateVersionRef };
}

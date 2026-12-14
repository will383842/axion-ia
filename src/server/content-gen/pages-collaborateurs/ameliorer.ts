/**
 * Amélioration des textes d'une page de collaborateur (file `equipe-textes`, tâche `ameliorer`).
 * Rédaction, contrôles déterministes, second passage de contrôle, puis écriture à côté de l'original.
 * Toute erreur laisse le texte d'origine en vigueur. Aucun texte de personne dans les journaux,
 * dans `erreur` ni dans `constats` (codes seulement).
 */
import { getVilleCore } from "@/content/villes/core";
import { computeClaudeCost } from "@/server/clients/claude-search";
import { prisma } from "@/lib/prisma";
import { createHash } from "node:crypto";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { enregistrerCout, verifierPlafonds } from "@/server/equipe/textes/plafonds";
import { ecrireTexte } from "@/server/equipe/textes/ecrire";
import { lireTextesEnVigueur, texteAffiche } from "@/server/equipe/textes/lecture";
import { tirerExemples } from "@/lib/equipe/exemples-concrets";
import { parseLlmJsonSafe } from "../shared/parse-llm-json";
import { appelerModele, ErreurModele, type AppelModele, type ReponseModele } from "./appel-modele";
import {
  MODELE_CONTROLE,
  MODELE_REDACTION,
  VERSION_CONSIGNE,
  VERSION_CONSIGNE_V2,
  VERSION_CONSIGNE_V3,
  avertirRoleApporteur,
  VERSION_CONTROLE_V2,
  construireConsigneControle,
  construireConsigneRedaction,
  construireMessageControle,
  construireMessageRedaction,
  formuleStatut,
  lieuAvecPreposition,
  type Genre,
  type SectionMessage,
} from "./consigne";
import { alerteDiversite, retenirSections, type CodeConstat } from "./controles";
import { choixEnvoyesAuModele, questionsEnvoyeesAuModele } from "./questions-envoyees";
import { calculerSimilarite, reponsesBrutes } from "./similarite";

export type IssueAmelioration = "terminee" | "terminee_partielle" | "repli" | "ignoree";

export interface DepsAmelioration {
  db: typeof prisma;
  appelerModele: (a: AppelModele) => Promise<ReponseModele>;
  interrupteurActif: () => Promise<boolean>;
  /** Interrupteur `equipe.anti_doublon` ; absent = lu en base. */
  interrupteurAntiDoublon?: () => Promise<boolean>;
  /** Interrupteur `equipe.redaction_choix` (consigne v2) ; absent = lu en base. */
  interrupteurRedactionChoix?: () => Promise<boolean>;
  /** Calcul de similarité ; absent = `calculerSimilarite`. */
  calculerSimilarite?: typeof calculerSimilarite;
  /**
   * Exemples concrets du lot C (`tirerExemples` de `src/lib/equipe/exemples-concrets.ts`) : un tirage par slug,
   * rendu en libellés. Branché par défaut dans `defaut()` ; absent (tests) = aucun exemple, la consigne v3 reste valable.
   */
  tirerExemples?: (slug: string) => ReadonlyArray<string>;
}

const defaut = (): DepsAmelioration => ({
  db: prisma,
  appelerModele,
  interrupteurActif: () => interrupteurEquipeActif("equipe.redaction_auto"),
  tirerExemples: (slug) => tirerExemples(slug).map((x) => x.libelle),
});

const MAX_TOKENS_REDACTION = 4000;
const MAX_TOKENS_CONTROLE = 1500;

function tableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

function codeCourt(e: unknown): string {
  if (e instanceof ErreurModele) return e.code;
  if (e instanceof Error && /^equipe-textes : échec [a-z0-9_]+$/.test(e.message)) {
    return e.message.slice("equipe-textes : échec ".length);
  }
  return "inconnue";
}

function objet(v: unknown): Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : {};
}

/** Forme attendue : `{"sections": {...}}` ; l'objet nu est toléré. */
function sectionsDe(brut: string): Record<string, unknown> | null {
  const p = parseLlmJsonSafe<Record<string, unknown>>(brut);
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const s = (p as Record<string, unknown>)["sections"];
  return typeof s === "object" && s !== null && !Array.isArray(s)
    ? (s as Record<string, unknown>)
    : (p as Record<string, unknown>);
}

export async function executerAmelioration(
  ameliorationId: string,
  deps: DepsAmelioration = defaut(),
): Promise<IssueAmelioration> {
  const { db } = deps;

  // 1. idempotence
  let ligne: { id: string; memberId: string; etat: string } | null;
  try {
    ligne = await db.teamPageAmelioration.findUnique({
      where: { id: ameliorationId },
      select: { id: true, memberId: true, etat: true },
    });
  } catch (e) {
    if (tableAbsente(e)) {
      console.warn("[pages-collaborateurs] en attente de migration : table absente");
      return "ignoree";
    }
    throw e;
  }
  if (!ligne || ligne.etat !== "en_attente") return "ignoree";

  // 2. interrupteur
  if (!(await deps.interrupteurActif())) {
    await db.teamPageAmelioration.updateMany({
      where: { id: ameliorationId, etat: "en_attente" },
      data: { etat: "eteinte", termineLe: new Date() },
    });
    return "ignoree";
  }

  // 3. prise conditionnelle
  const prise = await db.teamPageAmelioration.updateMany({
    where: { id: ameliorationId, etat: "en_attente" },
    data: { etat: "en_cours", commenceLe: new Date() },
  });
  if (prise.count !== 1) return "ignoree";

  const memberId = ligne.memberId;
  const terminerEnRepli = async (motif: string, erreur?: string): Promise<"repli"> => {
    await db.teamPageAmelioration.update({
      where: { id: ameliorationId },
      data: {
        etat: "repli",
        motif,
        ...(erreur ? { erreur: erreur.slice(0, 200) } : {}),
        termineLe: new Date(),
      },
    });
    await db.teamMemberEvent.create({
      data: {
        memberId,
        action: "texte_amelioration_repli",
        actor: "systeme",
        details: { amelioration: ameliorationId, etat: "repli", sections_retenues: 0, motif },
      },
    });
    return "repli";
  };

  try {
    // 4. fiche et textes affichés
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: {
        id: true,
        firstName: true,
        category: true,
        citySlug: true,
        departmentCode: true,
        locationLabel: true,
        afficherVille: true,
        slug: true,
        status: true,
        jobTitle: true,
        bioMd: true,
        categoryAnswers: true,
      },
    });
    if (!m) return await terminerEnRepli("aucun_texte");
    const brutes = reponsesBrutes(m);
    const enVigueur = await lireTextesEnVigueur(m.id);
    const origine: Record<string, string> = {};
    const max: Record<string, number> = {};
    const sections: SectionMessage[] = [];
    for (const q of questionsEnvoyeesAuModele()) {
      // Will a la main : un texte en vigueur de sa version n'est pas envoyé au modèle.
      if (enVigueur[q.id]?.version === "will") continue;
      const t = texteAffiche(enVigueur, brutes, q.id);
      if (t === null) continue;
      origine[q.id] = t;
      max[q.id] = q.max;
      const nSecteur = /^secteur_(\d)_phrase$/.exec(q.id)?.[1];
      const secteur = nSecteur ? (brutes[`secteur_${nSecteur}_nom`] ?? "").trim() : "";
      sections.push({
        id: q.id,
        libelle: q.libelle,
        max: q.max,
        texte: t,
        ...(secteur ? { secteur } : {}),
      });
    }
    if (sections.length === 0) return await terminerEnRepli("aucun_texte");

    const genre: Genre =
      objet(objet(m.categoryAnswers)["commun"])["presenteeComme"] === "collaboratrice"
        ? "collaboratrice"
        : "collaborateur";
    const nomVille = m.citySlug ? (getVilleCore(m.citySlug)?.nameFr ?? null) : null;
    const ville = m.afficherVille ? nomVille : null;
    const exemples = deps.tirerExemples && m.slug ? [...deps.tirerExemples(m.slug)] : [];
    const fiche = {
      genre,
      ville,
      departementCode: m.departmentCode ?? "",
      afficherVille: m.afficherVille,
      ...(exemples.length > 0 ? { exemples } : {}),
    };
    // Lot 2b : consigne v2 (réponses courtes ou dictées, choix cliqués) seulement si l'interrupteur est allumé.
    // Une lecture en échec = éteint : on retombe sur la consigne v1, inchangée.
    let v2 = false;
    try {
      v2 = deps.interrupteurRedactionChoix
        ? await deps.interrupteurRedactionChoix()
        : await interrupteurEquipeActif("equipe.redaction_choix");
    } catch {
      v2 = false;
    }
    // Lot D : consigne v3 (Journée IA d'abord) sous `equipe.redaction_v3` ; elle inclut tout ce que fait la v2.
    let v3 = false;
    try {
      v3 = await interrupteurEquipeActif(CLES_EQUIPE.redactionV3);
    } catch {
      v3 = false;
    }
    if (v3) v2 = true;
    const choix = v2 ? choixEnvoyesAuModele(brutes) : [];
    const versionConsigne = v3 ? VERSION_CONSIGNE_V3 : v2 ? VERSION_CONSIGNE_V2 : VERSION_CONSIGNE;
    const totalCaracteres = sections.reduce((n, s) => n + s.texte.length, 0);

    // 5. plafonds, puis 6. rédaction
    const coutRedaction = computeClaudeCost(
      MODELE_REDACTION,
      Math.ceil(totalCaracteres / 3),
      MAX_TOKENS_REDACTION,
    );
    const p1 = await verifierPlafonds(m.id, coutRedaction, new Date(), db);
    if (!p1.ok) return await terminerEnRepli(p1.motif);
    const consigneEnvoyee = construireConsigneRedaction(fiche, versionConsigne);
    // Empreinte de la consigne réellement envoyée (trace avec la version).
    const empreinteConsigne = createHash("sha256").update(consigneEnvoyee).digest("hex");
    const rep1 = await deps.appelerModele({
      modele: MODELE_REDACTION,
      systeme: consigneEnvoyee,
      message: construireMessageRedaction(sections, choix),
      maxTokens: MAX_TOKENS_REDACTION,
    });
    await enregistrerCout(
      {
        memberId: m.id,
        ameliorationId,
        model: MODELE_REDACTION,
        jetonsEntree: rep1.jetonsEntree,
        jetonsSortie: rep1.jetonsSortie,
        coutUsd: computeClaudeCost(MODELE_REDACTION, rep1.jetonsEntree, rep1.jetonsSortie),
      },
      db,
    );
    const brutAmelioree = sectionsDe(rep1.texte);
    if (!brutAmelioree) return await terminerEnRepli("reponse_illisible");
    const amelioree: Record<string, string> = {};
    for (const [id, v] of Object.entries(brutAmelioree))
      if (typeof v === "string") amelioree[id] = v;

    // 7. contrôles déterministes
    const { retenues, constats } = retenirSections(origine, amelioree, {
      villePropre: ville,
      ...(v2 ? { developpement: true } : {}),
      ...(v3 ? { v3: true } : {}),
    });
    const aControler = Object.keys(retenues).filter((id) => retenues[id] !== origine[id]);

    // 8. contrôle par le modèle, sur les seules sections encore améliorées
    let finales: Record<string, string> = { ...retenues };
    if (aControler.length > 0) {
      const coutControle = computeClaudeCost(
        MODELE_CONTROLE,
        Math.ceil(
          aControler.reduce(
            (n, id) => n + (origine[id]?.length ?? 0) + (retenues[id]?.length ?? 0),
            0,
          ) / 3,
        ),
        MAX_TOKENS_CONTROLE,
      );
      const p2 = await verifierPlafonds(m.id, coutControle, new Date(), db);
      if (!p2.ok) return await terminerEnRepli(p2.motif);
      const lieu = lieuAvecPreposition(fiche);
      const rep2 = await deps.appelerModele({
        modele: MODELE_CONTROLE,
        systeme: construireConsigneControle(
          formuleStatut(genre, lieu),
          v2 ? VERSION_CONTROLE_V2 : "pc-controle-v1",
        ),
        message: construireMessageControle(
          Object.fromEntries(aControler.map((id) => [id, origine[id]!])),
          Object.fromEntries(aControler.map((id) => [id, retenues[id]!])),
          max,
          choix,
        ),
        maxTokens: MAX_TOKENS_CONTROLE,
      });
      await enregistrerCout(
        {
          memberId: m.id,
          ameliorationId,
          model: MODELE_CONTROLE,
          jetonsEntree: rep2.jetonsEntree,
          jetonsSortie: rep2.jetonsSortie,
          coutUsd: computeClaudeCost(MODELE_CONTROLE, rep2.jetonsEntree, rep2.jetonsSortie),
        },
        db,
      );
      const verdicts = sectionsDe(rep2.texte);
      if (!verdicts) return await terminerEnRepli("controle_illisible");
      for (const id of aControler) {
        const v = objet(verdicts[id]);
        if (v["fidele"] !== true) {
          finales[id] = origine[id]!;
          const c = Array.isArray(v["constats"])
            ? (v["constats"] as unknown[]).filter((x): x is string => typeof x === "string")
            : [];
          constats[id] = (c.length > 0 ? c : ["sens_change"]) as CodeConstat[];
        }
      }
    } else {
      finales = { ...retenues };
    }

    // 9. écriture à côté de l'original
    const modifiees = Object.keys(finales).filter((id) => finales[id] !== origine[id]);
    // `en_preparation` : l'équipe d'agents prépare la page (lot 5 « Ma page web ») ; Will la voit avant toute mise en ligne.
    const statut =
      m.status === "brouillon" || m.status === "en_apercu" || m.status === "en_preparation"
        ? "en_vigueur"
        : "proposition";
    const etat: "terminee" | "terminee_partielle" | "repli" =
      modifiees.length === 0
        ? "repli"
        : modifiees.length === Object.keys(origine).length
          ? "terminee"
          : "terminee_partielle";
    await db.$transaction(async (tx) => {
      for (const id of modifiees) {
        await ecrireTexte(
          {
            memberId: m.id,
            section: id,
            version: "amelioree",
            statut,
            texte: finales[id]!,
            auteur: "systeme",
            ameliorationId,
          },
          tx as unknown as typeof prisma,
        );
      }
      await tx.teamPageAmelioration.update({
        where: { id: ameliorationId },
        data: {
          etat,
          modeleRedaction: MODELE_REDACTION,
          modeleControle: MODELE_CONTROLE,
          versionConsigne,
          constats: constats as object,
          ...(etat === "repli" ? { motif: "aucune_section_retenue" } : {}),
          termineLe: new Date(),
        },
      });
      // 10. trace
      await tx.teamMemberEvent.create({
        data: {
          memberId: m.id,
          action: etat === "repli" ? "texte_amelioration_repli" : "texte_ameliore",
          actor: "systeme",
          details: {
            amelioration: ameliorationId,
            etat,
            sections_retenues: modifiees.length,
            version_consigne: versionConsigne,
            empreinte_consigne: empreinteConsigne,
            ...(etat === "repli" ? { motif: "aucune_section_retenue" } : {}),
          },
        },
      });
    });
    // 9 ter. rôle de l'apporteur (décision de Will, 14/12) : avertissement NON bloquant, jamais un refus.
    try {
      const fautives = modifiees.filter((id) => avertirRoleApporteur(finales[id] ?? ""));
      if (fautives.length > 0) {
        await db.teamMemberEvent.create({
          data: {
            memberId: m.id,
            action: "alerte_role_apporteur",
            actor: "systeme",
            details: { amelioration: ameliorationId, sections: fautives },
          },
        });
      }
    } catch {
      console.warn("[pages-collaborateurs] rôle de l'apporteur non vérifié");
    }
    // 9 bis. diversité des exemples (lot D) : constat non bloquant, comparé aux pages du même département.
    if (v3 && exemples.length > 0 && deps.tirerExemples && m.departmentCode) {
      try {
        const voisins = await db.teamMember.findMany({
          where: {
            departmentCode: m.departmentCode,
            id: { not: m.id },
            erasureRequestedAt: null,
            status: { in: ["publie", "a_valider"] },
          },
          select: { id: true, slug: true },
          take: 200,
        });
        let pire = { similarite: 0, alerte: false };
        let voisinId: string | null = null;
        for (const v of voisins) {
          if (!v.slug) continue;
          const r = alerteDiversite(exemples, deps.tirerExemples(v.slug));
          if (r.similarite > pire.similarite) {
            pire = r;
            voisinId = v.id;
          }
        }
        if (voisinId && pire.alerte) {
          await db.teamMemberEvent.create({
            data: {
              memberId: m.id,
              action: "alerte_diversite_exemples",
              actor: "systeme",
              details: {
                amelioration: ameliorationId,
                voisin: voisinId,
                similarite: Math.round(pire.similarite * 100) / 100,
              },
            },
          });
        }
      } catch {
        console.warn("[pages-collaborateurs] diversité non calculée");
      }
    }
    // 12. similarité (DUP-1a) : sur la même ligne, jamais bloquant
    if (etat === "terminee" || etat === "terminee_partielle") {
      try {
        const actif = deps.interrupteurAntiDoublon
          ? await deps.interrupteurAntiDoublon()
          : await interrupteurEquipeActif("equipe.anti_doublon");
        if (actif) {
          const { max, voisinId } = await (deps.calculerSimilarite ?? calculerSimilarite)(m.id);
          await db.teamPageAmelioration.update({
            where: { id: ameliorationId },
            data: { similariteMax: max, similariteVoisinId: voisinId },
          });
        }
      } catch {
        console.warn("[pages-collaborateurs] similarité non calculée");
      }
    }
    return etat;
  } catch (e) {
    // 11. toute exception : repli, code court, puis relance à BullMQ (aucune nouvelle tentative)
    const code = codeCourt(e);
    try {
      await db.teamPageAmelioration.update({
        where: { id: ameliorationId },
        data: { etat: "repli", erreur: code.slice(0, 200), termineLe: new Date() },
      });
    } catch {
      /* l'état reste « en_cours » : le code court est relancé ci-dessous */
    }
    throw new Error("equipe-textes : échec " + code);
  }
}

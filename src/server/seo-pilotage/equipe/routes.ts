/**
 * Logique des trois routes `/api/admin/seo-equipe/*` (lot 12), avec dépendances injectées.
 * Authentification : jeton porteur ; variable absente ou jeton faux = 404 (jamais 401 : la
 * route ne révèle pas son existence).
 */
import { NextResponse } from "next/server";
import type { PrismaClient } from "../../../../prisma/generated/client";
import { estTableAbsente } from "../interrupteur";
import { construireDossier, type RedisLecture } from "./dossier";
import { lireCumuls } from "./depense/cumuls";
import { enDollars, type Cumuls, type Grille } from "./depense/decider";
import { lireDisjoncteur } from "./disjoncteur";
import { grilleAnthropic } from "./depense/grille";
import { reserver } from "./depense/reserver";
import { solder } from "./depense/solder";
import {
  COMPTES_DEPENSE,
  MARGE_TOUR_USD,
  MODES_DEPENSE,
  plafondsEquipe,
  type PlafondsEquipe,
} from "./plafonds";
import { resumerDossier } from "./dossier-resume";
import { jetonAttendu, jetonValide } from "./jeton";
import { enregistrerRapport, estModeEquipe } from "./rapport";
import {
  ETATS_VERROU,
  estTypePassage,
  poserVerrou,
  poserVerrouPassage,
  RE_PASSAGE,
  RE_SEMAINE,
  type EtatVerrou,
  type TypePassage,
} from "./verrou";

export interface DepsRoute {
  prisma: PrismaClient;
  redis?: RedisLecture | undefined;
  jeton?: string | undefined;
  /** Tests : horloge et grille de prix injectées (défaut : maintenant, grille d'anthropic.ts). */
  maintenant?: Date | undefined;
  grille?: Grille | undefined;
  /** Tests : plafonds injectés (défaut : variables d'environnement ; `null` = absents, refus). */
  plafonds?: PlafondsEquipe | null | undefined;
}

const SANS_CACHE = { "Cache-Control": "no-store" };
const introuvable = () => new NextResponse(null, { status: 404, headers: SANS_CACHE });
const json = (corps: unknown, status = 200) =>
  NextResponse.json(corps, { status, headers: SANS_CACHE });
const autorise = (req: Request, d: DepsRoute) =>
  jetonValide(req.headers.get("authorization"), "jeton" in d ? d.jeton : jetonAttendu());

async function corps(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const v: unknown = await req.json();
    return typeof v === "object" && v !== null && !Array.isArray(v)
      ? (v as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function traiterDossier(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const semaine = new URL(req.url).searchParams.get("semaine") ?? "";
  if (!RE_SEMAINE.test(semaine)) return json({ erreur: "semaine invalide (AAAA-Sss)" }, 400);
  // `format=resume` (L12) : version courte pour le chef ; sans paramètre, le dossier complet.
  const format = new URL(req.url).searchParams.get("format");
  if (format !== null && format !== "resume" && format !== "complet")
    return json({ erreur: "format invalide (resume | complet)" }, 400);
  const dossier = await construireDossier(d.prisma, semaine, undefined, d.redis);
  return json(format === "resume" ? resumerDossier(dossier) : dossier);
}

export async function traiterVerrou(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const b = await corps(req);
  const mode = b?.["mode"];
  const etat = b?.["etat"];
  // P-autonomie-6 : forme `{passage, type}` (verrou par passage, bail de 3 h) ; l'ancienne forme
  // `{semaine}` reste acceptée telle quelle. Les deux à la fois : 400 (aucune ambiguïté).
  const formePassage = b?.["passage"] !== undefined || b?.["type"] !== undefined;
  const semaine = typeof b?.["semaine"] === "string" ? b["semaine"] : "";
  const passage = typeof b?.["passage"] === "string" ? b["passage"] : "";
  const type = b?.["type"];
  if (
    !estModeEquipe(mode) ||
    !(ETATS_VERROU as readonly unknown[]).includes(etat) ||
    (formePassage
      ? b?.["semaine"] !== undefined || !RE_PASSAGE.test(passage) || !estTypePassage(type)
      : !RE_SEMAINE.test(semaine))
  )
    return json(
      { erreur: "corps invalide : {semaine, mode, etat} ou {passage, type, mode, etat}" },
      400,
    );
  if (b?.["run_id"] !== undefined && texteBorne(b["run_id"], 40) === null)
    return json({ erreur: "corps invalide : run_id" }, 400);
  const detenteur = texteBorne(b?.["run_id"], 40) ?? undefined;
  // Forme `{passage, type}` : run_id obligatoire (seul le détenteur conclut, jeton comparé).
  if (formePassage && detenteur === undefined)
    return json({ erreur: "corps invalide : run_id requis pour {passage, type}" }, 400);
  // L6 : les cumuls ne sont rendus QUE pour `"depense_v": 1` (valeur exacte), que seul le workflow
  // de L7 enverra. L'ancien workflow ne reçoit pas `cumul_mois_usd` et échoue donc toujours FERMÉ.
  // Lus AVANT de poser le verrou : table absente ⇒ 503, aucun verrou posé, aucune dépense.
  let cumuls: Cumuls | null = null;
  if (b?.["depense_v"] === 1 && etat === "pris") {
    try {
      cumuls = await lireCumuls(
        d.prisma,
        {
          semaine: formePassage ? `${type as string}:${passage}` : semaine,
          mode: mode as string,
          runId: texteBorne(b["run_id"], 40),
        },
        d.maintenant,
      );
    } catch (err) {
      if (estTableAbsente(err)) return json({ erreur: "table_absente" }, 503);
      throw err;
    }
  }
  // P-autonomie-10 : équipe arrêtée ⇒ aucun nouveau passage. Conclure un verrou reste permis.
  if (etat === "pris") {
    const dj = await lireDisjoncteur(d);
    if (dj.declenche)
      return json({ ok: false, message: `Équipe arrêtée par le disjoncteur (${dj.raison}).` }, 409);
  }
  const r = formePassage
    ? await poserVerrouPassage(
        d.prisma.contentGenConfig,
        { passage, type: type as TypePassage, mode, etat: etat as EtatVerrou, detenteur },
        d.maintenant,
      )
    : await poserVerrou(
        d.prisma.contentGenConfig,
        { semaine, mode, etat: etat as EtatVerrou, detenteur },
        d.maintenant,
      );
  if (!r.ok) return json({ ok: false, message: r.message }, 409);
  if (!cumuls) return json({ ok: true, etat: r.etat });
  const pf = d.plafonds === undefined ? plafondsEquipe() : d.plafonds;
  // Plafonds absents : rien de restant (échec fermé ; la réservation refusera de toute façon).
  const restant = pf
    ? Math.max(
        0,
        Math.min(
          pf.jour - enDollars(cumuls.jour),
          pf.semaine - enDollars(cumuls.semaine),
          pf.mois - enDollars(cumuls.mois),
        ),
      )
    : 0;
  return json({
    ok: true,
    etat: r.etat,
    cumul_jour_usd: enDollars(cumuls.jour),
    cumul_semaine_usd: enDollars(cumuls.semaine),
    cumul_mois_usd: enDollars(cumuls.mois),
    restant_usd: Math.round(restant * 10_000) / 10_000,
  });
}

const texteBorne = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.length > 0 && v.length <= max ? v : null;

const RE_CLE_IDEM = /^[A-Za-z0-9._:-]{1,120}$/;
const RE_ID = /^[A-Za-z0-9_-]{1,40}$/;

/** POST /depense : `{action:"reserver"}` (AVANT le CLI) puis `{action:"solder"}` (après, `if: always()`). */
export async function traiterDepense(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const b = await corps(req);
  if (!b) return json({ erreur: "corps invalide" }, 400);
  try {
    if (b["action"] === "reserver") {
      const { semaine, mode, compte, demande_usd: demande } = b;
      const cleIdem = b["cle_idem"];
      if (
        typeof semaine !== "string" ||
        !RE_SEMAINE.test(semaine) ||
        !(MODES_DEPENSE as readonly unknown[]).includes(mode) ||
        !(COMPTES_DEPENSE as readonly unknown[]).includes(compte) ||
        typeof cleIdem !== "string" ||
        !RE_CLE_IDEM.test(cleIdem) ||
        typeof demande !== "number" ||
        !Number.isFinite(demande) ||
        demande < 0 ||
        (compte !== "forfait" && demande === 0) ||
        (compte === "forfait" && mode !== "routine") ||
        (compte !== "forfait" && texteBorne(b["run_id"], 40) === null) ||
        (b["run_id"] !== undefined && texteBorne(b["run_id"], 40) === null)
      )
        return json(
          {
            erreur:
              "corps invalide : {action:'reserver', semaine, mode, compte, demande_usd, cle_idem}",
          },
          400,
        );
      // P-autonomie-10 : équipe arrêtée ⇒ aucune dépense nouvelle (le solde, lui, reste permis).
      const dj = await lireDisjoncteur(d);
      if (dj.declenche)
        return dj.raison === "table_absente"
          ? json({ erreur: "table_absente" }, 503)
          : json({ ok: false, refus: `disjoncteur_${dj.raison}` }, 409);
      const r = await reserver(d.prisma, {
        cleIdem,
        semaine,
        mode: mode as string,
        compte: compte as string,
        demandeUsd: demande,
        runId: texteBorne(b["run_id"], 40),
        ...(d.maintenant ? { maintenant: d.maintenant } : {}),
        ...(d.plafonds !== undefined ? { plafonds: d.plafonds } : {}),
      });
      // L7 : le budget du CLI (`--max-budget-usd`) est calculé ICI, accordé − marge d'un tour, pour que
      // le workflow public ne porte aucun montant de plus. `null` pour le forfait (aucun CLI payé).
      if (r.ok)
        return json({
          ok: true,
          id: r.id,
          accorde_usd: r.accordeUsd,
          budget_cli_usd:
            compte === "forfait"
              ? null
              : Math.max(0, Math.round((r.accordeUsd - MARGE_TOUR_USD) * 100) / 100),
          rejoue: r.rejoue,
        });
      return json({ ok: false, refus: r.refus }, r.refus === "entree_invalide" ? 400 : 409);
    }
    if (b["action"] === "solder") {
      const id = b["id"];
      if (typeof id !== "string" || !RE_ID.test(id))
        return json({ erreur: "corps invalide : {action:'solder', id, total_cost_usd}" }, 400);
      const r = await solder(
        d.prisma,
        { id, sortie: b, ...(d.maintenant ? { maintenant: d.maintenant } : {}) },
        async () => d.grille ?? grilleAnthropic(),
      );
      if (r.ok)
        return json({
          ok: true,
          cout_compte_usd: r.coutUsd,
          depassement: r.depassement,
          alerte: r.alerte,
          rejoue: r.rejoue,
        });
      return json({ ok: false, refus: r.refus }, 409);
    }
    return json({ erreur: "action invalide (reserver | solder)" }, 400);
  } catch (err) {
    // Table pas encore migrée (fenêtre de mise en ligne) : le runner échoue FERMÉ, jamais un 500.
    if (estTableAbsente(err)) return json({ erreur: "table_absente" }, 503);
    throw err;
  }
}

export async function traiterRapport(req: Request, d: DepsRoute): Promise<NextResponse> {
  if (!autorise(req, d)) return introuvable();
  const b = await corps(req);
  const semaine = typeof b?.["semaine"] === "string" ? b["semaine"] : "";
  const mode = b?.["mode"];
  if (!b || !estModeEquipe(mode))
    return json({ erreur: "corps invalide : {semaine, mode, rapport}" }, 400);
  const r = await enregistrerRapport(d.prisma.contentGenConfig, {
    semaine,
    mode,
    rapport: b["rapport"],
  });
  return r.ok ? json({ ok: true }) : json({ ok: false, message: r.message }, 400);
}

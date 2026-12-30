/**
 * Lecteur public de la page PROVISOIRE d'un collaborateur (conception « page provisoire », PR 5).
 *
 * Même contrat que `collaborateurs.ts` : base stub ⇒ `null` sans appeler Prisma, table absente ⇒ vide. Ne lit que
 * ce qui s'affiche (prénom, lieu, accord choisi en console, date d'arrivée) : jamais de contact, de photo, de nom de famille ni de lien vers le
 * dossier. La visibilité est décidée par `etatPublic` (règle unique, testée) : mise en ligne posée, statut de
 * parcours, aucun effacement demandé, dossier toujours signé, accord non retiré (pas d'accord n'est pas un retrait). Aucune limite de durée.
 */
import { prisma } from "@/lib/prisma";
import {
  demissionNotifiee,
  etatPublic,
  prenomAvecMajuscule,
  STATUTS_PARCOURS_PROVISOIRE,
} from "@/features/apporteurs-reseau/page-provisoire-regles";
import { exclusionsDePage } from "@/features/apporteurs-reseau/page-provisoire-exclusions";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { baseAbsente } from "./base-absente";
import type { PointCarteMembre } from "./collaborateurs";
import { accordDe } from "./depuis-membre";
import type { Accord } from "./types";

export interface FicheProvisoirePublique {
  slug: string;
  prenom: string;
  departementCode: string;
  /** Nom de la commune, seulement si la personne l'a choisie (sinon `null` : le département seul). */
  ville: string | null;
  /** Accord choisi en console (`accordDe`). La seule chose qui sorte de `categoryAnswers`. */
  accord: Accord;
  /** Date de la contresignature (mois et année seuls affichés). */
  signeAt: Date;
  provisoireEnLigneAt: Date;
}

function estTableAbsente(e: unknown): boolean {
  return typeof e === "object" && e !== null && (e as { code?: unknown }).code === "P2021";
}

/** Apporteurs dont la démission est notifiée et non exécutée. Table absente : aucun. */
async function demissionsNotifiees(ids: string[]): Promise<Set<string>> {
  try {
    const l = await prisma.apporteurResiliation.findMany({
      where: { apporteurId: { in: ids }, initiative: "apporteur", executeeAt: null },
      select: { apporteurId: true, initiative: true, executeeAt: true },
    });
    return new Set(l.filter((r) => demissionNotifiee(r)).map((r) => r.apporteurId));
  } catch (e) {
    if (estTableAbsente(e)) return new Set();
    throw e;
  }
}

/** « Grenoble (38) » → « Grenoble ». */
function nomDeLaVille(label: string | null): string | null {
  const nom = (label ?? "").replace(/\s*\([^)]*\)\s*$/, "").trim();
  return nom || null;
}

/**
 * La page provisoire visible à cette adresse, ou `null`. Interrupteur `equipe.page_provisoire` éteint : `null`
 * (les pages existantes ne bougent pas quand on l'éteint : elles disparaissent seulement du public, jamais de la base).
 */
export async function lireFicheProvisoire(
  slug: string,
  maintenant: Date = new Date(),
): Promise<FicheProvisoirePublique | null> {
  if (baseAbsente()) return null;
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire))) return null;
    const m = await prisma.teamMember.findFirst({
      where: {
        slug,
        category: "apporteur",
        provisoireEnLigneAt: { not: null },
        status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
        erasureRequestedAt: null,
        apporteurReseauId: { not: null },
      },
      select: {
        slug: true,
        firstName: true,
        status: true,
        departmentCode: true,
        afficherVille: true,
        locationLabel: true,
        provisoireEnLigneAt: true,
        erasureRequestedAt: true,
        apporteurReseauId: true,
        categoryAnswers: true,
      },
    });
    if (!m || !m.provisoireEnLigneAt || !m.apporteurReseauId || !m.departmentCode) return null;
    const dossier = await prisma.apporteurReseau.findUnique({
      where: { id: m.apporteurReseauId },
      select: {
        statut: true,
        signeParSocieteAt: true,
        resilieAt: true,
        effaceLe: true,
        contratSigneCle: true,
        siren: true,
      },
    });
    if (!dossier?.signeParSocieteAt) return null;
    const accord = await prisma.apporteurPageProvisoireAccord.findUnique({
      where: { apporteurId: m.apporteurReseauId },
      select: { retireAt: true, departementCode: true, afficherVille: true },
    });
    const demission = (await demissionsNotifiees([m.apporteurReseauId])).has(m.apporteurReseauId);
    const exclus = await exclusionsDePage([m.apporteurReseauId]);
    const etat = etatPublic(
      {
        status: m.status,
        provisoireEnLigneAt: m.provisoireEnLigneAt,
        erasureRequestedAt: m.erasureRequestedAt,
      },
      {
        dossierSigne:
          dossier.statut === "signe" &&
          !dossier.effaceLe &&
          !!dossier.contratSigneCle &&
          !!dossier.siren,
        maintenant,
        // D9 : accord retiré ou préavis ouvert = retrait immédiat. Pas d'accord du tout n'est PAS un retrait.
        accordRetireAt: accord ? accord.retireAt : null,
        preavisOuvert: dossier.resilieAt !== null || demission,
        refusActif: exclus.refus.has(m.apporteurReseauId),
        dossierEssai: exclus.essai.has(m.apporteurReseauId),
      },
    );
    if (etat !== "provisoire") return null;
    return {
      slug: m.slug,
      prenom: prenomAvecMajuscule(m.firstName),
      // Le lieu public ne va jamais au-delà de l'accord signé : « Ma page » réécrit le lieu de la fiche avant toute
      // validation, et une ville cochée là ne doit pas apparaître si l'accord ne portait que le département.
      departementCode: accord?.departementCode ?? m.departmentCode,
      ville:
        m.afficherVille && accord?.afficherVille === true ? nomDeLaVille(m.locationLabel) : null,
      accord: accordDe(m),
      signeAt: dossier.signeParSocieteAt,
      provisoireEnLigneAt: m.provisoireEnLigneAt,
    };
  } catch (e) {
    if (estTableAbsente(e)) return null;
    throw e;
  }
}

/**
 * Points de la carte de France des pages provisoires visibles. Seulement si `equipe.page_provisoire` ET
 * `equipe.provisoire_sur_carte` sont allumés ; sinon `[]`. Même règle de visibilité que la page (`etatPublic`) :
 * dossier signé, aucun effacement demandé, aucune limite de durée. Le point est au département, ou à la ville si choisie.
 */
export async function listPointsProvisoires(
  maintenant: Date = new Date(),
): Promise<PointCarteMembre[]> {
  return (await provisoiresVisibles(maintenant, true)).map((v) => v.point);
}

/**
 * Pages génériques visibles (liste « Les collaborateurs », plan du site) : seulement si `equipe.page_provisoire`
 * est allumé. Même règle de visibilité que la page et que la carte, mais sans exiger `provisoire_sur_carte`.
 */
export async function listFichesProvisoires(
  maintenant: Date = new Date(),
): Promise<FicheProvisoirePublique[]> {
  return (await provisoiresVisibles(maintenant, false)).map((v) => v.fiche);
}

/**
 * Les pages génériques vont-elles dans les moteurs de recherche ? Oui par défaut. Lit le coupe-circuit
 * `equipe.pages_generiques_retirees`, sans cache : seul lui, allumé, retire les pages (noindex, hors plan du site
 * `equipe.xml`, hors ItemList). Absent ou lecture impossible : indexées, comme sur main.
 * La liste Équipe et la carte n'en dépendent PAS (seulement de `equipe.page_provisoire`).
 */
export async function generiquesIndexables(): Promise<boolean> {
  try {
    return !(await interrupteurEquipeActif(CLES_EQUIPE.pagesGeneriquesRetirees));
  } catch {
    return true;
  }
}

async function provisoiresVisibles(
  maintenant: Date,
  surCarte: boolean,
): Promise<Array<{ point: PointCarteMembre; fiche: FicheProvisoirePublique }>> {
  if (baseAbsente()) return [];
  try {
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire))) return [];
    if (surCarte && !(await interrupteurEquipeActif(CLES_EQUIPE.provisoireSurCarte))) return [];
    const l = await prisma.teamMember.findMany({
      where: {
        category: "apporteur",
        ...(surCarte ? { showOnMap: true } : {}),
        provisoireEnLigneAt: { not: null },
        status: { in: [...STATUTS_PARCOURS_PROVISOIRE] },
        erasureRequestedAt: null,
        apporteurReseauId: { not: null },
        departmentCode: { not: null },
      },
      select: {
        slug: true,
        firstName: true,
        category: true,
        status: true,
        citySlug: true,
        afficherVille: true,
        locationLabel: true,
        departmentCode: true,
        latitude: true,
        longitude: true,
        provisoireEnLigneAt: true,
        erasureRequestedAt: true,
        apporteurReseauId: true,
        categoryAnswers: true,
      },
      orderBy: [{ firstName: "asc" }],
      take: 2000,
    });
    if (l.length === 0) return [];
    const ids = l.map((m) => m.apporteurReseauId!);
    const datesSigne = new Map<string, Date | null>();
    const signes = new Map(
      (
        await prisma.apporteurReseau.findMany({
          where: {
            id: { in: ids },
            statut: "signe",
            effaceLe: null,
            // Même preuve que la page (G) : date de contresignature, contrat signé enregistré ET SIREN non vides.
            signeParSocieteAt: { not: null },
            AND: [
              { contratSigneCle: { not: null } },
              { contratSigneCle: { not: "" } },
              { siren: { not: null } },
              { siren: { not: "" } },
            ],
          },
          select: { id: true, resilieAt: true, signeParSocieteAt: true },
        })
      ).map((a) => {
        datesSigne.set(a.id, a.signeParSocieteAt);
        return [a.id, a.resilieAt] as const;
      }),
    );
    const accords = new Map(
      (
        await prisma.apporteurPageProvisoireAccord.findMany({
          where: { apporteurId: { in: ids } },
          select: { apporteurId: true, retireAt: true, departementCode: true, afficherVille: true },
        })
      ).map((a) => [a.apporteurId, a] as const),
    );
    const demissions = await demissionsNotifiees(ids);
    const exclus = await exclusionsDePage(ids);
    return l
      .filter(
        (m) =>
          etatPublic(
            {
              status: m.status,
              provisoireEnLigneAt: m.provisoireEnLigneAt,
              erasureRequestedAt: m.erasureRequestedAt,
            },
            {
              dossierSigne: signes.has(m.apporteurReseauId!),
              maintenant,
              accordRetireAt: accords.get(m.apporteurReseauId!)?.retireAt ?? null,
              preavisOuvert:
                (signes.get(m.apporteurReseauId!) ?? null) !== null ||
                demissions.has(m.apporteurReseauId!),
              refusActif: exclus.refus.has(m.apporteurReseauId!),
              dossierEssai: exclus.essai.has(m.apporteurReseauId!),
            },
          ) === "provisoire",
      )
      .map((m) => {
        // Même borne que la page : jamais plus précis que l'accord signé (ville seulement si l'accord la portait).
        const accord = accords.get(m.apporteurReseauId!);
        const ville = m.afficherVille && accord?.afficherVille === true;
        // Ville cochée dans « Ma page » mais pas dans l'accord : libellé et coordonnées de la ville écartés.
        const villeEcartee = m.afficherVille && !ville;
        const point: PointCarteMembre = {
          slug: m.slug,
          firstName: prenomAvecMajuscule(m.firstName),
          category: m.category,
          citySlug: ville ? m.citySlug : null,
          afficherVille: ville,
          locationLabel: villeEcartee ? null : m.locationLabel,
          departmentCode: accord?.departementCode ?? m.departmentCode,
          latitude: villeEcartee ? null : m.latitude,
          longitude: villeEcartee ? null : m.longitude,
        };
        const fiche: FicheProvisoirePublique = {
          slug: m.slug,
          prenom: point.firstName,
          departementCode: point.departmentCode ?? m.departmentCode!,
          ville: ville ? nomDeLaVille(m.locationLabel) : null,
          accord: accordDe(m),
          signeAt: datesSigne.get(m.apporteurReseauId!)!,
          provisoireEnLigneAt: m.provisoireEnLigneAt!,
        };
        return { point, fiche };
      });
  } catch (e) {
    if (estTableAbsente(e)) return [];
    throw e;
  }
}

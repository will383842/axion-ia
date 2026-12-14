"use server";

/**
 * Action de la console « Collaborateurs » : Will enregistre SA version d'un texte de la page (CON-1a).
 * L'original n'est jamais écrasé : chaque version est une ligne nouvelle, écrite par le module unique
 * des textes (`ecrireTexte`), jamais directement dans la table.
 */
import { corrigerMarque } from "@/lib/equipe/corriger-marque";
import { revaliderFicheEquipe } from "@/lib/equipe/revalider";

import { prisma } from "@/lib/prisma";
import { idSchema } from "@/lib/equipe/console/schemas";
import {
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  SANS_CONTROLE,
  SANS_HTML,
} from "@/lib/equipe/donnees/questionnaires";
import { motsInterdits } from "@/lib/equipe/garde-independance";
import { SECTIONS_PAGE } from "@/lib/equipe/sections-page";
import { exigerAdministrateur, type AdministrateurEquipe } from "@/server/equipe-garde";
import { estQuestionAvecTexte, ecrireTexte } from "@/server/equipe/textes/ecrire";
import { demanderSimilarite } from "@/server/equipe/textes/demander";
import { lireTextesEnVigueur, texteAffiche } from "@/server/equipe/textes/lecture";

import type { ResultatAction } from "./collaborateurs";

const ERREUR_ACCES = "Accès réservé aux administrateurs.";
const MAX_PAR_DEFAUT = 4000;
const STATUTS_PERMIS: ReadonlySet<string> = new Set(["a_valider", "brouillon", "publie"]);

async function adminOuRefus(): Promise<AdministrateurEquipe | null> {
  try {
    return await exigerAdministrateur();
  } catch {
    return null;
  }
}

const QUESTIONS_DE_LA_PAGE: ReadonlySet<string> = new Set(
  SECTIONS_PAGE.flatMap((s) => [...s.questions]),
);

/** Longueur maximale de la question (v2) ; sans `max` : 4 000. Le minimum des réponses ne s'applique pas à Will. */
function maxDeLaQuestion(id: string): number {
  const q = [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].find(
    (x) => x.id === id,
  );
  return q && typeof q.max === "number" ? q.max : MAX_PAR_DEFAUT;
}

/** Réponses brutes de la fiche, à plat : `{ commun, categorie }` (v2) ou clés directes (v1). */
function reponsesBrutes(categoryAnswers: unknown): Record<string, string> {
  const r: Record<string, string> = {};
  const lire = (o: unknown) => {
    if (typeof o !== "object" || o === null) return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) {
      if (typeof v === "string") r[k] = v;
    }
  };
  lire(categoryAnswers);
  if (typeof categoryAnswers === "object" && categoryAnswers !== null) {
    const o = categoryAnswers as Record<string, unknown>;
    lire(o["commun"]);
    lire(o["categorie"]);
  }
  return r;
}

const normaliser = (t: string): string => t.replace(/\r\n?/g, "\n").trim();

export async function enregistrerTexteDeWill(
  memberId: unknown,
  section: unknown,
  texte: unknown,
  changeLeFond: unknown,
): Promise<ResultatAction> {
  const admin = await adminOuRefus();
  if (!admin) return { ok: false, erreur: ERREUR_ACCES };

  const id = idSchema.safeParse(memberId);
  if (!id.success) return { ok: false, erreur: "Fiche introuvable." };
  if (
    typeof section !== "string" ||
    !QUESTIONS_DE_LA_PAGE.has(section) ||
    !estQuestionAvecTexte(section)
  ) {
    return { ok: false, erreur: "Section inconnue." };
  }
  if (typeof texte !== "string") return { ok: false, erreur: "Texte invalide." };
  const propre = corrigerMarque(normaliser(texte));
  if (propre === "") return { ok: false, erreur: "Le texte est vide." };
  if (!SANS_HTML.test(propre) || !SANS_CONTROLE.test(propre.replace(/\n/g, ""))) {
    return { ok: false, erreur: "Ce texte contient des balises ou des caractères non autorisés." };
  }
  const max = maxDeLaQuestion(section);
  if (propre.length > max) {
    return {
      ok: false,
      erreur: `Ce texte est trop long pour cette section (maximum ${max} caractères).`,
    };
  }

  const fiche = await prisma.teamMember.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      slug: true,
      status: true,
      citySlug: true,
      locationLabel: true,
      erasureRequestedAt: true,
      categoryAnswers: true,
    },
  });
  if (!fiche) return { ok: false, erreur: "Fiche introuvable." };
  if (fiche.erasureRequestedAt) {
    return { ok: false, erreur: "Une demande d'effacement est en cours : fiche verrouillée." };
  }
  if (fiche.status === "retire") {
    return {
      ok: false,
      erreur: "La page est retirée : republiez-la avant de modifier ses textes.",
    };
  }
  if (fiche.status === "en_apercu") {
    return {
      ok: false,
      erreur: "La personne relit encore l'aperçu : attendez qu'elle l'envoie.",
    };
  }
  // Sur une page en ligne, seules les corrections de forme sont permises : un changement de sens ne
  // doit jamais arriver en ligne sans que la personne l'ait relu (R9 C1).
  if (fiche.status === "publie" && changeLeFond === true) {
    return {
      ok: false,
      erreur:
        "La page est en ligne : un changement de sens n'y est pas permis. Corrigez seulement la forme, ou retirez la page.",
    };
  }
  if (!STATUTS_PERMIS.has(fiche.status)) {
    return { ok: false, erreur: "Cette fiche n'est pas modifiable dans son état actuel." };
  }

  const villePropre =
    fiche.citySlug !== null && fiche.locationLabel
      ? fiche.locationLabel.replace(/\s*\(\d{2,3}[AB]?\)\s*$/, "")
      : null;
  const interdits = motsInterdits(propre, "public", {
    villePropre,
    marqueCorrigee: true,
    texteDePersonne: true,
  });
  if (interdits.length > 0) {
    return {
      ok: false,
      erreur: `Ce texte contient : ${interdits.join(", ")}. Reformulez avant d'enregistrer.`,
    };
  }

  // Texte identique à celui qui est affiché (ligne en vigueur, sinon réponse brute) : rien à écrire.
  const enVigueur = await lireTextesEnVigueur(fiche.id);
  const affiche = texteAffiche(enVigueur, reponsesBrutes(fiche.categoryAnswers), section);
  if (affiche !== null && normaliser(affiche) === propre) return { ok: true };

  const fond = changeLeFond === true;
  await prisma.$transaction(async (tx) => {
    await ecrireTexte(
      {
        memberId: fiche.id,
        section,
        version: "will",
        texte: propre,
        auteur: admin.userId,
        changeLeFond: fond,
      },
      tx,
    );
    await tx.teamMemberEvent.create({
      data: {
        memberId: fiche.id,
        action: "texte_modifie_par_axion",
        actor: admin.userId,
        details: { section, changeLeFond: fond },
      },
    });
  });

  if (fiche.status === "publie") await revaliderFicheEquipe(fiche.slug);
  // [DUP-1b] Le texte vient de changer : la ressemblance avec les autres pages se recalcule (ne lève jamais).
  await demanderSimilarite(fiche.id, "console_texte");
  return { ok: true };
}

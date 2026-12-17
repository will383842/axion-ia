/**
 * « Retirer la page et couper les demandes » depuis la console (conception « page provisoire », PR 9).
 *
 * Un seul geste, quatre effets, dans cet ordre :
 *   1. la page (provisoire ou définitive) est retirée tout de suite (`retirerPageEquipeDeLApporteur`, motif
 *      `demission` ou `blocage`) : 404, hors carte, caches purgés, moteurs prévenus si elle avait été signalée ;
 *   2. l'accord facultatif de la page provisoire est marqué retiré (preuve du retrait) ;
 *   3. les demandes sont coupées : `TeamMemberReglage = pause` (motif `fin_de_contrat` ou `choix_commercial`) : si une
 *      entreprise écrivait encore, tout reste chez Axion-IA.com ;
 *   4. les invitations ouvertes à remplir « Ma page » sont révoquées, et le motif exclut l'invitation automatique.
 *
 * Ni avertissement ni sanction : le contrat ne change pas (art. 4 de l'avenant, art. 22 ter). Les posts de réseaux
 * sociaux (`TeamPagePost`) ne sont PAS retirés ici : ils restent manuels, la console le rappelle.
 * Idempotent ; jamais d'exception vers l'appelant.
 */
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { ecrireInformation } from "@/server/equipe/demandes/reglages";
import { retirerAccordProvisoire } from "./page-provisoire-accord";
import { retirerPageEquipeDeLApporteur } from "./page-equipe-retrait";
import { signalerErreurReseau } from "./signaler";

export type MotifCoupure = "demission" | "blocage";

export type IssueCoupure = { ok: true; message: string } | { ok: false; message: string };

export const MESSAGE_POSTS_A_RETIRER =
  "Les présentations de cette personne sur les réseaux sociaux ne sont pas retirées automatiquement : à retirer à la main si elles existent.";

export async function retirerPageEtCouperLesDemandes(
  apporteurId: string,
  adminId: string,
  motif: MotifCoupure,
  maintenant: Date = new Date(),
): Promise<IssueCoupure> {
  try {
    const membre = await prisma.teamMember.findUnique({
      where: { apporteurReseauId: apporteurId },
      select: { id: true, contactEmailHash: true, provisoireEnLigneAt: true },
    });
    if (!membre) return { ok: false, message: "Aucune page n'est liée à ce dossier." };
    // Interrupteur `equipe.page_provisoire` éteint : le geste ne s'applique pas à une page validée ni à un dossier
    // sans page provisoire (aucun effet en ligne tant que la fonction n'est pas allumée).
    if (
      !membre.provisoireEnLigneAt &&
      !(await interrupteurEquipeActif(CLES_EQUIPE.pageProvisoire))
    ) {
      return {
        ok: false,
        message: "Ce geste est disponible quand la page provisoire est activée.",
      };
    }

    const retrait = await retirerPageEquipeDeLApporteur(apporteurId, motif, { maintenant });
    if (retrait.etat === "erreur" || retrait.etat === "en_effacement") {
      return {
        ok: false,
        message:
          retrait.etat === "en_effacement"
            ? "Une demande d'effacement est en cours : la page ne se touche plus."
            : "Le retrait de la page a échoué. Réessayez dans un instant.",
      };
    }

    // Les trois autres effets sont indépendants : chacun dans son `try/catch`, la page est déjà retirée.
    const echecs: string[] = [];
    try {
      await retirerAccordProvisoire(apporteurId, maintenant);
    } catch (err) {
      echecs.push("accord");
      signalerErreurReseau("page provisoire : accord non retiré", err);
    }
    try {
      await ecrireInformation(
        membre.id,
        "pause",
        motif === "blocage" ? "choix_commercial" : "fin_de_contrat",
        adminId,
        maintenant,
      );
    } catch (err) {
      echecs.push("demandes");
      signalerErreurReseau("page provisoire : demandes non coupées", err);
    }
    try {
      if (membre.contactEmailHash) {
        await prisma.teamQuestionnaireInvite.updateMany({
          where: {
            emailHash: membre.contactEmailHash,
            category: "apporteur",
            usedAt: null,
            revokedAt: null,
          },
          data: { revokedAt: maintenant },
        });
      }
    } catch (err) {
      echecs.push("invitations");
      signalerErreurReseau("page provisoire : invitations non révoquées", err);
    }
    await prisma.activityLog
      .create({
        data: {
          adminUserId: adminId,
          action: "equipe.page_retiree_demandes_coupees",
          targetType: "apporteur_reseau",
          targetId: apporteurId,
          changes: { motif } as object,
        },
      })
      .catch(() => undefined);

    if (echecs.length > 0) {
      return {
        ok: false,
        message: `Page retirée, mais une étape a échoué (${echecs.join(", ")}). Relancez le geste.`,
      };
    }
    return {
      ok: true,
      message: `Page retirée, demandes coupées. ${MESSAGE_POSTS_A_RETIRER}`,
    };
  } catch (err) {
    signalerErreurReseau("page provisoire : retrait et coupure", err);
    return { ok: false, message: "L'opération a échoué. Réessayez dans un instant." };
  }
}

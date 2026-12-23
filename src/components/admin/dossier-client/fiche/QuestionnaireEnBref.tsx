/**
 * Emplacement du lot B10 : seul ce lot modifie ce fichier.
 * Questionnaire en bref : la réponse en une ligne, la date limite, et le brouillon « Demander au
 * dirigeant de relancer son équipe » (garé « à valider », jamais envoyé ici). On COMPTE les
 * réponses, on n'en montre jamais le contenu. Aucun bouton « relancer » pour un collaborateur.
 */

import Link from "next/link";
import { ClipboardList, MailCheck } from "lucide-react";

import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { TEXTE_LECTURE_IMPOSSIBLE } from "@/features/dossier-client/bandeau-ou-en-est";
import { lireQuestionnairesDeLaFiche } from "@/features/dossier-client/questionnaires-de-la-fiche";
import { demanderAuDirigeantDeRelancerSonEquipeAction } from "@/features/dossier-client/fiche/actions-relance-equipe";
import {
  PHRASE_RELANCES_AUTOMATIQUES,
  PHRASE_RELANCES_ETEINTES,
  entreeDepuisSuivi,
  estComplet,
  phraseDateLimite,
  phraseEnBref,
  prenomDe,
} from "@/features/dossier-client/fiche/questionnaire-en-bref";
import { modeRelances } from "@/features/questionnaire-preaudit/drapeaux-suivi";
import { prisma } from "@/lib/prisma";
import { BoutonDemandeRelance } from "./BoutonDemandeRelance";
import type { ContexteFiche } from "./contexte";

const jourLong = (d: Date): string =>
  new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  }).format(d);

const LECTURE_IMPOSSIBLE = `${TEXTE_LECTURE_IMPOSSIBLE.charAt(0).toUpperCase()}${TEXTE_LECTURE_IMPOSSIBLE.slice(1)}.`;

async function messageDejaPret(questionnaireId: string): Promise<boolean | null> {
  try {
    const l = await prisma.emailOutbox.findFirst({
      where: {
        template: "questionnaire-relance-equipe",
        entityType: "QuestionnaireAvantAudit",
        entityId: questionnaireId,
        statut: "a_valider",
        effaceLe: null,
      },
      select: { id: true },
    });
    return l !== null;
  } catch {
    return null;
  }
}

export async function questionnaireEnBref(ctx: ContexteFiche): Promise<React.ReactElement | null> {
  if (!ctx.voitEchanges) return null;
  const tous = await lireQuestionnairesDeLaFiche(ctx.clientId);
  // Le questionnaire en cours : le plus récent déjà envoyé et pas clos.
  const q = tous.find((x) => x.envoyeLe !== null && x.closLe === null);
  if (q === undefined) return null;

  if (q.parPersonneEnPanne === true || q.parPersonne == null) {
    return (
      <AdminBloc teinte="gris" titre="Questionnaire en bref" niveau={2}>
        <p>{LECTURE_IMPOSSIBLE}</p>
      </AdminBloc>
    );
  }
  const suivi = q.parPersonne.suivi;
  const entree = entreeDepuisSuivi(suivi);
  const limite = phraseDateLimite(q.expireLe);
  const complet = estComplet(entree);
  // À l'heure près, comme `accepteDesReponses` : pas au jour.
  const expire = q.expireLe !== null && q.expireLe.getTime() <= ctx.maintenant.getTime();
  const limiteDite =
    q.expireLe === null ? null : expire ? `Lien expiré le ${jourLong(q.expireLe)}.` : limite;
  const prenomDirigeant =
    suivi.dirigeant.sourceNom === "brouillon" ? null : prenomDe(suivi.dirigeant.nom);
  // Même condition que l'action : il faut au moins un collaborateur à relancer (le dirigeant
  // n'est jamais dans la liste).
  const aRelancer = entree.manquants.length + entree.manquantsSansNom > 0;
  const proposer = ctx.role === "super_admin" && !complet && !expire && aRelancer;
  // Lu côté serveur, comme `QuestionnairePreaudit` : seule la valeur « true » fait partir les relances.
  const relancesAllumees = modeRelances() === "actif";
  const pret = proposer ? await messageDejaPret(q.id) : false;

  return (
    <AdminBloc
      teinte={complet ? "vert" : "terracotta"}
      titre={
        <>
          <ClipboardList aria-hidden="true" className="inline h-4 w-4" /> Questionnaire en bref
        </>
      }
      niveau={2}
      className="mb-[var(--space-admin-6)]"
    >
      <p data-bloc="questionnaire-en-bref" className="font-medium">
        {phraseEnBref(entree)}
      </p>
      {limiteDite !== null ? <p>{limiteDite}</p> : null}
      <p className="text-[length:var(--text-admin-xs)]">
        {relancesAllumees ? PHRASE_RELANCES_AUTOMATIQUES : PHRASE_RELANCES_ETEINTES}
      </p>
      {proposer ? (
        pret === true ? (
          <p className="mt-[var(--space-admin-2)]">
            <MailCheck aria-hidden="true" className="inline h-4 w-4" />{" "}
            <Link
              className="admin-link inline-flex min-h-[44px] items-center"
              href={`${ctx.qBase}/emails`}
            >
              Relire le message prêt
            </Link>
          </p>
        ) : pret === null ? (
          <p className="mt-[var(--space-admin-2)]">{LECTURE_IMPOSSIBLE}</p>
        ) : (
          <form
            action={demanderAuDirigeantDeRelancerSonEquipeAction}
            className="mt-[var(--space-admin-2)]"
          >
            <input type="hidden" name="clientId" value={ctx.clientId} />
            <input type="hidden" name="questionnaireId" value={q.id} />
            <BoutonDemandeRelance>
              {prenomDirigeant !== null ? `Demander à ${prenomDirigeant}` : "Demander au dirigeant"}{" "}
              de relancer son équipe
            </BoutonDemandeRelance>
          </form>
        )
      ) : null}
    </AdminBloc>
  );
}

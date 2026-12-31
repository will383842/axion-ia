/**
 * Action serveur du lot B9 : « Préparer une relance » d'un devis envoyé.
 *
 * ⛔ Elle ne fait QUE garer un brouillon « à valider » (`garerPourValidation`). Elle n'envoie
 * jamais rien : si le garage échoue (`null`), elle affiche une erreur — le commentaire de
 * `garerPourValidation` propose d'envoyer normalement, on ne le suit PAS ici.
 * Le rôle est revérifié ici (une action s'appelle directement) ; le devis doit être DU client
 * et au statut `envoye` ; un brouillon déjà à valider pour ce devis n'est pas doublé.
 *
 * ⚠️ Module `"use server"` : il n'exporte QUE des fonctions asynchrones (constantes dans `relance-devis.ts`).
 */

"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { adminPath } from "@/lib/admin-path";
import { requireAdminWrite, logQualiopiActivity } from "@/server/actions/qualiopi/_guards";
import { devisRemisEnMainPropre } from "@/server/qualiopi/devis/canal-emission";
import { motifRelanceDevisSansObjet } from "@/server/qualiopi/devis/relance-devis-sans-objet";
import {
  emailDevisEnAttente,
  messageDelaiClientRelance,
} from "@/server/qualiopi/devis/email-devis-en-attente";
import { delaisClientActifs } from "@/server/qualiopi/devis/delai-client";
import { garerPourValidation } from "@/server/email/outbox-service";
import { exigerAccesEchanges } from "../acces";
import { messageAffichable } from "../message-affichable";
import { avecMessageDeRetour } from "../message-de-retour";
import {
  construireRelanceDevis,
  ENTITE_DEVIS,
  ERREUR_DEVIS_INTROUVABLE,
  ERREUR_DEVIS_PERIME,
  ERREUR_DEVIS_REMIS_MAIN_PROPRE,
  ERREUR_EMAIL_DEVIS_EN_ATTENTE,
  ERREUR_GARAGE,
  jobIdRelanceDevis,
  MESSAGE_RELANCE_GAREE,
  MESSAGE_RELANCE_GAREE_SANS_LIEN,
  MESSAGE_RELANCE_PRETE,
  TEMPLATE_RELANCE_DEVIS,
} from "./relance-devis";
import { devisDansSaValidite } from "@/server/qualiopi/devis/date-validite";

const uuid = z.string().uuid();

function retour(
  clientId: string,
  cle: "message" | "erreur",
  texte: string,
  onglet = "devis-factures",
  versDevis: string | null = null,
): never {
  // Lancée depuis la page du devis : le résultat y revient (jamais ailleurs que sur CE devis).
  if (versDevis !== null) {
    redirect(avecMessageDeRetour(adminPath("fr", `qualiopi/devis/${versDevis}`), cle, texte));
  }
  const base = adminPath("fr", `qualiopi/clients/${clientId}`);
  redirect(avecMessageDeRetour(`${base}?onglet=${onglet}`, cle, texte));
}

function estRedirection(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "digest" in e &&
    String((e as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT")
  );
}

export async function preparerRelanceDevisAction(fd: FormData): Promise<void> {
  const brutClient = fd.get("clientId");
  const clientId = uuid.safeParse(typeof brutClient === "string" ? brutClient : "");
  if (!clientId.success) redirect(adminPath("fr", "qualiopi/clients"));
  const cid = clientId.data;
  const brutRetour = fd.get("retourDevis");
  const versDevis = uuid.safeParse(typeof brutRetour === "string" ? brutRetour : "");
  const r = (cle: "message" | "erreur", texte: string): never =>
    retour(cid, cle, texte, "devis-factures", versDevis.success ? versDevis.data : null);

  try {
    const session = await requireAdminWrite();
    await exigerAccesEchanges();

    const brutDevis = fd.get("devisId");
    const devisId = uuid.safeParse(typeof brutDevis === "string" ? brutDevis : "");
    if (!devisId.success) return r("erreur", ERREUR_DEVIS_INTROUVABLE);

    // Le devis doit être DU client de la fiche et envoyé.
    const devis = await prisma.devis.findFirst({
      where: { id: devisId.data, clientId: cid, statut: "envoye" },
      select: {
        id: true,
        numero: true,
        sentAt: true,
        dateValidite: true,
        documentGenereId: true,
        fichierPdfUrl: true,
        offre: true,
        client: {
          select: {
            raisonSociale: true,
            contactNom: true,
            contactEmail: true,
            contactCivilite: true,
            contactPrenom: true,
            contactNomFamille: true,
          },
        },
      },
    });
    if (!devis) return r("erreur", ERREUR_DEVIS_INTROUVABLE);
    if (!devisDansSaValidite(devis.dateValidite, new Date()))
      return r("erreur", ERREUR_DEVIS_PERIME);

    // Lot I1 : aucun e-mail n'est parti pour un devis remis en main propre ; pas de relance par e-mail.
    if (await devisRemisEnMainPropre(prisma, devis.id)) {
      return r("erreur", ERREUR_DEVIS_REMIS_MAIN_PROPRE);
    }

    // Relance sans objet (signé, accepté, refusé, périmé…) : on le dit, on ne gare rien.
    const sansObjet = await motifRelanceDevisSansObjet(prisma, devis.id, new Date());
    if (sansObjet !== null) return r("erreur", sansObjet);

    // Le client a demandé un délai : pas de relance avant la date choisie.
    const finDelai = (await delaisClientActifs(prisma, new Date(), [devis.id])).get(devis.id);
    if (finDelai !== undefined) return r("erreur", messageDelaiClientRelance(finDelai));

    // Un e-mail de devis (envoi ou renvoi) attend déjà : deux liens se révoqueraient l'un l'autre.
    if (await emailDevisEnAttente(prisma, devis.id, { envoiSeul: true })) {
      return r("erreur", ERREUR_EMAIL_DEVIS_EN_ATTENTE);
    }

    // Anti-doublon : un brouillon déjà à valider pour ce devis.
    const existant = await prisma.emailOutbox.findFirst({
      where: {
        template: TEMPLATE_RELANCE_DEVIS,
        entityType: ENTITE_DEVIS,
        entityId: devis.id,
        statut: "a_valider",
      },
      select: { id: true },
    });
    if (existant) return r("message", MESSAGE_RELANCE_PRETE);

    const relance = construireRelanceDevis({
      numero: devis.numero,
      envoyeLe: devis.sentAt,
      raisonSociale: devis.client.raisonSociale,
      contactNom: devis.client.contactNom,
      contactEmail: devis.client.contactEmail,
      contactCivilite: devis.client.contactCivilite,
      contactPrenom: devis.client.contactPrenom,
      contactNomFamille: devis.client.contactNomFamille,
      devisId: devis.id,
      documentGenereId: devis.documentGenereId,
      fichierPdfUrl: devis.fichierPdfUrl,
      aFormules: devis.offre !== null,
    });
    if (!relance.ok) return r("erreur", relance.erreur);

    const outboxId = await garerPourValidation({
      template: TEMPLATE_RELANCE_DEVIS,
      recipient: relance.destinataire,
      locale: "fr",
      payload: relance.payload,
      attachments: [...relance.attachments],
      sujet: relance.sujet,
      clientId: cid,
      entityType: ENTITE_DEVIS,
      entityId: devis.id,
      jobId: jobIdRelanceDevis(devis.id),
    });
    // Jamais d'envoi de repli : une relance non garée n'existe pas.
    if (outboxId === null) return r("erreur", ERREUR_GARAGE);

    // Le contrôle ci-dessus n'est pas atomique (aucun index unique) : après le garage, on
    // recompte. S'il y a plus d'un brouillon, le plus récent est refusé (jamais supprimé).
    const brouillons = await prisma.emailOutbox.findMany({
      where: {
        template: TEMPLATE_RELANCE_DEVIS,
        entityType: ENTITE_DEVIS,
        entityId: devis.id,
        statut: "a_valider",
      },
      select: { id: true, createdAt: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    if (brouillons.length > 1) {
      const surplus = brouillons.slice(1).map((b) => b.id);
      await prisma.emailOutbox.updateMany({
        where: { id: { in: surplus }, statut: "a_valider" },
        data: {
          statut: "refuse",
          refuseAt: new Date(),
          refuseMotif: "Doublon de relance (double clic) : un seul brouillon est conservé.",
        },
      });
      // Seul l'appel qui a garé le brouillon conservé journalise ; l'autre dit « prête ».
      if (outboxId !== brouillons[0]?.id) return r("message", MESSAGE_RELANCE_PRETE);
    }

    await logQualiopiActivity({
      action: "dossier-client.relance-devis.preparee",
      targetType: "Devis",
      targetId: devis.id,
      // Jamais d'URL ni d'adresse : seulement si un bouton naîtra à l'approbation.
      changes: { outboxId, numero: devis.numero, avecLien: relance.avecLien },
      session,
    });
    revalidatePath(adminPath("fr", `qualiopi/clients/${cid}`));
    return r("message", relance.avecLien ? MESSAGE_RELANCE_GAREE : MESSAGE_RELANCE_GAREE_SANS_LIEN);
  } catch (e) {
    if (estRedirection(e)) throw e;
    return r("erreur", messageAffichable(e));
  }
}

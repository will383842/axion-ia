/**
 * Alerte console d'un e-mail retenu AU DÉPART pour rebond dur — version sûre pour le worker.
 *
 * `signalerRetenue` (suppression.ts) ne peut pas être appelée par le worker d'e-mails : elle
 * importe `alertes-service`, qui tire `next-auth` / `next/headers` (garde de graphe
 * `email-worker.opposition.graphe-worker.spec.ts`). Ce module ne tire que la base, et écrit la
 * MÊME alerte (`email_retenu_rebond_dur`, cible = UUID dérivé de l'empreinte de l'adresse, la colonne est un UUID) : dédoublonnée par adresse, donc une
 * seule alerte même pour plusieurs envois. Ne lève jamais.
 */
import { prisma } from "@/lib/prisma";
import { redactEmail } from "@/lib/pii-redaction";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { cibleIdAlerteDepuisTexte } from "@/lib/alertes/cible-id";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";

export async function signalerRetenueRebondAuDepart(
  adresse: string,
  template: string,
): Promise<void> {
  console.error(
    `[email-suppression] envoi « ${template} » RETENU vers ${redactEmail(adresse)} : rebond_dur.`,
  );
  if (process.env["DATABASE_URL"]?.includes("stub.invalid") === true) return;
  try {
    const code = "email_retenu_rebond_dur";
    const empreinte = hashEmailForLookup(adresse);
    const cibleId = empreinte
      ? cibleIdAlerteDepuisEmpreinte(empreinte)
      : cibleIdAlerteDepuisTexte(adresse.trim().toLowerCase());
    const existante = await prisma.alerteSysteme.findFirst({
      where: { code, resolue: false, cibleId },
      select: { id: true },
    });
    if (existante) return;
    await prisma.alerteSysteme.create({
      data: {
        code,
        niveau: "important",
        titre: "Un envoi a été retenu : l'adresse a déjà rebondi définitivement",
        message:
          `« ${template} » n'est pas parti vers ${redactEmail(adresse)} : le serveur destinataire a déjà refusé ` +
          `cette adresse pour de bon. Corriger l'adresse dans la fiche concernée (client, stagiaire, ` +
          `candidat), puis ré-émettre l'envoi depuis son écran d'origine ; si l'adresse est correcte, ` +
          `lever le blocage depuis « E-mails envoyés ». Tant que rien n'est fait, cette personne ne ` +
          `recevra ni convocation, ni attestation, ni facture.`,
        cibleType: "EmailLog",
        cibleId,
        metadata: {} as never,
      },
    });
  } catch (e) {
    console.error(
      "[email-suppression] alerte console impossible (départ) :",
      e instanceof Error ? e.name : "erreur",
    );
  }
}

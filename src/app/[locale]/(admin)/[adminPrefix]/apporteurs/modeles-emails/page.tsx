// Modèles d'e-mails modifiables du réseau d'apporteurs (chantier Kbis, PR 5).
// Objet + texte de 8 e-mails (jamais ceux du compte bancaire). L'écriture est revérifiée
// côté serveur dans les Server Actions : cette garde ne fait qu'éviter un écran inutile.

import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  ModelesEmails,
  type ModeleAffiche,
} from "@/components/admin/apporteurs/modeles/ModelesEmails";
import { texteParDefaut } from "@/lib/email/templates/apporteur-demarrage";
import { renderEmailTemplate } from "@/lib/email/templates";
import { GABARITS_MODELES, lireModele } from "@/features/apporteurs-reseau/modeles-emails";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { libelleTemplateEmail } from "@/server/email/outbox-policy";
import { gardePage } from "@/server/auth/garde-page";
import type { EmailJobName } from "@/server/queue/types";

export const dynamic = "force-dynamic";

async function objetParDefaut(gabarit: string): Promise<string> {
  try {
    const r = await renderEmailTemplate(gabarit as EmailJobName, "fr", { ...PAYLOAD_EXEMPLE });
    return r.subject;
  } catch {
    return "";
  }
}

export default async function ModelesEmailsPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  const modeles: ModeleAffiche[] = await Promise.all(
    GABARITS_MODELES.map(async (gabarit) => {
      const enregistre = await lireModele(gabarit);
      return {
        gabarit,
        libelle: libelleTemplateEmail(gabarit),
        objetDefaut: await objetParDefaut(gabarit),
        texteDefaut: texteParDefaut(gabarit, { ...PAYLOAD_EXEMPLE }) ?? "",
        objet: enregistre?.objet ?? null,
        texte: enregistre?.texte ?? null,
        accepteLeBouton: gabarit === "apporteur-kbis-a-deposer",
      };
    }),
  );
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="Modèles d'e-mails"
        description="Réécrivez l'objet et le texte des e-mails envoyés aux apporteurs. Variables : {prenom}, et {lien} (le bouton, Kbis seulement). Le « Bonjour », la signature et le pied de page restent en place."
      />
      <ModelesEmails modeles={modeles} />
    </div>
  );
}

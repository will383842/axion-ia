// Modèles d'e-mails modifiables du réseau d'apporteurs (chantier Kbis, PR 5).
// Objet + texte de 8 e-mails (jamais ceux du compte bancaire). L'écriture est revérifiée
// côté serveur dans les Server Actions : cette garde ne fait qu'éviter un écran inutile.

import { AdminPageHeader } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import {
  ModelesEmails,
  type ModeleAffiche,
} from "@/components/admin/apporteurs/modeles/ModelesEmails";
import {
  VARIABLES_DU_GABARIT,
  texteParDefautEnVariables,
} from "@/lib/email/templates/apporteur-demarrage";
import { renderEmailTemplate } from "@/lib/email/templates";
import { GABARITS_MODELES, lireModele } from "@/features/apporteurs-reseau/modeles-emails";
import { PAYLOAD_EXEMPLE } from "@/server/email/apercu/payloads-exemple";
import { libelleTemplateEmail } from "@/server/email/outbox-policy";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";
import type { EmailJobName } from "@/server/queue/types";

export const dynamic = "force-dynamic";

/**
 * L'objet par défaut ÉCRIT EN VARIABLES : les clés que les objets lisent reçoivent leur variable,
 * jamais une valeur d'exemple (« Société Exemple » partirait sinon dans les vrais e-mails).
 */
async function objetParDefaut(gabarit: string): Promise<string> {
  try {
    const r = await renderEmailTemplate(gabarit as EmailJobName, "fr", {
      ...PAYLOAD_EXEMPLE,
      contactName: "{prenom}",
      entreprise: "{entreprise}",
      datePresentation: "{date}",
      personnePresentee: "{personne}",
      nomApporteur: "{apporteur}",
      motif: undefined,
      relance: undefined,
      rappel: undefined,
    });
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
  // Même droit que les actions (`contresigner`) : une garde d'écran plus large montrerait un
  // éditeur dont chaque bouton serait refusé.
  if (!peutEngager(acces.role, "contresigner")) {
    return <AccesRefuse motif="Réservé aux administrateurs." retourHref={`/fr/${adminPrefix}`} />;
  }
  const modeles: ModeleAffiche[] = await Promise.all(
    GABARITS_MODELES.map(async (gabarit) => {
      const enregistre = await lireModele(gabarit);
      return {
        gabarit,
        libelle: libelleTemplateEmail(gabarit),
        objetDefaut: await objetParDefaut(gabarit),
        texteDefaut: texteParDefautEnVariables(gabarit) ?? "",
        objet: enregistre?.objet ?? null,
        texte: enregistre?.texte ?? null,
        variables: [...VARIABLES_DU_GABARIT[gabarit]],
      };
    }),
  );
  return (
    <div className="flex flex-col gap-[var(--space-admin-5)]">
      <AdminPageHeader
        title="E-mails envoyés aux apporteurs et aux entreprises présentées"
        description="Réécrivez l'objet et le texte des e-mails envoyés aux apporteurs. Variables selon l'e-mail : {prenom}, {entreprise}, {date}, {motif}, {personne}, {apporteur}, et {lien} (le bouton, Kbis seulement). Elles sont remplacées à l'envoi par les vraies valeurs ; les relances (rappels du dossier, relance Kbis) gardent leur texte d'origine, et le mot personnel saisi à l'envoi s'ajoute après le texte. Le « Bonjour », la signature et le pied de page restent en place."
      />
      <ModelesEmails modeles={modeles} />
    </div>
  );
}

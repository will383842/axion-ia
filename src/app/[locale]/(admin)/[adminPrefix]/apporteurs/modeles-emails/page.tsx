// Modèles d'e-mails modifiables du réseau d'apporteurs (chantier Kbis, PR 5).
// Objet + texte de 8 e-mails (jamais ceux du compte bancaire). L'écriture est revérifiée
// côté serveur dans les Server Actions : cette garde ne fait qu'éviter un écran inutile.

import type { Metadata } from "next";
import { AdminPageHeader, AdminPageShell } from "@/components/admin/ui";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { Repli } from "@/components/admin/ui/console/Repli";
import { consoleDessinActif } from "@/features/apporteurs-reseau/design-v10/interrupteur-console-dessin";
import {
  ModelesEmails,
  type ModeleAffiche,
} from "@/components/admin/apporteurs/modeles/ModelesEmails";
import {
  VARIABLES_DU_GABARIT,
  texteParDefautEnVariables,
} from "@/lib/email/templates/apporteur-demarrage";
import {
  GABARITS_MODELES,
  lireModeleEnregistre,
  objetParDefaut,
} from "@/features/apporteurs-reseau/modeles-emails";
import { ModelesChangementAdresse } from "@/components/admin/apporteurs/modeles/ModelesChangementAdresse";
import { lireApercusChangementAdresse } from "@/features/apporteurs-reseau/modeles-changement-adresse";
import { libelleTemplateEmail } from "@/server/email/outbox-policy";
import { gardePage } from "@/server/auth/garde-page";
import { peutEngager } from "@/server/auth/habilitations";

export const metadata: Metadata = { title: "E-mails envoyés aux apporteurs | Axion-IA.com Admin" };

const AIDE =
  "Réécrivez l'objet et le texte des e-mails envoyés aux apporteurs. Variables selon l'e-mail : {prenom}, {entreprise}, {date}, {motif}, {personne}, {apporteur}, et {lien} (le bouton, Kbis seulement). Elles sont remplacées à l'envoi par les vraies valeurs ; les relances (rappels du dossier, relance Kbis) gardent leur texte d'origine, et le mot personnel saisi à l'envoi s'ajoute après le texte. Le « Bonjour », la signature et le pied de page restent en place. Les autres e-mails (virement, avenant, relevé…) ne se modifient pas ici.";

export const dynamic = "force-dynamic";

export default async function ModelesEmailsPage({
  params,
}: {
  params: Promise<{ adminPrefix: string }>;
}) {
  const { adminPrefix } = await params;
  const acces = await gardePage("apporteurs_ecriture", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  // Même droit que les actions (`contresigner`) : une garde d'écran plus large montrerait un
  // éditeur dont chaque bouton serait refusé.
  if (!peutEngager(acces.role, "contresigner")) {
    return <AccesRefuse motif="Réservé aux administrateurs." retourHref={`/fr/${adminPrefix}`} />;
  }
  const modeles: ModeleAffiche[] = await Promise.all(
    GABARITS_MODELES.map(async (gabarit) => {
      const enregistre = await lireModeleEnregistre(gabarit);
      return {
        gabarit,
        libelle: libelleTemplateEmail(gabarit),
        objetDefaut: await objetParDefaut(gabarit),
        texteDefaut: texteParDefautEnVariables(gabarit) ?? "",
        objet: enregistre?.modele.objet ?? null,
        texte: enregistre?.modele.texte ?? null,
        aRelire: enregistre?.aRelire ?? false,
        signalements: enregistre?.signalements ?? [],
        variables: [...VARIABLES_DU_GABARIT[gabarit]],
      };
    }),
  );
  // Les cinq e-mails du changement d'adresse : lisibles, jamais modifiables (aperçu sur charge d'exemple).
  const apercusChangementAdresse = await lireApercusChangementAdresse();
  const dessin = consoleDessinActif();
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="E-mails envoyés aux apporteurs et aux entreprises présentées"
        description={
          dessin ? "Réécrivez l'objet et le texte des e-mails envoyés aux apporteurs." : AIDE
        }
      />
      {dessin ? (
        <div className="mb-4">
          <Repli titre="Variables et limites">
            <p>{AIDE}</p>
          </Repli>
        </div>
      ) : null}
      <ModelesEmails modeles={modeles} {...(dessin ? { dessin } : {})} />
      {dessin ? (
        <div className="mt-4">
          <Repli titre="Changement d'adresse e-mail (texte fixe)">
            <ModelesChangementAdresse apercus={apercusChangementAdresse} />
          </Repli>
        </div>
      ) : (
        <ModelesChangementAdresse apercus={apercusChangementAdresse} />
      )}
    </AdminPageShell>
  );
}

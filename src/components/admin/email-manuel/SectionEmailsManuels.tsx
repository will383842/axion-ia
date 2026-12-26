// Bouton « Écrire un e-mail » et historique d'une fiche rendez-vous, apporteur, formateur ou
// stagiaire. Composant serveur. Interrupteur éteint ou rôle sans le droit : `null`, AUCUNE lecture.
// La fiche client a son propre montage (bouton par contact, onglet « E-mails ») ; la page d'une
// prestation écrit aux contacts du client et ne montre que les e-mails de cette prestation.

import { auth } from "@/auth";
import { emailManuelAllume } from "@/lib/email-manuel/interrupteur";
import { peutEngager } from "@/server/auth/habilitations";
import type { EntiteDestinataire } from "@/server/email-manuel/destinataires";

import { BoutonEnvoyerEmail } from "./BoutonEnvoyerEmail";
import { HistoriqueEmailsManuels } from "./HistoriqueEmailsManuels";

export async function SectionEmailsManuels({
  role,
  entiteType,
  entiteId,
}: {
  role: string | null | undefined;
  entiteType: Exclude<EntiteDestinataire, "Client" | "ClientContact">;
  entiteId: string;
}) {
  if (!emailManuelAllume() || !peutEngager(role, "ecrire_email_manuel")) return null;
  const session = await auth();
  return (
    <div className="my-[var(--space-admin-5)] flex flex-col items-start gap-[var(--space-admin-3)]">
      <BoutonEnvoyerEmail entiteType={entiteType} entiteId={entiteId} />
      <div className="w-full">
        {await HistoriqueEmailsManuels({
          entiteType,
          entiteId,
          acteurId: session?.user?.id ?? null,
        })}
      </div>
    </div>
  );
}

export async function SectionEmailsDuProjet({
  role,
  clientId,
  projetId,
}: {
  role: string | null | undefined;
  clientId: string;
  projetId: string;
}) {
  if (!emailManuelAllume() || !peutEngager(role, "ecrire_email_manuel")) return null;
  const session = await auth();
  return (
    <div className="my-[var(--space-admin-5)] flex flex-col items-start gap-[var(--space-admin-3)]">
      <BoutonEnvoyerEmail entiteType="Client" entiteId={clientId} projetId={projetId} />
      <div className="w-full">
        {await HistoriqueEmailsManuels({
          clientId,
          projetId,
          acteurId: session?.user?.id ?? null,
        })}
      </div>
    </div>
  );
}

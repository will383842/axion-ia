// Ce que l'apporteur verra, avant toute validation : la carte de son accueil, la page du
// règlement et l'e-mail d'annonce. Mêmes composants que l'espace (mode console, lecture seule),
// apporteur FICTIF. Composant serveur : rien n'est envoyé, rien n'est publié.

import { CorpsReglement } from "@/app/apporteur/dossier/[id]/[jeton]/challenge/CorpsReglement";
import { EncartChallengeConsole } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/ChallengeConsole";
import { LienInerte } from "@/app/apporteur/dossier/[id]/[jeton]/_vues/LienInerte";
import { preparerSrcDoc } from "@/components/admin/ui/LecteurEmail";
import { APPORTEUR_FICTIF } from "@/features/apporteurs-reseau/challenge-apercu";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import { ApercusOnglets } from "./ApercusOnglets";

export interface EmailApercu {
  objet: string;
  html: string;
}

export function ApercusApporteur({
  vue,
  reglement,
  email,
}: {
  vue: VueEncartChallenge;
  reglement: string;
  /** null = rendu impossible : le cadre le dit, rien d'autre ne change. */
  email: EmailApercu | null;
}): React.JSX.Element {
  return (
    <section
      aria-label="Aperçus pour l'apporteur"
      className="flex flex-col gap-[var(--space-admin-3)]"
    >
      <h2 className="font-semibold">
        Ce que verra l&apos;apporteur ({APPORTEUR_FICTIF.prenom}, exemple)
      </h2>
      <ApercusOnglets
        carte={<EncartChallengeConsole vue={vue} />}
        reglement={
          <CorpsReglement reglement={reglement}>
            <p className="mt-5 font-bold">
              <LienInerte texte="← Retour à mon espace" />
            </p>
          </CorpsReglement>
        }
        email={
          email ? (
            <div>
              <p className="mb-2 font-semibold">{email.objet}</p>
              <iframe
                title="Aperçu de l'e-mail d'annonce"
                sandbox=""
                referrerPolicy="no-referrer"
                loading="lazy"
                srcDoc={preparerSrcDoc(email.html, { liensInertes: true })}
                className="h-[640px] w-full rounded-lg border-0 bg-white"
              />
            </div>
          ) : (
            <p>Aperçu de l&apos;e-mail indisponible pour le moment.</p>
          )
        }
      />
    </section>
  );
}

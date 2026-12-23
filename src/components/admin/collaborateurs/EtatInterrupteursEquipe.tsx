// État des interrupteurs du chantier « pages des collaborateurs » — LECTURE SEULE.
// Composant serveur, aucun formulaire : l'allumage passe par l'écran « Interrupteurs » de la console apporteurs
// (super administrateur) ou par la commande du pilote (INT-1) ; cet état-ci ne l'écrit jamais.

import { prisma } from "@/lib/prisma";
import {
  LIBELLES_INTERRUPTEURS,
  lireInterrupteursEquipe,
  type CleEquipe,
} from "@/server/equipe/interrupteurs";

function jour(d: Date): string {
  return d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });
}
function heure(d: Date): string {
  return d.toLocaleTimeString("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function EtatInterrupteursEquipe({ cles }: { cles: readonly CleEquipe[] }) {
  const etats = await lireInterrupteursEquipe(cles);
  const ids = [...new Set(cles.map((c) => etats[c].modifiePar).filter((x): x is string => !!x))];
  let emails = new Map<string, string>();
  if (ids.length > 0) {
    try {
      const admins = await prisma.adminUser.findMany({
        where: { id: { in: ids } },
        select: { id: true, email: true },
      });
      emails = new Map(admins.map((a) => [a.id, a.email]));
    } catch {
      // Adresses indisponibles : l'état reste affiché sans auteur.
    }
  }

  return (
    <ul className="space-y-3">
      {cles.map((cle) => {
        const e = etats[cle];
        const l = LIBELLES_INTERRUPTEURS[cle];
        const auteur = e.modifiePar ? (emails.get(e.modifiePar) ?? null) : null;
        return (
          <li key={cle} data-cle={cle}>
            <p className="font-medium">{l.nom}</p>
            <p>
              {e.actif && e.depuis
                ? `Allumé depuis le ${jour(e.depuis)} à ${heure(e.depuis)}${auteur ? `, par ${auteur}` : ""}`
                : "Éteint"}
            </p>
            {e.modifieLe ? (
              <p className="text-sm">
                {`dernier changement le ${jour(e.modifieLe)}${auteur ? ` par ${auteur}` : ""}`}
              </p>
            ) : null}
            <p className="text-sm">{`Si on l'allume : ${l.allume}`}</p>
            <p className="text-sm">{`Éteint : ${l.eteint}`}</p>
          </li>
        );
      })}
    </ul>
  );
}

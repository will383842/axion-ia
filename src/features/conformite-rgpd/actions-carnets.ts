// Conformité RGPD (console) — « Effacer des carnets » : la personne qui demande l'effacement de ses
// données figure peut-être dans le carnet d'apporteurs (contrat, article 7.9.5).
//
// Deux temps : compter, puis effacer avec une case à cocher. Administrateurs seulement, revérifié ICI.
// Par téléphone, les fiches trouvées sont montrées (nom noté et entreprise) : seules les fiches cochées
// sont effacées. La réponse ne répète jamais les coordonnées des carnets, et le journal n'en garde rien.

"use server";

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";

import { auth } from "@/auth";
import {
  apporteursDontLeCarnetContient,
  fichesDuNumero,
} from "@/features/apporteurs-reseau/carnet/comptage";
import { effacerDesCarnets } from "@/features/apporteurs-reseau/carnet/console";
import { empreinteTelephone } from "@/features/apporteurs-reseau/ma-liste";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { peutEngager } from "@/server/auth/habilitations";

export type EtatEffacementCarnets =
  | {
      etape: "compte";
      /** Carnets où l'adresse e-mail figure : ces fiches-là partent toutes. */
      parAdresse: number;
      /** Fiches du numéro dont le nom répond : effacées seulement si elles sont cochées. */
      fiches: {
        id: string;
        prenom: string | null;
        nom: string;
        entreprise: string;
        /** Seule la copie transmise porte ce numéro : la fiche restera. */
        copieSeule?: true;
      }[];
      /** Fiches au même numéro sous un autre nom : jamais effacées. */
      autresNoms: number;
      email: string;
      telephone: string;
      nom: string;
    }
  | { etape: "efface"; nombre: number }
  | { etape: "refus"; erreur: string }
  | null;

const saisie = z.object({
  email: z.union([z.literal(""), z.string().trim().max(254).email()]),
  telephone: z.string().trim().max(40),
  nom: z.string().trim().max(100),
});

export async function carnetsDUnePersonneAction(
  _prev: EtatEffacementCarnets,
  fd: FormData,
): Promise<EtatEffacementCarnets> {
  const session = await auth();
  const user = session?.user as { id?: string; role?: string } | undefined;
  if (!user?.id) return { etape: "refus", erreur: "Session expirée : reconnectez-vous." };
  if (!peutEngager(user.role, "contresigner"))
    return { etape: "refus", erreur: "Geste réservé aux administrateurs." };
  const lu = saisie.safeParse({
    email: fd.get("email") ?? "",
    telephone: fd.get("telephone") ?? "",
    nom: fd.get("nom") ?? "",
  });
  if (!lu.success) return { etape: "refus", erreur: "Adresse ou numéro non reconnu." };
  const { email, telephone, nom } = lu.data;
  const phoneHash = telephone ? empreinteTelephone(telephone) : null;
  if (telephone && !phoneHash) return { etape: "refus", erreur: "Numéro non reconnu." };
  const emailHash = email ? hashEmailForLookup(email) : null;
  if (!emailHash && !phoneHash)
    return { etape: "refus", erreur: "Saisissez l'adresse e-mail ou le téléphone." };

  if (phoneHash && !nom)
    return { etape: "refus", erreur: "Avec un téléphone, saisissez aussi son nom." };
  const personne = { emailHash, phoneHash, nom };

  try {
    if (fd.get("effacer") !== "oui") {
      const parAdresse = (await apporteursDontLeCarnetContient({ emailHash })).length;
      const { fiches, autresNoms } = await fichesDuNumero(personne);
      return {
        etape: "compte",
        parAdresse,
        fiches: fiches.map(({ id, prenom, nom, entreprise, copieSeule }) => ({
          id,
          prenom,
          nom,
          entreprise,
          ...(copieSeule ? { copieSeule } : {}),
        })),
        autresNoms,
        email,
        telephone,
        nom,
      };
    }
    if (fd.get("confirme") !== "oui") return { etape: "refus", erreur: "Cochez la confirmation." };
    const fiches = fd.getAll("fiche").map(String);
    if (!emailHash && fiches.length === 0)
      return { etape: "refus", erreur: "Cochez au moins une fiche. Rien n'a été effacé." };
    return { etape: "efface", nombre: await effacerDesCarnets(user.id, { ...personne, fiches }) };
  } catch (e) {
    const nom = e instanceof Error ? e.name : "inconnue";
    Sentry.captureException(new Error(`carnets : geste en échec (${nom})`), {
      tags: { action: "effacer-des-carnets" },
    });
    return { etape: "refus", erreur: "Le geste a échoué. Réessayez (il se rejoue sans risque)." };
  }
}

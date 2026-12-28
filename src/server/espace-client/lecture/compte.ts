/**
 * Espace client (ADR 0086, lot L7) : la page « Mon compte ». La fiche et la personne connectée, rien
 * d'autre : ni les autres membres, ni l'existence d'un autre espace.
 */
import { prisma } from "@/lib/prisma";

import { lirePerimetre } from "./perimetre";
import type { LireMonCompte } from "./types";

interface AdresseLue {
  readonly adresse: string | null;
  readonly adresseRue: string | null;
  readonly adresseCodePostal: string | null;
  readonly adresseVille: string | null;
}

/** PURE. L'adresse structurée, sinon le champ libre, sur une ligne. */
export function adresseSurUneLigne(c: AdresseLue): string | null {
  const net = (s: string | null) => s?.replace(/\s+/g, " ").trim() ?? "";
  const ville = `${net(c.adresseCodePostal)} ${net(c.adresseVille)}`.trim();
  const structuree = [net(c.adresseRue), ville].filter((x) => x !== "").join(", ");
  return structuree || net(c.adresse) || null;
}

export const lireMonCompte: LireMonCompte = async (membre) => {
  if ((await lirePerimetre(membre.clientId)) === null) return null;
  const lu = await prisma.espaceClientMembre.findFirst({
    where: { id: membre.membreId, clientId: membre.clientId, retireLe: null },
    select: {
      emailHash: true,
      contact: {
        select: {
          adresses: { where: { effaceLe: null }, select: { email: true, emailHash: true } },
        },
      },
      client: {
        select: {
          raisonSociale: true,
          adresse: true,
          adresseRue: true,
          adresseCodePostal: true,
          adresseVille: true,
        },
      },
    },
  });
  // L'adresse INVITÉE, pas une autre de la personne : c'est elle qui ouvre l'accès.
  const invitee = lu?.contact.adresses.find((a) => a.emailHash === lu.emailHash);
  if (!lu || !invitee) return null;
  return {
    entreprise: lu.client.raisonSociale,
    adresse: adresseSurUneLigne(lu.client),
    personne: membre.personne,
    email: invitee.email,
    role: membre.role,
  };
};

// Historique des e-mails écrits à la main depuis la console, sur une fiche. Composant serveur :
// aucune adresse n'est affichée ni envoyée au navigateur (nom du destinataire, objet, statut et date
// seulement). Personne qui a demandé l'effacement, ou adresse effacée : nom, objet et motif masqués,
// pas de « Réessayer ». Vérification impossible : tout est masqué. L'empreinte et l'adresse chiffrée
// ne sont lues ici, côté serveur, que pour ce contrôle.
//
// Page d'une prestation : les seuls e-mails rattachés à cette prestation de ce client.
// Fiche client : lecture par fiche OU par contact de la fiche (une fusion déplace les contacts, pas
// les e-mails déjà écrits). Autres fiches : par (type, identifiant), jamais par une autre clé.

import { LIBELLE_STATUT_EMAIL, type EtatBrouillon } from "@/lib/email-manuel/composeur";
import {
  CONSIGNE_VERIFIER_ZEPTOMAIL,
  MOTIF_MANUEL_TROP_ANCIEN,
  PREFIXE_ISSUE_INCONNUE,
  estIssueInconnue,
} from "@/lib/email/reponse-manuelle-etat";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import {
  elargirAuxContacts,
  resoudreDestinataires,
  type EntiteDestinataire,
} from "@/server/email-manuel/destinataires";
import { effacementConstate } from "@/server/email-manuel/information";

import { ReessayerEmail } from "./ReessayerEmail";

const dateParis = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** Un nom ou un motif pourrait citer une adresse : elle ne s'affiche jamais ici. */
const sansAdresse = (texte: string): string =>
  texte.replace(/[^\s<>()"';,]+@[^\s<>()"';,]+/g, "(adresse masquée)");

/**
 * La fiche client (par ses contacts aussi), une prestation de ce client, ou une autre fiche (par son
 * type et son identifiant).
 */
type Fiche =
  | { readonly clientId: string; readonly projetId?: string }
  | { readonly entiteType: EntiteDestinataire; readonly entiteId: string };

async function lire(fiche: Fiche) {
  return prisma.emailManuel.findMany({
    where: {
      ...(!("clientId" in fiche)
        ? { entiteType: fiche.entiteType, entiteId: fiche.entiteId }
        : fiche.projetId !== undefined
          ? { projetId: fiche.projetId, clientId: fiche.clientId }
          : { OR: [{ clientId: fiche.clientId }, { contact: { clientId: fiche.clientId } }] }),
      statut: { not: "brouillon" },
    },
    // La date qui compte est celle de la mise en file : un vieux brouillon repris remonte.
    orderBy: [{ misEnFileLe: { sort: "desc", nulls: "last" } }, { creeLe: "desc" }],
    take: 50,
    select: {
      id: true,
      objet: true,
      statut: true,
      destinataireNom: true,
      ecritParId: true,
      ecritParNom: true,
      creeLe: true,
      misEnFileLe: true,
      envoyeLe: true,
      motif: true,
      contactId: true,
      entiteType: true,
      entiteId: true,
      destinataireHash: true,
      destinataireChiffre: true,
    },
  });
}

type Ligne = Awaited<ReturnType<typeof lire>>[number];

/** L'adresse de la ligne a-t-elle été effacée ? Illisible = oui (on masque). */
function adresseEffacee(l: Ligne): boolean {
  try {
    return hashEmailForLookup(decryptPii(l.destinataireChiffre)) !== l.destinataireHash;
  } catch {
    return true;
  }
}

const cleOrigine = (l: { readonly entiteType: string; readonly entiteId: string }): string =>
  `${l.entiteType}:${l.entiteId}`;

/**
 * Lignes sans contact : les adresses de la personne sont relues sur la fiche d'origine de l'e-mail,
 * qu'il soit montré là ou sur la fiche client. Une lecture par fiche, pas par ligne. `null` = fiche
 * effacée, introuvable, sans adresse ou vérification incomplète : masquer.
 */
async function empreintesDesOrigines(
  lignes: ReadonlyArray<Ligne>,
): Promise<ReadonlyMap<string, ReadonlyArray<string> | null>> {
  const origines = new Map(
    lignes.filter((l) => l.contactId === null).map((l) => [cleOrigine(l), l]),
  );
  return new Map(
    await Promise.all(
      [...origines].map(async ([cle, l]) => {
        const r = await resoudreDestinataires({
          entiteType: l.entiteType as EntiteDestinataire,
          entiteId: l.entiteId,
        });
        const empreintes = r.ok ? r.choix.flatMap((c) => c.empreintesDeLaPersonne) : null;
        return [cle, empreintes] as const;
      }),
    ),
  );
}

/** Les lignes à masquer. Ne lève jamais : lecture impossible ou incomplète = toutes. */
async function aMasquer(lignes: ReadonlyArray<Ligne>): Promise<ReadonlySet<string>> {
  const toutes = new Set(lignes.map((l) => l.id));
  if (lignes.length === 0) return toutes;
  try {
    const origines = await empreintesDesOrigines(lignes);
    const deLOrigine = (l: Ligne) => (l.contactId === null ? origines.get(cleOrigine(l)) : []);
    const contactIds = [...new Set(lignes.flatMap((l) => (l.contactId ? [l.contactId] : [])))];
    const [adresses, ecrits] = await Promise.all([
      prisma.clientContactAdresse.findMany({
        where: { contactId: { in: contactIds } },
        select: { contactId: true, emailHash: true },
      }),
      // Une adresse retirée de la fiche perd sa ligne : son empreinte ne reste que sur les e-mails
      // déjà écrits à ce contact, y compris au-delà des 50 affichés.
      prisma.emailManuel.findMany({
        where: { contactId: { in: contactIds } },
        select: { contactId: true, destinataireHash: true },
        distinct: ["contactId", "destinataireHash"],
      }),
    ]);
    const connues = lignes.map((l) => [
      ...new Set([
        l.destinataireHash,
        ...(deLOrigine(l) ?? []),
        ...adresses.filter((a) => a.contactId === l.contactId).map((a) => a.emailHash),
        ...ecrits
          .filter((e) => l.contactId !== null && e.contactId === l.contactId)
          .map((e) => e.destinataireHash),
      ]),
    ]);
    // Même portée que le composeur : les contacts qui partagent une adresse, de proche en proche.
    const elargies = await elargirAuxContacts(connues);
    if (elargies === null) return toutes;
    const empreintes = [...new Set(elargies.flat())];
    const [demandes, effacees] = await Promise.all([
      prisma.emailOpposition.findMany({
        where: { emailHash: { in: empreintes }, effacementDemandeLe: { not: null } },
        select: { emailHash: true },
      }),
      prisma.clientContactAdresse.findMany({
        where: { emailHash: { in: empreintes }, effaceLe: { not: null } },
        select: { emailHash: true },
      }),
    ]);
    const effacement = new Set([...demandes, ...effacees].map((d) => d.emailHash));
    // Même règle que le refus : effacement constaté sur un autre e-mail de la personne. Une lecture
    // par personne, pas par ligne.
    const lectures = new Map<string, Promise<boolean>>();
    const constate = (l: Ligne, i: number): Promise<boolean> => {
      const empreintesDeLaLigne = [...(elargies[i] ?? [])].sort();
      const cle = JSON.stringify([cleOrigine(l), l.contactId, empreintesDeLaLigne]);
      const lecture =
        lectures.get(cle) ??
        effacementConstate({
          empreintes: empreintesDeLaLigne,
          contactId: l.contactId,
          fiche: l,
        });
      lectures.set(cle, lecture);
      return lecture;
    };
    const masquees = await Promise.all(
      lignes.map(
        async (l, i) =>
          deLOrigine(l) === null ||
          adresseEffacee(l) ||
          (elargies[i] ?? []).some((e) => effacement.has(e)) ||
          (await constate(l, i)),
      ),
    );
    return new Set(lignes.filter((_l, i) => masquees[i]).map((l) => l.id));
  } catch (err) {
    console.error(
      "[email-manuel] historique : vérification d'effacement impossible :",
      err instanceof Error ? err.name : "erreur",
    );
    return toutes;
  }
}

export async function HistoriqueEmailsManuels({
  acteurId,
  ...fiche
}: Fiche & {
  /** Seul l'auteur peut relancer son e-mail (le serveur le vérifie aussi). */
  readonly acteurId: string | null;
}) {
  const lignes = await lire(fiche);
  const masquees = lignes.length > 0 ? await aMasquer(lignes) : new Set<string>();
  return (
    <section aria-labelledby="historique-emails-manuels" className="admin-carte">
      <h2 id="historique-emails-manuels" className="admin-carte-titre">
        E-mails écrits depuis la console
      </h2>
      {lignes.length === 0 ? (
        <p className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Aucun e-mail écrit depuis la console pour{" "}
          {"projetId" in fiche ? "cette prestation" : "cette fiche"}.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {lignes.map((l) => {
            const masque = masquees.has(l.id);
            const objet = masque
              ? "(objet masqué)"
              : l.objet === ""
                ? "(objet effacé)"
                : sansAdresse(l.objet);
            const nom = masque
              ? "Personne bloquée"
              : l.destinataireNom
                ? sansAdresse(l.destinataireNom)
                : "—";
            const incertain = l.statut !== "envoye" && estIssueInconnue(l.motif);
            return (
              <li key={l.id} className="text-[length:var(--text-admin-sm)]">
                <span className="font-medium">{objet}</span> · à {nom} ·{" "}
                {LIBELLE_STATUT_EMAIL[l.statut as EtatBrouillon] ?? l.statut} ·{" "}
                {dateParis.format(l.envoyeLe ?? l.misEnFileLe ?? l.creeLe)} · par{" "}
                {sansAdresse(l.ecritParNom)}
                {incertain ? (
                  <p className="text-[color:var(--color-admin-warning)]">
                    On ne sait pas si cet e-mail est parti.{" "}
                    {!masque && l.motif === MOTIF_MANUEL_TROP_ANCIEN
                      ? l.motif.slice(PREFIXE_ISSUE_INCONNUE.length)
                      : CONSIGNE_VERIFIER_ZEPTOMAIL}
                  </p>
                ) : !masque && (l.statut === "echec" || l.statut === "retenu") ? (
                  <span className="text-[color:var(--color-admin-fg-muted)]">
                    {" "}
                    ({sansAdresse(l.motif ?? "motif inconnu")})
                  </span>
                ) : null}
                {/* Monté pour toute ligne de l'auteur : la réponse reste lisible quand le statut change. */}
                {!masque && l.ecritParId === acteurId ? (
                  <ReessayerEmail
                    emailManuelId={l.id}
                    objet={objet}
                    possible={l.statut === "echec" && !incertain}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

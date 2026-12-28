// RETRAIT AUTOMATIQUE : une ligne ouverte quitte « À traiter » quand son message est rangé dans un dossier, ou
// quand son expéditeur, inconnu à l'enregistrement, a désormais une fiche. Rien n'est supprimé.
//
// Une ligne rouverte ou remise à traiter par un humain porte un `rangeMotif` (`MOTIF_REPRISE`) : elle n'est
// plus jamais reprise ici, quel que soit le motif.
//
// Boîtes dpo, handicap et accessibilite : une fiche créée ne dit pas que la demande est traitée (droit RGPD, handicap). Ces
// lignes ne sont retirées que si le message lui-même est rangé dans un dossier.

import { empreintesConnues } from "@/features/admin-emails/zoho-envoyes/personnes-connues";
import { PII_DECRYPT_PLACEHOLDER, decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import type { MotifRangement } from "./categories";
import { identifiantsRanges } from "./rapprochement";
import { CATEGORIE_SANS_TEXTE } from "./valeurs";

const TAILLE_LOT = 500;
const OUVERTE = { traiteLe: null, rangeLe: null, ecarteLe: null, rangeMotif: null } as const;

function adresseEnClair(chiffre: string): string | null {
  try {
    const clair = decryptPii(chiffre);
    return clair && clair !== PII_DECRYPT_PLACEHOLDER ? clair.trim() : null;
  } catch {
    return null; // illisible : le rapprochement se fait alors par l'empreinte seule
  }
}

export async function retirerLignesRangees(
  maintenant: Date,
): Promise<Record<MotifRangement, number>> {
  const retires: Record<MotifRangement, number> = { "message-range": 0, "fiche-creee": 0 };
  let apres: string | undefined;
  for (;;) {
    const lot = await prisma.emailNonRange.findMany({
      where: { ...OUVERTE, ...(apres ? { id: { gt: apres } } : {}) },
      select: {
        id: true,
        zohoMessageId: true,
        fromEmailHash: true,
        adresseChiffree: true,
        situation: true,
        categorie: true,
      },
      orderBy: { id: "asc" },
      take: TAILLE_LOT,
    });
    if (lot.length === 0) return retires;
    apres = lot[lot.length - 1]!.id;

    // Les conditions sont redites à l'écriture : un humain a pu agir entre-temps.
    const ranges = await identifiantsRanges(lot.map((l) => l.zohoMessageId));
    const parMessage = lot.filter((l) => ranges.has(l.zohoMessageId)).map((l) => l.id);
    if (parMessage.length > 0) {
      const r = await prisma.emailNonRange.updateMany({
        where: { ...OUVERTE, id: { in: parMessage } },
        data: { rangeLe: maintenant, rangeMotif: "message-range" satisfies MotifRangement },
      });
      retires["message-range"] += r.count;
    }

    const inconnus = lot.filter(
      (l) =>
        l.situation === "inconnu" &&
        l.categorie !== CATEGORIE_SANS_TEXTE &&
        !ranges.has(l.zohoMessageId),
    );
    const adresses = new Map<string, string>();
    for (const l of inconnus) {
      const a = adresses.has(l.fromEmailHash) ? null : adresseEnClair(l.adresseChiffree);
      if (a) adresses.set(l.fromEmailHash, a);
    }
    const connues = await empreintesConnues(
      inconnus.map((l) => l.fromEmailHash),
      adresses,
    );
    const parFiche = inconnus.filter((l) => connues.has(l.fromEmailHash)).map((l) => l.id);
    if (parFiche.length > 0) {
      const r = await prisma.emailNonRange.updateMany({
        where: { ...OUVERTE, situation: "inconnu", id: { in: parFiche } },
        data: { rangeLe: maintenant, rangeMotif: "fiche-creee" satisfies MotifRangement },
      });
      retires["fiche-creee"] += r.count;
    }
    if (lot.length < TAILLE_LOT) return retires;
  }
}

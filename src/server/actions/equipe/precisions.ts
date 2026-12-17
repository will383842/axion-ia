"use server";

/**
 * Écran « À valider » : « Demander des précisions » (B6b). Will coche des motifs (liste fermée), ajoute s'il veut
 * un mot, et peut dire « photo à refaire » dans le même geste : UN e-mail #4 part, la page revient en `en_apercu`
 * chez la personne. Jamais deux e-mails le même jour pour #3 + #4 (le second part le lendemain à 9 h, Paris).
 *
 * Règles communes : rôle administrateur revérifié AVANT toute lecture ; identifiant UUID ; fiche « a_valider »,
 * version de l'écran, fiche liée à un apporteur ; interrupteur « Ma page » v2 allumé.
 */
import { redirect } from "next/navigation";

import { maPageV2Active } from "@/features/apporteurs-reseau/interrupteur-ma-page-v2";
import { envoyerEmailPrecisionsPage } from "@/features/apporteurs-reseau/envois";
import {
  estMotifPrecision,
  texteMotifPrecision,
} from "@/features/apporteurs-reseau/page-equipe-precisions";
import {
  estMotifRefusPhoto,
  texteMotifRefusPhoto,
} from "@/features/apporteurs-reseau/page-equipe-regles";
import { validerTexteLibre } from "@/lib/email/templates/texte-libre-reseau";
import { idSchema } from "@/lib/equipe/console/schemas";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { exigerAdministrateur } from "@/server/equipe-garde";
import {
  delaiJusquaDemain9h,
  emailDejaEnfileAujourdhui,
  jourParisCompact,
} from "@/server/equipe/courriel-meme-jour";
import { marquerPhotoARefaire } from "@/server/equipe/photo-a-refaire";

const NOTE_MAX = 1000;
const PREFIXE_ADMIN = /^[A-Za-z0-9_-]{1,80}$/;

const txt = (fd: FormData, nom: string): string => {
  const v = fd.get(nom);
  return typeof v === "string" ? v.trim() : "";
};

export async function demanderPrecisionsAction(fd: FormData): Promise<void> {
  // 1. Rôle administrateur, avant toute lecture. Sans droit : aucun effet, aucune indication.
  let userId: string;
  try {
    userId = (await exigerAdministrateur()).userId;
  } catch {
    return;
  }
  const prefixe = txt(fd, "adminPrefix");
  if (!PREFIXE_ADMIN.test(prefixe)) return;
  const ecran = `/fr/${prefixe}/collaborateurs/a-valider`;
  const retour = (code: "ok" | "demain" | "erreur"): never =>
    redirect(`${ecran}?precisions=${code}&fiche=${encodeURIComponent(txt(fd, "id").slice(0, 40))}`);

  // 2. Entrées : motifs de la liste fermée (au moins un), mot facultatif, photo.
  const motifs = [
    ...new Set(fd.getAll("motifs").filter((v): v is string => typeof v === "string")),
  ];
  if (motifs.length === 0 || !motifs.every(estMotifPrecision)) return retour("erreur");
  const note = txt(fd, "note");
  let texteLibre: string | undefined;
  if (note !== "") {
    const v = validerTexteLibre(note);
    if (!v.ok || !v.texte || v.texte.length > NOTE_MAX) return retour("erreur");
    texteLibre = v.texte;
  }
  const photo = txt(fd, "photo") || "garder";
  if (photo !== "garder" && !estMotifRefusPhoto(photo)) return retour("erreur");
  const id = idSchema.safeParse(txt(fd, "id"));
  const version = txt(fd, "version");
  if (!id.success || Number.isNaN(Date.parse(version))) return retour("erreur");

  // 3. Fiche « à valider », version de l'écran, liée à un apporteur, interrupteur allumé.
  if (!(await maPageV2Active())) return retour("erreur");
  const m = await prisma.teamMember.findUnique({ where: { id: id.data } });
  if (
    !m ||
    m.status !== "a_valider" ||
    m.erasureRequestedAt ||
    !m.apporteurReseauId ||
    m.updatedAt.toISOString() !== new Date(version).toISOString()
  ) {
    return retour("erreur");
  }
  const apporteurId = m.apporteurReseauId;
  const photoARefaire = photo !== "garder";
  if (photoARefaire && !(m.photoKind === "reelle" && m.photoUrl256)) return retour("erreur");

  // 4. Effets. La photo d'abord (même transaction que le bouton existant, sans e-mail #3), puis la fiche.
  if (photoARefaire && !(await marquerPhotoARefaire(m, photo, userId))) return retour("erreur");
  const r = await prisma.teamMember.updateMany({
    where: { id: m.id, status: "a_valider", erasureRequestedAt: null },
    data: { status: "en_apercu" },
  });
  if (r.count !== 1) return retour("erreur");
  await prisma.teamMemberEvent.create({
    data: {
      memberId: m.id,
      action: "precisions_demandees",
      actor: userId,
      details: { motifs, note: texteLibre ?? "", photo },
    },
  });

  // 5. UN e-mail #4. Un #3 déjà enfilé aujourd'hui : celui-ci part demain à 9 h (Paris).
  const demain = await emailDejaEnfileAujourdhui(apporteurId, "apporteur-photo-a-refaire");
  try {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { email: true },
    });
    const adresse = a ? (decryptPii(a.email)?.trim() ?? "") : "";
    if (adresse) {
      await envoyerEmailPrecisionsPage({
        apporteurId,
        destinataire: adresse,
        prenom: m.firstName,
        motifs: motifs.map(texteMotifPrecision),
        ...(texteLibre ? { texteLibre } : {}),
        ...(photoARefaire ? { photoMotif: texteMotifRefusPhoto(photo) } : {}),
        jobId: `apporteur-page-precisions-${apporteurId}-${jourParisCompact()}-${m.updatedAt.getTime()}`,
        ...(demain ? { delaiMs: delaiJusquaDemain9h() } : {}),
      });
    }
  } catch {
    // La décision est prise : un échec d'envoi ne la défait pas (le journal d'envoi le montre).
  }
  return retour(demain ? "demain" : "ok");
}

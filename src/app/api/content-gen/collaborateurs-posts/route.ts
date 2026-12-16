/**
 * `POST /api/content-gen/collaborateurs-posts` — le Studio dit au site où en sont les posts de
 * chaque page de collaborateur (à valider, programmé, paru, retiré…).
 *
 * Même signature HMAC que `collaborateurs-pages` (`controlerEntree`, secret
 * `GUIDES_RESEAU_HMAC_SECRET`, aucune nouvelle variable), contrôlée AVANT toute lecture ; l'interrupteur
 * `equipe.etat_posts_studio` (éteint par défaut) est lu juste après (le `drapeau` de
 * `controlerEntree` est synchrone). Corps JSON plafonné à 64 000 octets, validé par Zod strict.
 *
 * Idempotent : une ligne par `cleStudio`, un état ne recule jamais. Jamais de texte de post, jamais
 * un nom en journal ; 400 = corps invalide (ne pas renvoyer), 503 = à renvoyer plus tard.
 */
import type { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";
import { cleStudio as deriverCle } from "@/server/content-gen/pages-collaborateurs/liste-studio";
import {
  corpsEtatPostsSchema,
  transitionAdmise,
  type EtatPost,
  type PostRecu,
} from "@/server/content-gen/pages-collaborateurs/etat-posts";
import { secretsOppositionsReseau } from "@/server/guides-reseau/config";
import { controlerEntree } from "@/server/videos/entree";
import { refus, reponseJson } from "@/server/videos/reponse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LIMITE_MEMBRES = 5000;

/** Écrit un post ; rend `true` si une ligne a été créée ou mise à jour, `false` si ignoré. */
async function enregistrer(post: PostRecu, memberId: string): Promise<boolean> {
  const champs: {
    reseau: string;
    etat: string;
    majLe: Date;
    prevuLe?: Date;
    publieLe?: Date;
    lienPublic?: string;
  } = { reseau: post.reseau, etat: post.etat, majLe: new Date() };
  if (post.prevuLe !== undefined) champs.prevuLe = new Date(post.prevuLe);
  if (post.publieLe !== undefined) champs.publieLe = new Date(post.publieLe);
  if (post.lienPublic !== undefined) champs.lienPublic = post.lienPublic;
  const existant = await prisma.teamPagePost.findUnique({
    where: { cleStudio: post.cleStudio },
    select: { memberId: true, etat: true },
  });
  if (existant === null) {
    try {
      await prisma.teamPagePost.create({
        data: { memberId, cleStudio: post.cleStudio, ...champs },
      });
      return true;
    } catch (e) {
      // Course : un envoi identique vient de créer la ligne. On la relit au passage suivant.
      if ((e as { code?: string }).code === "P2002") return false;
      throw e;
    }
  }
  if (existant.memberId !== memberId) return false;
  if (!transitionAdmise(existant.etat as EtatPost, post.etat)) return false;
  // Écriture conditionnée à l'état lu : deux envois simultanés ne peuvent pas faire reculer l'état.
  const { count } = await prisma.teamPagePost.updateMany({
    where: { cleStudio: post.cleStudio, etat: existant.etat },
    data: champs,
  });
  return count > 0;
}

export async function POST(req: NextRequest): Promise<Response> {
  const entree = await controlerEntree(req, {
    methode: "POST",
    chemin: "/api/content-gen/collaborateurs-posts",
    drapeau: () => true,
    secrets: () => secretsOppositionsReseau(),
    prefixeDebit: "internal:collaborateurs-posts",
    corpsMaxOctets: 64_000,
  });
  if (!entree.ok) return entree.reponse;

  if (!(await interrupteurEquipeActif(CLES_EQUIPE.etatPostsStudio))) {
    return refus(503, "reception_eteinte");
  }

  let json: unknown;
  try {
    json = JSON.parse(entree.corps.toString("utf8"));
  } catch {
    return refus(400, "corps_invalide");
  }
  const lu = corpsEtatPostsSchema.safeParse(json);
  if (!lu.success) return refus(400, "corps_invalide");

  try {
    const membres = await prisma.teamMember.findMany({
      where: { apporteurReseauId: { not: null } },
      select: { id: true },
      take: LIMITE_MEMBRES,
    });
    const parCle = new Map(membres.map((m) => [deriverCle(m.id), m.id]));

    let recu = 0;
    let ignores = 0;
    for (const post of lu.data.posts) {
      const memberId = parCle.get(post.cle);
      if (memberId === undefined) {
        ignores++;
        continue;
      }
      if (await enregistrer(post, memberId)) recu++;
      else ignores++;
    }
    return reponseJson(200, { recu, ignores });
  } catch {
    // Rien d'autre que l'événement fixe : ni nom, ni message d'erreur, ni secret.
    console.error(JSON.stringify({ event: "collaborateurs_posts", erreur: "ecriture_impossible" }));
    return refus(503, "ecriture_impossible");
  }
}

/**
 * Une question tirée d'un article n'est publique que si cet article est en ligne. Condition de LECTURE :
 * retirer ou archiver l'article cache ses questions, le republier les remet, rien n'est écrit ni
 * supprimé en base. Une question sans article (écrite à la main) n'est pas concernée.
 */
import type { Prisma } from "../../../prisma/generated/client";

export const FAQ_ARTICLE_EN_LIGNE: Prisma.FAQWhereInput = {
  OR: [{ parentArticleId: null }, { parentArticle: { is: { status: "published" } } }],
};

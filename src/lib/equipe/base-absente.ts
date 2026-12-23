/**
 * La base est-elle ABSENTE (et non vide) ? Vrai pendant la construction de l'image sur GitHub Actions :
 * `DATABASE_URL` y vaut l'adresse factice « stub.invalid » (ADR 0026) et le client Prisma factice répond `[]` à
 * toute lecture. Ce n'est pas « aucune fiche publiée », c'est « on ne sait pas ».
 *
 * Module sans aucun import : `collaborateurs.ts`, `provisoire-lecture.ts` et `carte-source.ts` le lisent tous les
 * trois sans créer de boucle.
 */
export function baseAbsente(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") ?? false;
}

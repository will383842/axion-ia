/**
 * Espace client : « page introuvable », les mêmes mots pour la page d'une prestation et pour une pièce. La page
 * d'une pièce est un document HTML fixe (une route ne rend pas de composant) : aucune donnée n'y entre, elle est
 * donc la même quelle que soit la demande.
 */
import { CHEMIN_ESPACE_CLIENT } from "../routes";

export const INTROUVABLE = {
  titre: "Page introuvable",
  phrase: "Ce que vous cherchez n’est pas disponible dans votre espace.",
  retour: "Revenir à l’accueil de l’espace",
} as const;

/**
 * Les réponses d'une pièce n'admettent ni feuille de style, ni image, ni formulaire. Les couleurs de la
 * charte passent donc par des attributs HTML, et le retour par un lien.
 */
export const HTML_PIECE_INTROUVABLE = `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${INTROUVABLE.titre}</title>
</head>
<body bgcolor="#faf8f3" text="#2a2520" link="#faf8f3" vlink="#faf8f3" alink="#faf8f3">
<font face="Manrope, system-ui, sans-serif">
<p><b>Axion-IA.com · Espace client</b></p>
<hr color="#e8e0d4">
<br>
<h1 align="center">${INTROUVABLE.titre}</h1>
<p align="center">${INTROUVABLE.phrase}</p>
<br>
<table align="center" cellpadding="18" cellspacing="0" border="0">
<tr><td align="center" bgcolor="#b23f16"><a href="${CHEMIN_ESPACE_CLIENT}"><font size="4"><b>${INTROUVABLE.retour}</b></font></a></td></tr>
</table>
</font>
</body>
</html>
`;

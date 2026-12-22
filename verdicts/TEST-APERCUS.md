# TEST-APERCUS

FAIT — PR n° 4471 (prête, label prioritaire).

- 30 passes de file-des-apercus.spec.ts : 30 succès. eslint et prettier verts.
- Cause : vrai défaut d'ordre dans rendreApercuReduit. L'appelant abandonné lisait le cache mémoire avant de tester son signal ; si l'autre appelant avait fini entre-temps, il recevait le fichier au lieu de null.
- Correctif : tester le signal avant la lecture du cache (rendu.ts, 2 lignes). Test inchangé.

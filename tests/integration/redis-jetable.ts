// À importer EN PREMIER (effet de bord). Le passage de nuit donne `redis://stub.invalid` aux essais,
// et le Redis jetable du job dans `ESSAIS_REDIS_URL` : les essais qui mesurent une file ou une
// limite de débit s'en servent. Variable absente (poste local) : `REDIS_URL` reste inchangée.
if (process.env.ESSAIS_REDIS_URL) process.env.REDIS_URL = process.env.ESSAIS_REDIS_URL;

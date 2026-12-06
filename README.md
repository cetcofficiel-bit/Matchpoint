# Matchpoint

Site de fans gratuit et sans but lucratif qui regroupe la scène e-sport Valorant : matchs en direct, à venir et résultats, toutes régions.

## Comment ça marche

```
PandaScore (API)  →  collecteur GitHub Actions (toutes les 15 min)  →  Supabase  →  site (GitHub Pages)
```

- `collector/sync.mjs` : récupère les matchs sur PandaScore et les envoie à Supabase via la fonction `mp_ingest`, protégée par un jeton.
- `.github/workflows/sync.yml` : lance le collecteur toutes les 15 minutes (et à la demande depuis l'onglet Actions).
- `index.html` + `assets/` : le site, sans build ni dépendance. Il ne lit que Supabase, jamais les sources directement.

## Base de données (projet Supabase `valo-team`)

Les tables sont préfixées `mp_` pour ne pas se mélanger avec l'appli d'équipe :

| Objet | Rôle |
|---|---|
| `mp_matches` | un match par ligne, lecture publique |
| `mp_sync_runs` | historique des synchros (7 jours), privé |
| `mp_secrets` | jeton du collecteur, privé |
| `mp_ingest()` | seule porte d'écriture, exige le jeton |
| `mp_last_sync()` | heure de la dernière synchro, affichée sur le site |

## Mise en route

1. Créer un compte gratuit sur [PandaScore](https://app.pandascore.co/signup) et copier le jeton d'API.
2. Dans le dépôt GitHub : **Settings > Secrets and variables > Actions > New repository secret**
   - `PANDASCORE_TOKEN` : le jeton PandaScore
   - `MP_SYNC_TOKEN` : le jeton du collecteur
3. **Actions > Synchro des matchs > Run workflow** avec `past_pages` à 10 pour remplir l'historique la première fois.
4. **Settings > Pages** : source « Deploy from a branch », branche `main`, dossier `/ (root)`.

À savoir : GitHub met en pause les tâches planifiées d'un dépôt public après 60 jours sans commit. Un simple commit les relance.

## Mentions

Matchpoint a été créé dans le cadre de la politique « Legal Jibber Jabber » de Riot Games, en utilisant des éléments appartenant à Riot Games. Riot Games ne soutient ni ne sponsorise ce projet. Données de matchs fournies par PandaScore.

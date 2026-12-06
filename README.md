# Matchpoint

Site de fans gratuit et sans but lucratif qui regroupe la scène e-sport Valorant : matchs en direct, à venir et résultats, toutes régions.

## Comment ça marche

```
Liquipedia (API wiki) + PandaScore (logos, streams)  →  collecteur GitHub Actions (1 fois/heure)  →  Supabase  →  site (GitHub Pages)
```

- `collector/liquipedia.mjs` : lit tous les matchs (à venir, en cours, terminés récemment, toutes compétitions) en **une seule** requête à l'API wiki de Liquipedia, sans clé. On respecte leurs règles : User-Agent qui identifie le projet, gzip, une requête par heure (la limite est d'une toutes les 30 s).
- `collector/entities.mjs` + `collector/wikitext.mjs` : fiches compétitions (infos, équipes, effectifs), équipes (infobox, histoire) et joueurs (infobox, biographie), lues par lots de 50 pages (une requête toutes les 2,1 s, 60 requêtes max par passage).
- `collector/palmares.mjs` : vainqueurs et finalistes des compétitions Tier S/A/B, année par année.
- `collector/probe.mjs` : outil de développement (structure des pages Liquipedia), lancé à la main depuis Actions.
- `collector/pandascore.mjs` : optionnel, ajoute logos d'équipes et liens de stream.
- `collector/sync.mjs` : assemble le tout et l'envoie à Supabase via `mp_ingest`, protégée par un jeton.
- `.github/workflows/sync.yml` : lance le collecteur une fois par heure (et à la demande depuis l'onglet Actions).
- `index.html` + `assets/` : le site, sans build ni dépendance. Il ne lit que Supabase, jamais les sources directement.

## Base de données (projet Supabase `valo-team`)

Les tables sont préfixées `mp_` pour ne pas se mélanger avec l'appli d'équipe :

| Objet | Rôle |
|---|---|
| `mp_matches` | un match par ligne, lecture publique |
| `mp_tournaments` | compétitions : niveau, région, dates, cashprize, présentation |
| `mp_teams`, `mp_players` | fiches équipes et joueurs |
| `mp_participations` | équipe × compétition : effectif, staff, résultat (1er / 2e) |
| `mp_team_stats` | vue : bilan, % victoires, maps, forme |
| `mp_sync_runs` | historique des synchros (7 jours), privé |
| `mp_secrets` | jeton du collecteur, privé |
| `mp_ingest()` | seule porte d'écriture, exige le jeton |
| `mp_last_sync()` | heure de la dernière synchro, affichée sur le site |

## Mise en route

1. Dans le dépôt GitHub : **Settings > Secrets and variables > Actions > New repository secret**
   - `MP_SYNC_TOKEN` : le jeton du collecteur (obligatoire)
   - `PANDASCORE_TOKEN` : jeton PandaScore gratuit (optionnel, pour les logos et streams)
2. **Actions > Synchro des matchs > Run workflow** pour lancer une première synchro.
4. **Settings > Pages** : source « Deploy from a branch », branche `main`, dossier `/ (root)`.

À savoir : GitHub met en pause les tâches planifiées d'un dépôt public après 60 jours sans commit. Un simple commit les relance.

## Mentions

Matchpoint a été créé dans le cadre de la politique « Legal Jibber Jabber » de Riot Games, en utilisant des éléments appartenant à Riot Games. Riot Games ne soutient ni ne sponsorise ce projet. Matchs issus de Liquipedia (CC BY-SA 3.0), logos et streams fournis par PandaScore.

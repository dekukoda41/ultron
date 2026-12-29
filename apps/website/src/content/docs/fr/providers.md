---
title: Fournisseurs et modèles
description: Configurez les fournisseurs d'IA, validez les connexions, découvrez les modèles dynamiquement et gardez le traitement des documents en local lorsque c'est nécessaire.
---

ULTRON fonctionne avec le fournisseur d'IA et le modèle de votre choix. Le gestionnaire de fournisseurs de l'application de bureau et la CLI partagent la même configuration dans `config.yaml` ; les identifiants sont stockés séparément dans un fichier `.env` privé situé à côté (mode `0600` sous Unix) et ne sont jamais écrits dans la configuration principale ni dans les journaux.

## Fournisseurs pris en charge

| Fournisseur | Protocole | Racine API par défaut | Variable d'identifiant | Découverte des modèles |
|---|---|---|---|---|
| OpenAI | API OpenAI Responses | `https://api.openai.com/v1` | `OPENAI_API_KEY` | `GET /models` |
| Anthropic | API Anthropic Messages | `https://api.anthropic.com/v1` | `ANTHROPIC_API_KEY` | `GET /models` |
| Google Gemini | API Gemini `generateContent` | `https://generativelanguage.googleapis.com/v1beta` | `GEMINI_API_KEY` | `GET /models` |
| xAI | API compatible OpenAI | `https://api.x.ai/v1` | `XAI_API_KEY` | `GET /language-models`, avec repli sur `/models` |
| Ollama | API Ollama locale | `http://localhost:11434` | Jeton Bearer facultatif | `GET /api/tags` |

Chaque fournisseur a son propre format de requête, son en-tête d'authentification et la structure de sa liste de modèles. Une URL de base personnalisée peut être utilisée pour des proxies ou des points de terminaison auto-hébergés parlant le même protocole ; xAI et Ollama acceptent une clé facultative.

## Configuration dans l'application de bureau

Ouvrez **Paramètres → Traitement** (ou l'assistant de première configuration) et utilisez le gestionnaire de fournisseurs :

1. Choisissez le mode de confidentialité **Cloud** ou **Hors ligne**.
2. Choisissez un fournisseur et saisissez sa clé API. Les clés enregistrées ne sont plus jamais affichées ; saisissez une nouvelle clé uniquement pour la remplacer ou changer de fournisseur.
3. Ajustez éventuellement l'URL de base. La découverte des modèles est relancée lorsque le point de terminaison change.
4. Choisissez un modèle dans la liste découverte ou saisissez un identifiant de modèle manuellement. Le sélecteur filtre par identifiant et libellé de modèle, indique la capacité de vision lorsque le fournisseur la signale et prend en charge la navigation au clavier.
5. Sélectionnez **Tester la connexion** pour valider l'identifiant et le modèle. Un test réussi actualise la liste des modèles.
6. Enregistrez les paramètres. Les combinaisons non valides sont validées avant l'écriture de `config.yaml` et de `.env`.

Les modèles sont découverts dynamiquement chaque fois que l'API du fournisseur le permet. La découverte est mise en cache pendant cinq minutes par fournisseur, point de terminaison, mode de confidentialité et révision des identifiants, et se déclenche automatiquement pour Ollama local et pour un fournisseur disposant d'une clé enregistrée. La découverte indique également le point de terminaison exact interrogé et propose une action de nouvelle tentative après une erreur.

## Configuration depuis la CLI

```bash
# Cloud provider, key read from the environment (recommended)
ultron setup --provider anthropic --api-key-env ANTHROPIC_API_KEY \
  --company "Northwind Trading"

# Check the current configuration
ultron setup --check -o json

# Offline mode with a local Ollama model
ultron setup --offline --ollama-model gemma4 --company "Northwind Trading"
```

`ultron --help` et `ultron setup --help` listent tous les fournisseurs et options. Dans les workflows d'agents, lisez les clés via `--api-key-env` ou `--api-key-stdin` ; ne les placez jamais sur la ligne de commande.

## Test et vérification de la connexion

- **Test de connexion** : envoie une petite requête structurée en utilisant le fournisseur, le modèle, l'URL de base, la clé, le mode de confidentialité, la température et les paramètres de nouvelle tentative sélectionnés. Il valide l'ensemble du trajet requête/réponse, et pas seulement l'accessibilité du port, puis indique le modèle et la latence.
- La requête de test contient une instruction fixe (`ULTRON connection test. Return empty values for every field.`) et aucun contenu de document. Elle peut compter comme un appel à l'API du fournisseur.
- Le test utilise un délai d'expiration de 45 secondes et désactive les nouvelles tentatives afin qu'un point de terminaison injoignable échoue rapidement.
- Pour Ollama, démarrez d'abord le serveur (`ollama serve`) et téléchargez le modèle (`ollama pull <model>`).

## Traitement hors ligne et local

`privacy: offline` (ou `--offline` pour une exécution CLI) garde chaque requête sur votre machine ou votre réseau local :

- Seul un point de terminaison Ollama local ou LAN est accepté ; les fournisseurs cloud, les décideurs distants, les proxies et les redirections sont rejetés au lieu d'un repli silencieux.
- Les modèles d'OCR locaux peuvent être téléchargés une fois en ligne ou importés sur des machines isolées.
- Le gestionnaire de fournisseurs bascule sur Ollama lorsque vous choisissez Hors ligne et rétablit votre fournisseur cloud précédent lorsque vous revenez en arrière.

Consultez [Guide → Mode hors ligne](../guide/#mode-hors-ligne) pour la liste complète des étapes et le [dossier d'exemples](https://github.com/dekukoda41/ultron/tree/main/examples) pour des recettes de configuration prêtes à l'emploi.

## Identifiants et confidentialité

- Les clés API sont écrites uniquement dans `.env` via `config_edit::write_env` ; `config.yaml` stocke une référence `${VARIABLE}`.
- Les identifiants ne sont jamais journalisés, imprimés dans les diagnostics ni inclus dans les métadonnées PDF.
- Le texte des documents, et les images de pages uniquement lorsque la lecture locale est insuffisante, sont envoyés au fournisseur sélectionné. Utilisez le mode hors ligne lorsque les documents ne doivent pas quitter la machine.
- Les clés composées uniquement d'espaces sont rejetées. Changer de fournisseur efface les remplacements de modèle et d'URL de base du fournisseur précédent et pointe la configuration vers la variable de clé par défaut du nouveau fournisseur.

## Dépannage

| Symptôme | À vérifier |
|---|---|
| Erreur `auth` | La clé est présente, active et autorisée à appeler le modèle sélectionné ; vérifiez la console du fournisseur pour la facturation ou les limites de dépenses. |
| `rate_limited` / `quota` | Attendez la fin de la fenêtre de limite du fournisseur ou vérifiez le quota/la facturation. L'en-tête Retry-After est respecté lorsque le fournisseur l'envoie. |
| Erreur de connexion ou délai d'expiration | L'URL de base est joignable, le proxy/le pare-feu autorise l'hôte et Ollama fonctionne localement. |
| La liste de modèles est vide ou la découverte renvoie 404 | La racine de l'API ou l'URL de base personnalisée n'expose peut-être pas de point de terminaison de liste de modèles. Saisissez un identifiant de modèle manuellement ou rétablissez l'URL par défaut du fournisseur. |
| Modèle introuvable lors de la génération | Le fournisseur a peut-être retiré ou renommé le modèle. Actualisez la découverte et choisissez un modèle actuel. |
| Le mode hors ligne rejette le fournisseur | Le mode hors ligne n'autorise qu'un point de terminaison Ollama local/LAN. Changez de fournisseur ou quittez le mode hors ligne. |
| La vision n'est pas utilisée | Le modèle sélectionné doit être multimodal. ULTRON se replie sur l'extraction de texte seule ou sur l'OCR local lorsque la vision n'est pas disponible. |

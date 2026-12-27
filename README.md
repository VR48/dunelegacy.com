# Dune Legacy Website & Metaserver

Official website and multiplayer metaserver for Dune Legacy.

## 🚀 Quick Deploy

```bash
cd deploy && ./create-droplet.sh      # Creates metaserver VM
./setup-github-actions.sh              # Enables auto-deploy
# Then update DNS in GoDaddy with the droplet IP
```

**Full guide:** [DEPLOYMENT.md](DEPLOYMENT.md)

---

## 📡 Live URLs

- Website: https://dunelegacy.com
- Metaserver API: http://metaserver.dunelegacy.com/metaserver.php
- Status Page: https://dunelegacy.com/metaserver/

---

## 🔄 Daily Usage

```bash
# Edit code
vim metaserver/metaserver.php

# Deploy (automatic!)
git push origin main
```

Both website and metaserver are staged and auto-deployed on push through a
restricted account. The production web root is not a Git checkout.

### Menu and languages

- The menu, footer links and language selector come from `scripts/site_navigation.py`. Edit its `GROUPS`
  or `LANGUAGES`, run it, and commit the pages it rewrites.
- Edit only the English pages. Each deploy builds the translated editions (`/ru/`, `/ko/`, `/fr/`, `/de/`,
  `/es/`, `/zh/`) from them with `deploy/build_languages.py` and the catalogues in `deploy/<code>.json`.
  Text without a translation stays English.
- After changing a page or adding release notes, run `python3 deploy/build_languages.py website --lang ru --missing`
  (or without `--lang` for all languages) to list what still needs translation. Built language folders under
  `website/` are not committed.
- Text that page scripts write (tables, dates, messages) is translated in `website/js/<code>.js`.

---

## 📂 Structure

```
dunelegacy.com/
├── website/          # Static site (dunelegacy.com)
├── metaserver/       # PHP API (metaserver.dunelegacy.com)
├── deploy/           # Deployment scripts
└── .github/          # Auto-deploy workflows
```

---

## 📖 Documentation

**Everything you need:** [DEPLOYMENT.md](DEPLOYMENT.md)

Covers:
- Quick setup (5 min)
- Detailed deployment
- Troubleshooting
- Architecture
- Daily usage

---

## 💰 Cost

$6-9/month (App Platform + Droplet)

---

## 📝 License

GPL-2.0+ (same as main game)


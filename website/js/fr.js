// The French edition only (deploy/build_languages.py loads this first). The page scripts write English
// text; this puts it into French as it appears. Text without a translation stays English.
(() => {
'use strict';

// Dates and numbers in French, whatever locale a page script asks for.
for (const type of [Date, Number]) {
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
        const format = type.prototype[name];
        if (Object.hasOwn(type.prototype, name)) type.prototype[name] = function (_locale, options) { return format.call(this, 'fr', options); };
    }
}

const EXACT = {
    // Leaderboards
    'All': 'Tous', 'All houses': 'Toutes les maisons', 'House': 'Maison', 'Atreides': 'Atréides', 'Harkonnen': 'Harkonnen', 'Ordos': 'Ordos',
    'Fremen': 'Fremen', 'Sardaukar': 'Sardaukar', 'Mercenary': 'Mercenaires', 'Rebels': 'Rebelles',
    'Player': 'Joueur', 'Players': 'Joueurs', 'Highest mission': 'Plus haute mission', 'Win time': 'Temps de victoire', 'Missions won': 'Missions gagnées',
    'Enemies': 'Ennemis', 'Date': 'Date', 'Version': 'Version', 'Final mission': 'Mission finale',
    'Browser': 'Navigateur', 'Desktop': 'Ordinateur', 'Web': 'Web', 'Mixed': 'Mixte', 'Unknown': 'Inconnu',
    'Refreshes hourly': 'Mis à jour chaque heure', 'Refreshes daily': 'Mis à jour chaque jour', 'Refreshes every five minutes': 'Mis à jour toutes les cinq minutes',
    'Hourly update delayed': 'Mise à jour horaire retardée', 'Daily update delayed': 'Mise à jour quotidienne retardée', 'Update delayed': 'Mise à jour retardée',
    'Updated hourly': 'Mis à jour chaque heure',
    'Leaderboard data is temporarily unavailable. Please try again shortly.': 'Le classement est temporairement indisponible. Veuillez réessayer dans un instant.',
    'Update delayed. Showing the last available leaderboard.': 'Mise à jour retardée. Affichage du dernier classement disponible.',
    'All assistant AIs': 'Toutes les IA assistantes', 'All versions': 'Toutes les versions', 'Qualifying wins': 'Victoires validées', 'Fastest win': 'Victoire la plus rapide', 'Median win time': 'Temps médian de victoire',
    'In-game time (excludes pauses)': 'Temps en jeu (hors pauses)', 'Solo vs AI assisted': 'Solo et avec assistance IA', 'Solo vs AI support': 'Solo et avec soutien IA', 'Solo': 'Solo', 'AI assist': 'Assistance IA', 'AI support': 'Soutien IA',
    'No matching wins': 'Aucune victoire correspondante', 'Adjust filters to view entries': 'Ajustez les filtres pour afficher les résultats',
    'No vanilla Level 9 victories match the selected filters yet.': 'Aucune victoire au niveau 9 Vanilla ne correspond encore aux filtres sélectionnés.',
    'Units built': 'Unités construites', 'Units dest.': 'Unités détr.', 'Units lost': 'Unités perdues', 'Bldgs dest.': 'Bât. détr.', 'Bldgs lost': 'Bât. perdus',
    'Spice': 'Épice', 'Enemy spice': 'Épice ennemie', 'Enemy units': 'Unités ennemies', 'Reworked': 'Remanié',
    'Vanilla Campaign Level 9 leaderboard ranked by win time': 'Classement du niveau 9 de la campagne Vanilla par temps de victoire',
    'Rank by win time': 'Rang par temps de victoire', 'Player display name': 'Nom affiché du joueur', 'In-game time taken to win (excludes pauses)': 'Temps en jeu pour gagner (hors pauses)',
    'Player house and scenario': 'Maison du joueur et scénario', 'Enemy QuantBot difficulty and opponent count': 'Difficulté de QuantBot et nombre d’adversaires',
    'AI sharing control of the player’s house': 'IA partageant le contrôle de la maison du joueur', 'AI sharing control of the human player’s house': 'IA partageant le contrôle de la maison du joueur humain',
    'Units produced by player': 'Unités produites par le joueur', 'Enemy units destroyed by player': 'Unités ennemies détruites par le joueur', 'Player units lost': 'Unités perdues par le joueur',
    'Enemy structures destroyed by player': 'Bâtiments ennemis détruits par le joueur', 'Player structures lost': 'Bâtiments perdus par le joueur', 'Spice harvested by player': 'Épice récoltée par le joueur',
    'Total spice harvested by all enemy houses': 'Total d’épice récoltée par toutes les maisons ennemies', 'Total units produced by all enemy houses': 'Total d’unités produites par toutes les maisons ennemies',
    'Match date (UTC)': 'Date de la partie (UTC)', 'Game version': 'Version du jeu',
    // Popular maps
    'Total plays': 'Total des parties', 'Multiplayer plays': 'Parties multijoueurs', 'Single-player plays': 'Parties solo', 'Distinct players': 'Joueurs distincts', 'Custom maps played': 'Cartes perso jouées',
    'Most played map': 'Carte la plus jouée', 'Most players': 'Plus grand nombre de joueurs', 'Matching current filter': 'Selon le filtre actuel', 'No matching maps': 'Aucune carte correspondante',
    'Map': 'Carte', 'Multiplayer': 'Multijoueur', 'Single-player': 'Solo', 'Top mod': 'Mod principal', 'Last played': 'Dernière partie', 'Custom': 'Personnalisé',
    'All time': 'Depuis le début', 'Last 90 days': '90 derniers jours', 'Last 30 days': '30 derniers jours', 'Last 24 hours': 'Dernières 24 heures',
    'Identified human players (all time)': 'Joueurs humains identifiés (depuis le début)', 'Identified human players (last 90 days)': 'Joueurs humains identifiés (90 derniers jours)', 'Identified human players (last 30 days)': 'Joueurs humains identifiés (30 derniers jours)',
    'No custom maps match the selected filters.': 'Aucune carte personnalisée ne correspond aux filtres sélectionnés.', 'Popular custom maps ranked by plays and players': 'Cartes personnalisées populaires classées par parties et joueurs',
    'Custom map stats are temporarily unavailable. Please try again shortly.': 'Les statistiques des cartes personnalisées sont temporairement indisponibles. Veuillez réessayer dans un instant.',
    // Download statistics
    'Unavailable': 'Indisponible', 'Not tracked': 'Non suivi', 'Incomplete': 'Incomplet', 'Monthly download history is being collected.': 'L’historique mensuel des téléchargements est en cours de collecte.',
    'Download statistics are temporarily unavailable. Please try again later.': 'Les statistiques de téléchargement sont temporairement indisponibles. Veuillez réessayer plus tard.',
    // Usage statistics
    'Recorded sessions': 'Sessions enregistrées', 'All platforms': 'Toutes les plateformes', 'Platform unknown': 'Plateforme inconnue', 'Excluded from platform shares': 'Exclues des parts par plateforme',
    'Players since tracking began': 'Joueurs depuis le début du suivi', 'Distinct identified players, all time': 'Joueurs identifiés distincts, depuis le début', 'iPhone & iPad': 'iPhone et iPad',
    'see note below': 'voir note ci-dessous', 'latest 12 months shown.': '12 derniers mois affichés.',
    'Hourly sessions': 'Sessions par heure', 'Daily sessions': 'Sessions par jour', 'Hourly players': 'Joueurs par heure', 'Daily players': 'Joueurs par jour',
    'Hour (UTC)': 'Heure (UTC)', 'Day (UTC)': 'Jour (UTC)', 'Month (UTC)': 'Mois (UTC)', 'Total': 'Total', 'Sessions': 'Sessions', 'Without an identified player': 'Sans joueur identifié', 'No activity recorded.': 'Aucune activité enregistrée.',
    'Mode': 'Mode', 'Mod': 'Mod', 'Level': 'Niveau', 'Campaign level': 'Niveau de campagne', 'Campaign level on Easy': 'Niveau de campagne en Facile', 'DuneCity mission': 'Mission DuneCity', 'Opponent difficulty': 'Difficulté de l’adversaire',
    'Country': 'Pays', 'Countries': 'Pays', 'Share of games': 'Part des parties', 'Top country by games': 'Pays en tête par parties', 'Top country by players': 'Pays en tête par joueurs', 'Players and games by country': 'Joueurs et parties par pays', 'No identified players yet': 'Aucun joueur identifié pour l’instant', 'Country tracking has not recorded any games yet.': 'Le suivi par pays n’a encore enregistré aucune partie.',
    'Campaign': 'Campagne', 'Custom single-player': 'Solo personnalisé', 'DuneCity Campaign': 'Campagne DuneCity', 'Network multiplayer': 'Multijoueur réseau', 'Skirmish': 'Escarmouche', 'Other modes': 'Autres modes',
    'Share of players': 'Part des joueurs', 'Modes played': 'Modes joués', 'Mods played': 'Mods joués', 'Games per player': 'Parties par joueur',
    'Games': 'Parties', 'Quit': 'Abandons', 'Quit within 1 min': 'Quittées en < 1 min', 'Played 3+ times': 'Jouées 3+ fois', 'Came back another day': 'Revenus un autre jour', 'Went on to next': 'Passés au suivant',
    'Typical finished game': 'Durée typique terminée', 'Verdict': 'Verdict', 'Average': 'Moyen', 'Too few games': 'Trop peu de parties', '▲ Liked': '▲ Apprécié', '▼ Disliked': '▼ Peu apprécié', '◆ Mixed': '◆ Mitigé',
    'players come back on other days': 'les joueurs reviennent d’autres jours', 'players play it 3+ times': 'les joueurs y jouent 3 fois ou plus', 'fewer quits': 'moins d’abandons', 'more players go on to the next': 'plus de joueurs passent à la suite',
    'many quit within a minute': 'beaucoup quittent dès la première minute', 'more quits': 'plus d’abandons', 'players rarely come back': 'les joueurs reviennent rarement', 'few players go on to the next': 'peu de joueurs passent à la suite',
    'Nothing stands out as liked in this period.': 'Rien ne se démarque comme particulièrement apprécié sur cette période.', 'Nothing stands out as disliked in this period.': 'Rien ne se démarque comme peu apprécié sur cette période.',
    'Win rate': 'Taux de victoire', 'Lost': 'Défaites', 'Won': 'Victoires', 'Tries': 'Essais', 'Games played to a defeat': 'Parties jouées jusqu’à la défaite', 'Players who won': 'Joueurs ayant gagné',
    'Mission': 'Mission', 'Starts': 'Lancements', 'Early exit': 'Sortie rapide', 'No end report': 'Sans rapport de fin', 'Mission starts in this view': 'Missions lancées sur cette période',
    'Games per hour': 'Parties par heure', 'Games per day': 'Parties par jour', 'Players per hour': 'Joueurs par heure', 'Players per day': 'Joueurs par jour',
    'Opponent': 'Adversaire', 'Assistance': 'Assistance', 'Difficulty': 'Difficulté', 'Teammate': 'Coéquipier', 'Platform': 'Plateforme', 'Other AI': 'Autre IA', 'Classic AI': 'IA classique', 'Campaign AI': 'IA de campagne', 'Support AI': 'IA de soutien',
    'AI sharing the human’s house': 'IA partageant la maison du joueur', 'Regular AI sharing control': 'IA standard partageant le contrôle', 'AI ally in another house': 'IA alliée dans une autre maison',
    'Finished': 'Terminée', 'Human win': 'Victoire humaine', 'Human loss': 'Défaite humaine', 'Platform / mode': 'Plateforme / mode', 'Measured': 'Mesurées', 'Median': 'Médiane', 'Longest': 'Plus longue', 'Longest result': 'Résultat de la plus longue',
    'Finished / unclassified': 'Terminée / non classée', 'Level-1 starts': 'Lancements niveau 1', 'Exits ≤60s': 'Sorties ≤60 s', 'Share of starts': 'Part des lancements', 'DuneCity Campaign missions': 'Missions de la campagne DuneCity', 'City builder': 'Gestion de cité',
    'Started (UTC)': 'Début (UTC)', 'Newest first': 'Plus récentes d’abord', 'Recorded multiplayer games': 'Parties multijoueurs enregistrées',
    'Game history is temporarily unavailable. Please try again shortly.': 'L’historique des parties est temporairement indisponible. Veuillez réessayer dans un instant.', 'Game history is not available on this server yet.': 'L’historique des parties n’est pas encore disponible sur ce serveur.',
    'No games on this page.': 'Aucune partie sur cette page.', 'No multiplayer games with two or more human players have been recorded yet.': 'Aucune partie multijoueur avec deux joueurs humains ou plus n’a encore été enregistrée.',
    'Update delayed. Showing the last available statistics.': 'Mise à jour retardée. Affichage des dernières statistiques disponibles.', 'Statistics are temporarily unavailable. Please try again shortly.': 'Les statistiques sont temporairement indisponibles. Veuillez réessayer dans un instant.',
    'Multiplayer history below lists games with at least two recorded human players.': 'L’historique multijoueur ci-dessous liste les parties comptant au moins deux joueurs humains enregistrés.',
    'Statistics cover games reported to the metaserver.': 'Les statistiques couvrent les parties signalées au métaserveur.',
    // Support page
    'Bronze': 'Bronze', 'Silver': 'Argent', 'Gold': 'Or', 'Small': 'Petit', 'Large': 'Grand', 'Copied': 'Copié', 'Opening PayPal…': 'Ouverture de PayPal…', 'Checking the transaction…': 'Vérification de la transaction…',
    'Could not reach dunelegacy.com…': 'Impossible de joindre dunelegacy.com…', 'Something went wrong. Please try again.': 'Une erreur est survenue. Veuillez réessayer.', 'Donations are temporarily unavailable.': 'Les dons sont temporairement indisponibles.',
    'Paste the transaction hash: 0x followed by 64 characters.': 'Collez le hash de la transaction : 0x suivi de 64 caractères.', 'Be the first': 'Soyez le premier', 'No sponsored features yet.': 'Aucune fonctionnalité parrainée pour l’instant.',
    'PayPal has not confirmed this payment yet. Your entry appears automatically once it does.': 'PayPal n’a pas encore confirmé ce paiement. Votre entrée apparaîtra automatiquement dès confirmation.',
    'Your payment is confirmed. The GitHub issue for your feature will be created within a few minutes and listed below.': 'Votre paiement est confirmé. Le ticket GitHub pour votre fonctionnalité sera créé d’ici quelques minutes et listé ci-dessous.',
    'Your sponsored feature is now': 'Votre fonctionnalité parrainée est maintenant',
    // Dune Bench
    'Self-reported': 'Auto-déclaré', 'Run by us': 'Exécuté par nos soins', 'Maps': 'Cartes', 'Subscription': 'Abonnement', 'No fee': 'Gratuit', 'Not recorded': 'Non enregistré', 'No wins': 'Aucune victoire', 'Win / Loss / Draw': 'Victoires / Défaites / Nuls',
    'QuantBot W / L / D': 'QuantBot V / D / N', 'Game': 'Partie', 'Pending': 'En attente', 'Reply failed': 'Échec de réponse', 'Human-assisted': 'Assisté par un humain', 'Learns between games': 'Apprend entre les parties',
    'Results unavailable': 'Résultats indisponibles', 'No model has played this tier yet.': 'Aucun modèle n’a encore joué ce palier.', 'Seat routes': 'Modes de participation', 'All against Atreides': 'Tous contre les Atréides', 'Method': 'Méthode',
    'development builds': 'versions de développement', 'pre-release runs': 'séries pré-version', 'small samples.': 'petits échantillons.', 'observer': 'observateur', 'human seat': 'place du joueur', 'Pre-release core': 'Noyau pré-version', 'no model runs yet': 'aucune partie de modèle encore', 'reply failed': 'échec de réponse',
    'ranked by earliest win, then draw, then longest survival.': 'classés par victoire la plus rapide, puis match nul, puis survie la plus longue.',
};

const number = text => Number(text.replace(/\s/g, '').replace(',', '.'));
const plural = new Intl.PluralRules('fr');
const PEOPLE = ['joueur', 'joueurs'], GAMES = ['partie', 'parties'], WINS = ['victoire', 'victoires'], SESSIONS = ['session', 'sessions'], MAPS = ['carte', 'cartes'];
/** "5 parties": the count with the form of the word that goes with it. */
function many(count, forms) {
    return count + ' ' + forms[plural.select(number(count)) === 'one' ? 0 : 1];
}
const PLATFORM = { browser: 'navigateur', desktop: 'ordinateur', android: 'Android', 'iphone & ipad': 'iPhone et iPad', unknown: 'inconnu', total: 'total' };
const platforms = text => text.replace(/browser|desktop|android|iphone & ipad|unknown/g, name => PLATFORM[name]);
const PER = { hour: 'par heure', day: 'par jour', month: 'par mois', hourly: 'par heure', daily: 'par jour', monthly: 'par mois' };
const lower = text => { const found = translate(text[0].toUpperCase() + text.slice(1)); return found[0].toLowerCase() + found.slice(1); };

const N = '([\\d\\s.,]+)';
const RULES = [
    // Leaderboards
    [`Top ${N} of ${N} players with a mission win`, (a, b) => `Top ${a} sur ${many(b, PEOPLE)} avec une victoire`],
    [`${N} players? with a mission win`, a => `${many(a, PEOPLE)} avec une victoire`],
    ['Mission (\\d+)', a => `Mission ${a}`],
    ['No matching players for (.+) as (\\w+) with the selected filters yet\\.', (a, b) => `Aucun joueur pour ${translate(a)} avec la maison ${translate(b)} ne correspond encore aux filtres sélectionnés.`],
    ['No matching players for (.+) with the selected filters yet\\.', a => `Aucun joueur pour ${translate(a)} ne correspond encore aux filtres sélectionnés.`],
    ['Nobody has won a mission of (.+) as (\\w+) yet\\.', (a, b) => `Personne n’a encore gagné de mission dans ${translate(a)} avec la maison ${translate(b)}.`],
    ['Nobody has won a mission of (.+) yet\\.', a => `Personne n’a encore gagné de mission dans ${translate(a)}.`],
    ['Original 16 missions \\((.+)\\)', a => `16 missions d’origine (${a})`],
    ['Original 16 missions \\((.+?)\\) (\\d+)', (a, b) => `16 missions d’origine (${a}) ${b}`],
    ['(.+) leaderboard by highest mission won, then win time', a => `Classement ${translate(a)} : par plus haute mission gagnée, puis par temps`],
    ['last updated (.+)', a => `dernière mise à jour : ${a}`],
    ['Last (?:successful update|updated): (.+)', a => `Dernière mise à jour : ${a}`],
    ['tracking since (.+)', a => `suivi depuis ${a}`],
    [`${N} distinct players?`, a => many(a, ['joueur distinct', 'joueurs distincts'])],
    [`${N} solo`, a => `${a} en solo`], [`${N} with same-house AI`, a => `${a} avec IA dans la même maison`],
    [`${N} recorded vanilla wins`, a => many(a, ['victoire Vanilla enregistrée', 'victoires Vanilla enregistrées'])],
    [`Showing ${N} of ${N} recorded vanilla wins`, (a, b) => `Affichage de ${a} sur ${many(b, ['victoire Vanilla enregistrée', 'victoires Vanilla enregistrées'])}`],
    ['Real elapsed time: (.+)', a => `Temps réel écoulé : ${a}`], ['Scenario: (.+)', a => `Scénario : ${a}`], ['Reworked campaign scenario \\((.+)\\)', a => `Scénario de campagne remanié (${a})`],
    [`${N} (\\w+) enemy houses defeated`, (a, b) => `${many(a, ['maison ennemie vaincue', 'maisons ennemies vaincues'])} (${b})`], [`Buildings built: ${N}`, a => `Bâtiments construits : ${a}`], [`Enemy buildings built: ${N}`, a => `Bâtiments ennemis construits : ${a}`],
    ['([A-Z][a-z]+) \\((Brutal|Hard|Medium)\\)', (a, b) => `${translate(a)} (${b})`],
    // Popular maps
    [`${N} single-player`, a => `${a} en solo`], [`${N} multiplayer`, a => `${a} en multijoueur`], [`Top ${N} shown below`, a => `Les ${a} premières ci-dessous`],
    [`Top ${N} of ${N} custom maps`, (a, b) => `Top ${a} sur ${many(b, ['carte personnalisée', 'cartes personnalisées'])}`],
    [`${N} (?:matching )?multiplayer (?:custom )?maps?`, a => `${many(a, MAPS)} multijoueur`], [`${N} (?:matching )?single-player (?:custom )?maps?`, a => `${many(a, MAPS)} solo`],
    [`${N} (?:matching |custom )maps?`, a => many(a, MAPS)],
    // Downloads
    [`Last ${N} hours`, a => many(a, ['dernière heure', 'dernières heures'])], [`Last ${N} minutes`, a => many(a, ['dernière minute', 'dernières minutes'])], ['Since (.+)', a => `Depuis ${a}`],
    [`${N} recorded GitHub downloads?`, a => many(a, ['téléchargement GitHub enregistré', 'téléchargements GitHub enregistrés'])], [`${N} TestFlight installs?`, a => many(a, ['installation TestFlight', 'installations TestFlight'])],
    ['Recorded totals: (.+)', a => `Totaux enregistrés : ${a}`], ['(.+); GitHub history unavailable', a => `${a} ; historique GitHub indisponible`],
    // Usage: sessions and players
    ['Updating', () => 'Mise à jour'], ['showing statistics from (.+)', a => `statistiques au ${a}`],
    ['Identified in (.+) of sessions', a => `Identifiés dans ${a} des sessions`], ['(.+%) of identified sessions', a => `${a} des sessions identifiées`],
    ['Recorded sessions within this view, grouped by (\\w+)\\.?', a => `Sessions enregistrées sur cette vue, ${PER[a]}.`], ['Distinct identified players within this view, grouped by (\\w+)\\.?', a => `Joueurs identifiés distincts sur cette vue, ${PER[a]}.`],
    ['View exact (\\w+) (sessions|players)', (a, b) => `Voir les chiffres exacts : ${b === 'players' ? 'joueurs' : 'sessions'} ${PER[a]}`],
    ['(Hourly|Daily) (sessions|players) over time', (a, b) => `${b === 'players' ? 'Joueurs' : 'Sessions'} ${PER[a.toLowerCase()]} dans le temps`],
    [`${N} (sessions|players)( so far)?`, (a, b, c) => many(a, b === 'players' ? PEOPLE : SESSIONS) + (c ? ' jusqu’ici' : '')],
    [`Projected ~${N} for the full (hour|day) \\((.+)% elapsed\\)`, (a, b, c) => `Projection ~${a} pour ${b === 'hour' ? 'l’heure complète' : 'la journée complète'} (${c} % écoulés)`],
    [`${N} of ${N} sessions unidentified`, (a, b) => `${a} sur ${many(b, SESSIONS)} sans joueur identifié`],
    [`(\\d{4}-[\\d-]+(?:[ T][\\d:]+)?): ${N} (sessions|players); (.+?)(?:; ${N} of ${N} sessions without an identified player)?`,
        (day, a, b, rest, c, d) => `${day} : ${many(a, b === 'players' ? PEOPLE : SESSIONS)} ; ${platforms(rest)}` + (c ? ` ; ${c} sur ${many(d, SESSIONS)} sans joueur identifié` : '')],
    [`${N} of ${N} sessions in this view have no identified player and are left out of player counts\\. Players by platform: (.+?)\\.(?: ${N} players counted by anonymous installation ID\\.)?`,
        (a, b, rest, c) => `${a} sur ${many(b, SESSIONS)} dans cette vue n’ont pas de joueur identifié et sont exclues du décompte des joueurs. Joueurs par plateforme : ${rest.split(' · ').map(x => x.replace(/^(Browser|Desktop|iPhone & iPad)/, translate)).join(' · ')}.` + (c ? ` ${many(c, ['joueur compté', 'joueurs comptés'])} par identifiant d’installation anonyme.` : '')],
    [`${N} single-player sessions`, a => many(a, ['session solo', 'sessions solo'])], [`${N} network multiplayer sessions\\.`, a => `${many(a, ['session multijoueur réseau', 'sessions multijoueur réseau'])}.`],
    ['Browser/desktop identification available from (.+?); Android and iPhone/iPad from engine (.+?)\\. Android app (.+?) and earlier \\(engine (.+?)\\) report as Desktop\\. Older or unmarked clients remain unknown\\.',
        (a, b, c, d) => `L’identification navigateur/ordinateur est disponible à partir de ${a} ; Android et iPhone/iPad depuis le moteur ${b}. L’application Android ${c} et antérieures (moteur ${d}) sont comptées comme Ordinateur. Les clients plus anciens ou non marqués restent inconnus.`],
    [`${N} identified players in this view\\. A player counts once in every mode and mod they played, so rows add up to more than the total\\. Games per player uses games with an identified player\\.`,
        a => `${many(a, ['joueur identifié', 'joueurs identifiés'])} dans cette vue. Un joueur est compté une fois dans chaque mode et mod auquel il a joué, donc la somme des lignes dépasse le total. « Parties par joueur » ne prend en compte que les parties avec un joueur identifié.`],
    ['Tracking began (.+?)\\. (Statistics cover .+?\\.) (Multiplayer history .+)', (a, b, c) => `Début du suivi : ${a}. ${translate(b)} ${translate(c)}`],
    [`${N} other combinations`, a => many(a, ['autre combinaison', 'autres combinaisons'])],
    ['(.+) by platform', a => `${translate(a)} par plateforme`], ['Rank (.+) by (.+) sessions', (a, b) => `Classer par sessions (${PLATFORM[b] || b})`],
    ['Sort countries by (.+)', a => `Trier les pays par : ${PLATFORM[a] || lower(a)}`],
    ['Located in (.+) of games', a => `Localisation connue pour ${a} des parties`],
    ['(.+%) of located games', a => `${a} des parties localisées`],
    [`Show all ${N} countries`, a => `Afficher les ${a} pays`],
    [`Show top ${N} countries`, a => `Afficher le top ${a} des pays`],
    ['Country data starts on (.+?)\\. All games in this view have a recorded country\\.', a => `Les données par pays commencent le ${a}. Toutes les parties de cette vue ont un pays enregistré.`],
    [`Country data starts on (.+?)\\. ${N} earlier or unlocated games in this view have no recorded country\\.`, (a, b) => `Les données par pays commencent le ${a}. ${many(b, ['partie antérieure ou non localisée dans cette vue n’a', 'parties antérieures ou non localisées dans cette vue n’ont'])} pas de pays enregistré.`],
    [`${N} players?`, a => many(a, PEOPLE)],
    ['Players by (.+)', a => `Joueurs par ${lower(a)}`], ['(.+) (engagement|wins)', (a, b) => `${translate(a)} : ${b === 'wins' ? 'victoires' : 'engagement'}`],
    ['(.+) ↓', a => `${translate(a)} ↓`],
    // Usage: likes and wins
    ['(?:Campaign l|L)evel (\\d+)', a => `Niveau ${a}`],
    ['(.+) \\((mode|mod|map|campaign level|dunecity mission)\\): (.+)', (a, b, c) => `${translate(a)} (${lower(b)}) : ${c.split(', ').map(translate).join(', ')}`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players played the same row 3\\+ times and (.+?) came back on another day\\.',
        (a, b, c, d) => `Sur l’ensemble de ce tableau : ${a} des parties avec rapport de fin ont été quittées, dont ${b} en moins d’une minute ; ${c} des joueurs ont joué la même entrée 3 fois ou plus et ${d} sont revenus un autre jour.`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players went on to the next one\\.',
        (a, b, c) => `Sur l’ensemble de ce tableau : ${a} des parties avec rapport de fin ont été quittées, dont ${b} en moins d’une minute ; ${c} des joueurs sont passés à la suite.`],
    [`${N} wins in ${N} tries`, (a, b) => `${many(a, WINS)} en ${many(b, ['essai', 'essais'])}`], ['Quit after (\\d+)\\+ min(?:utes)?', a => `Abandon après ${a}+ min`], ['Left in first (\\d+) min', a => `Sortie dans les ${a} premières min`],
    ['(.+%) of tries', a => `${a} des essais`], [`${N} of ${N} identified players with a try`, (a, b) => `${a} sur ${many(b, ['joueur identifié', 'joueurs identifiés'])} ayant essayé`], [`${N} of ${N}`, (a, b) => `${a} sur ${b}`],
    [`(?:${N} games from version (\\S+) onward in this view, the first on (.+?)\\. |No games from version (\\S+) onward in this view\\. )${N} games from earlier versions are left out\\. ${N} counted games have no end report and ${N} finished without a human result; neither is a try\\.`,
        (a, v, day, none, old, open, rest) => (a ? `${many(a, GAMES)} à partir de la version ${v} dans cette vue, la première le ${day}. ` : `Aucune partie à partir de la version ${none} dans cette vue. `) + `${many(old, ['partie de versions antérieures est exclue', 'parties de versions antérieures sont exclues'])}. ${many(open, ['partie comptée n’a', 'parties comptées n’ont'])} pas de rapport de fin et ${many(rest, ['s’est terminée', 'se sont terminées'])} sans résultat humain ; aucune ne compte comme essai.`],
    [`${N} games without an identified player`, a => `${many(a, GAMES)} sans joueur identifié`], [`${N} lost`, a => `${a} ${plural.select(number(a)) === 'one' ? 'perdue' : 'perdues'}`], ['(.+%) of games won', a => `${a} de parties gagnées`],
    ['First DuneCity Campaign game in this view: (.+)', a => `Première partie de la campagne DuneCity dans cette vue : ${a}`],
    [`Page ${N} of ${N}`, (a, b) => `Page ${a} sur ${b}`], [`${N} games?`, a => many(a, GAMES)],
    // Support
    ['Thank you, (.+)!', a => `Merci, ${a} !`], ['You are on the supporters wall as (\\w+) until (.+)\\.', (a, b) => `Vous figurez sur le mur des mécènes au rang ${translate(a)} jusqu’au ${b}.`],
    ['(.+) Checking again in 15 seconds\\.', a => `${translate(a)} Nouvelle vérification dans 15 secondes.`], ['Supporter since (.+)', a => `Mécène depuis ${a}`], ['sponsored by (.+)', a => `parrainé par ${a}`],
    // Dune Bench
    ['game ([^;]+)', a => `partie ${a}`], ['suite (.+)', a => `suite ${a}`], ['observer route', () => 'mode observateur'], ['(\\w[\\w-]*) route', a => `mode ${a}`], ['· (.+)', a => `· ${translate(a)}`], [`${N} reply failed`, a => many(a, ['échec de réponse', 'échecs de réponse'])], ['(.+) \\(development builds\\)', a => `${translate(a)} (versions de développement)`],
    [`${N} games; ${N} reply failures?`, (a, b) => `${many(a, GAMES)} ; ${many(b, ['échec de réponse', 'échecs de réponse'])}`], ['Best: Round (\\d+) of (\\d+)', (a, b) => `Meilleur : manche ${a} sur ${b}`],
    ['1v4 adaptive survival \\((\\d+) rounds, (.+?) draw limit, no fog of war\\)', (a, b) => `Survie adaptative 1c4 (${a} manches, limite de nul ${b}, sans brouillard de guerre)`],
    ['Win R(\\d+) (.+)', (a, b) => `Victoire M${a} ${b}`], ['R(\\d+) Win (.+)', (a, b) => `M${a} Victoire ${b}`], ['Draw (.+)', a => `Nul ${a}`], ['Lost (.+ / .+)', a => `Défaite ${a}`],
].map(([source, target]) => [new RegExp(`^${source}$`), target]);

function translate(text) {
    const exact = Object.hasOwn(EXACT, text) && EXACT[text];
    if (exact) return exact;
    if (!/[A-Za-z]{2}/.test(text)) return text;
    for (const [pattern, target] of RULES) {
        const match = pattern.exec(text);
        if (match) return target(...match.slice(1));
    }
    for (const separator of [' · ', ' + ', '; ', ' / ']) {
        if (text.includes(separator)) return text.split(separator).map(translate).join(separator);
    }
    const list = text.split(', ');
    return list.every(part => Object.hasOwn(EXACT, part)) ? list.map(part => EXACT[part]).join(', ') : text;
}

const KEEP = 'script, style, code, pre, input, .l9-player-name, [translate="no"]';
function translateText(node) {
    const text = node.data.trim();
    if (!text || node.parentElement?.closest(KEEP)) return;
    const french = translate(text);
    if (french !== text) node.data = node.data.replace(text, () => french);
}
function translateAttributes(element) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
        const text = element.getAttribute(name);
        if (text) { const french = translate(text); if (french !== text) element.setAttribute(name, french); }
    }
}
function translateTree(root) {
    if (root.nodeType === Node.TEXT_NODE) return translateText(root);
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    translateAttributes(root);
    root.querySelectorAll('[aria-label], [title], [placeholder]').forEach(translateAttributes);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) translateText(walker.currentNode);
}
document.addEventListener('DOMContentLoaded', () => {
    new MutationObserver(changes => changes.forEach(change => {
        if (change.type === 'childList') change.addedNodes.forEach(translateTree);
        else if (change.type === 'characterData') translateText(change.target);
        else translateAttributes(change.target);
    })).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'placeholder'] });
    // Anything a script wrote before this moment. Bold words in a French sentence are the game's own English menu labels.
    document.querySelectorAll('main :is(p, li, dd, td, figcaption) strong').forEach(label => {
        if (/[éèêëàâçîïôùûüœ]/i.test(label.parentElement.textContent)) label.translate = false;
    });
    document.querySelectorAll('main').forEach(translateTree);
});
})();

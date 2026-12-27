// The German edition only (deploy/build_languages.py loads this first). The page scripts write English
// text; this puts it into German as it appears. Text without a translation stays English.
(() => {
'use strict';

// Dates and numbers in German, whatever locale a page script asks for.
for (const type of [Date, Number]) {
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
        const format = type.prototype[name];
        if (Object.hasOwn(type.prototype, name)) type.prototype[name] = function (_locale, options) { return format.call(this, 'de', options); };
    }
}

const EXACT = {
    // Leaderboards
    'All': 'Alle', 'All houses': 'Alle Häuser', 'House': 'Haus', 'Atreides': 'Atreides', 'Harkonnen': 'Harkonnen', 'Ordos': 'Ordos',
    'Fremen': 'Fremen', 'Sardaukar': 'Sardaukar', 'Mercenary': 'Söldner', 'Rebels': 'Rebellen',
    'Player': 'Spieler', 'Players': 'Spieler', 'Highest mission': 'Höchste Mission', 'Win time': 'Siegzeit', 'Missions won': 'Gewonnene Missionen',
    'Enemies': 'Gegner', 'Date': 'Datum', 'Version': 'Version', 'Final mission': 'Letzte Mission',
    'Browser': 'Browser', 'Desktop': 'Desktop', 'Web': 'Web', 'Mixed': 'Gemischt', 'Unknown': 'Unbekannt',
    'Refreshes hourly': 'Stündlich aktualisiert', 'Refreshes daily': 'Täglich aktualisiert', 'Refreshes every five minutes': 'Alle fünf Minuten aktualisiert',
    'Hourly update delayed': 'Stündliche Aktualisierung verzögert', 'Daily update delayed': 'Tägliche Aktualisierung verzögert', 'Update delayed': 'Aktualisierung verzögert',
    'Updated hourly': 'Stündlich aktualisiert',
    'Leaderboard data is temporarily unavailable. Please try again shortly.': 'Die Bestenlistendaten sind vorübergehend nicht verfügbar. Bitte versuchen Sie es gleich erneut.',
    'Update delayed. Showing the last available leaderboard.': 'Aktualisierung verzögert. Es wird die zuletzt verfügbare Bestenliste angezeigt.',
    'All assistant AIs': 'Alle Hilfs-KIs', 'All versions': 'Alle Versionen', 'Qualifying wins': 'Gewertete Siege', 'Fastest win': 'Schnellster Sieg', 'Median win time': 'Mediane Siegzeit',
    'In-game time (excludes pauses)': 'Spielzeit (ohne Pausen)', 'Solo vs AI assisted': 'Solo & mit KI-Hilfe', 'Solo vs AI support': 'Solo & mit KI-Unterstützung', 'Solo': 'Solo', 'AI assist': 'KI-Hilfe', 'AI support': 'KI-Unterstützung',
    'No matching wins': 'Keine passenden Siege', 'Adjust filters to view entries': 'Filter anpassen, um Einträge zu sehen',
    'No vanilla Level 9 victories match the selected filters yet.': 'Noch keine Vanilla-Siege in Level 9 für die gewählten Filter.',
    'Units built': 'Gebaute Einheiten', 'Units dest.': 'Zerst. Einheiten', 'Units lost': 'Verl. Einheiten', 'Bldgs dest.': 'Zerst. Gebäude', 'Bldgs lost': 'Verl. Gebäude',
    'Spice': 'Spice', 'Enemy spice': 'Gegner-Spice', 'Enemy units': 'Gegnereinheiten', 'Reworked': 'Überarbeitet',
    'Vanilla Campaign Level 9 leaderboard ranked by win time': 'Bestenliste für Vanilla-Kampagne Level 9 nach Siegzeit',
    'Rank by win time': 'Platz nach Siegzeit', 'Player display name': 'Anzeigename des Spielers', 'In-game time taken to win (excludes pauses)': 'Spielzeit bis zum Sieg (ohne Pausen)',
    'Player house and scenario': 'Haus des Spielers und Szenario', 'Enemy QuantBot difficulty and opponent count': 'QuantBot-Schwierigkeit und Anzahl der Gegner',
    'AI sharing control of the player’s house': 'KI, die das Haus des Spielers mitsteuert', 'AI sharing control of the human player’s house': 'KI, die das Haus des menschlichen Spielers mitsteuert',
    'Units produced by player': 'Vom Spieler produzierte Einheiten', 'Enemy units destroyed by player': 'Vom Spieler zerstörte Gegnereinheiten', 'Player units lost': 'Verlorene Einheiten des Spielers',
    'Enemy structures destroyed by player': 'Vom Spieler zerstörte gegnerische Gebäude', 'Player structures lost': 'Verlorene Gebäude des Spielers', 'Spice harvested by player': 'Vom Spieler geerntetes Spice',
    'Total spice harvested by all enemy houses': 'Gesamtes von allen feindlichen Häusern geerntetes Spice', 'Total units produced by all enemy houses': 'Gesamte von allen feindlichen Häusern produzierte Einheiten',
    'Match date (UTC)': 'Spieldatum (UTC)', 'Game version': 'Spielversion',
    // Popular maps
    'Total plays': 'Spiele gesamt', 'Multiplayer plays': 'Mehrspielerspiele', 'Single-player plays': 'Einzelspielerspiele', 'Distinct players': 'Verschiedene Spieler', 'Custom maps played': 'Gespielte eigene Karten',
    'Most played map': 'Meistgespielte Karte', 'Most players': 'Meiste Spieler', 'Matching current filter': 'Gemäß aktuellem Filter', 'No matching maps': 'Keine passenden Karten',
    'Map': 'Karte', 'Multiplayer': 'Mehrspieler', 'Single-player': 'Einzelspieler', 'Top mod': 'Häufigster Mod', 'Last played': 'Zuletzt gespielt', 'Custom': 'Eigener Mod',
    'All time': 'Gesamter Zeitraum', 'Last 90 days': 'Letzte 90 Tage', 'Last 30 days': 'Letzte 30 Tage', 'Last 24 hours': 'Letzte 24 Stunden',
    'Identified human players (all time)': 'Erkannte menschliche Spieler (gesamt)', 'Identified human players (last 90 days)': 'Erkannte menschliche Spieler (letzte 90 Tage)', 'Identified human players (last 30 days)': 'Erkannte menschliche Spieler (letzte 30 Tage)',
    'No custom maps match the selected filters.': 'Keine eigenen Karten entsprechen den gewählten Filtern.', 'Popular custom maps ranked by plays and players': 'Beliebte eigene Karten nach Spielen und Spielern',
    'Custom map stats are temporarily unavailable. Please try again shortly.': 'Die Statistik eigener Karten ist vorübergehend nicht verfügbar. Bitte versuchen Sie es gleich erneut.',
    // Download statistics
    'Unavailable': 'Nicht verfügbar', 'Not tracked': 'Nicht erfasst', 'Incomplete': 'Unvollständig', 'Monthly download history is being collected.': 'Die monatliche Download-Historie wird noch erfasst.',
    'Download statistics are temporarily unavailable. Please try again later.': 'Die Download-Statistiken sind vorübergehend nicht verfügbar. Bitte versuchen Sie es später erneut.',
    // Usage statistics
    'Recorded sessions': 'Erfasste Sitzungen', 'All platforms': 'Alle Plattformen', 'Platform unknown': 'Plattform unbekannt', 'Excluded from platform shares': 'Nicht in Plattformanteilen enthalten',
    'Players since tracking began': 'Spieler seit Erfassungsbeginn', 'Distinct identified players, all time': 'Verschiedene erkannte Spieler, gesamt', 'iPhone & iPad': 'iPhone & iPad',
    'see note below': 'siehe Hinweis unten', 'latest 12 months shown.': 'die letzten 12 Monate werden angezeigt.',
    'Hourly sessions': 'Sitzungen pro Stunde', 'Daily sessions': 'Sitzungen pro Tag', 'Hourly players': 'Spieler pro Stunde', 'Daily players': 'Spieler pro Tag',
    'Hour (UTC)': 'Stunde (UTC)', 'Day (UTC)': 'Tag (UTC)', 'Month (UTC)': 'Monat (UTC)', 'Total': 'Gesamt', 'Sessions': 'Sitzungen', 'Without an identified player': 'Ohne erkannten Spieler', 'No activity recorded.': 'Keine Aktivität erfasst.',
    'Mode': 'Modus', 'Mod': 'Mod', 'Level': 'Level', 'Campaign level': 'Kampagnenlevel', 'Campaign level on Easy': 'Kampagnenlevel auf Easy', 'DuneCity mission': 'DuneCity-Mission', 'Opponent difficulty': 'Gegnerschwierigkeit',
    'Country': 'Land', 'Countries': 'Länder', 'Share of games': 'Anteil der Spiele', 'Top country by games': 'Spitzenreiter nach Spielen', 'Top country by players': 'Spitzenreiter nach Spielern', 'Players and games by country': 'Spieler und Spiele nach Land', 'No identified players yet': 'Noch keine erkannten Spieler', 'Country tracking has not recorded any games yet.': 'Die Ländererfassung hat noch keine Spiele aufgezeichnet.',
    'Campaign': 'Kampagne', 'Custom single-player': 'Eigenes Einzelspiel', 'DuneCity Campaign': 'DuneCity-Kampagne', 'Network multiplayer': 'Netzwerk-Mehrspieler', 'Skirmish': 'Gefecht', 'Other modes': 'Andere Modi',
    'Share of players': 'Anteil der Spieler', 'Modes played': 'Gespielte Modi', 'Mods played': 'Gespielte Mods', 'Games per player': 'Spiele pro Spieler',
    'Games': 'Spiele', 'Quit': 'Abgebrochen', 'Quit within 1 min': 'Innerhalb 1 Min. abgebrochen', 'Played 3+ times': '3× oder öfter gespielt', 'Came back another day': 'An einem anderen Tag zurückgekehrt', 'Went on to next': 'Weiter zur nächsten',
    'Typical finished game': 'Typische beendete Partie', 'Verdict': 'Urteil', 'Average': 'Durchschnitt', 'Too few games': 'Zu wenige Spiele', '▲ Liked': '▲ Beliebt', '▼ Disliked': '▼ Unbeliebt', '◆ Mixed': '◆ Gemischt',
    'players come back on other days': 'Spieler kehren an anderen Tagen zurück', 'players play it 3+ times': 'Spieler spielen es 3× oder öfter', 'fewer quits': 'weniger Abbrüche', 'more players go on to the next': 'mehr Spieler machen weiter',
    'many quit within a minute': 'viele brechen innerhalb einer Minute ab', 'more quits': 'mehr Abbrüche', 'players rarely come back': 'Spieler kehren selten zurück', 'few players go on to the next': 'wenige Spieler machen weiter',
    'Nothing stands out as liked in this period.': 'In diesem Zeitraum sticht nichts als besonders beliebt hervor.', 'Nothing stands out as disliked in this period.': 'In diesem Zeitraum sticht nichts als besonders unbeliebt hervor.',
    'Win rate': 'Siegquote', 'Lost': 'Verloren', 'Won': 'Gewonnen', 'Tries': 'Versuche', 'Games played to a defeat': 'Bis zur Niederlage gespielte Partien', 'Players who won': 'Spieler mit Sieg',
    'Mission': 'Mission', 'Starts': 'Starts', 'Early exit': 'Früher Ausstieg', 'No end report': 'Kein Abschlussbericht', 'Mission starts in this view': 'Missionsstarts in dieser Ansicht',
    'Games per hour': 'Spiele pro Stunde', 'Games per day': 'Spiele pro Tag', 'Players per hour': 'Spieler pro Stunde', 'Players per day': 'Spieler pro Tag',
    'Opponent': 'Gegner', 'Assistance': 'Hilfe', 'Difficulty': 'Schwierigkeit', 'Teammate': 'Teamkollege', 'Platform': 'Plattform', 'Other AI': 'Andere KI', 'Classic AI': 'Klassische KI', 'Campaign AI': 'Kampagnen-KI', 'Support AI': 'Unterstützungs-KI',
    'AI sharing the human’s house': 'KI im Haus des Spielers', 'Regular AI sharing control': 'Normale KI mit gemeinsamer Steuerung', 'AI ally in another house': 'Verbündete KI in einem anderen Haus',
    'Finished': 'Beendet', 'Human win': 'Sieg des Spielers', 'Human loss': 'Niederlage des Spielers', 'Platform / mode': 'Plattform / Modus', 'Measured': 'Gemessen', 'Median': 'Median', 'Longest': 'Längste', 'Longest result': 'Ergebnis der längsten',
    'Finished / unclassified': 'Beendet / nicht klassifiziert', 'Level-1 starts': 'Starts in Level 1', 'Exits ≤60s': 'Abbrüche ≤60 s', 'Share of starts': 'Anteil der Starts', 'DuneCity Campaign missions': 'Missionen der DuneCity-Kampagne', 'City builder': 'Städtebau',
    'Started (UTC)': 'Gestartet (UTC)', 'Newest first': 'Neueste zuerst', 'Recorded multiplayer games': 'Erfasste Mehrspielerspiele',
    'Game history is temporarily unavailable. Please try again shortly.': 'Die Spielhistorie ist vorübergehend nicht verfügbar. Bitte versuchen Sie es gleich erneut.', 'Game history is not available on this server yet.': 'Die Spielhistorie ist auf diesem Server noch nicht verfügbar.',
    'No games on this page.': 'Keine Spiele auf dieser Seite.', 'No multiplayer games with two or more human players have been recorded yet.': 'Es wurden noch keine Mehrspielerspiele mit mindestens zwei menschlichen Spielern aufgezeichnet.',
    'Update delayed. Showing the last available statistics.': 'Aktualisierung verzögert. Es werden die zuletzt verfügbaren Statistiken angezeigt.', 'Statistics are temporarily unavailable. Please try again shortly.': 'Die Statistiken sind vorübergehend nicht verfügbar. Bitte versuchen Sie es gleich erneut.',
    'Multiplayer history below lists games with at least two recorded human players.': 'Die Mehrspieler-Historie unten listet Spiele mit mindestens zwei erfassten menschlichen Spielern.',
    'Statistics cover games reported to the metaserver.': 'Die Statistiken umfassen Spiele, die an den Metaserver gemeldet wurden.',
    // Support page
    'Bronze': 'Bronze', 'Silver': 'Silber', 'Gold': 'Gold', 'Small': 'Klein', 'Large': 'Groß', 'Copied': 'Kopiert', 'Opening PayPal…': 'PayPal wird geöffnet…', 'Checking the transaction…': 'Transaktion wird geprüft…',
    'Could not reach dunelegacy.com…': 'dunelegacy.com ist nicht erreichbar…', 'Something went wrong. Please try again.': 'Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.', 'Donations are temporarily unavailable.': 'Spenden sind vorübergehend nicht verfügbar.',
    'Paste the transaction hash: 0x followed by 64 characters.': 'Fügen Sie den Transaktions-Hash ein: 0x gefolgt von 64 Zeichen.', 'Be the first': 'Seien Sie der Erste', 'No sponsored features yet.': 'Noch keine gesponserten Funktionen.',
    'PayPal has not confirmed this payment yet. Your entry appears automatically once it does.': 'PayPal hat diese Zahlung noch nicht bestätigt. Ihr Eintrag erscheint automatisch, sobald die Bestätigung vorliegt.',
    'Your payment is confirmed. The GitHub issue for your feature will be created within a few minutes and listed below.': 'Ihre Zahlung wurde bestätigt. Das GitHub-Issue für Ihre Funktion wird innerhalb weniger Minuten erstellt und unten aufgeführt.',
    'Your sponsored feature is now': 'Ihre gesponserte Funktion ist jetzt',
    // Dune Bench
    'Self-reported': 'Selbst gemeldet', 'Run by us': 'Von uns ausgeführt', 'Maps': 'Karten', 'Subscription': 'Abo', 'No fee': 'Kostenlos', 'Not recorded': 'Nicht erfasst', 'No wins': 'Keine Siege', 'Win / Loss / Draw': 'Siege / Niederlagen / Unentschieden',
    'QuantBot W / L / D': 'QuantBot S / N / U', 'Game': 'Spiel', 'Pending': 'Ausstehend', 'Reply failed': 'Antwort fehlgeschlagen', 'Human-assisted': 'Mit menschlicher Hilfe', 'Learns between games': 'Lernt zwischen den Spielen',
    'Results unavailable': 'Ergebnisse nicht verfügbar', 'No model has played this tier yet.': 'Auf dieser Stufe hat noch kein Modell gespielt.', 'Seat routes': 'Teilnahmerouten', 'All against Atreides': 'Alle gegen Atreides', 'Method': 'Methode',
    'development builds': 'Entwicklungsversionen', 'pre-release runs': 'Vorab-Läufe', 'small samples.': 'kleine Stichproben.', 'observer': 'Beobachter', 'human seat': 'Spielerplatz', 'Pre-release core': 'Vorab-Kern', 'no model runs yet': 'noch keine Modell-Läufe', 'reply failed': 'Antwort fehlgeschlagen',
    'ranked by earliest win, then draw, then longest survival.': 'sortiert nach frühestem Sieg, dann Unentschieden, dann längstem Überleben.',
};

const number = text => Number(text.trim().replace(/\s/g, '').replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1').replace(',', '.'));
const plural = new Intl.PluralRules('de');
const PEOPLE = ['Spieler', 'Spieler'], GAMES = ['Spiel', 'Spiele'], WINS = ['Sieg', 'Siege'], SESSIONS = ['Sitzung', 'Sitzungen'], CARDS = ['Karte', 'Karten'];
/** "5 Spiele": the count with the form of the word that goes with it. */
function many(count, forms) {
    return count + ' ' + forms[plural.select(number(count)) === 'one' ? 0 : 1];
}
const PLATFORM = { browser: 'Browser', desktop: 'Desktop', android: 'Android', 'iphone & ipad': 'iPhone & iPad', unknown: 'unbekannt', total: 'gesamt' };
const platforms = text => text.replace(/browser|desktop|android|iphone & ipad|unknown/g, name => PLATFORM[name]);
const PER = { hour: 'Stunde', day: 'Tag', month: 'Monat', hourly: 'stündlich', daily: 'täglich', monthly: 'monatlich' };
const title = text => translate(text[0].toUpperCase() + text.slice(1));

const N = '([\\d\\s.,]+)';
const RULES = [
    // Leaderboards
    [`Top ${N} of ${N} players with a mission win`, (a, b) => `Top ${a} von ${many(b, ['Spieler', 'Spielern'])} mit Missionssieg`],
    [`${N} players? with a mission win`, a => `${many(a, PEOPLE)} mit Missionssieg`],
    ['Mission (\\d+)', a => `Mission ${a}`],
    ['No matching players for (.+) as (\\w+) with the selected filters yet\\.', (a, b) => `Noch keine passenden Spieler für ${translate(a)} als ${translate(b)} mit den gewählten Filtern.`],
    ['No matching players for (.+) with the selected filters yet\\.', a => `Noch keine passenden Spieler für ${translate(a)} mit den gewählten Filtern.`],
    ['Nobody has won a mission of (.+) as (\\w+) yet\\.', (a, b) => `Niemand hat bisher eine Mission von ${translate(a)} als ${translate(b)} gewonnen.`],
    ['Nobody has won a mission of (.+) yet\\.', a => `Niemand hat bisher eine Mission von ${translate(a)} gewonnen.`],
    ['Original 16 missions \\((.+)\\)', a => `Ursprüngliche 16 Missionen (${a})`],
    ['Original 16 missions \\((.+?)\\) (\\d+)', (a, b) => `Ursprüngliche 16 Missionen (${a}) ${b}`],
    ['(.+) leaderboard by highest mission won, then win time', a => `${translate(a)}-Bestenliste nach höchster gewonnener Mission, dann Siegzeit`],
    ['last updated (.+)', a => `zuletzt aktualisiert ${a}`],
    ['Last (?:successful update|updated): (.+)', a => `Zuletzt aktualisiert: ${a}`],
    ['tracking since (.+)', a => `erfasst seit ${a}`],
    [`${N} distinct players?`, a => many(a, ['verschiedener Spieler', 'verschiedene Spieler'])],
    [`${N} solo`, a => `${a} solo`], [`${N} with same-house AI`, a => `${a} mit KI im eigenen Haus`],
    [`${N} recorded vanilla wins`, a => many(a, ['erfasster Vanilla-Sieg', 'erfasste Vanilla-Siege'])],
    [`Showing ${N} of ${N} recorded vanilla wins`, (a, b) => `${a} von ${b} erfassten Vanilla-Siegen angezeigt`],
    ['Real elapsed time: (.+)', a => `Tatsächlich vergangene Zeit: ${a}`], ['Scenario: (.+)', a => `Szenario: ${a}`], ['Reworked campaign scenario \\((.+)\\)', a => `Überarbeitetes Kampagnenszenario (${a})`],
    [`${N} (\\w+) enemy houses defeated`, (a, b) => `${a} gegnerische Häuser besiegt (${b})`], [`Buildings built: ${N}`, a => `Gebaute Gebäude: ${a}`], [`Enemy buildings built: ${N}`, a => `Gebaute Gebäude des Gegners: ${a}`],
    ['([A-Z][a-z]+) \\((Brutal|Hard|Medium)\\)', (a, b) => `${translate(a)} (${b})`],
    // Popular maps
    [`${N} single-player`, a => `${a} Einzelspieler`], [`${N} multiplayer`, a => `${a} Mehrspieler`], [`Top ${N} shown below`, a => `Top ${a} unten angezeigt`],
    [`Top ${N} of ${N} custom maps`, (a, b) => `Top ${a} von ${many(b, ['eigenen Karte', 'eigenen Karten'])}`],
    [`${N} (?:matching )?multiplayer (?:custom )?maps?`, a => `${many(a, CARDS)} im Mehrspieler`], [`${N} (?:matching )?single-player (?:custom )?maps?`, a => `${many(a, CARDS)} im Einzelspieler`],
    [`${N} (?:matching |custom )maps?`, a => many(a, CARDS)],
    // Downloads
    [`Last ${N} hours`, a => `Letzte ${many(a, ['Stunde', 'Stunden'])}`], [`Last ${N} minutes`, a => `Letzte ${many(a, ['Minute', 'Minuten'])}`], ['Since (.+)', a => `Seit ${a}`],
    [`${N} recorded GitHub downloads?`, a => many(a, ['erfasster GitHub-Download', 'erfasste GitHub-Downloads'])], [`${N} TestFlight installs?`, a => many(a, ['TestFlight-Installation', 'TestFlight-Installationen'])],
    ['Recorded totals: (.+)', a => `Erfasste Gesamtwerte: ${a}`], ['(.+); GitHub history unavailable', a => `${a}; GitHub-Historie nicht verfügbar`],
    // Usage: sessions and players
    ['Updating', () => 'Wird aktualisiert'], ['showing statistics from (.+)', a => `zeigt Statistiken von ${a}`],
    ['Identified in (.+) of sessions', a => `In ${a} der Sitzungen erkannt`], ['(.+%) of identified sessions', a => `${a} der erkannten Sitzungen`],
    ['Recorded sessions within this view, grouped by (\\w+)\\.?', a => `Erfasste Sitzungen in dieser Ansicht, gruppiert nach ${PER[a] || a}.`], ['Distinct identified players within this view, grouped by (\\w+)\\.?', a => `Verschiedene erkannte Spieler in dieser Ansicht, gruppiert nach ${PER[a] || a}.`],
    ['View exact (\\w+) (sessions|players)', (a, b) => `Genaue Zahlen: ${b === 'players' ? 'Spieler' : 'Sitzungen'} (${PER[a] || a})`],
    ['(Hourly|Daily) (sessions|players) over time', (a, b) => `${b === 'players' ? 'Spieler' : 'Sitzungen'} im Zeitverlauf (${PER[a.toLowerCase()]})`],
    [`${N} (sessions|players)( so far)?`, (a, b, c) => many(a, b === 'players' ? PEOPLE : SESSIONS) + (c ? ' bisher' : '')],
    [`Projected ~${N} for the full (hour|day) \\((.+)% elapsed\\)`, (a, b, c) => `Hochrechnung ~${a} für ${b === 'hour' ? 'die ganze Stunde' : 'den ganzen Tag'} (${c}% vergangen)`],
    [`${N} of ${N} sessions unidentified`, (a, b) => `${a} von ${b} Sitzungen ohne erkannten Spieler`],
    [`(\\d{4}-[\\d-]+(?:[ T][\\d:]+)?): ${N} (sessions|players); (.+?)(?:; ${N} of ${N} sessions without an identified player)?`,
        (day, a, b, rest, c, d) => `${day}: ${many(a, b === 'players' ? PEOPLE : SESSIONS)}; ${platforms(rest)}` + (c ? `; ${c} von ${d} Sitzungen ohne erkannten Spieler` : '')],
    [`${N} of ${N} sessions in this view have no identified player and are left out of player counts\\. Players by platform: (.+?)\\.(?: ${N} players counted by anonymous installation ID\\.)?`,
        (a, b, rest, c) => `Bei ${a} von ${b} Sitzungen in dieser Ansicht gibt es keinen erkannten Spieler; sie fließen nicht in die Spielerzahlen ein. Spieler nach Plattform: ${rest.split(' · ').map(x => x.replace(/^(Browser|Desktop|iPhone & iPad)/, translate)).join(' · ')}.` + (c ? ` ${c} Spieler über anonyme Installations-ID gezählt.` : '')],
    [`${N} single-player sessions`, a => many(a, ['Einzelspieler-Sitzung', 'Einzelspieler-Sitzungen'])], [`${N} network multiplayer sessions\\.`, a => `${many(a, ['Netzwerk-Mehrspieler-Sitzung', 'Netzwerk-Mehrspieler-Sitzungen'])}.`],
    ['Browser/desktop identification available from (.+?); Android and iPhone/iPad from engine (.+?)\\. Android app (.+?) and earlier \\(engine (.+?)\\) report as Desktop\\. Older or unmarked clients remain unknown\\.',
        (a, b, c, d) => `Die Unterscheidung zwischen Browser und Desktop ist ab ${a} verfügbar, Android und iPhone/iPad ab Engine ${b}. Die Android-App ${c} und älter (Engine ${d}) meldet sich als Desktop. Ältere oder nicht gekennzeichnete Clients bleiben unbekannt.`],
    [`${N} identified players in this view\\. A player counts once in every mode and mod they played, so rows add up to more than the total\\. Games per player uses games with an identified player\\.`,
        a => `${many(a, ['erkannter Spieler', 'erkannte Spieler'])} in dieser Ansicht. Jeder Spieler wird in jedem gespielten Modus und Mod einmal gezählt, sodass die Summe der Zeilen über dem Gesamtwert liegt. Spiele pro Spieler berücksichtigt nur Spiele mit erkanntem Spieler.`],
    ['Tracking began (.+?)\\. (Statistics cover .+?\\.) (Multiplayer history .+)', (a, b, c) => `Erfassung seit ${a}. ${translate(b)} ${translate(c)}`],
    [`${N} other combinations`, a => `${a} andere Kombinationen`],
    ['(.+) by platform', a => `${translate(a)} nach Plattform`], ['Rank (.+) by (.+) sessions', (a, b) => `${translate(a)} nach Sitzungen (${PLATFORM[b] || b}) sortieren`],
    ['Sort countries by (.+)', a => `Länder sortieren nach: ${PLATFORM[a] || title(a)}`],
    ['Located in (.+) of games', a => `Land in ${a} der Spiele ermittelt`],
    ['(.+%) of located games', a => `${a} der Spiele mit bekanntem Land`],
    [`Show all ${N} countries`, a => `Alle ${a} Länder anzeigen`],
    [`Show top ${N} countries`, a => `Top ${a} Länder anzeigen`],
    ['Country data starts on (.+?)\\. All games in this view have a recorded country\\.', a => `Länderdaten beginnen am ${a}. Alle Spiele in dieser Ansicht haben ein erfasstes Land.`],
    [`Country data starts on (.+?)\\. ${N} earlier or unlocated games in this view have no recorded country\\.`, (a, b) => `Länderdaten beginnen am ${a}. ${b} frühere oder nicht lokalisierte Spiele in dieser Ansicht haben kein erfasstes Land.`],
    [`${N} players?`, a => many(a, PEOPLE)],
    ['Players by (.+)', a => `Spieler nach ${title(a)}`], ['(.+) (engagement|wins)', (a, b) => `${translate(a)}: ${b === 'wins' ? 'Siege' : 'Beliebtheit'}`],
    ['(.+) ↓', a => `${translate(a)} ↓`],
    // Usage: likes and wins
    ['(?:Campaign l|L)evel (\\d+)', a => `Level ${a}`],
    ['(.+) \\((mode|mod|map|campaign level|dunecity mission)\\): (.+)', (a, b, c) => `${translate(a)} (${title(b)}): ${c.split(', ').map(translate).join(', ')}`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players played the same row 3\\+ times and (.+?) came back on another day\\.',
        (a, b, c, d) => `Über diese Tabelle hinweg: ${a} der Spiele mit Abschlussbericht wurden abgebrochen, ${b} innerhalb einer Minute; ${c} der Spieler spielten denselben Eintrag 3× oder öfter und ${d} kehrten an einem anderen Tag zurück.`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players went on to the next one\\.',
        (a, b, c) => `Über diese Tabelle hinweg: ${a} der Spiele mit Abschlussbericht wurden abgebrochen, ${b} innerhalb einer Minute; ${c} der Spieler machten mit der nächsten weiter.`],
    [`${N} wins in ${N} tries`, (a, b) => `${many(a, WINS)} in ${many(b, ['Versuch', 'Versuchen'])}`], ['Quit after (\\d+)\\+ min(?:utes)?', a => `Nach ${a}+ Min. abgebrochen`], ['Left in first (\\d+) min', a => `In den ersten ${a} Min. verlassen`],
    ['(.+%) of tries', a => `${a} der Versuche`], [`${N} of ${N} identified players with a try`, (a, b) => `${a} von ${many(b, ['erkanntem Spieler', 'erkannten Spielern'])} mit Versuch`], [`${N} of ${N}`, (a, b) => `${a} von ${b}`],
    [`(?:${N} games from version (\\S+) onward in this view, the first on (.+?)\\. |No games from version (\\S+) onward in this view\\. )${N} games from earlier versions are left out\\. ${N} counted games have no end report and ${N} finished without a human result; neither is a try\\.`,
        (a, v, day, none, old, open, rest) => (a ? `${many(a, GAMES)} ab Version ${v} in dieser Ansicht, das erste am ${day}. ` : `Keine Spiele ab Version ${none} in dieser Ansicht. `) + `${many(old, GAMES)} aus früheren Versionen bleiben unberücksichtigt. ${open} gewertete Spiele haben keinen Abschlussbericht und ${rest} endeten ohne menschliches Ergebnis; beides zählt nicht als Versuch.`],
    [`${N} games without an identified player`, a => `${many(a, GAMES)} ohne erkannten Spieler`], [`${N} lost`, a => `${a} verloren`], ['(.+%) of games won', a => `${a} der Spiele gewonnen`],
    ['First DuneCity Campaign game in this view: (.+)', a => `Erstes Spiel der DuneCity-Kampagne in dieser Ansicht: ${a}`],
    [`Page ${N} of ${N}`, (a, b) => `Seite ${a} von ${b}`], [`${N} games?`, a => many(a, GAMES)],
    // Support
    ['Thank you, (.+)!', a => `Vielen Dank, ${a}!`], ['You are on the supporters wall as (\\w+) until (.+)\\.', (a, b) => `Sie stehen bis ${b} als ${translate(a)} auf der Unterstützerwand.`],
    ['(.+) Checking again in 15 seconds\\.', a => `${translate(a)} Nächste Prüfung in 15 Sekunden.`], ['Supporter since (.+)', a => `Unterstützer seit ${a}`], ['sponsored by (.+)', a => `gesponsert von ${a}`],
    // Dune Bench
    ['game ([^;]+)', a => `Spiel ${a}`], ['suite (.+)', a => `Suite ${a}`], ['observer route', () => 'Beobachter-Route'], ['(\\w[\\w-]*) route', a => `Route ${a}`], ['· (.+)', a => `· ${translate(a)}`], [`${N} reply failed`, a => `Antwort fehlgeschlagen: ${a}`], ['(.+) \\(development builds\\)', a => `${translate(a)} (Entwicklungsversionen)`],
    [`${N} games; ${N} reply failures?`, (a, b) => `${many(a, GAMES)}; ${b} Antwortfehler`], ['Best: Round (\\d+) of (\\d+)', (a, b) => `Bestwert: Runde ${a} von ${b}`],
    ['1v4 adaptive survival \\((\\d+) rounds, (.+?) draw limit, no fog of war\\)', (a, b) => `1v4 adaptives Überleben (${a} Runden, Unentschieden-Limit ${b}, kein Kriegsnebel)`],
    ['Win R(\\d+) (.+)', (a, b) => `Sieg R${a} ${b}`], ['R(\\d+) Win (.+)', (a, b) => `R${a} Sieg ${b}`], ['Draw (.+)', a => `Unentschieden ${a}`], ['Lost (.+ / .+)', a => `Niederlage ${a}`],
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
    const german = translate(text);
    if (german !== text) node.data = node.data.replace(text, () => german);
}
function translateAttributes(element) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
        const text = element.getAttribute(name);
        if (text) { const german = translate(text); if (german !== text) element.setAttribute(name, german); }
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
    // Anything a script wrote before this moment. Bold words in a German sentence are the game's own English menu labels.
    document.querySelectorAll('main :is(p, li, dd, td, figcaption) strong').forEach(label => {
        if (/[äöüß]/i.test(label.parentElement.textContent)) label.translate = false;
    });
    document.querySelectorAll('main').forEach(translateTree);
});
})();

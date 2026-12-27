// The Russian edition only (deploy/build_languages.py loads this first). The page scripts write English
// text; this puts it into Russian as it appears. Text without a translation stays English.
(() => {
'use strict';

// Dates and numbers in Russian, whatever locale a page script asks for.
for (const type of [Date, Number]) {
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
        const format = type.prototype[name];
        if (Object.hasOwn(type.prototype, name)) type.prototype[name] = function (_locale, options) { return format.call(this, 'ru', options); };
    }
}

const EXACT = {
    // Leaderboards
    'All': 'Все', 'All houses': 'Все дома', 'House': 'Дом', 'Atreides': 'Атрейдесы', 'Harkonnen': 'Харконнены', 'Ordos': 'Ордосы',
    'Fremen': 'Фримены', 'Sardaukar': 'Сардаукары', 'Mercenary': 'Наёмники', 'Rebels': 'Повстанцы',
    'Player': 'Игрок', 'Players': 'Игроки', 'Highest mission': 'Старшая миссия', 'Win time': 'Время', 'Missions won': 'Пройдено миссий',
    'Enemies': 'Противник', 'Date': 'Дата', 'Version': 'Версия', 'Final mission': 'Последняя миссия',
    'Browser': 'Браузер', 'Desktop': 'Компьютер', 'Web': 'Браузер', 'Mixed': 'Разные', 'Unknown': 'Неизвестно',
    'Refreshes hourly': 'Обновляется раз в час', 'Refreshes daily': 'Обновляется раз в сутки', 'Refreshes every five minutes': 'Обновляется каждые пять минут',
    'Hourly update delayed': 'Обновление задерживается', 'Daily update delayed': 'Обновление задерживается', 'Update delayed': 'Обновление задерживается',
    'Updated hourly': 'Обновляется раз в час',
    'Leaderboard data is temporarily unavailable. Please try again shortly.': 'Таблица лидеров временно недоступна. Попробуйте чуть позже.',
    'Update delayed. Showing the last available leaderboard.': 'Обновление задерживается. Показана последняя доступная таблица.',
    'All assistant AIs': 'Все ИИ-помощники', 'All versions': 'Все версии', 'Qualifying wins': 'Засчитано побед', 'Fastest win': 'Самая быстрая победа', 'Median win time': 'Медианное время победы',
    'In-game time (excludes pauses)': 'Игровое время без пауз', 'Solo vs AI assisted': 'Без ИИ и с ИИ', 'Solo vs AI support': 'Без ИИ и помощь ИИ', 'Solo': 'Без ИИ', 'AI assist': 'Помощь ИИ', 'AI support': 'Помощь ИИ',
    'No matching wins': 'Нет таких побед', 'Adjust filters to view entries': 'Измените фильтры',
    'No vanilla Level 9 victories match the selected filters yet.': 'Побед на девятом уровне с такими фильтрами пока нет.',
    'Units built': 'Построено юнитов', 'Units dest.': 'Уничтож. юнитов', 'Units lost': 'Потеряно юнитов', 'Bldgs dest.': 'Уничтож. зданий', 'Bldgs lost': 'Потеряно зданий',
    'Spice': 'Спайс', 'Enemy spice': 'Спайс противника', 'Enemy units': 'Юниты противника', 'Reworked': 'Переработанный',
    'Vanilla Campaign Level 9 leaderboard ranked by win time': 'Таблица лидеров девятого уровня кампании Vanilla по времени победы',
    'Rank by win time': 'Место по времени победы', 'Player display name': 'Имя игрока', 'In-game time taken to win (excludes pauses)': 'Игровое время до победы, без пауз',
    'Player house and scenario': 'Дом игрока и сценарий', 'Enemy QuantBot difficulty and opponent count': 'Уровень QuantBot и число противников',
    'AI sharing control of the player’s house': 'ИИ, управляющий домом вместе с игроком', 'AI sharing control of the human player’s house': 'ИИ, управляющий домом вместе с игроком',
    'Units produced by player': 'Юниты, построенные игроком', 'Enemy units destroyed by player': 'Юниты противника, уничтоженные игроком', 'Player units lost': 'Потерянные юниты игрока',
    'Enemy structures destroyed by player': 'Здания противника, уничтоженные игроком', 'Player structures lost': 'Потерянные здания игрока', 'Spice harvested by player': 'Спайс, собранный игроком',
    'Total spice harvested by all enemy houses': 'Весь спайс, собранный вражескими домами', 'Total units produced by all enemy houses': 'Все юниты, построенные вражескими домами',
    'Match date (UTC)': 'Дата матча (UTC)', 'Game version': 'Версия игры',
    // Popular maps
    'Total plays': 'Всего игр', 'Multiplayer plays': 'Сетевые игры', 'Single-player plays': 'Одиночные игры', 'Distinct players': 'Разные игроки', 'Custom maps played': 'Сыграно карт',
    'Most played map': 'Самая популярная карта', 'Most players': 'Больше всего игроков', 'Matching current filter': 'По текущему фильтру', 'No matching maps': 'Нет подходящих карт',
    'Map': 'Карта', 'Multiplayer': 'По сети', 'Single-player': 'Одиночные', 'Top mod': 'Чаще всего с модом', 'Last played': 'Последняя игра', 'Custom': 'Свой мод',
    'All time': 'За всё время', 'Last 90 days': 'За 90 дней', 'Last 30 days': 'За 30 дней', 'Last 24 hours': 'За 24 часа',
    'Identified human players (all time)': 'Опознанные игроки за всё время', 'Identified human players (last 90 days)': 'Опознанные игроки за 90 дней', 'Identified human players (last 30 days)': 'Опознанные игроки за 30 дней',
    'No custom maps match the selected filters.': 'Нет карт с такими фильтрами.', 'Popular custom maps ranked by plays and players': 'Популярные карты по числу игр и игроков',
    'Custom map stats are temporarily unavailable. Please try again shortly.': 'Статистика карт временно недоступна. Попробуйте чуть позже.',
    // Download statistics
    'Unavailable': 'Недоступно', 'Not tracked': 'Не учитывалось', 'Incomplete': 'Неполные данные', 'Monthly download history is being collected.': 'История загрузок по месяцам ещё собирается.',
    'Download statistics are temporarily unavailable. Please try again later.': 'Статистика загрузок временно недоступна. Попробуйте позже.',
    // Usage statistics
    'Recorded sessions': 'Записанные сессии', 'All platforms': 'Все платформы', 'Platform unknown': 'Платформа неизвестна', 'Excluded from platform shares': 'Не входит в доли платформ',
    'Players since tracking began': 'Игроков за всё время учёта', 'Distinct identified players, all time': 'Разные опознанные игроки за всё время', 'iPhone & iPad': 'iPhone и iPad',
    'see note below': 'см. примечание ниже', 'latest 12 months shown.': 'показаны последние 12 месяцев.',
    'Hourly sessions': 'Сессии по часам', 'Daily sessions': 'Сессии по дням', 'Hourly players': 'Игроки по часам', 'Daily players': 'Игроки по дням',
    'Hour (UTC)': 'Час (UTC)', 'Day (UTC)': 'День (UTC)', 'Month (UTC)': 'Месяц (UTC)', 'Total': 'Всего', 'Sessions': 'Сессии', 'Without an identified player': 'Без опознанного игрока', 'No activity recorded.': 'Записей нет.',
    'Mode': 'Режим', 'Mod': 'Мод', 'Level': 'Уровень', 'Campaign level': 'Уровень кампании', 'Campaign level on Easy': 'Уровень кампании на Easy', 'DuneCity mission': 'Миссия DuneCity', 'Opponent difficulty': 'Сложность противника',
    'Country': 'Страна', 'Countries': 'Страны', 'Share of games': 'Доля игр', 'Top country by games': 'Лидер по играм', 'Top country by players': 'Лидер по игрокам', 'Players and games by country': 'Игроки и игры по странам', 'No identified players yet': 'Опознанных игроков пока нет', 'Country tracking has not recorded any games yet.': 'Учёт стран пока не записал ни одной игры.',
    'Campaign': 'Кампания', 'Custom single-player': 'Своя игра', 'DuneCity Campaign': 'Кампания DuneCity', 'Network multiplayer': 'По сети', 'Skirmish': 'Схватка', 'Other modes': 'Другие режимы',
    'Share of players': 'Доля игроков', 'Modes played': 'Режимы игрока', 'Mods played': 'Моды игрока', 'Games per player': 'Игр на игрока',
    'Games': 'Игры', 'Quit': 'Вышли', 'Quit within 1 min': 'Вышли в первую минуту', 'Played 3+ times': 'Сыграли 3+ раза', 'Came back another day': 'Вернулись в другой день', 'Went on to next': 'Пошли дальше',
    'Typical finished game': 'Обычная длина игры', 'Verdict': 'Вывод', 'Average': 'Средне', 'Too few games': 'Мало игр', '▲ Liked': '▲ Нравится', '▼ Disliked': '▼ Не нравится', '◆ Mixed': '◆ По-разному',
    'players come back on other days': 'игроки возвращаются в другие дни', 'players play it 3+ times': 'играют 3 раза и чаще', 'fewer quits': 'реже бросают', 'more players go on to the next': 'чаще идут дальше',
    'many quit within a minute': 'многие выходят в первую минуту', 'more quits': 'чаще бросают', 'players rarely come back': 'игроки редко возвращаются', 'few players go on to the next': 'мало кто идёт дальше',
    'Nothing stands out as liked in this period.': 'За этот период ничто не выделяется как любимое.', 'Nothing stands out as disliked in this period.': 'За этот период ничто не выделяется как нелюбимое.',
    'Win rate': 'Доля побед', 'Lost': 'Проиграно', 'Won': 'Выиграно', 'Tries': 'Попытки', 'Games played to a defeat': 'Игры, доведённые до поражения', 'Players who won': 'Игроки с победой',
    'Mission': 'Миссия', 'Starts': 'Начато', 'Early exit': 'Ранний выход', 'No end report': 'Нет отчёта о конце', 'Mission starts in this view': 'Начатые миссии за период',
    'Games per hour': 'Игры по часам', 'Games per day': 'Игры по дням', 'Players per hour': 'Игроки по часам', 'Players per day': 'Игроки по дням',
    'Opponent': 'Противник', 'Assistance': 'Помощь', 'Difficulty': 'Сложность', 'Teammate': 'Напарник', 'Platform': 'Платформа', 'Other AI': 'Другой ИИ', 'Classic AI': 'Классический ИИ', 'Campaign AI': 'ИИ кампании', 'Support AI': 'ИИ-помощник',
    'AI sharing the human’s house': 'ИИ в доме игрока', 'Regular AI sharing control': 'Обычный ИИ управляет вместе с игроком', 'AI ally in another house': 'Союзный ИИ в другом доме',
    'Finished': 'Завершено', 'Human win': 'Победа игрока', 'Human loss': 'Поражение игрока', 'Platform / mode': 'Платформа / режим', 'Measured': 'Измерено', 'Median': 'Медиана', 'Longest': 'Самая долгая', 'Longest result': 'Её исход',
    'Finished / unclassified': 'Завершена', 'Level-1 starts': 'Начат уровень 1', 'Exits ≤60s': 'Вышли за 60 с', 'Share of starts': 'Доля начатых', 'DuneCity Campaign missions': 'Миссии кампании DuneCity', 'City builder': 'Градостроитель',
    'Started (UTC)': 'Начало (UTC)', 'Newest first': 'Сначала новые', 'Recorded multiplayer games': 'Записанные сетевые игры',
    'Game history is temporarily unavailable. Please try again shortly.': 'История игр временно недоступна. Попробуйте чуть позже.', 'Game history is not available on this server yet.': 'На этом сервере истории игр пока нет.',
    'No games on this page.': 'На этой странице игр нет.', 'No multiplayer games with two or more human players have been recorded yet.': 'Сетевых игр с двумя и более людьми пока не записано.',
    'Update delayed. Showing the last available statistics.': 'Обновление задерживается. Показана последняя доступная статистика.', 'Statistics are temporarily unavailable. Please try again shortly.': 'Статистика временно недоступна. Попробуйте чуть позже.',
    'Multiplayer history below lists games with at least two recorded human players.': 'Ниже в истории перечислены сетевые игры, где записано не меньше двух людей.',
    'Statistics cover games reported to the metaserver.': 'Статистика охватывает игры, о которых сообщено метасерверу.',
    // Support page
    'Bronze': 'Бронза', 'Silver': 'Серебро', 'Gold': 'Золото', 'Small': 'Малая', 'Large': 'Большая', 'Copied': 'Скопировано', 'Opening PayPal…': 'Открываем PayPal…', 'Checking the transaction…': 'Проверяем транзакцию…',
    'Could not reach dunelegacy.com…': 'Нет связи с dunelegacy.com…', 'Something went wrong. Please try again.': 'Что-то пошло не так. Попробуйте ещё раз.', 'Donations are temporarily unavailable.': 'Пожертвования временно недоступны.',
    'Paste the transaction hash: 0x followed by 64 characters.': 'Вставьте хеш транзакции: 0x и ещё 64 символа.', 'Be the first': 'Станьте первым', 'No sponsored features yet.': 'Заказанных функций пока нет.',
    'PayPal has not confirmed this payment yet. Your entry appears automatically once it does.': 'PayPal ещё не подтвердил платёж. Как только подтвердит, запись появится сама.',
    'Your payment is confirmed. The GitHub issue for your feature will be created within a few minutes and listed below.': 'Платёж подтверждён. Задача на GitHub для вашей функции появится в течение нескольких минут, ссылка будет ниже.',
    'Your sponsored feature is now': 'Ваша функция теперь здесь:',
    // Dune Bench
    'Self-reported': 'Со слов автора', 'Run by us': 'Наш прогон', 'Maps': 'Карты', 'Subscription': 'Подписка', 'No fee': 'Бесплатно', 'Not recorded': 'Не записано', 'No wins': 'Нет побед', 'Win / Loss / Draw': 'Победы / поражения / ничьи',
    'QuantBot W / L / D': 'QuantBot П / П / Н', 'Game': 'Игра', 'Pending': 'Ожидается', 'Reply failed': 'Ошибка ответа', 'Human-assisted': 'С помощью человека', 'Learns between games': 'Учится между играми',
    'Results unavailable': 'Результаты недоступны', 'No model has played this tier yet.': 'На этом уровне набора ещё никто не играл.', 'Seat routes': 'Режимы участия', 'All against Atreides': 'Все против Атрейдесов', 'Method': 'Методика',
    'development builds': 'сборки в разработке', 'pre-release runs': 'прогоны до выпуска', 'small samples.': 'малые выборки.', 'observer': 'режим наблюдателя', 'human seat': 'место игрока', 'Pre-release core': 'Предрелизный core', 'no model runs yet': 'прогонов ещё нет', 'reply failed': 'ошибка ответа',
    'ranked by earliest win, then draw, then longest survival.': 'порядок: самая ранняя победа, затем ничья, затем самое долгое выживание.',
};

const number = text => Number(text.replace(/\s/g, '').replace(',', '.'));
const plural = new Intl.PluralRules('ru');
const PEOPLE = ['игрок', 'игрока', 'игроков'], GAMES = ['игра', 'игры', 'игр'], WINS = ['победа', 'победы', 'побед'], SESSIONS = ['сессия', 'сессии', 'сессий'], CARDS = ['карта', 'карты', 'карт'];
/** "5 игр": the count with the form of the word that goes with it. */
function many(count, forms) {
    const form = plural.select(number(count));
    return count + ' ' + forms[form === 'one' ? 0 : form === 'few' ? 1 : 2];
}
const PLATFORM = { browser: 'браузер', desktop: 'компьютер', android: 'Android', 'iphone & ipad': 'iPhone и iPad', unknown: 'неизвестно', total: 'всего' };
const platforms = text => text.replace(/browser|desktop|android|iphone & ipad|unknown/g, name => PLATFORM[name]);
const PER = { hour: 'по часам', day: 'по дням', month: 'по месяцам', hourly: 'по часам', daily: 'по дням', monthly: 'по месяцам' };
const lower = text => { const found = translate(text[0].toUpperCase() + text.slice(1)); return found[0].toLowerCase() + found.slice(1); };

const N = '([\\d\\s.,]+)';
const RULES = [
    // Leaderboards
    [`Top ${N} of ${N} players with a mission win`, (a, b) => `${a} лучших из ${many(b, ['игрока', 'игроков', 'игроков'])} с победами`],
    [`${N} players? with a mission win`, a => `${many(a, PEOPLE)} с победами`],
    ['Mission (\\d+)', a => `Миссия ${a}`],
    ['No matching players for (.+) as (\\w+) with the selected filters yet\\.', (a, b) => `В кампании ${translate(a)} за дом «${translate(b)}» игроков с такими фильтрами пока нет.`],
    ['No matching players for (.+) with the selected filters yet\\.', a => `В кампании ${translate(a)} игроков с такими фильтрами пока нет.`],
    ['Nobody has won a mission of (.+) as (\\w+) yet\\.', (a, b) => `В кампании ${a} за дом «${translate(b)}» миссий пока никто не прошёл.`],
    ['Nobody has won a mission of (.+) yet\\.', a => `В кампании ${translate(a)} миссий пока никто не прошёл.`],
    ['Original 16 missions \\((.+)\\)', a => `Первые 16 миссий (${a})`],
    ['Original 16 missions \\((.+?)\\) (\\d+)', (a, b) => `Первые 16 миссий (${a}) ${b}`],
    ['(.+) leaderboard by highest mission won, then win time', a => `${translate(a)}: по старшей миссии, затем по времени`],
    ['last updated (.+)', a => `обновлено ${a}`],
    ['Last (?:successful update|updated): (.+)', a => `Обновлено: ${a}`],
    ['tracking since (.+)', a => `учёт с ${a}`],
    [`${N} distinct players?`, a => many(a, ['разный игрок', 'разных игрока', 'разных игроков'])],
    [`${N} solo`, a => `${a} без ИИ`], [`${N} with same-house AI`, a => `${a} с ИИ в своём доме`],
    [`${N} recorded vanilla wins`, a => `${many(a, WINS)} в Vanilla`],
    [`Showing ${N} of ${N} recorded vanilla wins`, (a, b) => `Показано ${a} из ${b} побед в Vanilla`],
    ['Real elapsed time: (.+)', a => `Прошло на самом деле: ${a}`], ['Scenario: (.+)', a => `Сценарий: ${a}`], ['Reworked campaign scenario \\((.+)\\)', a => `Сценарий переработанной кампании (${a})`],
    [`${N} (\\w+) enemy houses defeated`, (a, b) => `Разбито вражеских домов: ${a} (${b})`], [`Buildings built: ${N}`, a => `Построено зданий: ${a}`], [`Enemy buildings built: ${N}`, a => `Построено зданий у противника: ${a}`],
    ['([A-Z][a-z]+) \\((Brutal|Hard|Medium)\\)', (a, b) => `${translate(a)} (${b})`],
    // Popular maps
    [`${N} single-player`, a => `${a} одиночных`], [`${N} multiplayer`, a => `${a} сетевых`], [`Top ${N} shown below`, a => `Ниже первые ${a}`],
    [`Top ${N} of ${N} custom maps`, (a, b) => `Первые ${a} из ${many(b, ['карты', 'карт', 'карт'])}`],
    [`${N} (?:matching )?multiplayer (?:custom )?maps?`, a => `${many(a, CARDS)} по сети`], [`${N} (?:matching )?single-player (?:custom )?maps?`, a => `${many(a, CARDS)} в одиночной игре`],
    [`${N} (?:matching |custom )maps?`, a => many(a, CARDS)],
    // Downloads
    [`Last ${N} hours`, a => `За ${many(a, ['час', 'часа', 'часов'])}`], [`Last ${N} minutes`, a => `За ${many(a, ['минуту', 'минуты', 'минут'])}`], ['Since (.+)', a => `С ${a}`],
    [`${N} recorded GitHub downloads?`, a => `${many(a, ['загрузка', 'загрузки', 'загрузок'])} с GitHub`], [`${N} TestFlight installs?`, a => `${many(a, ['установка', 'установки', 'установок'])} через TestFlight`],
    ['Recorded totals: (.+)', a => `Всего записано: ${a}`], ['(.+); GitHub history unavailable', a => `${a}; истории GitHub нет`],
    // Usage: sessions and players
    ['Updating', () => 'Обновляем'], ['showing statistics from (.+)', a => `показана статистика на ${a}`],
    ['Identified in (.+) of sessions', a => `Опознаны в ${a} сессий`], ['(.+%) of identified sessions', a => `${a} опознанных сессий`],
    ['Recorded sessions within this view, grouped by (\\w+)\\.?', a => `Записанные сессии за период, ${PER[a]}.`], ['Distinct identified players within this view, grouped by (\\w+)\\.?', a => `Разные опознанные игроки за период, ${PER[a]}.`],
    ['View exact (\\w+) (sessions|players)', (a, b) => `Точные числа: ${b === 'players' ? 'игроки' : 'сессии'} ${PER[a]}`],
    ['(Hourly|Daily) (sessions|players) over time', (a, b) => `${b === 'players' ? 'Игроки' : 'Сессии'} ${PER[a.toLowerCase()]}`],
    [`${N} (sessions|players)( so far)?`, (a, b, c) => many(a, b === 'players' ? PEOPLE : SESSIONS) + (c ? ' на данный момент' : '')],
    [`Projected ~${N} for the full (hour|day) \\((.+)% elapsed\\)`, (a, b, c) => `Прогноз ~${a} за ${b === 'hour' ? 'весь час' : 'весь день'} (прошло ${c}%)`],
    [`${N} of ${N} sessions unidentified`, (a, b) => `${a} из ${b} сессий без опознанного игрока`],
    [`(\\d{4}-[\\d-]+(?:[ T][\\d:]+)?): ${N} (sessions|players); (.+?)(?:; ${N} of ${N} sessions without an identified player)?`,
        (day, a, b, rest, c, d) => `${day}: ${many(a, b === 'players' ? PEOPLE : SESSIONS)}; ${platforms(rest)}` + (c ? `; ${c} из ${d} сессий без опознанного игрока` : '')],
    [`${N} of ${N} sessions in this view have no identified player and are left out of player counts\\. Players by platform: (.+?)\\.(?: ${N} players counted by anonymous installation ID\\.)?`,
        (a, b, rest, c) => `В ${a} из ${b} сессий за период игрок не опознан, и в число игроков они не входят. Игроки по платформам: ${rest.split(' · ').map(x => x.replace(/^(Browser|Desktop|iPhone & iPad)/, translate)).join(' · ')}.` + (c ? ` По анонимному идентификатору установки сосчитано: ${c}.` : '')],
    [`${N} single-player sessions`, a => `${many(a, ['одиночная сессия', 'одиночные сессии', 'одиночных сессий'])}`], [`${N} network multiplayer sessions\\.`, a => `${many(a, ['сетевая сессия', 'сетевые сессии', 'сетевых сессий'])}.`],
    ['Browser/desktop identification available from (.+?); Android and iPhone/iPad from engine (.+?)\\. Android app (.+?) and earlier \\(engine (.+?)\\) report as Desktop\\. Older or unmarked clients remain unknown\\.',
        (a, b, c, d) => `Браузер и компьютер различаются с ${a}; Android и iPhone/iPad — с движка ${b}. Приложение Android ${c} и старше (движок ${d}) числится как компьютер. Старые клиенты и клиенты без пометки остаются неизвестными.`],
    [`${N} identified players in this view\\. A player counts once in every mode and mod they played, so rows add up to more than the total\\. Games per player uses games with an identified player\\.`,
        a => `Опознанных игроков за период: ${a}. Игрок считается по одному разу в каждом своём режиме и моде, поэтому сумма строк больше общего числа. «Игр на игрока» учитывает только игры с опознанным игроком.`],
    ['Tracking began (.+?)\\. (Statistics cover .+?\\.) (Multiplayer history .+)', (a, b, c) => `Учёт начат ${a}. ${translate(b)} ${translate(c)}`],
    [`${N} other combinations`, a => `Другие сочетания: ${a}`],
    ['(.+) by platform', a => `${translate(a)} по платформам`], ['Rank (.+) by (.+) sessions', (a, b) => `Сортировать по сессиям: ${PLATFORM[b] || b}`],
    ['Sort countries by (.+)', a => `Сортировать страны: ${PLATFORM[a] || lower(a)}`],
    ['Located in (.+) of games', a => `Страна определена в ${a} игр`],
    ['(.+%) of located games', a => `${a} игр с известной страной`],
    [`Show all ${N} countries`, a => `Показать все ${a} стран`],
    [`Show top ${N} countries`, a => `Показать первые ${a} стран`],
    ['Country data starts on (.+?)\\. All games in this view have a recorded country\\.', a => `Данные по странам есть с ${a}. У всех игр за этот период указана страна.`],
    [`Country data starts on (.+?)\\. ${N} earlier or unlocated games in this view have no recorded country\\.`, (a, b) => `Данные по странам есть с ${a}. У ${b} более ранних или неопределённых игр за период страна не указана.`],
    [`${N} players?`, a => many(a, PEOPLE)],
    ['Players by (.+)', a => `Игроки: ${lower(a)}`], ['(.+) (engagement|wins)', (a, b) => `${translate(a)}: ${b === 'wins' ? 'победы' : 'что нравится'}`],
    ['(.+) ↓', a => `${translate(a)} ↓`],
    // Usage: likes and wins
    ['(?:Campaign l|L)evel (\\d+)', a => `Уровень ${a}`],
    ['(.+) \\((mode|mod|map|campaign level|dunecity mission)\\): (.+)', (a, b, c) => `${translate(a)} (${lower(b)}): ${c.split(', ').map(translate).join(', ')}`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players played the same row 3\\+ times and (.+?) came back on another day\\.',
        (a, b, c, d) => `По всей таблице: ${a} игр с отчётом о конце брошены, ${b} — в первую минуту; ${c} игроков сыграли в одно и то же 3 раза и чаще, ${d} вернулись в другой день.`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players went on to the next one\\.',
        (a, b, c) => `По всей таблице: ${a} игр с отчётом о конце брошены, ${b} — в первую минуту; ${c} игроков пошли дальше.`],
    [`${N} wins in ${N} tries`, (a, b) => `${many(a, WINS)} в ${many(b, ['попытке', 'попытках', 'попытках'])}`], ['Quit after (\\d+)\\+ min(?:utes)?', a => `Вышли после ${a}+ мин`], ['Left in first (\\d+) min', a => `Вышли в первые ${a} мин`],
    ['(.+%) of tries', a => `${a} попыток`], [`${N} of ${N} identified players with a try`, (a, b) => `${a} из ${many(b, ['опознанного игрока', 'опознанных игроков', 'опознанных игроков'])} с попыткой`], [`${N} of ${N}`, (a, b) => `${a} из ${b}`],
    [`(?:${N} games from version (\\S+) onward in this view, the first on (.+?)\\. |No games from version (\\S+) onward in this view\\. )${N} games from earlier versions are left out\\. ${N} counted games have no end report and ${N} finished without a human result; neither is a try\\.`,
        (a, v, day, none, old, open, rest) => (a ? `За период с версии ${v}: ${many(a, GAMES)}, первая ${day} ` : `За период нет игр с версии ${none}. `) + `Игры более ранних версий не учтены: ${old}. Без отчёта о конце: ${open}, завершились без результата для человека: ${rest}; попытками они не считаются.`],
    [`${N} games without an identified player`, a => `Без опознанного игрока: ${a}`], [`${N} lost`, a => `проиграно ${a}`], ['(.+%) of games won', a => `${a} игр выиграно`],
    ['First DuneCity Campaign game in this view: (.+)', a => `Первая игра кампании DuneCity за период: ${a}`],
    [`Page ${N} of ${N}`, (a, b) => `Страница ${a} из ${b}`], [`${N} games?`, a => many(a, GAMES)],
    // Support
    ['Thank you, (.+)!', a => `Спасибо, ${a}!`], ['You are on the supporters wall as (\\w+) until (.+)\\.', (a, b) => `Вы на стене спонсоров, уровень «${translate(a)}», до ${b}.`],
    ['(.+) Checking again in 15 seconds\\.', a => `${translate(a)} Проверим снова через 15 секунд.`], ['Supporter since (.+)', a => `Спонсор с ${a}`], ['sponsored by (.+)', a => `заказ: ${a}`],
    // Dune Bench
    ['game ([^;]+)', a => `игра ${a}`], ['suite (.+)', a => `набор ${a}`], ['observer route', () => 'режим наблюдателя'], ['(\\w[\\w-]*) route', a => `режим ${a}`], ['· (.+)', a => `· ${translate(a)}`], [`${N} reply failed`, a => `ошибок ответа: ${a}`], ['(.+) \\(development builds\\)', a => `${translate(a)} (сборки в разработке)`],
    [`${N} games; ${N} reply failures?`, (a, b) => `${many(a, GAMES)}; ошибок ответа: ${b}`], ['Best: Round (\\d+) of (\\d+)', (a, b) => `Лучшее: раунд ${a} из ${b}`],
    ['1v4 adaptive survival \\((\\d+) rounds, (.+?) draw limit, no fog of war\\)', (a, b) => `1 против 4, выживание (${a} раундов, ничья через ${b}, без тумана войны)`],
    ['Win R(\\d+) (.+)', (a, b) => `Победа, раунд ${a} ${b}`], ['R(\\d+) Win (.+)', (a, b) => `Р${a}: победа ${b}`], ['Draw (.+)', a => `Ничья ${a}`], ['Lost (.+ / .+)', a => `Поражение ${a}`],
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
    const russian = translate(text);
    if (russian !== text) node.data = node.data.replace(text, () => russian);
}
function translateAttributes(element) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
        const text = element.getAttribute(name);
        if (text) { const russian = translate(text); if (russian !== text) element.setAttribute(name, russian); }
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
    // Anything a script wrote before this moment. Bold words in a Russian sentence are the game's own English menu labels.
    document.querySelectorAll('main :is(p, li, dd, td, figcaption) strong').forEach(label => {
        if (/[а-яё]/i.test(label.parentElement.textContent)) label.translate = false;
    });
    document.querySelectorAll('main').forEach(translateTree);
});
})();

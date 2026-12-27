// The Spanish edition only (deploy/build_languages.py loads this first). The page scripts write English
// text; this puts it into Spanish as it appears. Text without a translation stays English.
(() => {
'use strict';

// Dates and numbers in Spanish, whatever locale a page script asks for.
for (const type of [Date, Number]) {
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
        const format = type.prototype[name];
        if (Object.hasOwn(type.prototype, name)) type.prototype[name] = function (_locale, options) { return format.call(this, 'es', options); };
    }
}

const EXACT = {
    // Leaderboards
    'All': 'Todos', 'All houses': 'Todas las casas', 'House': 'Casa', 'Atreides': 'Atreides', 'Harkonnen': 'Harkonnen', 'Ordos': 'Ordos',
    'Fremen': 'Fremen', 'Sardaukar': 'Sardaukar', 'Mercenary': 'Mercenarios', 'Rebels': 'Rebeldes',
    'Player': 'Jugador', 'Players': 'Jugadores', 'Highest mission': 'Misión más alta', 'Win time': 'Tiempo de victoria', 'Missions won': 'Misiones ganadas',
    'Enemies': 'Enemigos', 'Date': 'Fecha', 'Version': 'Versión', 'Final mission': 'Misión final',
    'Browser': 'Navegador', 'Desktop': 'Escritorio', 'Web': 'Web', 'Mixed': 'Variado', 'Unknown': 'Desconocido',
    'Refreshes hourly': 'Se actualiza cada hora', 'Refreshes daily': 'Se actualiza cada día', 'Refreshes every five minutes': 'Se actualiza cada cinco minutos',
    'Hourly update delayed': 'Actualización horaria retrasada', 'Daily update delayed': 'Actualización diaria retrasada', 'Update delayed': 'Actualización retrasada',
    'Updated hourly': 'Actualizado cada hora',
    'Leaderboard data is temporarily unavailable. Please try again shortly.': 'Los datos de la clasificación no están disponibles temporalmente. Inténtalo de nuevo en unos momentos.',
    'Update delayed. Showing the last available leaderboard.': 'Actualización retrasada. Se muestra la última clasificación disponible.',
    'All assistant AIs': 'Todas las IA asistentes', 'All versions': 'Todas las versiones', 'Qualifying wins': 'Victorias válidas', 'Fastest win': 'Victoria más rápida', 'Median win time': 'Tiempo mediano de victoria',
    'In-game time (excludes pauses)': 'Tiempo de juego (sin pausas)', 'Solo vs AI assisted': 'En solitario vs. asistido por IA', 'Solo vs AI support': 'En solitario vs. apoyo de IA', 'Solo': 'En solitario', 'AI assist': 'Ayuda de IA', 'AI support': 'Apoyo de IA',
    'No matching wins': 'No hay victorias que coincidan', 'Adjust filters to view entries': 'Ajusta los filtros para ver los resultados',
    'No vanilla Level 9 victories match the selected filters yet.': 'Todavía no hay victorias en el nivel 9 de Vanilla que coincidan con los filtros seleccionados.',
    'Units built': 'Unidades creadas', 'Units dest.': 'Unid. destr.', 'Units lost': 'Unidades perdidas', 'Bldgs dest.': 'Edif. destr.', 'Bldgs lost': 'Edificios perdidos',
    'Spice': 'Especia', 'Enemy spice': 'Especia enemiga', 'Enemy units': 'Unidades enemigas', 'Reworked': 'Renovado',
    'Vanilla Campaign Level 9 leaderboard ranked by win time': 'Clasificación del nivel 9 de la campaña Vanilla ordenada por tiempo de victoria',
    'Rank by win time': 'Posición por tiempo de victoria', 'Player display name': 'Nombre visible del jugador', 'In-game time taken to win (excludes pauses)': 'Tiempo de juego hasta la victoria (sin pausas)',
    'Player house and scenario': 'Casa del jugador y escenario', 'Enemy QuantBot difficulty and opponent count': 'Dificultad de QuantBot enemigo y número de oponentes',
    'AI sharing control of the player’s house': 'IA que comparte el control de la casa del jugador', 'AI sharing control of the human player’s house': 'IA que comparte el control de la casa del jugador humano',
    'Units produced by player': 'Unidades producidas por el jugador', 'Enemy units destroyed by player': 'Unidades enemigas destruidas por el jugador', 'Player units lost': 'Unidades perdidas del jugador',
    'Enemy structures destroyed by player': 'Estructuras enemigas destruidas por el jugador', 'Player structures lost': 'Estructuras perdidas del jugador', 'Spice harvested by player': 'Especia cosechada por el jugador',
    'Total spice harvested by all enemy houses': 'Especia total cosechada por todas las casas enemigas', 'Total units produced by all enemy houses': 'Unidades totales producidas por todas las casas enemigas',
    'Match date (UTC)': 'Fecha de la partida (UTC)', 'Game version': 'Versión del juego',
    // Popular maps
    'Total plays': 'Partidas totales', 'Multiplayer plays': 'Partidas multijugador', 'Single-player plays': 'Partidas en solitario', 'Distinct players': 'Jugadores distintos', 'Custom maps played': 'Mapas personalizados jugados',
    'Most played map': 'Mapa más jugado', 'Most players': 'Más jugadores', 'Matching current filter': 'Según el filtro actual', 'No matching maps': 'No hay mapas que coincidan',
    'Map': 'Mapa', 'Multiplayer': 'Multijugador', 'Single-player': 'Un jugador', 'Top mod': 'Mod principal', 'Last played': 'Última partida', 'Custom': 'Personalizado',
    'All time': 'Todo el tiempo', 'Last 90 days': 'Últimos 90 días', 'Last 30 days': 'Últimos 30 días', 'Last 24 hours': 'Últimas 24 horas',
    'Identified human players (all time)': 'Jugadores humanos identificados (todo el tiempo)', 'Identified human players (last 90 days)': 'Jugadores humanos identificados (últimos 90 días)', 'Identified human players (last 30 days)': 'Jugadores humanos identificados (últimos 30 días)',
    'No custom maps match the selected filters.': 'Ningún mapa personalizado coincide con los filtros seleccionados.', 'Popular custom maps ranked by plays and players': 'Mapas personalizados populares ordenados por partidas y jugadores',
    'Custom map stats are temporarily unavailable. Please try again shortly.': 'Las estadísticas de mapas personalizados no están disponibles temporalmente. Inténtalo de nuevo en unos momentos.',
    // Download statistics
    'Unavailable': 'No disponible', 'Not tracked': 'Sin registro', 'Incomplete': 'Incompleto', 'Monthly download history is being collected.': 'Se está recopilando el historial mensual de descargas.',
    'Download statistics are temporarily unavailable. Please try again later.': 'Las estadísticas de descargas no están disponibles temporalmente. Inténtalo de nuevo más tarde.',
    // Usage statistics
    'Recorded sessions': 'Sesiones registradas', 'All platforms': 'Todas las plataformas', 'Platform unknown': 'Plataforma desconocida', 'Excluded from platform shares': 'Excluido del reparto por plataforma',
    'Players since tracking began': 'Jugadores desde el inicio del registro', 'Distinct identified players, all time': 'Jugadores identificados distintos, histórico', 'iPhone & iPad': 'iPhone y iPad',
    'see note below': 'ver nota abajo', 'latest 12 months shown.': 'se muestran los últimos 12 meses.',
    'Hourly sessions': 'Sesiones por hora', 'Daily sessions': 'Sesiones por día', 'Hourly players': 'Jugadores por hora', 'Daily players': 'Jugadores por día',
    'Hour (UTC)': 'Hora (UTC)', 'Day (UTC)': 'Día (UTC)', 'Month (UTC)': 'Mes (UTC)', 'Total': 'Total', 'Sessions': 'Sesiones', 'Without an identified player': 'Sin jugador identificado', 'No activity recorded.': 'No hay actividad registrada.',
    'Mode': 'Modo', 'Mod': 'Mod', 'Level': 'Nivel', 'Campaign level': 'Nivel de campaña', 'Campaign level on Easy': 'Nivel de campaña en Fácil', 'DuneCity mission': 'Misión de DuneCity', 'Opponent difficulty': 'Dificultad del oponente',
    'Country': 'País', 'Countries': 'Países', 'Share of games': 'Proporción de partidas', 'Top country by games': 'País líder en partidas', 'Top country by players': 'País líder en jugadores', 'Players and games by country': 'Jugadores y partidas por país', 'No identified players yet': 'Aún no hay jugadores identificados', 'Country tracking has not recorded any games yet.': 'El seguimiento por país aún no ha registrado ninguna partida.',
    'Campaign': 'Campaña', 'Custom single-player': 'Partida personalizada en solitario', 'DuneCity Campaign': 'Campaña de DuneCity', 'Network multiplayer': 'Multijugador en red', 'Skirmish': 'Escaramuza', 'Other modes': 'Otros modos',
    'Share of players': 'Proporción de jugadores', 'Modes played': 'Modos jugados', 'Mods played': 'Mods jugados', 'Games per player': 'Partidas por jugador',
    'Games': 'Partidas', 'Quit': 'Abandonos', 'Quit within 1 min': 'Abandonos en 1 min', 'Played 3+ times': 'Jugado 3+ veces', 'Came back another day': 'Volvió otro día', 'Went on to next': 'Pasó al siguiente',
    'Typical finished game': 'Partida terminada típica', 'Verdict': 'Veredicto', 'Average': 'Promedio', 'Too few games': 'Pocas partidas', '▲ Liked': '▲ Gusta', '▼ Disliked': '▼ No gusta', '◆ Mixed': '◆ Mixto',
    'players come back on other days': 'los jugadores vuelven otros días', 'players play it 3+ times': 'los jugadores lo juegan 3+ veces', 'fewer quits': 'menos abandonos', 'more players go on to the next': 'más jugadores pasan al siguiente',
    'many quit within a minute': 'muchos abandonan en el primer minuto', 'more quits': 'más abandonos', 'players rarely come back': 'los jugadores rara vez vuelven', 'few players go on to the next': 'pocos jugadores pasan al siguiente',
    'Nothing stands out as liked in this period.': 'Nada destaca como favorito en este periodo.', 'Nothing stands out as disliked in this period.': 'Nada destaca como impopular en este periodo.',
    'Win rate': 'Tasa de victorias', 'Lost': 'Derrotas', 'Won': 'Victorias', 'Tries': 'Intentos', 'Games played to a defeat': 'Partidas jugadas hasta la derrota', 'Players who won': 'Jugadores que ganaron',
    'Mission': 'Misión', 'Starts': 'Inicios', 'Early exit': 'Salida temprana', 'No end report': 'Sin informe final', 'Mission starts in this view': 'Inicios de misión en esta vista',
    'Games per hour': 'Partidas por hora', 'Games per day': 'Partidas por día', 'Players per hour': 'Jugadores por hora', 'Players per day': 'Jugadores por día',
    'Opponent': 'Oponente', 'Assistance': 'Asistencia', 'Difficulty': 'Dificultad', 'Teammate': 'Aliado', 'Platform': 'Plataforma', 'Other AI': 'Otra IA', 'Classic AI': 'IA clásica', 'Campaign AI': 'IA de campaña', 'Support AI': 'IA de apoyo',
    'AI sharing the human’s house': 'IA que comparte la casa del humano', 'Regular AI sharing control': 'IA normal compartiendo control', 'AI ally in another house': 'IA aliada en otra casa',
    'Finished': 'Terminadas', 'Human win': 'Victoria humana', 'Human loss': 'Derrota humana', 'Platform / mode': 'Plataforma / modo', 'Measured': 'Medido', 'Median': 'Mediana', 'Longest': 'Más larga', 'Longest result': 'Resultado de la más larga',
    'Finished / unclassified': 'Terminada / sin clasificar', 'Level-1 starts': 'Inicios del nivel 1', 'Exits ≤60s': 'Salidas ≤60 s', 'Share of starts': 'Proporción de inicios', 'DuneCity Campaign missions': 'Misiones de la campaña DuneCity', 'City builder': 'Constructor de ciudades',
    'Started (UTC)': 'Inicio (UTC)', 'Newest first': 'Más recientes primero', 'Recorded multiplayer games': 'Partidas multijugador registradas',
    'Game history is temporarily unavailable. Please try again shortly.': 'El historial de partidas no está disponible temporalmente. Inténtalo de nuevo en unos momentos.', 'Game history is not available on this server yet.': 'El historial de partidas aún no está disponible en este servidor.',
    'No games on this page.': 'No hay partidas en esta página.', 'No multiplayer games with two or more human players have been recorded yet.': 'Aún no se han registrado partidas multijugador con dos o más jugadores humanos.',
    'Update delayed. Showing the last available statistics.': 'Actualización retrasada. Se muestran las últimas estadísticas disponibles.', 'Statistics are temporarily unavailable. Please try again shortly.': 'Las estadísticas no están disponibles temporalmente. Inténtalo de nuevo en unos momentos.',
    'Multiplayer history below lists games with at least two recorded human players.': 'El historial multijugador siguiente muestra partidas con al menos dos jugadores humanos registrados.',
    'Statistics cover games reported to the metaserver.': 'Las estadísticas abarcan las partidas reportadas al metaservidor.',
    // Support page
    'Bronze': 'Bronce', 'Silver': 'Plata', 'Gold': 'Oro', 'Small': 'Pequeña', 'Large': 'Grande', 'Copied': 'Copiado', 'Opening PayPal…': 'Abriendo PayPal…', 'Checking the transaction…': 'Comprobando la transacción…',
    'Could not reach dunelegacy.com…': 'No se pudo conectar con dunelegacy.com…', 'Something went wrong. Please try again.': 'Algo salió mal. Inténtalo de nuevo.', 'Donations are temporarily unavailable.': 'Las donaciones no están disponibles temporalmente.',
    'Paste the transaction hash: 0x followed by 64 characters.': 'Pega el hash de la transacción: 0x seguido de 64 caracteres.', 'Be the first': 'Sé el primero', 'No sponsored features yet.': 'Aún no hay funciones patrocinadas.',
    'PayPal has not confirmed this payment yet. Your entry appears automatically once it does.': 'PayPal aún no ha confirmado este pago. Tu entrada aparecerá automáticamente en cuanto lo haga.',
    'Your payment is confirmed. The GitHub issue for your feature will be created within a few minutes and listed below.': 'Tu pago está confirmado. El issue en GitHub para tu función se creará en unos minutos y aparecerá abajo.',
    'Your sponsored feature is now': 'Tu función patrocinada ya está aquí:',
    // Dune Bench
    'Self-reported': 'Reportado por el autor', 'Run by us': 'Ejecutado por nosotros', 'Maps': 'Mapas', 'Subscription': 'Suscripción', 'No fee': 'Gratis', 'Not recorded': 'No registrado', 'No wins': 'Sin victorias', 'Win / Loss / Draw': 'Victorias / Derrotas / Empates',
    'QuantBot W / L / D': 'QuantBot V / D / E', 'Game': 'Partida', 'Pending': 'Pendiente', 'Reply failed': 'Fallo de respuesta', 'Human-assisted': 'Asistido por humano', 'Learns between games': 'Aprende entre partidas',
    'Results unavailable': 'Resultados no disponibles', 'No model has played this tier yet.': 'Ningún modelo ha jugado este nivel todavía.', 'Seat routes': 'Rutas de participación', 'All against Atreides': 'Todos contra Atreides', 'Method': 'Método',
    'development builds': 'compilaciones en desarrollo', 'pre-release runs': 'ejecuciones preliminares', 'small samples.': 'muestras pequeñas.', 'observer': 'observador', 'human seat': 'asiento humano', 'Pre-release core': 'Núcleo preliminar', 'no model runs yet': 'aún sin ejecuciones de modelos', 'reply failed': 'fallo de respuesta',
    'ranked by earliest win, then draw, then longest survival.': 'ordenado por victoria más rápida, luego empate y luego mayor supervivencia.',
};

const number = text => Number(text.replace(/\s/g, '').replace(/,(?=\d{3}(?:\D|$))/g, '').replace(',', '.'));
const plural = new Intl.PluralRules('es');
const PEOPLE = ['jugador', 'jugadores'], GAMES = ['partida', 'partidas'], WINS = ['victoria', 'victorias'], SESSIONS = ['sesión', 'sesiones'], CARDS = ['mapa', 'mapas'];
/** "5 partidas": the count with the form of the word that goes with it. */
function many(count, forms) {
    return count + ' ' + forms[plural.select(number(count)) === 'one' ? 0 : 1];
}
const PLATFORM = { browser: 'navegador', desktop: 'escritorio', android: 'Android', 'iphone & ipad': 'iPhone y iPad', unknown: 'desconocido', total: 'total' };
const platforms = text => text.replace(/browser|desktop|android|iphone & ipad|unknown/g, name => PLATFORM[name]);
const PER = { hour: 'por hora', day: 'por día', month: 'por mes', hourly: 'por hora', daily: 'por día', monthly: 'por mes' };
const lower = text => { const found = translate(text[0].toUpperCase() + text.slice(1)); return found[0].toLowerCase() + found.slice(1); };

const N = '([\\d\\s.,]+)';
const RULES = [
    // Leaderboards
    [`Top ${N} of ${N} players with a mission win`, (a, b) => `Los ${a} mejores de ${many(b, PEOPLE)} con una misión ganada`],
    [`${N} players? with a mission win`, a => `${many(a, PEOPLE)} con una misión ganada`],
    ['Mission (\\d+)', a => `Misión ${a}`],
    ['No matching players for (.+) as (\\w+) with the selected filters yet\\.', (a, b) => `Todavía no hay jugadores para ${translate(a)} con ${translate(b)} que coincidan con los filtros seleccionados.`],
    ['No matching players for (.+) with the selected filters yet\\.', a => `Todavía no hay jugadores para ${translate(a)} que coincidan con los filtros seleccionados.`],
    ['Nobody has won a mission of (.+) as (\\w+) yet\\.', (a, b) => `Nadie ha ganado una misión de ${translate(a)} con ${translate(b)} todavía.`],
    ['Nobody has won a mission of (.+) yet\\.', a => `Nadie ha ganado una misión de ${translate(a)} todavía.`],
    ['Original 16 missions \\((.+)\\)', a => `16 misiones originales (${a})`],
    ['Original 16 missions \\((.+?)\\) (\\d+)', (a, b) => `16 misiones originales (${a}) ${b}`],
    ['(.+) leaderboard by highest mission won, then win time', a => `Clasificación de ${translate(a)} por misión más alta ganada y luego tiempo de victoria`],
    ['last updated (.+)', a => `última actualización: ${a}`],
    ['Last (?:successful update|updated): (.+)', a => `Última actualización: ${a}`],
    ['tracking since (.+)', a => `seguimiento desde ${a}`],
    [`${N} distinct players?`, a => many(a, ['jugador distinto', 'jugadores distintos'])],
    [`${N} solo`, a => `${a} en solitario`], [`${N} with same-house AI`, a => `${a} con IA en la misma casa`],
    [`${N} recorded vanilla wins`, a => `${many(a, ['victoria registrada', 'victorias registradas'])} en Vanilla`],
    [`Showing ${N} of ${N} recorded vanilla wins`, (a, b) => `Mostrando ${a} de ${many(b, ['victoria registrada', 'victorias registradas'])} en Vanilla`],
    ['Real elapsed time: (.+)', a => `Tiempo real transcurrido: ${a}`], ['Scenario: (.+)', a => `Escenario: ${a}`], ['Reworked campaign scenario \\((.+)\\)', a => `Escenario de campaña renovada (${a})`],
    [`${N} (\\w+) enemy houses defeated`, (a, b) => `${many(a, ['casa enemiga derrotada', 'casas enemigas derrotadas'])} (${b})`], [`Buildings built: ${N}`, a => `Edificios construidos: ${a}`], [`Enemy buildings built: ${N}`, a => `Edificios enemigos construidos: ${a}`],
    ['([A-Z][a-z]+) \\((Brutal|Hard|Medium)\\)', (a, b) => `${translate(a)} (${b})`],
    // Popular maps
    [`${N} single-player`, a => `${a} en solitario`], [`${N} multiplayer`, a => `${a} multijugador`], [`Top ${N} shown below`, a => `Los ${a} primeros se muestran abajo`],
    [`Top ${N} of ${N} custom maps`, (a, b) => `Los ${a} mejores de ${many(b, ['mapa personalizado', 'mapas personalizados'])}`],
    [`${N} (?:matching )?multiplayer (?:custom )?maps?`, a => `${many(a, CARDS)} multijugador`], [`${N} (?:matching )?single-player (?:custom )?maps?`, a => `${many(a, CARDS)} en solitario`],
    [`${N} (?:matching |custom )maps?`, a => many(a, CARDS)],
    // Downloads
    [`Last ${N} hours`, a => number(a) === 1 ? 'Última 1 hora' : `Últimas ${a} horas`], [`Last ${N} minutes`, a => number(a) === 1 ? 'Último 1 minuto' : `Últimos ${a} minutos`], ['Since (.+)', a => `Desde ${a}`],
    [`${N} recorded GitHub downloads?`, a => `${many(a, ['descarga registrada', 'descargas registradas'])} de GitHub`], [`${N} TestFlight installs?`, a => `${many(a, ['instalación', 'instalaciones'])} de TestFlight`],
    ['Recorded totals: (.+)', a => `Totales registrados: ${a}`], ['(.+); GitHub history unavailable', a => `${a}; historial de GitHub no disponible`],
    // Usage: sessions and players
    ['Updating', () => 'Actualizando'], ['showing statistics from (.+)', a => `mostrando estadísticas de ${a}`],
    ['Identified in (.+) of sessions', a => `Identificado en el ${a} de las sesiones`], ['(.+%) of identified sessions', a => `${a} de las sesiones identificadas`],
    ['Recorded sessions within this view, grouped by (\\w+)\\.?', a => `Sesiones registradas en esta vista, agrupadas ${PER[a] || a}.`], ['Distinct identified players within this view, grouped by (\\w+)\\.?', a => `Jugadores identificados distintos en esta vista, agrupados ${PER[a] || a}.`],
    ['View exact (\\w+) (sessions|players)', (a, b) => `Ver cifras exactas: ${b === 'players' ? 'jugadores' : 'sesiones'} ${PER[a] || a}`],
    ['(Hourly|Daily) (sessions|players) over time', (a, b) => `${b === 'players' ? 'Jugadores' : 'Sesiones'} ${PER[a.toLowerCase()] || a} a lo largo del tiempo`],
    [`${N} (sessions|players)( so far)?`, (a, b, c) => many(a, b === 'players' ? PEOPLE : SESSIONS) + (c ? ' hasta ahora' : '')],
    [`Projected ~${N} for the full (hour|day) \\((.+)% elapsed\\)`, (a, b, c) => `Proyección ~${a} para ${b === 'hour' ? 'la hora completa' : 'el día completo'} (${c}% transcurrido)`],
    [`${N} of ${N} sessions unidentified`, (a, b) => `${a} de ${b} sesiones sin identificar`],
    [`(\\d{4}-[\\d-]+(?:[ T][\\d:]+)?): ${N} (sessions|players); (.+?)(?:; ${N} of ${N} sessions without an identified player)?`,
        (day, a, b, rest, c, d) => `${day}: ${many(a, b === 'players' ? PEOPLE : SESSIONS)}; ${platforms(rest)}` + (c ? `; ${c} de ${d} sesiones sin jugador identificado` : '')],
    [`${N} of ${N} sessions in this view have no identified player and are left out of player counts\\. Players by platform: (.+?)\\.(?: ${N} players counted by anonymous installation ID\\.)?`,
        (a, b, rest, c) => `${a} de ${b} sesiones en esta vista no tienen jugador identificado y quedan fuera del recuento de jugadores. Jugadores por plataforma: ${rest.split(' · ').map(x => x.replace(/^(Browser|Desktop|iPhone & iPad)/, translate)).join(' · ')}.` + (c ? (number(c) === 1 ? ' 1 jugador contado por ID de instalación anónimo.' : ` ${c} jugadores contados por ID de instalación anónimo.`) : '')],
    [`${N} single-player sessions`, a => many(a, ['sesión en solitario', 'sesiones en solitario'])], [`${N} network multiplayer sessions\\.`, a => `${many(a, ['sesión multijugador en red', 'sesiones multijugador en red'])}.`],
    ['Browser/desktop identification available from (.+?); Android and iPhone/iPad from engine (.+?)\\. Android app (.+?) and earlier \\(engine (.+?)\\) report as Desktop\\. Older or unmarked clients remain unknown\\.',
        (a, b, c, d) => `La identificación de navegador y escritorio está disponible desde ${a}; Android y iPhone/iPad desde el motor ${b}. La aplicación de Android ${c} y anteriores (motor ${d}) se registran como Escritorio. Los clientes más antiguos o sin marcar figuran como desconocidos.`],
    [`${N} identified players in this view\\. A player counts once in every mode and mod they played, so rows add up to more than the total\\. Games per player uses games with an identified player\\.`,
        a => `${many(a, ['jugador identificado', 'jugadores identificados'])} en esta vista. Cada jugador se cuenta una vez en cada modo y mod que jugó, por lo que las filas suman más que el total. «Partidas por jugador» utiliza solo partidas con jugador identificado.`],
    ['Tracking began (.+?)\\. (Statistics cover .+?\\.) (Multiplayer history .+)', (a, b, c) => `El seguimiento comenzó el ${a}. ${translate(b)} ${translate(c)}`],
    [`${N} other combinations`, a => many(a, ['otra combinación', 'otras combinaciones'])],
    ['(.+) by platform', a => `${translate(a)} por plataforma`], ['Rank (.+) by (.+) sessions', (a, b) => `Ordenar por sesiones de ${PLATFORM[b] || b}`],
    ['Sort countries by (.+)', a => `Ordenar países por ${PLATFORM[a] || lower(a)}`],
    ['Located in (.+) of games', a => `País localizado en el ${a} de las partidas`],
    ['(.+%) of located games', a => `${a} de las partidas localizadas`],
    [`Show all ${N} countries`, a => `Mostrar los ${a} países`],
    [`Show top ${N} countries`, a => `Mostrar los ${a} principales países`],
    ['Country data starts on (.+?)\\. All games in this view have a recorded country\\.', a => `Los datos por país comienzan el ${a}. Todas las partidas en esta vista tienen país registrado.`],
    [`Country data starts on (.+?)\\. ${N} earlier or unlocated games in this view have no recorded country\\.`, (a, b) => `Los datos por país comienzan el ${a}. ${many(b, ['partida anterior o sin localizar', 'partidas anteriores o sin localizar'])} en esta vista no ${number(b) === 1 ? 'tiene' : 'tienen'} país registrado.`],
    [`${N} players?`, a => many(a, PEOPLE)],
    ['Players by (.+)', a => `Jugadores por ${lower(a)}`], ['(.+) (engagement|wins)', (a, b) => `${translate(a)}: ${b === 'wins' ? 'victorias' : 'interés'}`],
    ['(.+) ↓', a => `${translate(a)} ↓`],
    // Usage: likes and wins
    ['(?:Campaign l|L)evel (\\d+)', a => `Nivel ${a}`],
    ['(.+) \\((mode|mod|map|campaign level|dunecity mission)\\): (.+)', (a, b, c) => `${translate(a)} (${lower(b)}): ${c.split(', ').map(translate).join(', ')}`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players played the same row 3\\+ times and (.+?) came back on another day\\.',
        (a, b, c, d) => `En toda esta tabla: se abandonó el ${a} de las partidas con informe final, el ${b} en el primer minuto; el ${c} de los jugadores jugó lo mismo 3+ veces y el ${d} volvió otro día.`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players went on to the next one\\.',
        (a, b, c) => `En toda esta tabla: se abandonó el ${a} de las partidas con informe final, el ${b} en el primer minuto; el ${c} de los jugadores pasó al siguiente.`],
    [`${N} wins in ${N} tries`, (a, b) => `${many(a, WINS)} en ${many(b, ['intento', 'intentos'])}`], ['Quit after (\\d+)\\+ min(?:utes)?', a => `Abandono tras ${a}+ min`], ['Left in first (\\d+) min', a => `Salida en los primeros ${a} min`],
    ['(.+%) of tries', a => `${a} de los intentos`], [`${N} of ${N} identified players with a try`, (a, b) => `${a} de ${many(b, ['jugador identificado', 'jugadores identificados'])} con algún intento`], [`${N} of ${N}`, (a, b) => `${a} de ${b}`],
    [`(?:${N} games from version (\\S+) onward in this view, the first on (.+?)\\. |No games from version (\\S+) onward in this view\\. )${N} games from earlier versions are left out\\. ${N} counted games have no end report and ${N} finished without a human result; neither is a try\\.`,
        (a, v, day, none, old, open, rest) => (a ? `${many(a, GAMES)} desde la versión ${v} en adelante en esta vista, la primera el ${day}. ` : `No hay partidas desde la versión ${none} en adelante en esta vista. `) + `Se excluyen ${many(old, GAMES)} de versiones anteriores. ${many(open, ['partida contada no tiene', 'partidas contadas no tienen'])} informe final y ${number(rest) === 1 ? '1 terminó' : `${rest} terminaron`} sin resultado humano; ninguna cuenta como intento.`],
    [`${N} games without an identified player`, a => `${many(a, GAMES)} sin jugador identificado`], [`${N} lost`, a => number(a) === 1 ? '1 perdida' : `${a} perdidas`], ['(.+%) of games won', a => `${a} de partidas ganadas`],
    ['First DuneCity Campaign game in this view: (.+)', a => `Primera partida de la campaña DuneCity en esta vista: ${a}`],
    [`Page ${N} of ${N}`, (a, b) => `Página ${a} de ${b}`], [`${N} games?`, a => many(a, GAMES)],
    // Support
    ['Thank you, (.+)!', a => `¡Gracias, ${a}!`], ['You are on the supporters wall as (\\w+) until (.+)\\.', (a, b) => `Estás en el muro de colaboradores como ${translate(a)} hasta el ${b}.`],
    ['(.+) Checking again in 15 seconds\\.', a => `${translate(a)} Volvemos a comprobar en 15 segundos.`], ['Supporter since (.+)', a => `Colaborador desde ${a}`], ['sponsored by (.+)', a => `patrocinado por ${a}`],
    // Dune Bench
    ['game ([^;]+)', a => `partida ${a}`], ['suite (.+)', a => `conjunto ${a}`], ['observer route', () => 'ruta de observador'], ['(\\w[\\w-]*) route', a => `ruta ${a}`], ['· (.+)', a => `· ${translate(a)}`], [`${N} reply failed`, a => `${a} con fallo de respuesta`], ['(.+) \\(development builds\\)', a => `${translate(a)} (compilaciones en desarrollo)`],
    [`${N} games; ${N} reply failures?`, (a, b) => `${many(a, GAMES)}; ${many(b, ['fallo de respuesta', 'fallos de respuesta'])}`], ['Best: Round (\\d+) of (\\d+)', (a, b) => `Mejor: ronda ${a} de ${b}`],
    ['1v4 adaptive survival \\((\\d+) rounds, (.+?) draw limit, no fog of war\\)', (a, b) => `Supervivencia adaptativa 1v4 (${a} rondas, límite de empate ${b}, sin niebla de guerra)`],
    ['Win R(\\d+) (.+)', (a, b) => `Victoria R${a} ${b}`], ['R(\\d+) Win (.+)', (a, b) => `R${a} Victoria ${b}`], ['Draw (.+)', a => `Empate ${a}`], ['Lost (.+ / .+)', a => `Derrota ${a}`],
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
    const spanish = translate(text);
    if (spanish !== text) node.data = node.data.replace(text, () => spanish);
}
function translateAttributes(element) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
        const text = element.getAttribute(name);
        if (text) { const spanish = translate(text); if (spanish !== text) element.setAttribute(name, spanish); }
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
    // Anything a script wrote before this moment. Bold words in a Spanish sentence are the game's own English menu labels.
    document.querySelectorAll('main :is(p, li, dd, td, figcaption) strong').forEach(label => {
        if (/[áéíóúñ¿¡]/i.test(label.parentElement.textContent)) label.translate = false;
    });
    document.querySelectorAll('main').forEach(translateTree);
});
})();

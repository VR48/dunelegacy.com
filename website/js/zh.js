// The Simplified Chinese edition only (deploy/build_languages.py loads this first). The page scripts write English
// text; this puts it into Simplified Chinese as it appears. Text without a translation stays English.
(() => {
'use strict';

// Dates and numbers in Simplified Chinese, whatever locale a page script asks for.
for (const type of [Date, Number]) {
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
        const format = type.prototype[name];
        if (Object.hasOwn(type.prototype, name)) type.prototype[name] = function (_locale, options) { return format.call(this, 'zh-CN', options); };
    }
}

const EXACT = {
    // Leaderboards
    'All': '全部', 'All houses': '所有家族', 'House': '家族', 'Atreides': '厄崔迪', 'Harkonnen': '哈克南', 'Ordos': '奥多斯',
    'Fremen': '弗雷曼', 'Sardaukar': '萨多卡', 'Mercenary': '雇佣兵', 'Rebels': '反叛军',
    'Player': '玩家', 'Players': '玩家', 'Highest mission': '最高任务', 'Win time': '胜利时间', 'Missions won': '获胜任务数',
    'Enemies': '对手', 'Date': '日期', 'Version': '版本', 'Final mission': '最终任务',
    'Browser': '浏览器', 'Desktop': '桌面端', 'Web': '网页端', 'Mixed': '混合', 'Unknown': '未知',
    'Refreshes hourly': '每小时更新', 'Refreshes daily': '每天更新', 'Refreshes every five minutes': '每五分钟更新',
    'Hourly update delayed': '每小时更新延迟', 'Daily update delayed': '每日更新延迟', 'Update delayed': '更新延迟',
    'Updated hourly': '每小时更新',
    'Leaderboard data is temporarily unavailable. Please try again shortly.': '排行榜数据暂时不可用，请稍后再试。',
    'Update delayed. Showing the last available leaderboard.': '更新延迟，当前显示的是最近一次可用的排行榜。',
    'All assistant AIs': '所有辅助 AI', 'All versions': '所有版本', 'Qualifying wins': '有效胜利', 'Fastest win': '最快胜利', 'Median win time': '中位胜利时间',
    'In-game time (excludes pauses)': '游戏内时间（不含暂停）', 'Solo vs AI assisted': '独立操作与 AI 辅助', 'Solo vs AI support': '独立操作与 AI 支援', 'Solo': '独立操作', 'AI assist': 'AI 辅助', 'AI support': 'AI 支援',
    'No matching wins': '没有符合条件的胜利', 'Adjust filters to view entries': '请调整筛选条件以查看记录',
    'No vanilla Level 9 victories match the selected filters yet.': '暂无符合所选筛选条件的原版第 9 关胜利记录。',
    'Units built': '建造单位', 'Units dest.': '摧毁单位', 'Units lost': '损失单位', 'Bldgs dest.': '摧毁建筑', 'Bldgs lost': '损失建筑',
    'Spice': '香料', 'Enemy spice': '敌方香料', 'Enemy units': '敌方单位', 'Reworked': '重制版',
    'Vanilla Campaign Level 9 leaderboard ranked by win time': '原版战役第 9 关按胜利时间排名的排行榜',
    'Rank by win time': '按胜利时间排名', 'Player display name': '玩家显示名称', 'In-game time taken to win (excludes pauses)': '获胜所用游戏内时间（不含暂停）',
    'Player house and scenario': '玩家家族与剧本', 'Enemy QuantBot difficulty and opponent count': '敌方 QuantBot 难度与对手数量',
    'AI sharing control of the player’s house': '与玩家共同控制同一家族的 AI', 'AI sharing control of the human player’s house': '与人类玩家共同控制同一家族的 AI',
    'Units produced by player': '玩家生产的单位数', 'Enemy units destroyed by player': '玩家摧毁的敌方单位数', 'Player units lost': '玩家损失的单位数',
    'Enemy structures destroyed by player': '玩家摧毁的敌方建筑数', 'Player structures lost': '玩家损失的建筑数', 'Spice harvested by player': '玩家采集的香料',
    'Total spice harvested by all enemy houses': '所有敌方家族采集的香料总量', 'Total units produced by all enemy houses': '所有敌方家族生产的单位总数',
    'Match date (UTC)': '对局日期 (UTC)', 'Game version': '游戏版本',
    // Popular maps
    'Total plays': '总游玩次数', 'Multiplayer plays': '多人对局次数', 'Single-player plays': '单人游玩次数', 'Distinct players': '独立玩家数', 'Custom maps played': '已游玩自定义地图',
    'Most played map': '最热门地图', 'Most players': '最多玩家', 'Matching current filter': '符合当前筛选', 'No matching maps': '没有符合条件的地图',
    'Map': '地图', 'Multiplayer': '多人联机', 'Single-player': '单人游戏', 'Top mod': '最常用模组', 'Last played': '最近游玩', 'Custom': '自定义',
    'All time': '全部时间', 'Last 90 days': '最近 90 天', 'Last 30 days': '最近 30 天', 'Last 24 hours': '最近 24 小时',
    'Identified human players (all time)': '已识别人类玩家（全部时间）', 'Identified human players (last 90 days)': '已识别人类玩家（最近 90 天）', 'Identified human players (last 30 days)': '已识别人类玩家（最近 30 天）',
    'No custom maps match the selected filters.': '没有符合所选筛选条件的自定义地图。', 'Popular custom maps ranked by plays and players': '按游玩次数和玩家数排名的热门自定义地图',
    'Custom map stats are temporarily unavailable. Please try again shortly.': '自定义地图统计暂时不可用，请稍后再试。',
    // Download statistics
    'Unavailable': '不可用', 'Not tracked': '未统计', 'Incomplete': '数据不完整', 'Monthly download history is being collected.': '正在收集按月下载历史数据。',
    'Download statistics are temporarily unavailable. Please try again later.': '下载统计暂时不可用，请稍后再试。',
    // Usage statistics
    'Recorded sessions': '已记录会话', 'All platforms': '所有平台', 'Platform unknown': '平台未知', 'Excluded from platform shares': '不计入平台占比',
    'Players since tracking began': '统计开始以来的玩家数', 'Distinct identified players, all time': '全部时间已识别的独立玩家', 'iPhone & iPad': 'iPhone 和 iPad',
    'see note below': '见下方说明', 'latest 12 months shown.': '仅显示最近 12 个月。',
    'Hourly sessions': '每小时会话', 'Daily sessions': '每日会话', 'Hourly players': '每小时玩家', 'Daily players': '每日玩家',
    'Hour (UTC)': '小时 (UTC)', 'Day (UTC)': '日期 (UTC)', 'Month (UTC)': '月份 (UTC)', 'Total': '总计', 'Sessions': '会话数', 'Without an identified player': '未识别到玩家', 'No activity recorded.': '暂无活动记录。',
    'Mode': '模式', 'Mod': '模组', 'Level': '关卡', 'Campaign level': '战役关卡', 'Campaign level on Easy': '简单难度战役关卡', 'DuneCity mission': 'DuneCity 任务', 'Opponent difficulty': '对手难度',
    'Country': '国家/地区', 'Countries': '国家/地区', 'Share of games': '对局占比', 'Top country by games': '对局最多国家/地区', 'Top country by players': '玩家最多国家/地区', 'Players and games by country': '各国家/地区的玩家与对局', 'No identified players yet': '暂无已识别玩家', 'Country tracking has not recorded any games yet.': '国家/地区统计尚未记录任何对局。',
    'Campaign': '战役', 'Custom single-player': '自定义单人游戏', 'DuneCity Campaign': 'DuneCity 战役', 'Network multiplayer': '网络多人联机', 'Skirmish': '遭遇战', 'Other modes': '其他模式',
    'Share of players': '玩家占比', 'Modes played': '游玩模式', 'Mods played': '游玩模组', 'Games per player': '人均对局数',
    'Games': '对局数', 'Quit': '中途退出', 'Quit within 1 min': '1 分钟内退出', 'Played 3+ times': '游玩 3 次及以上', 'Came back another day': '改日回访', 'Went on to next': '继续下一关',
    'Typical finished game': '典型完赛时长', 'Verdict': '评价', 'Average': '一般', 'Too few games': '对局数过少', '▲ Liked': '▲ 受欢迎', '▼ Disliked': '▼ 不受欢迎', '◆ Mixed': '◆ 褒贬不一',
    'players come back on other days': '玩家会在其他天回访', 'players play it 3+ times': '玩家会游玩 3 次及以上', 'fewer quits': '中途退出较少', 'more players go on to the next': '更多玩家继续下一关',
    'many quit within a minute': '许多人在 1 分钟内退出', 'more quits': '中途退出较多', 'players rarely come back': '玩家很少回访', 'few players go on to the next': '很少有玩家继续下一关',
    'Nothing stands out as liked in this period.': '在此期间没有明显特别受欢迎的项目。', 'Nothing stands out as disliked in this period.': '在此期间没有明显特别不受欢迎的项目。',
    'Win rate': '胜率', 'Lost': '败北', 'Won': '胜利', 'Tries': '尝试次数', 'Games played to a defeat': '打到战败的对局', 'Players who won': '获胜玩家',
    'Mission': '任务', 'Starts': '开局数', 'Early exit': '过早退出', 'No end report': '无结束报告', 'Mission starts in this view': '当前统计中的任务开局数',
    'Games per hour': '每小时对局', 'Games per day': '每日对局', 'Players per hour': '每小时玩家', 'Players per day': '每日玩家',
    'Opponent': '对手', 'Assistance': '辅助', 'Difficulty': '难度', 'Teammate': '队友', 'Platform': '平台', 'Other AI': '其他 AI', 'Classic AI': '经典 AI', 'Campaign AI': '战役 AI', 'Support AI': '支援 AI',
    'AI sharing the human’s house': '与人类玩家共享家族控制的 AI', 'Regular AI sharing control': '共同控制同一家族的常规 AI', 'AI ally in another house': '另一家族中的 AI 盟友',
    'Finished': '已结束', 'Human win': '人类获胜', 'Human loss': '人类战败', 'Platform / mode': '平台 / 模式', 'Measured': '已统计', 'Median': '中位数', 'Longest': '最长对局', 'Longest result': '最长对局结果',
    'Finished / unclassified': '已结束 / 未分类', 'Level-1 starts': '第 1 关开局', 'Exits ≤60s': '≤60 秒退出', 'Share of starts': '开局占比', 'DuneCity Campaign missions': 'DuneCity 战役任务', 'City builder': '城市建设',
    'Started (UTC)': '开始时间 (UTC)', 'Newest first': '最新优先', 'Recorded multiplayer games': '已记录的多人联机对局',
    'Game history is temporarily unavailable. Please try again shortly.': '对局历史暂时不可用，请稍后再试。', 'Game history is not available on this server yet.': '此服务器暂未提供对局历史。',
    'No games on this page.': '本页没有对局。', 'No multiplayer games with two or more human players have been recorded yet.': '尚未记录到包含两名及以上人类玩家的多人联机对局。',
    'Update delayed. Showing the last available statistics.': '更新延迟，当前显示的是最近一次可用的统计数据。', 'Statistics are temporarily unavailable. Please try again shortly.': '统计数据暂时不可用，请稍后再试。',
    'Multiplayer history below lists games with at least two recorded human players.': '下方多人历史记录列出了至少包含两名已记录人类玩家的联机对局。',
    'Statistics cover games reported to the metaserver.': '统计数据涵盖向元服务器报告的对局。',
    // Support page
    'Bronze': '青铜', 'Silver': '白银', 'Gold': '黄金', 'Small': '小额', 'Large': '大额', 'Copied': '已复制', 'Opening PayPal…': '正在打开 PayPal…', 'Checking the transaction…': '正在检查交易…',
    'Could not reach dunelegacy.com…': '无法连接到 dunelegacy.com…', 'Something went wrong. Please try again.': '出了点问题，请再试一次。', 'Donations are temporarily unavailable.': '赞助功能暂时不可用。',
    'Paste the transaction hash: 0x followed by 64 characters.': '请粘贴交易哈希：0x 后跟 64 个字符。', 'Be the first': '成为第一位', 'No sponsored features yet.': '暂无赞助定制功能。',
    'PayPal has not confirmed this payment yet. Your entry appears automatically once it does.': 'PayPal 尚未确认此付款。确认后您的记录会自动显示。',
    'Your payment is confirmed. The GitHub issue for your feature will be created within a few minutes and listed below.': '您的付款已确认。您赞助的功能对应的 GitHub 议题将在几分钟内创建并列在下方。',
    'Your sponsored feature is now': '您赞助的功能现已发布于',
    // Dune Bench
    'Self-reported': '自行提交', 'Run by us': '官方实测', 'Maps': '地图', 'Subscription': '订阅制', 'No fee': '免费', 'Not recorded': '未记录', 'No wins': '暂无胜绩', 'Win / Loss / Draw': '胜 / 负 / 平',
    'QuantBot W / L / D': 'QuantBot 胜 / 负 / 平', 'Game': '对局', 'Pending': '等待中', 'Reply failed': '回复失败', 'Human-assisted': '人工辅助', 'Learns between games': '局间学习',
    'Results unavailable': '结果不可用', 'No model has played this tier yet.': '尚无模型在该等级中对局。', 'Seat routes': '席位路径', 'All against Atreides': '全员对抗厄崔迪', 'Method': '评测方法',
    'development builds': '开发版构建', 'pre-release runs': '预发布测试', 'small samples.': '小样本。', 'observer': '观察者模式', 'human seat': '人类席位', 'Pre-release core': '预发布核心', 'no model runs yet': '暂无模型运行记录', 'reply failed': '回复失败',
    'ranked by earliest win, then draw, then longest survival.': '按最早获胜排序，其次平局，再按最长存活时间排序。',
};

const many = (count, unit) => `${count} ${unit}`;
const PLATFORM = { browser: '浏览器', desktop: '桌面端', android: 'Android', 'iphone & ipad': 'iPhone 和 iPad', unknown: '未知', total: '总计' };
const platforms = text => text.replace(/browser|desktop|android|iphone & ipad|unknown/g, name => PLATFORM[name]);
const PER = { hour: '按小时', day: '按天', month: '按月', hourly: '按小时', daily: '按天', monthly: '按月' };
const lower = text => translate(text[0].toUpperCase() + text.slice(1));

const N = '([\\d\\s.,]+)';
const RULES = [
    // Leaderboards
    [`Top ${N} of ${N} players with a mission win`, (a, b) => `前 ${a} 名（共 ${many(b, '名有任务胜绩的玩家')}）`],
    [`${N} players? with a mission win`, a => `${many(a, '名有任务胜绩的玩家')}`],
    ['Mission (\\d+)', a => `任务 ${a}`],
    ['No matching players for (.+) as (\\w+) with the selected filters yet\\.', (a, b) => `暂无符合所选筛选条件的 ${translate(a)}（${translate(b)}家族）玩家记录。`],
    ['No matching players for (.+) with the selected filters yet\\.', a => `暂无符合所选筛选条件的 ${translate(a)} 玩家记录。`],
    ['Nobody has won a mission of (.+) as (\\w+) yet\\.', (a, b) => `目前尚无人使用${translate(b)}家族在 ${translate(a)} 中赢得过任务。`],
    ['Nobody has won a mission of (.+) yet\\.', a => `目前尚无人在 ${translate(a)} 中赢得过任务。`],
    ['Original 16 missions \\((.+)\\)', a => `原版 16 个任务 (${a})`],
    ['Original 16 missions \\((.+?)\\) (\\d+)', (a, b) => `原版 16 个任务 (${a}) ${b}`],
    ['(.+) leaderboard by highest mission won, then win time', a => `${translate(a)}排行榜（先按最高获胜任务，再按胜利时间）`],
    ['last updated (.+)', a => `最后更新于 ${a}`],
    ['Last (?:successful update|updated): (.+)', a => `最后更新：${a}`],
    ['tracking since (.+)', a => `统计始于 ${a}`],
    [`${N} distinct players?`, a => many(a, '名独立玩家')],
    [`${N} solo`, a => `${a} 场独立操作`], [`${N} with same-house AI`, a => `${a} 场同家族 AI 辅助`],
    [`${N} recorded vanilla wins`, a => `${many(a, '场已记录的原版胜利')}`],
    [`Showing ${N} of ${N} recorded vanilla wins`, (a, b) => `显示 ${a} / ${b} 场已记录的原版胜利`],
    ['Real elapsed time: (.+)', a => `实际经过时间：${a}`], ['Scenario: (.+)', a => `剧本：${a}`], ['Reworked campaign scenario \\((.+)\\)', a => `重制版战役剧本 (${a})`],
    [`${N} (\\w+) enemy houses defeated`, (a, b) => `击败 ${a} 个 ${b} 敌方家族`], [`Buildings built: ${N}`, a => `建造建筑：${a}`], [`Enemy buildings built: ${N}`, a => `敌方建造建筑：${a}`],
    ['([A-Z][a-z]+) \\((Brutal|Hard|Medium)\\)', (a, b) => `${translate(a)} (${b})`],
    // Popular maps
    [`${N} single-player`, a => `${a} 场单人`], [`${N} multiplayer`, a => `${a} 场多人`], [`Top ${N} shown below`, a => `下方显示前 ${a} 名`],
    [`Top ${N} of ${N} custom maps`, (a, b) => `前 ${a} 张（共 ${many(b, '张自定义地图')}）`],
    [`${N} (?:matching )?multiplayer (?:custom )?maps?`, a => `${many(a, '张多人地图')}`], [`${N} (?:matching )?single-player (?:custom )?maps?`, a => `${many(a, '张单人地图')}`],
    [`${N} (?:matching |custom )maps?`, a => many(a, '张地图')],
    // Downloads
    [`Last ${N} hours`, a => `最近 ${many(a, '小时')}`], [`Last ${N} minutes`, a => `最近 ${many(a, '分钟')}`], ['Since (.+)', a => `自 ${a} 起`],
    [`${N} recorded GitHub downloads?`, a => `${many(a, '次已记录的 GitHub 下载')}`], [`${N} TestFlight installs?`, a => `${many(a, '次 TestFlight 安装')}`],
    ['Recorded totals: (.+)', a => `已记录总计：${a}`], ['(.+); GitHub history unavailable', a => `${a}；GitHub 历史记录不可用`],
    // Usage: sessions and players
    ['Updating', () => '正在更新'], ['showing statistics from (.+)', a => `显示自 ${a} 起的统计数据`],
    ['Identified in (.+) of sessions', a => `在 ${a} 的会话中已识别玩家`], ['(.+%) of identified sessions', a => `占已识别会话的 ${a}`],
    ['Recorded sessions within this view, grouped by (\\w+)\\.?', a => `当前统计中已记录的会话，${PER[a] || a}分组。`], ['Distinct identified players within this view, grouped by (\\w+)\\.?', a => `当前统计中已识别的独立玩家，${PER[a] || a}分组。`],
    ['View exact (\\w+) (sessions|players)', (a, b) => `查看精确${PER[a] || a}${b === 'players' ? '玩家数' : '会话数'}`],
    ['(Hourly|Daily) (sessions|players) over time', (a, b) => `${PER[a.toLowerCase()] || a}${b === 'players' ? '玩家数' : '会话数'}趋势`],
    [`${N} (sessions|players)( so far)?`, (a, b, c) => many(a, b === 'players' ? '名玩家' : '次会话') + (c ? '（截至目前）' : '')],
    [`Projected ~${N} for the full (hour|day) \\((.+)% elapsed\\)`, (a, b, c) => `预计整${b === 'hour' ? '小时' : '天'}约 ${a}（已过 ${c}%）`],
    [`${N} of ${N} sessions unidentified`, (a, b) => `${a} / ${b} 次会话未识别到玩家`],
    [`(\\d{4}-[\\d-]+(?:[ T][\\d:]+)?): ${N} (sessions|players); (.+?)(?:; ${N} of ${N} sessions without an identified player)?`,
        (day, a, b, rest, c, d) => `${day}：${many(a, b === 'players' ? '名玩家' : '次会话')}；${platforms(rest)}` + (c ? `；${c} / ${d} 次会话未识别到玩家` : '')],
    [`${N} of ${N} sessions in this view have no identified player and are left out of player counts\\. Players by platform: (.+?)\\.(?: ${N} players counted by anonymous installation ID\\.)?`,
        (a, b, rest, c) => `当前统计中有 ${a} / ${b} 次会话未识别到玩家，未计入玩家数。各平台玩家数：${rest.split(' · ').map(x => x.replace(/^(Browser|Desktop|iPhone & iPad)/, translate)).join(' · ')}。` + (c ? ` 其中 ${c} 名玩家通过匿名安装 ID 统计。` : '')],
    [`${N} single-player sessions`, a => `${many(a, '次单人会话')}`], [`${N} network multiplayer sessions\\.`, a => `${many(a, '次网络多人会话')}。`],
    ['Browser/desktop identification available from (.+?); Android and iPhone/iPad from engine (.+?)\\. Android app (.+?) and earlier \\(engine (.+?)\\) report as Desktop\\. Older or unmarked clients remain unknown\\.',
        (a, b, c, d) => `浏览器/桌面端识别自 ${a} 起可用；Android 和 iPhone/iPad 自引擎 ${b} 起可用。Android 应用 ${c} 及更早版本（引擎 ${d}）会上报为桌面端。更早或未标记的客户端仍归为未知。`],
    [`${N} identified players in this view\\. A player counts once in every mode and mod they played, so rows add up to more than the total\\. Games per player uses games with an identified player\\.`,
        a => `当前统计共有 ${a} 名已识别玩家。每位玩家在其游玩过的每个模式和模组中各计一次，因此各行之和会大于总数。“人均对局数”仅统计已识别玩家的对局。`],
    ['Tracking began (.+?)\\. (Statistics cover .+?\\.) (Multiplayer history .+)', (a, b, c) => `统计始于 ${a}。${translate(b)} ${translate(c)}`],
    [`${N} other combinations`, a => `其他 ${a} 种组合`],
    ['(.+) by platform', a => `按平台划分的${translate(a)}`], ['Rank (.+) by (.+) sessions', (a, b) => `按${PLATFORM[b] || b}会话数排序${translate(a)}`],
    ['Sort countries by (.+)', a => `国家/地区排序方式：${PLATFORM[a] || lower(a)}`],
    ['Located in (.+) of games', a => `已定位 ${a} 的对局国家/地区`],
    ['(.+%) of located games', a => `占已定位对局的 ${a}`],
    [`Show all ${N} countries`, a => `显示全部 ${a} 个国家/地区`],
    [`Show top ${N} countries`, a => `显示前 ${a} 个国家/地区`],
    ['Country data starts on (.+?)\\. All games in this view have a recorded country\\.', a => `国家/地区数据自 ${a} 起记录。当前统计中的所有对局均已记录国家/地区。`],
    [`Country data starts on (.+?)\\. ${N} earlier or unlocated games in this view have no recorded country\\.`, (a, b) => `国家/地区数据自 ${a} 起记录。当前统计中有 ${b} 场更早或未定位的对局没有国家/地区记录。`],
    [`${N} players?`, a => many(a, '名玩家')],
    ['Players by (.+)', a => `按${lower(a)}统计的玩家`], ['(.+) (engagement|wins)', (a, b) => `${translate(a)}：${b === 'wins' ? '胜率表现' : '参与度'}`],
    ['(.+) ↓', a => `${translate(a)} ↓`],
    // Usage: likes and wins
    ['(?:Campaign l|L)evel (\\d+)', a => `第 ${a} 关`],
    ['(.+) \\((mode|mod|map|campaign level|dunecity mission)\\): (.+)', (a, b, c) => `${translate(a)}（${lower(b)}）：${c.split(', ').map(translate).join('，')}`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players played the same row 3\\+ times and (.+?) came back on another day\\.',
        (a, b, c, d) => `汇总本表：在有结束报告的对局中，${a} 中途退出，${b} 在 1 分钟内退出；${c} 的玩家对同一项游玩了 3 次及以上，${d} 在其他天回访。`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players went on to the next one\\.',
        (a, b, c) => `汇总本表：在有结束报告的对局中，${a} 中途退出，${b} 在 1 分钟内退出；${c} 的玩家继续了下一关。`],
    [`${N} wins in ${N} tries`, (a, b) => `${b} 次尝试中获胜 ${many(a, '场')}`], ['Quit after (\\d+)\\+ min(?:utes)?', a => `${a}+ 分钟后退出`], ['Left in first (\\d+) min', a => `前 ${a} 分钟内离开`],
    ['(.+%) of tries', a => `占尝试次数的 ${a}`], [`${N} of ${N} identified players with a try`, (a, b) => `${a} / ${b} 名有尝试记录的已识别玩家`], [`${N} of ${N}`, (a, b) => `${a} / ${b}`],
    [`(?:${N} games from version (\\S+) onward in this view, the first on (.+?)\\. |No games from version (\\S+) onward in this view\\. )${N} games from earlier versions are left out\\. ${N} counted games have no end report and ${N} finished without a human result; neither is a try\\.`,
        (a, v, day, none, old, open, rest) => (a ? `当前统计中包含自版本 ${v} 起的 ${many(a, '场对局')}，首场于 ${day}。` : `当前统计中没有自版本 ${none} 起的对局。`) + `已排除 ${old} 场更早版本的对局。${open} 场已统计对局无结束报告，${rest} 场结束时无人类玩家胜负结果；这两类均不计入尝试次数。`],
    [`${N} games without an identified player`, a => `${a} 场未识别玩家的对局`], [`${N} lost`, a => `${a} 场败北`], ['(.+%) of games won', a => `胜率 ${a}`],
    ['First DuneCity Campaign game in this view: (.+)', a => `当前统计中首场 DuneCity 战役对局：${a}`],
    [`Page ${N} of ${N}`, (a, b) => `第 ${a} / ${b} 页`], [`${N} games?`, a => many(a, '场对局')],
    // Support
    ['Thank you, (.+)!', a => `谢谢你，${a}！`], ['You are on the supporters wall as (\\w+) until (.+)\\.', (a, b) => `您已以「${translate(a)}」等级登上赞助者墙，有效期至 ${b}。`],
    ['(.+) Checking again in 15 seconds\\.', a => `${translate(a)} 将在 15 秒后再次检查。`], ['Supporter since (.+)', a => `自 ${a} 起成为赞助者`], ['sponsored by (.+)', a => `由 ${a} 赞助`],
    // Dune Bench
    ['game ([^;]+)', a => `对局 ${a}`], ['suite (.+)', a => `测试集 ${a}`], ['observer route', () => '观察者路径'], ['(\\w[\\w-]*) route', a => `${a} 路径`], ['· (.+)', a => `· ${translate(a)}`], [`${N} reply failed`, a => `${a} 次回复失败`], ['(.+) \\(development builds\\)', a => `${translate(a)}（开发版构建）`],
    [`${N} games; ${N} reply failures?`, (a, b) => `${many(a, '场对局')}；${b} 次回复失败`], ['Best: Round (\\d+) of (\\d+)', (a, b) => `最佳成绩：第 ${a} / ${b} 回合`],
    ['1v4 adaptive survival \\((\\d+) rounds, (.+?) draw limit, no fog of war\\)', (a, b) => `1v4 自适应生存赛（${a} 回合，平局上限 ${b}，无战争迷雾）`],
    ['Win R(\\d+) (.+)', (a, b) => `第 ${a} 回合胜利 ${b}`], ['R(\\d+) Win (.+)', (a, b) => `R${a} 胜利 ${b}`], ['Draw (.+)', a => `平局 ${a}`], ['Lost (.+ / .+)', a => `败北 ${a}`],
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
    const translated = translate(text);
    if (translated !== text) node.data = node.data.replace(text, () => translated);
}
function translateAttributes(element) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
        const text = element.getAttribute(name);
        if (text) { const translated = translate(text); if (translated !== text) element.setAttribute(name, translated); }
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
    // Anything a script wrote before this moment. Bold words in a Chinese sentence are the game's own English menu labels.
    document.querySelectorAll('main :is(p, li, dd, td, figcaption) strong').forEach(label => {
        if (/[\u4E00-\u9FFF]/.test(label.parentElement.textContent)) label.translate = false;
    });
    document.querySelectorAll('main').forEach(translateTree);
});
})();

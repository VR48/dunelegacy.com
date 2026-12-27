// The Korean edition only (deploy/build_languages.py loads this first). The page scripts write English
// text; this puts it into Korean as it appears. Text without a translation stays English.
(() => {
'use strict';

// Dates and numbers in Korean, whatever locale a page script asks for.
for (const type of [Date, Number]) {
    for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString']) {
        const format = type.prototype[name];
        if (Object.hasOwn(type.prototype, name)) type.prototype[name] = function (_locale, options) { return format.call(this, 'ko', options); };
    }
}

const EXACT = {
    // Leaderboards
    'All': '전체', 'All houses': '모든 가문', 'House': '가문', 'Atreides': '아트레이디스', 'Harkonnen': '하코넨', 'Ordos': '오르도스',
    'Fremen': '프레멘', 'Sardaukar': '사다우카', 'Mercenary': '용병', 'Rebels': '반란군',
    'Player': '플레이어', 'Players': '플레이어', 'Highest mission': '최고 미션', 'Win time': '승리 시간', 'Missions won': '승리한 미션',
    'Enemies': '적', 'Date': '날짜', 'Version': '버전', 'Final mission': '최종 미션',
    'Browser': '브라우저', 'Desktop': '데스크톱', 'Web': '웹', 'Mixed': '혼합', 'Unknown': '알 수 없음',
    'Refreshes hourly': '매시간 갱신', 'Refreshes daily': '매일 갱신', 'Refreshes every five minutes': '5분마다 갱신',
    'Hourly update delayed': '시간별 업데이트 지연', 'Daily update delayed': '일일 업데이트 지연', 'Update delayed': '업데이트 지연',
    'Updated hourly': '매시간 업데이트',
    'Leaderboard data is temporarily unavailable. Please try again shortly.': '순위표 데이터를 일시적으로 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.',
    'Update delayed. Showing the last available leaderboard.': '업데이트가 지연되고 있습니다. 마지막으로 저장된 순위표를 표시합니다.',
    'All assistant AIs': '모든 보조 AI', 'All versions': '모든 버전', 'Qualifying wins': '인정된 승리', 'Fastest win': '최단 승리', 'Median win time': '승리 시간 중앙값',
    'In-game time (excludes pauses)': '게임 내 시간(일시 정지 제외)', 'Solo vs AI assisted': '솔로 vs AI 보조', 'Solo vs AI support': '솔로 vs AI 지원', 'Solo': '솔로', 'AI assist': 'AI 보조', 'AI support': 'AI 지원',
    'No matching wins': '일치하는 승리 기록 없음', 'Adjust filters to view entries': '필터를 조정해 기록을 확인하세요',
    'No vanilla Level 9 victories match the selected filters yet.': '선택한 필터와 일치하는 바닐라 레벨 9 승리 기록이 아직 없습니다.',
    'Units built': '생산한 유닛', 'Units dest.': '파괴한 유닛', 'Units lost': '손실한 유닛', 'Bldgs dest.': '파괴한 건물', 'Bldgs lost': '손실한 건물',
    'Spice': '스파이스', 'Enemy spice': '적 스파이스', 'Enemy units': '적 유닛', 'Reworked': '리워크',
    'Vanilla Campaign Level 9 leaderboard ranked by win time': '승리 시간 기준 바닐라 캠페인 레벨 9 순위표',
    'Rank by win time': '승리 시간 기준 순위', 'Player display name': '플레이어 표시 이름', 'In-game time taken to win (excludes pauses)': '승리까지 걸린 게임 내 시간(일시 정지 제외)',
    'Player house and scenario': '플레이어 가문 및 시나리오', 'Enemy QuantBot difficulty and opponent count': '적 QuantBot 난이도 및 상대 수',
    'AI sharing control of the player’s house': '플레이어 가문을 함께 조종하는 AI', 'AI sharing control of the human player’s house': '플레이어 가문을 함께 조종하는 AI',
    'Units produced by player': '플레이어가 생산한 유닛', 'Enemy units destroyed by player': '플레이어가 파괴한 적 유닛', 'Player units lost': '플레이어가 손실한 유닛',
    'Enemy structures destroyed by player': '플레이어가 파괴한 적 건물', 'Player structures lost': '플레이어가 손실한 건물', 'Spice harvested by player': '플레이어가 채취한 스파이스',
    'Total spice harvested by all enemy houses': '모든 적 가문이 채취한 총 스파이스', 'Total units produced by all enemy houses': '모든 적 가문이 생산한 총 유닛',
    'Match date (UTC)': '대전 날짜 (UTC)', 'Game version': '게임 버전',
    // Popular maps
    'Total plays': '총 플레이', 'Multiplayer plays': '멀티플레이어 플레이', 'Single-player plays': '싱글플레이어 플레이', 'Distinct players': '고유 플레이어', 'Custom maps played': '플레이한 커스텀 맵',
    'Most played map': '최다 플레이 맵', 'Most players': '최다 플레이어', 'Matching current filter': '현재 필터 기준', 'No matching maps': '일치하는 맵 없음',
    'Map': '맵', 'Multiplayer': '멀티플레이어', 'Single-player': '싱글플레이어', 'Top mod': '인기 모드', 'Last played': '마지막 플레이', 'Custom': '커스텀',
    'All time': '전체 기간', 'Last 90 days': '최근 90일', 'Last 30 days': '최근 30일', 'Last 24 hours': '최근 24시간',
    'Identified human players (all time)': '식별된 플레이어 (전체 기간)', 'Identified human players (last 90 days)': '식별된 플레이어 (최근 90일)', 'Identified human players (last 30 days)': '식별된 플레이어 (최근 30일)',
    'No custom maps match the selected filters.': '선택한 필터와 일치하는 커스텀 맵이 없습니다.', 'Popular custom maps ranked by plays and players': '플레이 및 플레이어 수 기준 인기 커스텀 맵',
    'Custom map stats are temporarily unavailable. Please try again shortly.': '커스텀 맵 통계를 일시적으로 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.',
    // Download statistics
    'Unavailable': '사용 불가', 'Not tracked': '집계 안 됨', 'Incomplete': '불완전한 데이터', 'Monthly download history is being collected.': '월별 다운로드 기록을 수집 중입니다.',
    'Download statistics are temporarily unavailable. Please try again later.': '다운로드 통계를 일시적으로 불러올 수 없습니다. 나중에 다시 시도해 주세요.',
    // Usage statistics
    'Recorded sessions': '기록된 세션', 'All platforms': '모든 플랫폼', 'Platform unknown': '플랫폼 알 수 없음', 'Excluded from platform shares': '플랫폼 점유율에서 제외',
    'Players since tracking began': '집계 시작 이후 플레이어', 'Distinct identified players, all time': '전체 기간 고유 식별 플레이어', 'iPhone & iPad': 'iPhone 및 iPad',
    'see note below': '아래 참고 사항 참조', 'latest 12 months shown.': '최근 12개월 표시.',
    'Hourly sessions': '시간별 세션', 'Daily sessions': '일별 세션', 'Hourly players': '시간별 플레이어', 'Daily players': '일별 플레이어',
    'Hour (UTC)': '시간 (UTC)', 'Day (UTC)': '날짜 (UTC)', 'Month (UTC)': '월 (UTC)', 'Total': '합계', 'Sessions': '세션', 'Without an identified player': '식별된 플레이어 없음', 'No activity recorded.': '기록된 활동이 없습니다.',
    'Mode': '게임 모드', 'Mod': '모드', 'Level': '레벨', 'Campaign level': '캠페인 레벨', 'Campaign level on Easy': '쉬움 난이도 캠페인 레벨', 'DuneCity mission': 'DuneCity 미션', 'Opponent difficulty': '상대 난이도',
    'Country': '국가', 'Countries': '국가', 'Share of games': '게임 비율', 'Top country by games': '최다 게임 국가', 'Top country by players': '최다 플레이어 국가', 'Players and games by country': '국가별 플레이어 및 게임', 'No identified players yet': '식별된 플레이어가 아직 없습니다', 'Country tracking has not recorded any games yet.': '국가별 집계에 기록된 게임이 아직 없습니다.',
    'Campaign': '캠페인', 'Custom single-player': '커스텀 싱글플레이', 'DuneCity Campaign': 'DuneCity 캠페인', 'Network multiplayer': '네트워크 멀티플레이', 'Skirmish': '스커미시', 'Other modes': '기타 게임 모드',
    'Share of players': '플레이어 비율', 'Modes played': '플레이한 게임 모드', 'Mods played': '플레이한 모드', 'Games per player': '플레이어당 게임 수',
    'Games': '게임', 'Quit': '이탈', 'Quit within 1 min': '1분 내 이탈', 'Played 3+ times': '3회 이상 플레이', 'Came back another day': '다른 날 재방문', 'Went on to next': '다음 단계로 진행',
    'Typical finished game': '평균 완료 게임 시간', 'Verdict': '평가', 'Average': '보통', 'Too few games': '게임 수 부족', '▲ Liked': '▲ 선호', '▼ Disliked': '▼ 비선호', '◆ Mixed': '◆ 복합',
    'players come back on other days': '플레이어가 다른 날 다시 방문함', 'players play it 3+ times': '플레이어가 3회 이상 플레이함', 'fewer quits': '중도 이탈이 적음', 'more players go on to the next': '다음으로 넘어가는 플레이어가 많음',
    'many quit within a minute': '1분 내 이탈이 많음', 'more quits': '중도 이탈이 많음', 'players rarely come back': '플레이어가 거의 다시 방문하지 않음', 'few players go on to the next': '다음으로 넘어가는 플레이어가 적음',
    'Nothing stands out as liked in this period.': '이 기간에는 두드러지게 선호된 항목이 없습니다.', 'Nothing stands out as disliked in this period.': '이 기간에는 두드러지게 비선호된 항목이 없습니다.',
    'Win rate': '승률', 'Lost': '패배', 'Won': '승리', 'Tries': '시도', 'Games played to a defeat': '패배로 끝난 게임', 'Players who won': '승리한 플레이어',
    'Mission': '미션', 'Starts': '시작 수', 'Early exit': '조기 종료', 'No end report': '종료 보고 없음', 'Mission starts in this view': '이 기간의 미션 시작 수',
    'Games per hour': '시간당 게임 수', 'Games per day': '일당 게임 수', 'Players per hour': '시간당 플레이어 수', 'Players per day': '일당 플레이어 수',
    'Opponent': '상대', 'Assistance': '보조', 'Difficulty': '난이도', 'Teammate': '팀원', 'Platform': '플랫폼', 'Other AI': '기타 AI', 'Classic AI': '클래식 AI', 'Campaign AI': '캠페인 AI', 'Support AI': '지원 AI',
    'AI sharing the human’s house': '플레이어 가문을 함께 조종하는 AI', 'Regular AI sharing control': '제어권을 공유하는 일반 AI', 'AI ally in another house': '다른 가문의 AI 아군',
    'Finished': '완료', 'Human win': '플레이어 승리', 'Human loss': '플레이어 패배', 'Platform / mode': '플랫폼 / 게임 모드', 'Measured': '측정됨', 'Median': '중앙값', 'Longest': '최장', 'Longest result': '최장 기록 결과',
    'Finished / unclassified': '완료 / 미분류', 'Level-1 starts': '레벨 1 시작', 'Exits ≤60s': '60초 이하 이탈', 'Share of starts': '시작 비율', 'DuneCity Campaign missions': 'DuneCity 캠페인 미션', 'City builder': '도시 건설',
    'Started (UTC)': '시작 (UTC)', 'Newest first': '최신순', 'Recorded multiplayer games': '기록된 멀티플레이어 게임',
    'Game history is temporarily unavailable. Please try again shortly.': '게임 기록을 일시적으로 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.', 'Game history is not available on this server yet.': '이 서버에서는 아직 게임 기록을 사용할 수 없습니다.',
    'No games on this page.': '이 페이지에 게임이 없습니다.', 'No multiplayer games with two or more human players have been recorded yet.': '2명 이상의 인간 플레이어가 참여한 멀티플레이어 게임이 아직 기록되지 않았습니다.',
    'Update delayed. Showing the last available statistics.': '업데이트가 지연되고 있습니다. 마지막으로 저장된 통계를 표시합니다.', 'Statistics are temporarily unavailable. Please try again shortly.': '통계를 일시적으로 불러올 수 없습니다. 잠시 후 다시 시도해 주세요.',
    'Multiplayer history below lists games with at least two recorded human players.': '아래 멀티플레이어 기록에는 최소 2명의 인간 플레이어가 기록된 게임이 표시됩니다.',
    'Statistics cover games reported to the metaserver.': '통계는 메타서버에 보고된 게임을 기준으로 합니다.',
    // Support page
    'Bronze': '브론즈', 'Silver': '실버', 'Gold': '골드', 'Small': '소형', 'Large': '대형', 'Copied': '복사됨', 'Opening PayPal…': 'PayPal 여는 중…', 'Checking the transaction…': '거래 확인 중…',
    'Could not reach dunelegacy.com…': 'dunelegacy.com에 연결할 수 없습니다…', 'Something went wrong. Please try again.': '문제가 발생했습니다. 다시 시도해 주세요.', 'Donations are temporarily unavailable.': '후원이 일시적으로 불가능합니다.',
    'Paste the transaction hash: 0x followed by 64 characters.': '거래 해시를 붙여넣으세요: 0x 뒤에 64자.', 'Be the first': '첫 번째 주인공이 되세요', 'No sponsored features yet.': '아직 후원된 기능이 없습니다.',
    'PayPal has not confirmed this payment yet. Your entry appears automatically once it does.': 'PayPal에서 아직 이 결제를 확인하지 않았습니다. 확인되면 항목이 자동으로 표시됩니다.',
    'Your payment is confirmed. The GitHub issue for your feature will be created within a few minutes and listed below.': '결제가 확인되었습니다. 요청하신 기능의 GitHub 이슈가 몇 분 내에 생성되어 아래에 표시됩니다.',
    'Your sponsored feature is now': '후원하신 기능이 등록되었습니다:',
    // Dune Bench
    'Self-reported': '자체 보고', 'Run by us': '자체 실행', 'Maps': '맵', 'Subscription': '구독', 'No fee': '무료', 'Not recorded': '기록 없음', 'No wins': '승리 없음', 'Win / Loss / Draw': '승 / 패 / 무',
    'QuantBot W / L / D': 'QuantBot 승 / 패 / 무', 'Game': '게임', 'Pending': '대기 중', 'Reply failed': '응답 실패', 'Human-assisted': '인간 보조', 'Learns between games': '게임 간 학습',
    'Results unavailable': '결과를 불러올 수 없음', 'No model has played this tier yet.': '아직 이 티어를 플레이한 모델이 없습니다.', 'Seat routes': '참여 경로', 'All against Atreides': '모두 아트레이디스 상대', 'Method': '방법',
    'development builds': '개발 빌드', 'pre-release runs': '출시 전 실행', 'small samples.': '소규모 표본.', 'observer': '관전자', 'human seat': '플레이어 좌석', 'Pre-release core': '출시 전 코어', 'no model runs yet': '아직 모델 실행 없음', 'reply failed': '응답 실패',
    'ranked by earliest win, then draw, then longest survival.': '가장 빠른 승리, 무승부, 최장 생존 순으로 정렬됩니다.',
};

const PEOPLE = '명', GAMES = '게임', WINS = '승', SESSIONS = '세션', CARDS = '개';
/** "5게임": the count with its Korean counter. */
const many = (count, unit) => `${count.trim()}${unit}`;
const PLATFORM = { browser: '브라우저', desktop: '데스크톱', android: 'Android', 'iphone & ipad': 'iPhone 및 iPad', unknown: '알 수 없음', total: '합계' };
const platforms = text => text.replace(/browser|desktop|android|iphone & ipad|unknown/g, name => PLATFORM[name]);
const PER = { hour: '시간별', day: '일별', month: '월별', hourly: '시간별', daily: '일별', monthly: '월별' };
const lower = text => { const found = translate(text[0].toUpperCase() + text.slice(1)); return found[0].toLowerCase() + found.slice(1); };

const N = '([\\d\\s.,]+)';
const RULES = [
    // Leaderboards
    [`Top ${N} of ${N} players with a mission win`, (a, b) => `미션 승리 플레이어 ${many(b, PEOPLE)} 중 상위 ${a.trim()}명`],
    [`${N} players? with a mission win`, a => `미션 승리 플레이어 ${many(a, PEOPLE)}`],
    ['Mission (\\d+)', a => `미션 ${a}`],
    ['No matching players for (.+) as (\\w+) with the selected filters yet\\.', (a, b) => `${translate(a)}에서 ${translate(b)} 가문으로 선택한 필터와 일치하는 플레이어가 아직 없습니다.`],
    ['No matching players for (.+) with the selected filters yet\\.', a => `${translate(a)}에서 선택한 필터와 일치하는 플레이어가 아직 없습니다.`],
    ['Nobody has won a mission of (.+) as (\\w+) yet\\.', (a, b) => `아직 ${translate(a)}에서 ${translate(b)} 가문으로 미션을 승리한 플레이어가 없습니다.`],
    ['Nobody has won a mission of (.+) yet\\.', a => `아직 ${translate(a)}에서 미션을 승리한 플레이어가 없습니다.`],
    ['Original 16 missions \\((.+)\\)', a => `오리지널 16개 미션 (${a})`],
    ['Original 16 missions \\((.+?)\\) (\\d+)', (a, b) => `오리지널 16개 미션 (${a}) ${b}`],
    ['(.+) leaderboard by highest mission won, then win time', a => `${translate(a)} 순위표 (최고 승리 미션, 승리 시간 순)`],
    ['last updated (.+)', a => `마지막 업데이트 ${a}`],
    ['Last (?:successful update|updated): (.+)', a => `마지막 업데이트: ${a}`],
    ['tracking since (.+)', a => `${a}부터 집계`],
    [`${N} distinct players?`, a => `고유 플레이어 ${many(a, PEOPLE)}`],
    [`${N} solo`, a => `솔로 ${a}`], [`${N} with same-house AI`, a => `같은 가문 AI 동반 ${a}`],
    [`${N} recorded vanilla wins`, a => `기록된 바닐라 승리 ${many(a, WINS)}`],
    [`Showing ${N} of ${N} recorded vanilla wins`, (a, b) => `기록된 바닐라 승리 ${b.trim()}건 중 ${a.trim()}건 표시`],
    ['Real elapsed time: (.+)', a => `실제 경과 시간: ${a}`], ['Scenario: (.+)', a => `시나리오: ${a}`], ['Reworked campaign scenario \\((.+)\\)', a => `리워크 캠페인 시나리오 (${a})`],
    [`${N} (\\w+) enemy houses defeated`, (a, b) => `${b} 난이도 적 가문 ${a.trim()}곳 격파`], [`Buildings built: ${N}`, a => `건설한 건물: ${a}`], [`Enemy buildings built: ${N}`, a => `적 건설 건물: ${a}`],
    ['([A-Z][a-z]+) \\((Brutal|Hard|Medium)\\)', (a, b) => `${translate(a)} (${b})`],
    // Popular maps
    [`${N} single-player`, a => `싱글플레이 ${a}`], [`${N} multiplayer`, a => `멀티플레이 ${a}`], [`Top ${N} shown below`, a => `상위 ${a.trim()}개 아래 표시`],
    [`Top ${N} of ${N} custom maps`, (a, b) => `커스텀 맵 ${many(b, CARDS)} 중 상위 ${a.trim()}개`],
    [`${N} (?:matching )?multiplayer (?:custom )?maps?`, a => `멀티플레이 맵 ${many(a, CARDS)}`], [`${N} (?:matching )?single-player (?:custom )?maps?`, a => `싱글플레이 맵 ${many(a, CARDS)}`],
    [`${N} (?:matching |custom )maps?`, a => `맵 ${many(a, CARDS)}`],
    // Downloads
    [`Last ${N} hours`, a => `최근 ${a.trim()}시간`], [`Last ${N} minutes`, a => `최근 ${a.trim()}분`], ['Since (.+)', a => `${a} 이후`],
    [`${N} recorded GitHub downloads?`, a => `기록된 GitHub 다운로드 ${many(a, '회')}`], [`${N} TestFlight installs?`, a => `TestFlight 설치 ${many(a, '회')}`],
    ['Recorded totals: (.+)', a => `기록된 합계: ${a}`], ['(.+); GitHub history unavailable', a => `${a}; GitHub 기록을 사용할 수 없음`],
    // Usage: sessions and players
    ['Updating', () => '업데이트 중'], ['showing statistics from (.+)', a => `${a} 기준 통계 표시 중`],
    ['Identified in (.+) of sessions', a => `세션의 ${a}에서 식별됨`], ['(.+%) of identified sessions', a => `식별된 세션 중 ${a}`],
    ['Recorded sessions within this view, grouped by (\\w+)\\.?', a => `이 기간의 기록된 세션 (${PER[a]}).`], ['Distinct identified players within this view, grouped by (\\w+)\\.?', a => `이 기간의 고유 식별 플레이어 (${PER[a]}).`],
    ['View exact (\\w+) (sessions|players)', (a, b) => `${PER[a]} 정확한 ${b === 'players' ? '플레이어' : '세션'} 수 보기`],
    ['(Hourly|Daily) (sessions|players) over time', (a, b) => `${PER[a.toLowerCase()]} ${b === 'players' ? '플레이어' : '세션'} 추이`],
    [`${N} (sessions|players)( so far)?`, (a, b, c) => many(a, b === 'players' ? PEOPLE : SESSIONS) + (c ? ' (현재까지)' : '')],
    [`Projected ~${N} for the full (hour|day) \\((.+)% elapsed\\)`, (a, b, c) => `${b === 'hour' ? '1시간' : '하루'} 전체 예상 약 ${a.trim()} (${c}% 경과)`],
    [`${N} of ${N} sessions unidentified`, (a, b) => `세션 ${b.trim()}건 중 ${a.trim()}건 미식별`],
    [`(\\d{4}-[\\d-]+(?:[ T][\\d:]+)?): ${N} (sessions|players); (.+?)(?:; ${N} of ${N} sessions without an identified player)?`,
        (day, a, b, rest, c, d) => `${day}: ${many(a, b === 'players' ? PEOPLE : SESSIONS)}; ${platforms(rest)}` + (c ? `; 식별된 플레이어 없는 세션 ${d.trim()}건 중 ${c.trim()}건` : '')],
    [`${N} of ${N} sessions in this view have no identified player and are left out of player counts\\. Players by platform: (.+?)\\.(?: ${N} players counted by anonymous installation ID\\.)?`,
        (a, b, rest, c) => `이 기간의 세션 ${b.trim()}건 중 ${a.trim()}건은 식별된 플레이어가 없어 플레이어 수에서 제외됩니다. 플랫폼별 플레이어: ${rest.split(' · ').map(x => x.replace(/^(Browser|Desktop|iPhone & iPad)/, translate)).join(' · ')}.` + (c ? ` 익명 설치 ID로 집계된 플레이어: ${many(c, PEOPLE)}.` : '')],
    [`${N} single-player sessions`, a => `싱글플레이 세션 ${a.trim()}건`], [`${N} network multiplayer sessions\\.`, a => `네트워크 멀티플레이 세션 ${a.trim()}건.`],
    ['Browser/desktop identification available from (.+?); Android and iPhone/iPad from engine (.+?)\\. Android app (.+?) and earlier \\(engine (.+?)\\) report as Desktop\\. Older or unmarked clients remain unknown\\.',
        (a, b, c, d) => `브라우저/데스크톱 구분은 ${a}부터, Android 및 iPhone/iPad 구분은 엔진 ${b}부터 지원됩니다. Android 앱 ${c} 이하(엔진 ${d})는 데스크톱으로 보고됩니다. 구버전 또는 미표기 클라이언트는 알 수 없음으로 남습니다.`],
    [`${N} identified players in this view\\. A player counts once in every mode and mod they played, so rows add up to more than the total\\. Games per player uses games with an identified player\\.`,
        a => `이 기간의 식별된 플레이어는 ${many(a, PEOPLE)}입니다. 플레이어는 자신이 플레이한 각 게임 모드와 모드마다 한 번씩 집계되므로 행의 합계가 전체 수보다 클 수 있습니다. 플레이어당 게임 수는 식별된 플레이어가 있는 게임을 기준으로 합니다.`],
    ['Tracking began (.+?)\\. (Statistics cover .+?\\.) (Multiplayer history .+)', (a, b, c) => `${a}부터 집계를 시작했습니다. ${translate(b)} ${translate(c)}`],
    [`${N} other combinations`, a => `기타 조합 ${a.trim()}개`],
    ['(.+) by platform', a => `플랫폼별 ${translate(a)}`], ['Rank (.+) by (.+) sessions', (a, b) => `${PLATFORM[b] || b} 세션 기준 정렬`],
    ['Sort countries by (.+)', a => `${PLATFORM[a] || lower(a)} 기준 국가 정렬`],
    ['Located in (.+) of games', a => `게임의 ${a}에서 국가 확인됨`],
    ['(.+%) of located games', a => `국가 확인 게임 중 ${a}`],
    [`Show all ${N} countries`, a => `전체 ${a.trim()}개국 모두 보기`],
    [`Show top ${N} countries`, a => `상위 ${a.trim()}개국 보기`],
    ['Country data starts on (.+?)\\. All games in this view have a recorded country\\.', a => `국가 데이터는 ${a}부터 시작됩니다. 이 기간의 모든 게임에 국가가 기록되어 있습니다.`],
    [`Country data starts on (.+?)\\. ${N} earlier or unlocated games in this view have no recorded country\\.`, (a, b) => `국가 데이터는 ${a}부터 시작됩니다. 이 기간에서 그 이전이거나 위치가 확인되지 않은 ${many(b, GAMES)}에는 기록된 국가가 없습니다.`],
    [`${N} players?`, a => many(a, PEOPLE)],
    ['Players by (.+)', a => `${lower(a)}별 플레이어`], ['(.+) (engagement|wins)', (a, b) => `${translate(a)} ${b === 'wins' ? '승리' : '선호도'}`],
    ['(.+) ↓', a => `${translate(a)} ↓`],
    // Usage: likes and wins
    ['(?:Campaign l|L)evel (\\d+)', a => `레벨 ${a}`],
    ['(.+) \\((mode|mod|map|campaign level|dunecity mission)\\): (.+)', (a, b, c) => `${translate(a)} (${b === 'dunecity mission' ? 'DuneCity 미션' : lower(b)}): ${c.split(', ').map(translate).join(', ')}`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players played the same row 3\\+ times and (.+?) came back on another day\\.',
        (a, b, c, d) => `전체 표 기준: 종료 보고가 있는 게임 중 ${a}가 중도 이탈했고, ${b}는 1분 내에 이탈했습니다. 플레이어의 ${c}가 같은 항목을 3회 이상 플레이했고, ${d}는 다른 날 다시 방문했습니다.`],
    ['Across this table: (.+?) of games with an end report were quit, (.+?) within a minute; (.+?) of players went on to the next one\\.',
        (a, b, c) => `전체 표 기준: 종료 보고가 있는 게임 중 ${a}가 중도 이탈했고, ${b}는 1분 내에 이탈했습니다. 플레이어의 ${c}가 다음 단계로 진행했습니다.`],
    [`${N} wins in ${N} tries`, (a, b) => `${b.trim()}회 시도 중 ${many(a, WINS)}`], ['Quit after (\\d+)\\+ min(?:utes)?', a => `${a}분 이상 후 이탈`], ['Left in first (\\d+) min', a => `처음 ${a}분 내 이탈`],
    ['(.+%) of tries', a => `시도의 ${a}`], [`${N} of ${N} identified players with a try`, (a, b) => `시도한 식별 플레이어 ${b.trim()}명 중 ${a.trim()}명`], [`${N} of ${N}`, (a, b) => `${b.trim()} 중 ${a.trim()}`],
    [`(?:${N} games from version (\\S+) onward in this view, the first on (.+?)\\. |No games from version (\\S+) onward in this view\\. )${N} games from earlier versions are left out\\. ${N} counted games have no end report and ${N} finished without a human result; neither is a try\\.`,
        (a, v, day, none, old, open, rest) => (a ? `이 기간의 버전 ${v} 이후 게임은 ${many(a, GAMES)}이며 첫 게임은 ${day}입니다. ` : `이 기간에는 버전 ${none} 이후 게임이 없습니다. `) + `이전 버전 게임 ${many(old, GAMES)}은 제외됩니다. 집계된 게임 중 ${open.trim()}건은 종료 보고가 없고 ${rest.trim()}건은 플레이어 결과 없이 종료되었으며, 둘 다 시도로 계산되지 않습니다.`],
    [`${N} games without an identified player`, a => `식별된 플레이어 없는 게임 ${many(a, GAMES)}`], [`${N} lost`, a => `${a.trim()}패`], ['(.+%) of games won', a => `게임의 ${a} 승리`],
    ['First DuneCity Campaign game in this view: (.+)', a => `이 기간의 첫 DuneCity 캠페인 게임: ${a}`],
    [`Page ${N} of ${N}`, (a, b) => `${a.trim()} / ${b.trim()}페이지`], [`${N} games?`, a => many(a, GAMES)],
    // Support
    ['Thank you, (.+)!', a => `감사합니다, ${a}님!`], ['You are on the supporters wall as (\\w+) until (.+)\\.', (a, b) => `${b}까지 ${translate(a)} 등급으로 후원자 명단에 올라 있습니다.`],
    ['(.+) Checking again in 15 seconds\\.', a => `${translate(a)} 15초 후 다시 확인합니다.`], ['Supporter since (.+)', a => `${a}부터 후원`], ['sponsored by (.+)', a => `후원: ${a}`],
    // Dune Bench
    ['game ([^;]+)', a => `게임 ${a}`], ['suite (.+)', a => `모음 ${a}`], ['observer route', () => '관전자 경로'], ['(\\w[\\w-]*) route', a => `${a} 경로`], ['· (.+)', a => `· ${translate(a)}`], [`${N} reply failed`, a => `응답 실패 ${a.trim()}건`], ['(.+) \\(development builds\\)', a => `${translate(a)} (개발 빌드)`],
    [`${N} games; ${N} reply failures?`, (a, b) => `${many(a, GAMES)}; 응답 실패 ${b.trim()}건`], ['Best: Round (\\d+) of (\\d+)', (a, b) => `최고: ${b}라운드 중 ${a}라운드`],
    ['1v4 adaptive survival \\((\\d+) rounds, (.+?) draw limit, no fog of war\\)', (a, b) => `1대4 적응형 생존 (${a}라운드, 무승부 한도 ${b}, 전장의 안개 없음)`],
    ['Win R(\\d+) (.+)', (a, b) => `승리, ${a}라운드 ${b}`], ['R(\\d+) Win (.+)', (a, b) => `${a}R 승리 ${b}`], ['Draw (.+)', a => `무승부 ${a}`], ['Lost (.+ / .+)', a => `패배 ${a}`],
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
    const korean = translate(text);
    if (korean !== text) node.data = node.data.replace(text, () => korean);
}
function translateAttributes(element) {
    for (const name of ['aria-label', 'title', 'placeholder']) {
        const text = element.getAttribute(name);
        if (text) { const korean = translate(text); if (korean !== text) element.setAttribute(name, korean); }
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
    // Anything a script wrote before this moment. Bold words in a Korean sentence are the game's own English menu labels.
    document.querySelectorAll('main :is(p, li, dd, td, figcaption) strong').forEach(label => {
        if (/[\uAC00-\uD7AF]/.test(label.parentElement.textContent)) label.translate = false;
    });
    document.querySelectorAll('main').forEach(translateTree);
});
})();

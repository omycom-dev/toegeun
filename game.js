self.SHARE_URL="https://omycom-dev.github.io/toegeun/";self.SHARE_SUB=1;
// 굳기 전에 퇴근 — 게임 규칙과 물리(화면·소리와 무관, 같은 씨앗이면 어느 기기에서나 똑같이 돌아간다)
// 삼각함수·Math.random을 쓰지 않는다: 도전장·구조 요청에서 같은 판을 다시 만들기 위해서다.
(function (root) {
'use strict';

const W = 10, H = 11.4;                 // 찜기 안쪽 크기
const DROP_Y = H + 1.35;                // 떡을 들고 있는 높이
const TPS = 60, DT = 1 / TPS, SUB = 5, h = DT / SUB;
const G = 46, MAXV = 34;
const ROWS = 7;                         // 업무가 내려오는 칸 수
// 직급(1~11)과 굳은 떡(12)
const R = [0, .45, .58, .73, .90, 1.08, 1.28, 1.50, 1.74, 2.00, 2.28, 2.60, .80];
const NAMES = ['', '알바', '인턴', '신입', '주임', '대리', '과장', '팀장', '부장', '이사', '사장', '회장'];
const TTEOK = ['', '분홍 꿀떡', '노랑 꿀떡', '가루', '송편', '찰떡', '팥떡', '개떡', '시루떡', '무지개떡', '백설기', '금가루'];
const STONE = 12;
const MASS = R.map(r => Math.sqrt(r) * r);

function rng(seed) {                    // mulberry32
  let a = seed >>> 0;
  const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.state = () => a; f.set = v => { a = v >>> 0; };
  return f;
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sq = v => v * v;

// ── 업무 괴물 ──────────────────────────────────────────
// hp: 기본 체력, w: 반지름, every: 몇 박자마다 한 칸, stones: 놓치면 떨어지는 굳은 떡 수
const FOES = {
  mail:   { name: '새 메일',        hp: 16,  w: .62, every: 1, stones: 1, pts: 10, coin: 1 },
  bubble: { name: '단톡방 알림',    hp: 9,   w: .50, every: 1, stones: 1, pts: 7,  coin: 1 },
  sheet:  { name: '엑셀 정리',      hp: 42,  w: .74, every: 1, stones: 1, pts: 20, coin: 2 },
  phone:  { name: '급한 전화',      hp: 26,  w: .66, every: 1, hop: 2, stones: 1, pts: 18, coin: 2 },
  ppt:    { name: '최종.ppt',       hp: 40,  w: .74, every: 1, stones: 1, pts: 22, coin: 2, split: 'ppt2' },
  ppt2:   { name: '진짜최종.ppt',   hp: 20,  w: .56, every: 1, stones: 1, pts: 12, coin: 1 },
  meet:   { name: '회의 소집',      hp: 48,  w: .80, every: 1, stones: 1, pts: 26, coin: 3, aura: 1 },
  reject: { name: '반려',           hp: 95,  w: .84, every: 2, stones: 2, pts: 40, coin: 4 },
  alarm:  { name: '마감 알람',      hp: 30,  w: .60, every: 1, hop: 2, stones: 1, pts: 24, coin: 2 },
};
const BOSSES = {
  menu:  { name: '점심 메뉴 룰렛',   say: '아무거나? 아무거나 뭐?',   hp: 420,  w: 1.55, pts: 300, coin: 25, throwEvery: 3 },
  cloud: { name: '오후 3시 식곤증',  say: '딱 5분만 눈 붙여…',         hp: 900,  w: 1.75, pts: 600, coin: 40, throwEvery: 3 },
  beam:   { name: '30분짜리 회의',    say: '짧게 할게요. 두 시간만요',     hp: 900, w: 1.75, pts: 600, coin: 40, throwEvery: 3, act: 'meet', n: 1 },
  copier: { name: '용지 걸린 복합기', say: '용지 걸림. 용지 걸림. 용지 걸림.', hp: 900, w: 1.75, pts: 600, coin: 40, throwEvery: 3, act: 'ppt2', n: 2 },
  king:   { name: '반려 도장 대왕',   say: '어디가 이상한지는 비밀이야',   hp: 900, w: 1.75, pts: 600, coin: 40, throwEvery: 3, act: 'stamp' },
  siren:  { name: '긴급 사이렌',      say: '급한 건 아닌데, 지금 되죠?',   hp: 900, w: 1.75, pts: 600, coin: 40, throwEvery: 3, act: 'alarm', n: 1 },
  clock: { name: '5분이면 되지 대왕', say: '퇴근 전에 5분이면 되지?',   hp: 900, w: 1.75, pts: 1200, coin: 80, throwEvery: 3 },
  moon:  { name: '월요일',           say: '내일이 월요일인데?',         hp: 3600, w: 1.8,  pts: 2400, coin: 120, throwEvery: 2 },
};

// ── 사내 복지(판마다 고르는 카드) ─────────────────────────
// r: 0 일반 · 1 희귀 · 2 전설, max: 겹칠 수 있는 횟수
const PERKS = {
  luck:    { r: 1, max: 3, name: '떡상 부적',     txt: '떡상 확률 +5%p, 떡상 기운이 더 빨리 참', add: s => { s.luck += .05; s.luckGain += .35; } },
  combo:   { r: 0, max: 3, name: '콤보 수당',     txt: '연쇄로 합칠수록 공격력 +25%씩 더', add: s => { s.comboDmg += .25; } },
  magnet:  { r: 1, max: 2, name: '찰떡궁합',      txt: '같은 직급끼리 스르르 끌려감', add: s => { s.magnet += 1; } },
  start:   { r: 1, max: 2, name: '경력직 채용',   txt: '가장 낮은 직급은 더 이상 안 뽑음', add: s => { s.minTier += 1; } },
  powder:  { r: 0, max: 3, name: '콩가루 폭발',   txt: '합칠 때 콩가루가 터져 주변 업무까지 피해', add: s => { s.splash += .35; } },
  coffee:  { r: 0, max: 3, name: '무한 아메리카노', txt: '전 직원 공격 속도 +25%', add: s => { s.rate *= 1.25; } },
  spicy:   { r: 0, max: 3, name: '떡볶이 회식',   txt: '공격이 불타서 계속 피해를 줌', add: s => { s.burn += .3; } },
  honey:   { r: 1, max: 2, name: '꿀 바른 말',    txt: '맞은 업무가 20% 확률로 한 박자 멈춤', add: s => { s.sticky += .2; } },
  crit:    { r: 1, max: 3, name: '성과급 한 방',  txt: '12% 확률로 3배 피해', add: s => { s.crit += .12; } },
  shout:   { r: 1, max: 2, name: '부장님 호통',   txt: '10초마다 가장 높은 직원이 모두 밀어냄', add: s => { s.shout += 1; } },
  big:     { r: 1, max: 2, name: '연봉 협상',     txt: '팀장 이상 공격력 +60%', add: s => { s.big += .6; } },
  small:   { r: 0, max: 2, name: 'MZ 파워',       txt: '주임 이하 공격력 +80%', add: s => { s.small += .8; } },
  soft:    { r: 0, max: 2, name: '탕비실 전자레인지', txt: '12초마다 굳은 떡 하나가 말랑해짐', add: s => { s.micro += 1; } },
  slow:    { r: 1, max: 2, name: '업무 메신저 꺼짐', txt: '업무가 내려오는 속도 -15%', add: s => { s.beat *= 1.18; } },
  wide:    { r: 0, max: 2, name: '넓은 찜기',     txt: '넘침 선이 올라가고 버티는 시간 +1.5초', add: s => { s.line += .45; s.grace += 1.5; } },
  guard:   { r: 0, max: 3, name: '단단한 멘탈',   txt: '굳은 떡이 떨어질 때 35% 확률로 막음', add: s => { s.guard += .35 * (1 - s.guard); } },
  money:   { r: 0, max: 3, name: '복지 포인트',   txt: '콩 획득 +35%', add: s => { s.coin += .35; } },
  stamp:   { r: 0, max: 3, name: '승진 도장',     txt: '아무 떡이나 바로 승진시키는 도장 +1', add: (s, g) => { g.stamps++; } },
  insure:  { r: 1, max: 1, name: '산재 보험',     txt: '한 번은 넘쳐도 위쪽 떡을 치워 줌', add: s => { s.insure += 1; } },
  boost:   { r: 2, max: 2, name: '전 직원 특별 승진', txt: '찜기 안의 과장 이하 전원 한 단계 승진', add: (s, g) => { g.promoteAll(6); } },
  gold:    { r: 2, max: 1, name: '황금 떡 정기구독', txt: '20번째 떡마다 아무하고나 합쳐지는 황금 떡', add: s => { s.gold += 1; } },
  twin:    { r: 2, max: 1, name: '일당백 계약서',  txt: '합칠 때 공격이 두 번 나감', add: s => { s.twin += 1; } },
  rain:    { r: 2, max: 1, name: '상한가 기운',    txt: '떡상할 때마다 화면 전체에 황금 콩비', add: s => { s.rain += 1; } },
};
const PERK_IDS = Object.keys(PERKS);

// ── 대표 직원 기술(합칠 때마다 차오름) ───────────────────────
const HEROES = {
  garu:    { tier: 3,  name: '가루 신입',    skill: '멘탈 가루 폭발',     need: 22, txt: '작은 떡(인턴 이하)을 모두 터뜨려 큰 피해' },
  chal:    { tier: 5,  name: '찰떡 대리',    skill: '찰떡같이 알아듣기', need: 26, txt: '6.5초 동안 같은 떡끼리 멀리서도 끌어당김' },
  gae:     { tier: 7,  name: '개떡 팀장',    skill: '그거 있잖아, 그거', need: 24, txt: '찜기를 흔들어 굳은 떡에 금을 내고 업무를 두 칸 밀어냄' },
  song:    { tier: 4,  name: '송편 주임',    skill: '황금연휴',         need: 28, txt: '업무가 네 박자 동안 멈춤' },
  heuk:    { tier: 8,  name: '시루떡 부장',  skill: '이거, 오늘까지!',    need: 30, txt: '위쪽 작은 떡 여섯을 결재하고, 다음 떡 셋이 딱 맞게 나옴' },
  muji:    { tier: 9,  name: '무지개떡 이사', skill: '무지개 보너스',     need: 30, txt: '10초 동안 떡상 확률 50%, 더 많이 빨아들임' },
  baek:    { tier: 10, name: '백설기 사장',  skill: '첫눈 오는 날',       need: 32, txt: '굳은 떡을 모두 녹이고 업무를 얼림' },
  gold:    { tier: 11, name: '금가루 회장',  skill: '상한가 선언',       need: 34, txt: '다음 합치기 세 번이 무조건 떡상 + 황금 콩비' },
};

// ── 매일 바뀌는 특별 규칙 ───────────────────────────────
const RULES = {
  none:    { name: '평소처럼', txt: '특별 규칙 없음' },
  lucky:   { name: '떡상의 날', txt: '떡상 확률이 세 배', set: s => { s.luck += .12; s.luckGain += 1; } },
  skip:    { name: '초고속 승진의 날', txt: '두 직급씩 승진, 회장이 되면 바로 상장!', set: s => { s.skip = 1; s.pool = [1, 1, 3]; } },
  moon:    { name: '달나라 출장', txt: '중력이 절반, 떡이 둥실둥실', set: s => { s.grav = .45; } },
  magnet:  { name: '찰떡궁합의 날', txt: '같은 떡끼리 서로 끌어당김', set: s => { s.magnet += 2.4; } },
  interns: { name: '신입 공채의 날', txt: '알바와 인턴만 나오지만 공격력 세 배', set: s => { s.pool = [1, 2]; s.small += 2; } },
  career:  { name: '경력직 특채의 날', txt: '과장까지 바로 입사', set: s => { s.minTier += 2; } },
  bosses:  { name: '보스 러시', txt: '보스가 두 배로 등장, 보상도 두 배', set: s => { s.bossX = 2; s.bossHp = .72; s.coin += .6; } },
};
// ── 한 주 버티기: 출근하기는 월요일에서 금요일까지 이어지고, 토·일은 한 번씩만 오는 보너스다 ──
// foes: 업무마다 [나오기 시작하는 시각(09시부터 몇 시간 뒤), 잦기] · ev: 그 시각에 한꺼번에 오는 업무 · gap: 업무 간격 배율 · boss: 보스 체력 배율 · leak: '깔끔' 도장을 받는 놓친 업무 수 · goal: 그날의 목표
const DAYS = [
  { k: 'mon', n: '월', name: '월요일', tag: '메일이 287통 쌓인 날', txt: '오전에는 메일만 와요', gap: 1.25, boss: .80, swarm: 1.7, leak: 6, goal: ['combo', 6], foes: { mail: [0, 10], bubble: [2.6, 8], sheet: [3.4, 7], ppt: [5.4, 5] } },
  { k: 'tue', b2: 'beam', n: '화', name: '화요일', tag: '회의만 하다 끝나는 날', txt: '회의부터 치우면 편해요', gap: 1.20, boss: .85, leak: 6, goal: ['parry', 3], foes: { mail: [0, 9], bubble: [.6, 7], sheet: [1.2, 7], meet: [1.8, 8], ppt: [4.4, 5] }, ev: [[5, ['meet', 'meet'], '14:00 회의 두 건 동시에!']] },
  { k: 'wed', b2: 'copier', n: '수', name: '수요일', tag: '전화가 안 끊기는 날', txt: '전화는 두 칸씩 뛰어요', gap: 1.08, boss: .95, leak: 6, goal: ['jack', 6], foes: { mail: [0, 9], bubble: [.6, 7], phone: [1, 9], sheet: [2, 6], ppt: [3.4, 6], meet: [5.4, 4] }, ev: [[4.4, ['phone', 'phone'], '전화 두 대가 동시에!'], [6.6, ['phone', 'phone', 'phone'], '전화 세 대가 동시에!']] },
  { k: 'thu', b2: 'king', n: '목', name: '목요일', tag: '올리면 반려되는 날', txt: '반려를 놓치면 돌떡이 두 개!', gap: 1.0, boss: 1, leak: 6, goal: ['combo', 8], foes: { mail: [0, 9], bubble: [.6, 7], sheet: [1.2, 7], ppt: [1.8, 7], reject: [2.4, 7], phone: [4, 5], meet: [5.4, 4] }, ev: [[4.6, ['reject'], '반려가 돌아왔다!'], [6.8, ['reject', 'reject'], '반려 두 장이 동시에!']] },
  { k: 'fri', b2: 'siren', n: '금', name: '금요일', tag: '퇴근 직전에 일이 오는 날', txt: '17시에 최종.ppt가 세 개!', gap: .94, boss: 1.12, leak: 6, goal: ['tier', 10], foes: { mail: [0, 10], bubble: [.6, 8], sheet: [1.2, 8], ppt: [1.8, 7], phone: [2.8, 6], meet: [3.8, 5], reject: [4.8, 6], alarm: [5.4, 6] }, ev: [[7.9, ['ppt', 'ppt', 'ppt'], '17시, 최종.ppt 세 개 도착!']] },
  { k: 'sat', n: '토', name: '토요일', tag: '특근 수당이 나오는 날', txt: '떡상은 세 배, 콩은 두 배!', gap: 1.5, boss: .7, from: 4, leak: 3, goal: ['jack', 8], bosses: [], foes: { mail: [0, 10], bubble: [0, 9], sheet: [6, 5] }, set: s => { s.luck += .12; s.luckGain += 1; s.coin += 1; } },
  { k: 'sun', n: '일', name: '일요일', tag: '내일이 월요일인 밤', txt: "마지막에 '월요일'이 와요", gap: 1.05, boss: .92, from: 4, leak: 5, goal: ['parry', 3], bosses: [[7, 'moon']], foes: { mail: [0, 9], bubble: [0, 7], sheet: [5, 7], phone: [6, 6], meet: [6.6, 4] } },
];
for (const [i, d] of DAYS.entries()) RULES[d.k] = { name: d.name, txt: d.txt, day: i, set: d.set };
const WEEK = w => { const q = Math.min(4, Math.max(0, (w || 1) - 1)); return { boss: 1 + q * .05, gap: 1 - q * .03 }; };   // 2주차부터 조금씩, 5주차에서 멈춘다
const DAILY = ['skip', 'magnet', 'lucky', 'moon', 'interns', 'career', 'bosses'];

// 난이도 손잡이(봇으로 맞춘 값)
const TUNE = { hp: 3.6, grow: .5, late: .3, bossHp: 2.5, budget: 1.2, budGrow: .42, gap: 6.4, gapDn: .22, beat: 2.4, luck: .022, bar: .5, xp0: 14, xp1: 11, auto: .16, absR: 4, absN: 6, absLo: 3, absHi: 7, absD: 1, otHp: .14, otCap: 1.2, otGap: 9, otDn: 1.15, otMin: .9, parry: .07, parryAt: 2, early: 3.4, eN: .9, eH: .42 };   // absR·absN: 떡상할 때 빨아들이는 거리와 개수
const POOL = [[1, 30], [2, 28], [3, 22], [4, 14], [5, 6]];
const HOUR = 25;                        // 게임 속 한 시간 = 25초
const DAY_END = 9 * HOUR;               // 18:00
const COST = { mail: 1, bubble: .7, sheet: 1.7, ppt: 2, phone: 1.6, meet: 2.2, reject: 2.8, alarm: 1.8 };
const FOE_AT = { mail: [0, 10], bubble: [.6, 8], sheet: [1.2, 8], ppt: [1.8, 7], phone: [2.8, 6], meet: [3.8, 5], reject: [4.8, 6], alarm: [6, 6] };
const BOSS_AT = [[3 * HOUR - 4, 'menu'], [6 * HOUR - 4, 'cloud'], [8.35 * HOUR, 'clock']];
for (const d of DAYS) d.bosses = d.bosses ? d.bosses.map(([a, b]) => [a * HOUR, b]) : BOSS_AT.map(([a, b]) => [a, b === 'cloud' && d.b2 || b]);

class Sim {
  constructor(o = {}) {
    this.seed = (o.seed === undefined ? 1 : o.seed) >>> 0;
    this.mode = o.mode || 'day';        // day 본편 · daily 오늘의 출근 · duel 대결 · sos 구조
    this.rule = o.rule || 'none';
    this.hero = o.hero || 'garu';
    this.tut = !!o.tutorial;
    this.rDrop = rng(this.seed ^ 0x9E3779B9); this.rWave = rng(this.seed ^ 0x51ED270B); this.rLuck = rng(this.seed ^ 0x2545F491); this.rPerk = rng(this.seed ^ 0x7F4A7C15);
    this.s = { luck: TUNE.luck, luckGain: 1, comboDmg: .18, magnet: 0, minTier: 0, splash: 0, rate: 1, burn: 0, sticky: 0, crit: .04, shout: 0, big: 0, small: 0, micro: 0, beat: 1, line: 0, grace: 3, guard: 0, coin: 1, insure: 0, gold: 0, twin: 0, rain: 0, skip: 0, grav: 1, pool: null, bossX: 1, dmg: 1, score: 1, gap: 1 };
    if (o.boost) for (const k in o.boost) this.s[k] = (typeof this.s[k] === 'number' ? this.s[k] : 0) + o.boost[k];
    const rl = RULES[this.rule]; if (rl && rl.set) rl.set(this.s);
    this.wd = rl && rl.day !== undefined ? rl.day : -1; this.week = o.week || 1; this.evI = 0; this.parries = 0; this.cracks = 0; this.h0 = 0;
    if (this.wd >= 0) { const D = DAYS[this.wd], K = WEEK(this.week); this.s.gap = D.gap * K.gap * (o.help || 1); this.s.bossHp = (this.s.bossHp || 1) * D.boss * K.boss * (o.help ? 1 / (1 + (o.help - 1) * .5) : 1); this.h0 = D.from || 0; }
    this.bodies = []; this.foes = []; this.hits = []; this.ev = [];
    this.id = 1; this.t = this.h0 * HOUR; this.now = 0; this.tick = 0; this.score = 0; this.coins = 0; this.xp = 0; this.lvl = 0; this.need = TUNE.xp0 * .7;
    this.combo = 0; this.comboT = 0; this.best = 0; this.merges = 0; this.jack = 0; this.maxTier = 0; this.kills = 0; this.leaks = 0; this.drops = 0; this.maxCombo = 0;
    this.stamps = o.stamps === undefined ? 1 : o.stamps; this.charge = 0; this.luckBar = 0; this.perks = {}; this.pending = null;
    this.beatT = 0; this.beatN = 0; this.nextWave = 2.2; this.waveN = 0; this.boss = null; this.bossI = 0;
    this.cool = 0; this.danger = 0; this.over = false; this.win = false; this.overtime = false; this.mult = 1; this.state = 'play';
    this.magT = 0; this.luckT = 0; this.sure = 0; this.freeze = 0; this.forced = []; this.shoutT = 0; this.microT = 0; this.stoneCap = 5; this.sent = 0; this.recv = 0;
    this.queue = []; this.aimX = W / 2; this.held = null; this.revived = 0; this.tierMade = new Array(13).fill(0);
    if (this.tut) this.forced = [2, 2, 3, 3, 1, 1, 2, 3, 4, 2, 2];
    for (let i = 0; i < 4; i++) this.queue.push(this._pick());
  }
  get D() { return this.wd >= 0 ? DAYS[this.wd] : null; }
  get plan() { const D = this.D; return D && D.bosses || BOSS_AT; }
  rush() { return this.wd < 0 || this.overtime ? 0 : Math.max(0, 1 - (this.t / HOUR - this.h0) / TUNE.early); }   // 요일 판의 이른 시간: 약한 업무가 여럿 와서 처음부터 바쁘다
  hrs() { return this.t / HOUR - this.h0 * .72; }                       // 늦게 시작하는 날은 그만큼 업무도 약하게
  // ── 다음 떡 ──
  _pick() {
    if (this.forced.length) return this.forced.shift();
    this.drops2 = (this.drops2 || 0) + 1;
    if (this.s.gold && this.drops2 % 20 === 0) return 13;              // 황금 떡(아무하고나)
    if (this.s.pool) return this.s.pool[(this.rDrop() * this.s.pool.length) | 0];
    let tot = 0; for (const p of POOL) tot += p[1];
    let k = this.rDrop() * tot, t = 1; for (const p of POOL) { if (k < p[1]) { t = p[0]; break; } k -= p[1]; }
    return Math.min(6, Math.max(t, 1 + this.s.minTier));
  }
  get cur() { return this.queue[0]; }
  curR() { const c = this.cur; return c === 13 ? R[3] : R[c]; }
  canDrop() { return this.state === 'play' && !this.over && !this.pending && this.cool <= 0; }
  drop(x) {
    if (!this.canDrop()) return false;
    const t = this.queue.shift(); this.queue.push(this._pick()); const wild = t === 13, tt = wild ? 3 : t, r = R[tt];
    const b = this._body(tt, clamp(x, r + .01, W - r - .01), DROP_Y, wild ? 2 : 0); b.vy = -9; b.fresh = 1;
    this.cool = .38; this.drops++; this.ev.push({ k: 'drop', id: b.id, t: tt, x: b.x, wild });
    return b;
  }
  _body(t, x, y, kind = 0, grow = 0) {
    const r = R[t];
    const b = { id: this.id++, t, kind, x, y, px: x, py: y, vx: 0, vy: 0, a: 0, w: 0, r, rr: r, grow, im: 1 / MASS[t], age: 0, hard: kind === 1 ? 2 : 0, dead: false, top: 0, act: 1 + (this.id % 13) / 13, touch: 0, press: 0, fresh: 0 };
    if (grow) b.rr = r * .62; this.bodies.push(b); return b;
  }
  stone(x, y, n = 1) {
    for (let i = 0; i < n; i++) {
      const c = this.bodies.reduce((a, b) => a + (b.kind === 1 ? 1 : 0), 0);
      if (this.s.guard && this.rWave() < this.s.guard) { this.ev.push({ k: 'guard', x, y }); continue; }
      if (c < this.stoneCap) { const b = this._body(STONE, clamp(x + (i - (n - 1) / 2) * 1.4 + (this.rWave() - .5) * .5, .9, W - .9), y + i * .3, 1); b.vy = -6; this.ev.push({ k: 'stone', x: b.x, y: b.y, id: b.id }); }
      else {                                                            // 이미 많으면 위쪽의 작은 떡 하나가 굳는다
        let m = null; for (const b of this.bodies) if (b.kind === 0 && b.t <= 5 && (!m || b.y > m.y)) m = b;
        if (m) { m.kind = 3; m.hard = 1; this.ev.push({ k: 'harden', x: m.x, y: m.y, id: m.id }); }
      }
    }
  }
  // ── 물리(작은 걸음 × 5, 살짝 눌리는 떡) ──
  _phys() {
    const B = this.bodies, n = B.length, g = G * this.s.grav;
    B.sort((a, b) => (a.x - a.rr) - (b.x - b.rr) || a.id - b.id);
    for (const b of B) b.press = 0;
    const mag = (this.s.magnet > 0 ? 7 + this.s.magnet * 6 : 0) + (this.magT > 0 ? 58 : 0);
    if (mag) for (let i = 0; i < n; i++) { const a = B[i]; if (a.kind === 1 || a.kind === 3) continue; for (let j = i + 1; j < n; j++) { const b = B[j]; if (b.t !== a.t || b.kind === 1 || b.kind === 3) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy); const reach = a.rr * 2 + 2.6 + (this.magT > 0 ? 5 : 0); if (d < reach && d > .01) { const f = mag * (1 - d / reach) * DT / d; a.vx += dx * f; a.vy += dy * f; b.vx -= dx * f; b.vy -= dy * f; } } }
    for (let s = 0; s < SUB; s++) {
      for (let i = 0; i < n; i++) { const b = B[i]; b.vy -= g * h; const v2 = b.vx * b.vx + b.vy * b.vy; if (v2 > MAXV * MAXV) { const q = MAXV / Math.sqrt(v2); b.vx *= q; b.vy *= q; } b.px = b.x; b.py = b.y; b.x += b.vx * h; b.y += b.vy * h; b.da = b.w * h; }
      for (let i = 0; i < n; i++) {
        const a = B[i]; const ax2 = a.x + a.rr + .12;
        for (let j = i + 1; j < n; j++) {
          const b = B[j]; if (b.x - b.rr > ax2 + .6) break;
          const dx = b.x - a.x, dy = b.y - a.y, rs = a.rr + b.rr, d2 = dx * dx + dy * dy; if (d2 >= rs * rs) continue;
          const d = Math.sqrt(d2) || 1e-6, nx = d > 1e-5 ? dx / d : 1, ny = d > 1e-5 ? dy / d : 0, pen = rs - d;
          if (!a.dead && !b.dead && !a.grow && !b.grow && this._match(a, b)) { this._merge.push(a, b); a.dead = b.dead = true; continue; }
          const wa = a.im, wb = b.im, ws = wa + wb, l = pen / (ws * 1.16);   // 1.16: 떡이 살짝 눌리게
          a.x -= nx * wa * l; a.y -= ny * wa * l; b.x += nx * wb * l; b.y += ny * wb * l;
          a.touch = b.touch = 1; a.press += l * wa; b.press += l * wb;
          // 마찰(굴림 포함)
          const tx = -ny, ty = nx, rel = ((b.x - b.px) - (a.x - a.px)) * tx + ((b.y - b.py) - (a.y - a.py)) * ty - (a.da * a.rr + b.da * b.rr);
          const lim = .34 * pen; let f = rel * .5; f = f > lim ? lim : f < -lim ? -lim : f;
          const k = f / ws; a.x += tx * wa * k; a.y += ty * wa * k; b.x -= tx * wb * k; b.y -= ty * wb * k; a.da += f * .5 / a.rr; b.da += f * .5 / b.rr;
        }
      }
      for (let i = 0; i < n; i++) {
        const b = B[i], r = b.rr;
        if (b.y < r) { const pen = r - b.y; b.y += pen * .9; b.touch = 1; b.press += pen; const rel = (b.x - b.px) + b.da * r; const lim = .5 * pen; let f = rel * .6; f = f > lim ? lim : f < -lim ? -lim : f; b.x -= f; b.da -= f * .6 / r; }
        if (b.x < r) { const pen = r - b.x; b.x += pen * .95; b.press += pen * .5; const rel = (b.y - b.py) - b.da * r; const lim = .22 * pen; let f = rel * .5; f = f > lim ? lim : f < -lim ? -lim : f; b.y -= f; b.da += f * .5 / r; }
        else if (b.x > W - r) { const pen = b.x - (W - r); b.x -= pen * .95; b.press += pen * .5; const rel = (b.y - b.py) + b.da * r; const lim = .22 * pen; let f = rel * .5; f = f > lim ? lim : f < -lim ? -lim : f; b.y -= f; b.da -= f * .5 / r; }
        b.vx = (b.x - b.px) / h * .9985; b.vy = (b.y - b.py) / h * .9992; b.w = b.da / h * .992; b.a += b.da;
      }
    }
  }
  _match(a, b) { if (a.kind === 1 || b.kind === 1 || a.kind === 3 || b.kind === 3) return false; if (a.kind === 2 && b.kind === 2) return false; if (a.kind === 2 || b.kind === 2) return (a.kind === 2 ? b : a).t < 11; return a.t === b.t; }
  // ── 합치기 ──
  _doMerges() {
    const M = this._merge; if (!M.length) return;
    for (let i = 0; i < M.length; i += 2) {
      const a = M[i], b = M[i + 1]; this.bodies = this.bodies.filter(o => o !== a && o !== b);
      const wild = a.kind === 2 || b.kind === 2; const base = wild ? (a.kind === 2 ? b : a) : a; let t = base.t;
      const ma = MASS[a.t], mb = MASS[b.t], x = (a.x * ma + b.x * mb) / (ma + mb), y = (a.y * ma + b.y * mb) / (ma + mb);
      this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 1.15; if (this.combo > this.maxCombo) this.maxCombo = this.combo; this.merges++;
      if (this.combo >= TUNE.parryAt) { const f = this.foes.find(o => o.boss && o.aim && !o.dead); if (f) this._parry(f, x, y); }
      if (t >= 11) { this._ipo(x, y); continue; }                       // 회장 둘 = 나스닥 상장
      let nt = t + 1 + (this.s.skip ? 1 : 0); nt = Math.min(11, nt); if (this.s.skip && nt === 11) { this.maxTier = 11; this.tierMade[11]++; this._ipo(x, y); continue; }
      // 떡상: 바로 옆에 연쇄 상대가 있으면 연쇄를 먼저 살리고 다음에 터뜨린다
      const chain = this.bodies.some(o => !o.dead && o.kind === 0 && o.t === nt && (o.x - x) * (o.x - x) + (o.y - y) * (o.y - y) < (R[nt] * 2 + .35) * (R[nt] * 2 + .35));
      this.luckBar += (2.6 + t * .55) * TUNE.bar * this.s.luckGain; let jk = null;
      const p = this.luckT > 0 ? Math.max(.5, this.s.luck * 4) : this.s.luck;
      if (!chain && nt < 11 && (t >= 2 || this.sure)) { if (this.sure > 0) { jk = 'sure'; this.sure--; } else if (this.luckBar >= 100) { jk = 'full'; this.luckBar = 0; } else if (this.rLuck() < p) jk = 'luck'; }
      if (jk) jk = this._jackpot(x, y, nt);
      if (jk === 'up') nt = Math.min(11, nt + 1);
      const c = this._body(nt, clamp(x, R[nt] * .62, W - R[nt] * .62), y, 0, .16); const m2 = ma + mb;
      c.vx = (a.vx * ma + b.vx * mb) / m2 * .5; c.vy = (a.vy * ma + b.vy * mb) / m2 * .3 + 1.6; c.a = (a.a + b.a) / 2; c.touch = 1; c.age = Math.max(.4, Math.min(a.age, b.age));
      for (const o of this.bodies) {                                    // 옆 떡을 톡 밀고, 굳은 떡은 금이 간다
        if (o === c) continue; const dx = o.x - x, dy = o.y - y, d = Math.sqrt(dx * dx + dy * dy) || 1, reach = R[nt] + o.rr + .5;
        if (d < reach) { const f = (1 - d / reach) * (3 + nt * .5); o.vx += dx / d * f; o.vy += dy / d * f; if (o.hard) this._crack(o); }
      }
      this.tierMade[nt]++; const first = nt > this.maxTier; if (first) this.maxTier = nt;
      const cm = 1 + (this.combo - 1) * .5, pts = Math.round(nt * (nt + 1) * 2 * cm * (jk ? 2 : 1)); this._pts(pts);
      this._xp(1 + nt * .35); this.charge = Math.min(HEROES[this.hero].need, this.charge + 1 + (nt >= 6 ? 1 : 0));
      if (nt >= 5) this._coin(nt - 3, x, y);
      this.ev.push({ k: 'merge', x, y, t: nt, id: c.id, combo: this.combo, jk, first, pts, ax: a.x, ay: a.y, bx: b.x, by: b.y, from: t, wild });
      this._attack(nt, x, y, this.combo); if (this.s.twin) this._attack(nt, x, y, this.combo, .18);
      if (this.mode === 'duel' && this.combo >= 2) { const q = this.combo === 2 ? 1 : this.combo - 1; this.sent += q; this.ev.push({ k: 'send', n: q, x, y }); }
    }
    M.length = 0;
  }
  _ipo(x, y) {
    this._pts(6000); this._coin(120, x, y); this.ev.push({ k: 'ipo', x, y, fast: this.s.skip });
    for (const f of this.foes) this._hurt(f, f.boss ? f.max * .5 : 1e9, 0, 'ipo'); const keep = [];
    for (const b of this.bodies) { if (b.t <= 4 || b.kind === 1) { this.ev.push({ k: 'pop', x: b.x, y: b.y, t: b.t, id: b.id }); } else keep.push(b); } this.bodies = keep;
  }
  _jackpot(x, y, nt) {
    this.jack++; const q = this.rLuck(); let kind = 'up';
    if (this.merges > 14) { if (q > .95) kind = 'thaw'; else if (q > .85) kind = 'scout'; else if (q > .72) kind = 'reorg'; }
    if (kind === 'reorg' && this.bodies.filter(b => b.kind === 0 && b.t <= 3).length < 3) kind = 'up';
    if (kind === 'thaw' && !this.bodies.some(b => b.hard)) kind = 'up';
    this.ev.push({ k: 'jackpot', kind, x, y, t: nt }); this._pts(120);
    if (kind === 'reorg') this.promoteAll(3); if (kind === 'scout') { this.queue[0] = 7; this.ev.push({ k: 'queue' }); }
    if (kind === 'thaw') { for (const b of this.bodies) if (b.hard) { b.hard = 1; this._crack(b); } this._coin(20, x, y); }
    { const near = []; for (const b of this.bodies) if (!b.dead && !b.grow && (b.kind === 1 || b.kind === 3 || (b.kind === 0 && b.t <= Math.max(TUNE.absLo, Math.min(TUNE.absHi, nt - TUNE.absD))))) { const d = sq(b.x - x) + sq(b.y - y); if (d < sq(R[nt] + TUNE.absR)) near.push([d, b.id, b]); } near.sort((p, q) => p[0] - q[0] || p[1] - q[1]); for (const [, , b] of near.slice(0, TUNE.absN + (this.luckT > 0 ? 2 : 0))) { b.dead = true; this.ev.push({ k: 'absorb', x: b.x, y: b.y, t: b.kind === 1 ? 12 : b.t, id: b.id, tx: x, ty: y }); } this.bodies = this.bodies.filter(b => !b.dead); }
    if (this.s.rain) { for (const f of this.foes) this._hit(f, 60 + 14 * nt, .35, 'gold', x, y); this._coin(8, x, y); }
    return kind;
  }
  promoteAll(max) { let n = 0; for (const b of this.bodies) if (b.kind === 0 && !b.dead && b.t <= max) { this._up(b); n++; } this.ev.push({ k: 'reorg', n }); }
  _up(b) { b.t++; b.r = R[b.t]; b.im = 1 / MASS[b.t]; b.grow = .16; b.rr = Math.max(b.rr, b.r * .7); if (b.t > this.maxTier) this.maxTier = b.t; this.tierMade[b.t]++; this.ev.push({ k: 'up', id: b.id, x: b.x, y: b.y, t: b.t }); }
  _crack(o) {
    o.hard--; this.ev.push({ k: 'crack', x: o.x, y: o.y, id: o.id, left: o.hard, stone: o.kind === 1 });
    if (o.hard <= 0) { if (o.kind === 1) { o.dead = true; this.cracks++; this._coin(2, o.x, o.y); this._pts(15); } else o.kind = 0; }
  }
  // ── 공격 ──
  _dmg(t) { let d = [0, 3, 6, 11, 18, 30, 46, 70, 108, 170, 270, 500][t]; if (t >= 7) d *= 1 + this.s.big; if (t <= 4) d *= 1 + this.s.small; return d * this.s.dmg; }
  _front(x) { let m = null, bs = 1e9; for (const f of this.foes) { if (f.hp <= f.inc) continue; const s = f.row * 2.2 + Math.abs(f.x - x) * .55 + (f.boss ? 3 : 0); if (s < bs) { bs = s; m = f; } } return m || this.foes[0]; }
  _attack(t, x, y, combo, late = 0) {
    const F = this.foes; const d = this._dmg(t) * (1 + (combo - 1) * this.s.comboDmg) * (combo >= 4 ? 1.25 : 1), T = .20 + late; let n = 0;
    const kind = ['', '', 'bean', 'powder', 'needle', 'sticky', 'redbean', 'shout', 'stamp', 'rainbow', 'snow', 'gold'][t];
    this.ev.push({ k: 'cast', kind, t, x, y, combo });
    if (!F.length) return;
    const near = (f, w) => Math.abs(f.x - x) < w + f.w;
    if (t <= 2) { const f = this._front(x); if (f) this._hit(f, d, T, kind, x, y); }
    else if (t === 3) { const f = this._front(x); for (const o of F) { const q = o === f ? 1 : (sq(o.x - f.x) + sq(o.row - f.row) < 5 ? .55 : 0); if (q) this._hit(o, d * q, T, kind, x, y); } }
    else if (t === 4) { for (const f of F) if (near(f, 1.1)) { this._hit(f, d * 1.25, T, kind, x, y); n++; } if (!n) { const f = this._front(x); if (f) this._hit(f, d, T, kind, x, y); } }
    else if (t === 5) { const f = this._front(x); if (f) { this._hit(f, d, T, kind, x, y); f.stun = Math.max(f.stun, f.boss ? 1 : 2); } }
    else if (t === 6) { for (let i = 0; i < 5; i++) { const f = F[(this.rLuck() * F.length) | 0]; this._hit(f, d * .42, T + i * .06, kind, x, y); } }
    else if (t === 7) { for (const f of F) { this._hit(f, d * .55, T, kind, x, y); if (!f.boss) f.row = Math.min(ROWS, f.row + 1); } }
    else if (t === 8) { const f = F.reduce((a, b) => b.hp > a.hp ? b : a); this._hit(f, d * 1.5, T + .15, kind, x, y); for (const o of F) if (o !== f && sq(o.x - f.x) + sq(o.row - f.row) < 7) this._hit(o, d * .7, T + .18, kind, x, y); }
    else if (t === 9) { for (const f of F) this._hit(f, d * (near(f, 2.2) ? 1.3 : .6), T + .1, kind, x, y); }
    else if (t === 10) { for (const f of F) { this._hit(f, d * .8, T + .12, kind, x, y); f.stun = Math.max(f.stun, f.boss ? 2 : 3); } }
    else { for (const f of F) this._hit(f, f.boss ? f.max * .35 + d : 1e6, T + .2, kind, x, y); }
    if (this.s.splash) { const f = this._front(x); if (f) for (const o of F) if (o !== f && sq(o.x - f.x) + sq(o.row - f.row) < 6) this._hit(o, d * this.s.splash, T + .08, 'powder', x, y); }
  }
  _hit(f, d, delay, kind, x, y) { if (!f || f.dead) return; const cr = this.rLuck() < this.s.crit; if (cr) d *= 3; if (f.guarded) d *= .5; f.inc += d; this.hits.push({ f, d, t: this.now + delay, cr, kind }); this.ev.push({ k: 'shot', kind, x, y, f: f.id, dur: delay, cr }); }
  _hurt(f, d, cr, kind) {
    if (f.dead) return; f.hp -= d; f.hitT = .16; this.ev.push({ k: 'hit', f: f.id, x: f.x, row: f.row, d: Math.round(d), cr, kind });
    if (this.s.burn && kind !== 'burn') { f.burn = Math.max(f.burn, d * this.s.burn / 3); f.burnT = 3; }
    if (this.s.sticky && kind !== 'burn' && this.rLuck() < this.s.sticky) f.stun = Math.max(f.stun, 1);
    if (f.hp <= 0) this._kill(f);
  }
  _kill(f) {
    if (f.dead) return; f.dead = true; this.kills++; const D = f.def; this._pts(D.pts); this._coin(D.coin, f.x, H + 2 + f.row); this._xp(f.boss ? 14 : 1.2 + D.hp / 40);
    this.ev.push({ k: 'die', f: f.id, x: f.x, row: f.row, type: f.type, boss: f.boss });
    if (D.split) for (const s of [-1, 1]) this._foe(D.split, clamp(f.x + s * .95, .8, W - .8), Math.max(1, f.row));
    if (f.boss) { this.bossKill = (this.bossKill || 0) + 1; this.boss = this.foes.find(o => o.boss && !o.dead) || null; if (this.mode !== 'duel') this.pendingBoss = true; }
  }
  _foe(type, x, row = ROWS, boss = false) {
    const def = boss ? BOSSES[type] : FOES[type], hr = this.overtime ? this.t / HOUR : this.hrs(); let k = TUNE.hp * (1 + hr * TUNE.grow + Math.max(0, hr - 4) * TUNE.late + (this.overtime ? (hr - 9) * .55 + (hr - 9) * (hr - 9) * TUNE.otHp : 0));
    if (this.tut && this.t < 30) k *= .6; k *= 1 - TUNE.eH * this.rush(); if (boss) k = TUNE.bossHp * (this.s.bossHp || 1) * (this.overtime ? 1 + (hr - 9) * .55 + (hr - 9) * (hr - 9) * TUNE.otHp * .5 : 1);
    const hp = def.hp * k * (this.s.foeHp || 1); const f = { id: this.id++, type, def, x, row, w: def.w, hp, max: hp, inc: 0, stun: 0, burn: 0, burnT: 0, hitT: 0, boss, n: 0, dead: false, guarded: false, born: this.now };
    this.foes.push(f); this.ev.push({ k: 'spawn', f: f.id, type, boss }); return f;
  }
  // ── 업무 파도: 박자에 맞춰 한 칸씩 내려온다 ──
  _beat() {
    this.beatN++; this.ev.push({ k: 'beat', n: this.beatN });
    for (const f of this.foes) {
      f.n++; if (f.stun > 0) { f.stun--; continue; }
      if (f.boss) { f.x = clamp(f.x + ((f.n % 4) < 2 ? 1.1 : -1.1), 2, W - 2); f.cd = (f.cd || f.def.throwEvery) - 1; if (f.cd === 1) { f.aim = 1; this.ev.push({ k: 'windup', f: f.id, x: f.x, d: TUNE.beat * this.s.beat }); } else if (f.cd <= 0) { f.cd = f.def.throwEvery; f.aim = 0; this._act(f); } if (this.now - f.born > 45) { this._bossRage(f); } continue; }
      if (f.n % f.def.every) continue; f.row -= f.def.hop && f.n % 2 === 0 ? 2 : 1;
      if (f.row <= 0) { f.dead = true; this.leaks++; this.ev.push({ k: 'leak', f: f.id, x: f.x, type: f.type }); this.stone(f.x, H + 1.6, f.def.stones); }
    }
    for (const f of this.foes) f.guarded = false;
    for (const m of this.foes) if (m.def.aura && !m.dead) for (const f of this.foes) if (f !== m && !f.boss && sq(f.x - m.x) + sq(f.row - m.row) < 6.5) f.guarded = true;
  }
  // 보스가 든 것을 못 막으면: 돌떡 · 업무 부르기 · 맨 위 떡에 반려 도장
  _act(f) {
    const a = f.def.act; this.ev.push({ k: 'throw', f: f.id, x: f.x, act: a });
    if (a === 'stamp') { let m = null; for (const b of this.bodies) if (b.kind === 0 && b.t <= 6 && b.touch && (!m || b.y > m.y)) m = b; if (m) { m.kind = 3; m.hard = 1; this.ev.push({ k: 'harden', x: m.x, y: m.y, id: m.id, stamp: 1 }); return; } }
    else if (a) { for (let i = 0; i < f.def.n && this.foes.length < 11; i++) this._foe(a, clamp(f.x + (i - (f.def.n - 1) / 2) * 2.4 + (this.rWave() - .5) * 2, 1, W - 1), ROWS - 1); return; }
    this.hits.push({ stone: 1, x: clamp(f.x + (this.rWave() - .5) * 5, 1, W - 1), t: this.now + .55, from: f.id });
  }
  // 되받아치기: 보스가 돌떡을 들고 있을 때 연쇄를 하면 돌떡이 보스에게 돌아간다
  _parry(f, x, y) { f.aim = 0; f.cd = f.def.throwEvery + 1; f.stun = Math.max(f.stun, 1); this.parries++; this._pts(80); const d = f.max * TUNE.parry; f.inc += d; this.hits.push({ f, d, t: this.now + .42, cr: false, kind: 'back' }); this.ev.push({ k: 'parry', f: f.id, x, y, bx: f.x, n: this.parries }); }
  _bossRage(f) { f.born = this.now; this.ev.push({ k: 'rage', f: f.id }); this.stone(3, H + 1.8, 1); this.stone(7, H + 1.8, 1); }
  _waves() {
    const h = this.t / HOUR, hr = this.overtime ? h : this.hrs(); if (this.now < this.nextWave) return; this.waveN++;
    const bossOn = !!this.boss; let budget = TUNE.budget + hr * TUNE.budGrow + (this.waveN % 4 === 0 ? 1.2 : 0) + (this.overtime ? (hr - 9) * .5 : 0); budget *= 1 + (this.D && this.D.swarm || TUNE.eN) * this.rush(); if (bossOn) budget *= .5; if (this.tut && this.waveN < 3) budget = this.waveN;
    const D = this.D, F = D && !this.overtime ? D.foes : FOE_AT, pool = Object.keys(COST).map(k => [k, COST[k], F[k] && (!F[k][0] || h > F[k][0]) ? F[k][1] : 0]);
    const xs = []; let guard = 0;
    while (budget > .4 && guard++ < 9 && this.foes.length < 11) {
      const p = pool.filter(q => q[2] && q[1] <= budget + .55); if (!p.length) break; let tot = 0; for (const q of p) tot += q[2]; let k = this.rWave() * tot, c = p[0]; for (const q of p) { if (k < q[2]) { c = q; break; } k -= q[2]; }
      let x = 0; for (let i = 0; i < 6; i++) { x = 1 + this.rWave() * (W - 2); if (xs.every(q => Math.abs(q - x) > 1.7)) break; } xs.push(x); budget -= c[1];
      const type = this.tut && this.waveN === 2 ? 'mail' : this.tut && this.waveN === 4 && guard === 1 ? 'ppt' : c[0]; this._foe(type, x, ROWS + (guard - 1) * .0);
    }
    this.nextWave = this.now + (this.overtime ? 4.4 : TUNE.gap - hr * TUNE.gapDn) * (bossOn ? 1.5 : 1) * this.s.beat * (this.s.gap || 1) * (1 - .25 * this.rush());
  }
  // ── 점수·콩·경험치 ──
  _pts(p) { this.score += Math.round(p * this.mult * this.s.score); }
  _coin(n, x, y) { n = n * this.s.coin; this.coinF = (this.coinF || 0) + n; const k = Math.floor(this.coinF); if (k > 0) { this.coinF -= k; this.coins += k; this.ev.push({ k: 'coin', n: k, x, y }); } }
  _xp(v) { if (this.mode === 'sos' || this.mode === 'duel') return; this.xp += v; }
  _levelup(boss) {
    const own = this.perks, have = PERK_IDS.filter(p => (own[p] || 0) < PERKS[p].max && !(p === 'boost' && this.bodies.length < 4)); const out = [], n = 3; let g = 0;
    while (out.length < n && g++ < 60) {
      const q = this.rPerk(), want = boss ? (q > .55 ? 2 : 1) : (q > .945 ? 2 : q > .62 ? 1 : 0); const c = have.filter(p => PERKS[p].r === want && !out.includes(p)); if (c.length) out.push(c[(this.rPerk() * c.length) | 0]); else if (g > 30) { const d = have.filter(p => !out.includes(p)); if (!d.length) break; out.push(d[(this.rPerk() * d.length) | 0]); }
    }
    if (!out.length) return; this.pending = out; this.pendBoss = boss; this.ev.push({ k: 'perk', list: out, boss });
  }
  reroll() { const b = this.pendBoss; this.pending = null; this._levelup(b); }
  choose(id) { if (!this.pending) return; this.pending = null; this.perks[id] = (this.perks[id] || 0) + 1; PERKS[id].add(this.s, this); this.ev.push({ k: 'chose', id, n: this.perks[id] }); }
  // ── 손님(플레이어) 기술 ──
  useHero() {
    if (this.over || this.charge < HEROES[this.hero].need) return false; this.charge = 0; const F = this.foes; this.ev.push({ k: 'hero', id: this.hero });
    switch (this.hero) {
      case 'garu': { let n = 0; const keep = []; for (const b of this.bodies) { if (b.kind === 0 && b.t <= 2) { n++; this.ev.push({ k: 'pop', x: b.x, y: b.y, t: b.t, id: b.id }); } else keep.push(b); } this.bodies = keep; for (const f of F) this._hit(f, 40 + n * 22 + this.t * .5, .25, 'powder', W / 2, H * .6); break; }
      case 'chal': this.magT = 6.5; for (const f of F) f.stun = Math.max(f.stun, 1); break;
      case 'gae': for (const b of this.bodies) if (b.hard) this._crack(b); this.bodies = this.bodies.filter(b => !b.dead); for (const b of this.bodies) { b.vx += ((b.id * 7919 % 100) / 50 - 1) * 9; b.vy += 9 + (b.id * 104729 % 100) / 14; } for (const f of F) { this._hit(f, 30 + this.t * .4, .2, 'shout', W / 2, H); if (!f.boss) f.row = Math.min(ROWS, f.row + 2); } break;
      case 'song': this.freeze = 4; for (const f of F) f.stun = Math.max(f.stun, 4); break;
      case 'heuk': { const L = this.bodies.filter(b => b.kind === 0 && b.t >= 3 && b.t <= 8).filter(b => !this.bodies.some(o => o !== b && o.y > b.y && Math.abs(o.x - b.x) < (o.rr + b.rr) * .55)).sort((a, b) => b.t - a.t || a.id - b.id), T = []; for (const b of L) if (!T.includes(b.t) && T.length < 3) T.push(b.t); while (T.length < 3) T.push(T.length ? T[0] : 5); for (let i = 0; i < 3; i++) this.queue[i] = T[i]; this.ev.push({ k: 'queue' }); for (const f of F) this._hit(f, 45 + this.t * .6, .3, 'stamp', W / 2, H); const Q = this.bodies.filter(b => b.kind === 1 || b.kind === 3 || b.t <= 5).sort((a, b) => b.y - a.y || a.id - b.id).slice(0, 6); for (const b of Q) { b.dead = true; this.ev.push({ k: 'pop', x: b.x, y: b.y, t: b.kind === 1 ? 12 : b.t, id: b.id }); } this.bodies = this.bodies.filter(b => !b.dead); break; }
      case 'muji': this.luckT = 10; break;
      case 'baek': for (const b of this.bodies) if (b.hard) { b.hard = 1; this._crack(b); } for (const f of F) { f.stun = Math.max(f.stun, 3); this._hit(f, 50 + this.t * .6, .25, 'snow', W / 2, H); } break;
      case 'gold': this.sure = 3; for (const f of F) this._hit(f, 70 + this.t * .9, .3, 'gold', W / 2, H); break;
    }
    return true;
  }
  stampAt(x, y) {
    if (this.stamps < 1 || this.over) return null; let m = null, bd = 1e9; for (const b of this.bodies) { const d = sq(b.x - x) + sq(b.y - y); if (d < b.rr * b.rr * 1.25 && d < bd) { bd = d; m = b; } }
    if (!m || (m.kind === 0 && m.t >= 11)) return null; this.stamps--; this.ev.push({ k: 'stampuse', x: m.x, y: m.y, id: m.id });
    if (m.hard) { m.hard = 1; this._crack(m); } else { m.kind = 0; this._up(m); this._attack(m.t, m.x, m.y, 1); } return m;
  }
  exit(b) { return b.kind === 1 ? 0 : b.kind === 2 ? 5 : [0, 1, 1, 2, 2, 3, 4, 5, 7, 10, 15, 30][b.t]; }                   // 퇴근 보너스: 큰 떡일수록 콩을 더 두고 간다
  goHome() { if (this.over) return; this.over = true; this.win = true; this.state = 'end'; this.ev.push({ k: 'home', mult: this.mult }); }
  startOvertime() { this.overtime = true; this.state = 'play'; this.mult = 1; this.nextWave = this.now + 1.5; this.ev.push({ k: 'overtime' }); }
  // 인수인계: 방금 굳은 판에서 키운 떡이 두 직급 낮은 자리로 따라온다. 15시를 넘겼던 판이면 10시부터 바로 시작한다
  handover(t, late) {
    for (const [k, x] of late ? [[1, 1.1], [2, 2.7], [t, 5], [2, 7.5], [1, 8.9]] : [[t, 5]]) { const b = this._body(k, x, R[k] + .02); b.age = 2; b.touch = 1; if (k === t && x === 5) this.handId = b.id; }
    this.maxTier = Math.max(this.maxTier, t); if (late) { this.t = HOUR; this.xp = this.need - 1; } this.ev.push({ k: 'hand', id: this.handId, t, late: late ? 1 : 0 });
  }
  // 지난번에 굳은 시각을 넘긴 순간: 업무와 보스가 두 박자 멈추고, 가장 낮은 떡 둘이 승진한다(판마다 한 번)
  surge() {
    if (this.surged || this.over || this.state !== 'play') return 0; this.surged = 1; for (const f of this.foes) f.stun = Math.max(f.stun, 2);
    const L = this.bodies.filter(b => b.kind === 0 && !b.dead && !b.grow && b.touch && b.t <= 6).sort((p, q) => p.t - q.t || p.id - q.id).slice(0, 2); for (const b of L) { this._up(b); this._attack(b.t, b.x, b.y, 1); }
    this.ev.push({ k: 'surge', n: L.length }); return L.length;
  }
  revive() { this.revived++; this.over = false; this.win = false; this.state = 'play'; this.danger = 0; this._clearTop(8); for (const f of this.foes) if (!f.boss) f.row = ROWS; this.ev.push({ k: 'revive' }); }
  _clearTop(n) { const c = this.bodies.filter(b => b.t <= 7 || b.kind === 1).sort((a, b) => b.y - a.y).slice(0, n); for (const b of c) { b.dead = true; this.ev.push({ k: 'pop', x: b.x, y: b.y, t: b.t, id: b.id }); } this.bodies = this.bodies.filter(b => !b.dead); }
  receive(n) { this.recv += n; for (let i = 0; i < n; i++) this.hits.push({ stone: 1, x: 1.2 + this.rWave() * (W - 2.4), t: this.now + .6 + i * .22 }); }
  // 도장 셋: 칼퇴 · 깔끔(놓친 업무가 적음) · 그날의 목표
  goalv(k) { return { combo: this.maxCombo, parry: this.parries, jack: this.jack, crack: this.cracks, tier: this.maxTier }[k] || 0; }
  marks(six) { const D = this.D; if (!D) return null; if (!six && !this.mk) return [0, 0, 0]; return [1, this.mk ? this.mk[1] : +(this.leaks <= D.leak), +(this.goalv(D.goal[0]) >= D.goal[1])]; }
  get line() { return H + this.s.line; }
  clockMin() { return 540 + this.t / HOUR * 60; }
  // ── 한 틱(1/60초) ──
  step() {
    if (this.over || this.pending || this.state !== 'play') return; const t0 = this.t; this.tick++;
    const PL = this.plan, hold = !this.overtime && this.boss && !this.boss.dead && this.bossI >= PL.length && this.boss.type === PL[PL.length - 1][1] && this.t >= DAY_END - 2.1;  // '5분만 대왕'이 살아 있으면 시계가 17:55에서 멈춘다
    this.holding = !!hold; this.now += DT; if (!hold) this.t += DT;
    if (this.cool > 0) this.cool -= DT; if (this.comboT > 0) { this.comboT -= DT; if (this.comboT <= 0) { if (this.combo >= 3) this.ev.push({ k: 'comboend', n: this.combo }); this.combo = 0; } }
    if (this.magT > 0) this.magT -= DT; if (this.luckT > 0) this.luckT -= DT;
    this._merge = this._merge || []; this._phys(); this._doMerges(); if (this.bodies.some(b => b.dead)) this.bodies = this.bodies.filter(b => !b.dead);
    const LINE = this.line; let dang = 0;
    for (const b of this.bodies) {
      b.age += DT; if (b.grow > 0) { b.grow = Math.max(0, b.grow - DT); const q = 1 - b.grow / .16; b.rr = b.r * (.62 + .38 * q * (2 - q)); if (!b.grow) b.rr = b.r; }
      if (b.touch && b.y + b.r * .4 > LINE && b.age > .9) { b.top += DT; if (b.top > .35) dang = Math.max(dang, b.top); } else b.top = Math.max(0, b.top - DT * 2.5);
      if (b.kind === 0 && b.touch && this.foes.length && b.t >= 1) {    // 평소 근무: 직급이 높을수록 세게, 천천히
        b.act -= DT * this.s.rate; if (b.act <= 0) { b.act = 2.1 + b.t * .12; const f = this._front(b.x); if (f) this._hit(f, this._dmg(b.t) * TUNE.auto + .8, .26, 'work' + b.t, b.x, b.y + b.r * .7); }
      }
    }
    if (dang > .35) { const p = this.danger; this.danger = dang; if (Math.floor(p) !== Math.floor(dang)) this.ev.push({ k: 'danger', left: Math.max(0, this.s.grace - dang) }); if (dang >= this.s.grace) this._full(); } else this.danger = 0;
    if (this.hits.length) { const keep = []; for (const q of this.hits) { if (q.t > this.now) { keep.push(q); continue; } if (q.stone) { this.stone(q.x, H + 2.2, 1); continue; } q.f.inc -= q.d; if (!q.f.dead) this._hurt(q.f, q.d, q.cr, q.kind); } this.hits = keep; }
    for (const f of this.foes) { if (f.hitT > 0) f.hitT -= DT; if (f.burnT > 0 && !f.dead) { f.burnT -= DT; f.bt = (f.bt || 0) + DT; if (f.bt > .5) { f.bt = 0; this._hurt(f, f.burn * .5, false, 'burn'); } } }
    // 박자
    this.beatT += DT; const beat = TUNE.beat * this.s.beat * (this.overtime ? Math.max(.62, 1 - (this.t - DAY_END) / 420) : 1);
    if (this.mode !== 'sos' && this.beatT >= beat) { this.beatT -= beat; if (this.freeze > 0) { this.freeze--; this.ev.push({ k: 'beat', n: ++this.beatN }); } else this._beat(); }
    if (this.foes.some(f => f.dead)) this.foes = this.foes.filter(f => !f.dead);
    if (this.mode !== 'sos') this._waves();
    if (this.s.shout) { this.shoutT += DT; if (this.shoutT > 10 / this.s.shout && this.foes.length) { this.shoutT = 0; const b = this.bodies.reduce((a, c) => c.kind === 0 && (!a || c.t > a.t) ? c : a, null); if (b) { this.ev.push({ k: 'cast', kind: 'shout', t: 7, x: b.x, y: b.y, id: b.id }); for (const f of this.foes) { this._hit(f, this._dmg(Math.max(5, b.t)) * .4, .2, 'shout', b.x, b.y); if (!f.boss) f.row = Math.min(ROWS, f.row + 1); } } } }
    if (this.s.micro) { this.microT += DT; if (this.microT > 12 / this.s.micro) { const b = this.bodies.find(o => o.hard); if (b) { this.microT = 0; b.hard = 1; this._crack(b); this.bodies = this.bodies.filter(o => !o.dead); } } }
    // 보스와 시계
    if (this.mode === 'day' || this.mode === 'daily') {
      if (!this.overtime && this.bossI < PL.length && this.t >= PL[this.bossI][0]) { const ty = PL[this.bossI++][1]; this.boss = this._foe(ty, W / 2, ROWS - .6, true); if (this.s.bossX > 1) this._foe(ty, 3, ROWS - .6, true); this.ev.push({ k: 'boss', type: ty, id: this.boss.id }); }
      if (this.overtime) { const oh = (this.t - DAY_END) / HOUR; this.stoneCap = 5 + Math.floor(oh / TUNE.otCap); if (this.now >= (this.tired || 0)) { if (this.tired) this.stone(1 + this.rWave() * (W - 2), H + 2.2, 1); this.tired = this.now + Math.max(TUNE.otMin, TUNE.otGap - oh * TUNE.otDn); } this.mult = 1 + (this.t - DAY_END) / HOUR * .5; const q = Math.floor((this.t - DAY_END) / (3 * HOUR)); if (q > (this.otBoss || 0)) { this.otBoss = q; const ty = q % 2 ? 'moon' : 'clock'; this.boss = this._foe(ty, W / 2, ROWS - .6, true); this.ev.push({ k: 'boss', type: ty, id: this.boss.id }); } }
      { const D = this.D; if (D && D.ev && !this.overtime && this.evI < D.ev.length && this.t >= D.ev[this.evI][0] * HOUR) { const e = D.ev[this.evI++], n = e[1].length; e[1].forEach((ty, i) => this._foe(ty, W * (i + 1) / (n + 1), ROWS)); this.ev.push({ k: 'rush', type: e[1][0], n, txt: e[2] }); } }
      const h0 = Math.floor(t0 / HOUR), h1 = Math.floor(this.t / HOUR); if (h1 !== h0) this.ev.push({ k: 'hour', h: 9 + h1 });
      if (!this.overtime && this.t >= DAY_END) { this.state = 'choice'; this.mk = this.marks(1); this.ev.push({ k: 'sixpm' }); return; }
    } else if (this.mode === 'duel') { const h0 = Math.floor(t0 / HOUR), h1 = Math.floor(this.t / HOUR); if (h1 !== h0) this.ev.push({ k: 'hour', h: 9 + h1 }); if (this.t >= DAY_END) { this.over = true; this.win = true; this.ev.push({ k: 'timeup' }); return; } }
    // 복지 카드
    if (this.pendingBoss) { this.pendingBoss = false; this._levelup(true); }
    else if (this.xp >= this.need && !this.pending) { this.xp -= this.need; this.lvl++; this.need = TUNE.xp0 + this.lvl * TUNE.xp1; this._levelup(false); }
  }
  _full() {
    if (this.s.insure > 0) { this.s.insure--; this.danger = 0; this._clearTop(7); this.ev.push({ k: 'insure' }); return; }
    this.over = true; this.win = false; this.state = 'end'; this.ev.push({ k: 'full' });
  }
  // ── 구조 요청·도전장에 담을 찜기 상태 ──
  board() { return this.bodies.map(b => ({ t: b.kind === 1 ? 12 : b.t, x: b.x, y: b.y, k: b.kind })); }
  dump() {                                                              // 전화가 오거나 창이 닫혀도 이어서 할 수 있게 판 전체를 담는다
    const v = {}, skip = { bodies: 1, foes: 1, hits: 1, ev: 1, boss: 1, s: 1, _merge: 1 }; for (const k in this) if (!skip[k] && typeof this[k] !== 'function' && k !== 'clockMin') v[k] = this[k];
    const q = n => Math.round(n * 1e4) / 1e4, B = this.bodies.map(b => { const o = {}; for (const k in b) o[k] = typeof b[k] === 'number' ? q(b[k]) : b[k]; return o; }), F = this.foes.filter(f => !f.dead).map(f => { const o = Object.assign({}, f, { inc: 0 }); delete o.def; return o; });
    return { v, s: this.s, B, F, r: [this.rDrop.state(), this.rWave.state(), this.rLuck.state(), this.rPerk.state()] };
  }
  static restore(d) {
    const g = new Sim({ seed: d.v.seed, mode: d.v.mode, rule: 'none', hero: d.v.hero }); Object.assign(g, d.v); g.s = Object.assign({}, d.s); g.bodies = d.B.map(b => Object.assign({}, b, { im: 1 / MASS[b.t], r: R[b.t] })); g.foes = d.F.map(f => Object.assign({}, f, { def: f.boss ? BOSSES[f.type] : FOES[f.type] })).filter(f => f.def); g.boss = g.foes.find(f => f.boss) || null; g.hits = []; g.ev = g.foes.map(f => ({ k: 'spawn', f: f.id, type: f.type, boss: f.boss }));
    [g.rDrop, g.rWave, g.rLuck, g.rPerk].forEach((r, i) => r.set(d.r[i])); if (g.pending) g.ev.push({ k: 'perk', list: g.pending, boss: g.pendBoss }); else if (g.state === 'choice') g.ev.push({ k: 'sixpm' }); return g;
  }
  load(list) { this.bodies = []; for (const p of list) { const b = this._body(p.t, p.x, p.y, p.t === STONE ? 1 : 0); b.age = 2; b.touch = 1; } }
}
const api = { DAYS, WEEK, Sim, W, H, R, ROWS, TPS, DT, HOUR, DAY_END, DROP_Y, NAMES, TTEOK, STONE, FOES, BOSSES, PERKS, HEROES, RULES, DAILY, TUNE, rng, clamp };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TS = api;
})(typeof self !== 'undefined' ? self : this);

// 굳기 전에 퇴근 — 오늘의 한 방: 가루 하나를 어디에 떨어뜨리면 가장 길게 이어질까? 모두에게 같은 문제, 하루 다섯 번
(function (root) {
'use strict';
const T = root.TS || require('./sim.js'), { Sim, W, R, DT, rng } = T, O = {};
// [찜기 모양, 목표 연쇄, 가장 긴 연쇄, 정답 자리 × 20] — one_find.js 로 골랐다. 순서를 바꾸면 날짜별 문제가 바뀐다
O.L = [/*LIST*/["FjHKJPZvKpVb8dW8BEgRAU4R4zMW4IUB7PtF6HpZCLyT4Wsd9FNZ8J3M57836ml79ptb2dhM5rUT7ruf",11,13,20],
["FjHKHGNaIdMVEiij5N3vKEmp7lzbCxWc5MZ663SHEVSdAnZK65skBnuiDToi3hmp7rvZ52e4HGWw2dkO4WxeBha02Iiz",6,15,101],
["HGNaHys3Kxlb7DLGF7EmBEgz5DDr4IUx9MJ02Id47ZUVGrQV6rol5Ab62IfBF7J83jdzBWbtEGZG4ZbMAH766T6C9Y6T7hYy",10,16,134],
["BEcxHGNaIR6l8zsNAnVXLBNsDprN8dXp8zvDBtUV6T2iDbWpH4mG9xNa7Osi6lCb9L2m7yKf5Rxo",6,14,119],
["IqwpKEjKHGPm3eEb2kZVBEhV4IU2EfHzIQOS2IdaCxYC3TNEAP4SBEkm6T4B8RM24IYkDr0kGfEb",10,13,165],
["FjHKJPZvKpVb5xop8ztH8dW7AYLTBXsk6T11CLAx8zw54IVZE5cNCnAh7457A8I04Wv12Vj98DlS2IgLAnbHG3wK8ddZ",9,15,143],
["6l2jBY4dHGNaIkYRFjJcE5qELQ2aDTmQ7ioxBlF0COg8F7Iw2bqX6lBU7dGZ7BZE60qk5EdhA4b999b4Cxcc7ZqK8AbZ",12,13,147],
["HGNaIkox4IRo8BGcKEl83XqE5uN4C4NHF7FD3ZCj5Aq26l8s4IVNCbi1BVmg2IeUGSwQAnZm8O9mDnHUCPm77cUP",9,13,175],
["6l2jHGNaIFO36SykBEgCL76t9UGm356QF7GW8zvc79eIAHrXC2Y97K4iDToTCxaC7u2j5zla5Ng53Lgl5n0G8HF7Ancu",8,13,176],
["HGNaIkoxKElACaag9ydcAnWE6T1g8zw7J71SDspR8dZr5RelBElL6T4k8NtCGcJ4DoMQ6lDd",9,14,126],
["HGNaIkox3lPWKEl9AnVXGurf8dXp7EBM6E7KBEjKEFjm55XqCxZv79hS9iCg8zz1GpscAll2",10,12,102],
["KEjKLYVmEIL55rAQ8dWc3ylB8zuIBcwU6T1VEnYa6w4KGQ0BAnZTDTojCe8l7JYY6T4uA2SI2IhYAi1q87OmE4t866Tu",9,12,88],
["FjHKJPZvKpVb2IZo2hcW4gxu2Ib3F7FJFuXfGm649hdlCxYz8zxT79wvAP5DELuOAnbhBEmhCduR",13,13,67],
["LYVmKEjKEIL5AnWY8zuICZHWDsX69wnJ6ujn8dYqAUuyBjeJ6T3jES0i3wAQ4IYI",9,12,28],
["CD67JPZvHys35HxV2tbsGWKm8ztmDp4Y2IccLYZz7lD1BFXKIUgp8zzBHGWTA9eu76Wa9bJW8BPV",7,11,72],
["FjHKJPZvKpVb6l669HTw4YjOHGRfCK6xBmY06xOW2Id43nsR4ZZF8dZk9rlb9Jfa84Q7BmsCF3KU",8,12,139],
["FjHKIdMV51T02IZqLYXX6yge3Qv84WrB2YKPIQdo5jjC8dYO69Jk4IWSEY7y3vc6FjOP5CjuF7Js",9,13,77],
["BFh1HGNaISRLFjK8LEZt4WsmDywHAnXpBLfQ6T3GChqiCBLm7Jo64Wvs2hz55Lod836qAnbG55Zl9yClCgZS",10,11,49],
["9jO6HG74Hys32t4sL1VVAnVXFjLP9covF7Gl5XkuAFj73Cr58zxN5ayiBczW7abG6weQJJJtE4Lr",7,11,47],
["5L8EKEjKLYVmC5w44ISjAAMD9XTB7fKsDTlEF3GBCNqrBi294IVs7fNPAXrGBEka8dbDEZl2G9GLHGY4",6,13,35],
["FjHKJPZvKpVb2hcW8ztHAOjy7vqy6l8IF7GcG2Xe5uw58daZImXQDTohAXcI6T5SBhYv4Ia1BF4Y6NGS",9,11,157],
["4IOfAmOxI1GhNI8d2cIw6l6V9VawHGRi5oFoBPMkEDr4CTBt6T2s9ROK8zxE5Wz3AdjH7VGsA6yhBR1qCgIb",6,11,60],
["5Zmc6SvS7dPBKEjKLQFxEDYW6l7484tzBX5FF7Fp2Icg6s4r54zoImmcAnZd4Wuu9HXy7OLq4IYFCfkD6oOR4wFs9t8m",7,9,60],
["FjHKJPZvKpVb6l66CxVvAKUK4WrlFxD14IV3CBKB2Id65wGa8QVQ6T2u3btp6mEE3r5IE6hlAf3z7whwEnMc",10,12,178],
["3flpHGNaFjHKIdd1AJ83CxVPEM5y8Cd0KEmpAnY77XMvCaNa4HziA0ITAgvvFjPU88Qz",6,9,148],
["9dWkFjHKJPZv4WpxKtW7BQwPHGRf9UpV8zvi2eUCEZRx7XNZ6lAiCxZVDmStAO1X",7,9,49],
["HGNaIkox4IRp62L2KEl83cMnF7FDGX9y8B3CDqQq5lMACutk7fdoALcJ3S3yAnbaFjQD8GiJ",9,12,154],
["8zpqHGNaILVv2IYh6Syj328yLAZtFjKh8Z027OYD4IUi3dkwByHnF19pDTnV7uZB7Hwh9pOYAnbMCZMIBFJt",8,8,41],
["HGNaHys3KxV56Syk2IaF4ITIEw3oDTl0GFKe2dQACOes4WtvCxYt2rISAQwx4IY1DV9aEIho8Wgv84CG",6,10,134],
["2IWfHGNaHysaKyps4IRpCpmU9R4nAKVFAnXzDTmCGOfACh3H6T3R4Wv89FxEA7lq61NdBqKz6m04",7,8,57],
["FjHKIdMV51T02IZpLYXY2qxZBFUWGSdA7BVQ2Id24isR59n2F7HeCOvq9I4Z9mi9ATLv8dbb",10,11,163],
["IXEdLYVmFjJZBpzGCxWTGn914ozW6l8w7G322bHt9nUdF5Qh8zxkCNLTDrGBAnc6EjdTFjRy8deO",7,8,166],
["4WmgHGNa2IY0IArHL4RUCxVPBEgV67RDDrTS8dYH8zvv7f5eEgeC2dgz3KKE9cqy6lAwCxZq4uMe2Xb62rJNAPMd4Wwb7sTPAmYU",6,9,171],
["HGNaHys3KxV56l6a9NLAF7Em872T7SHf9zSqDTm66T1qAYN4BkRK820v8da2EL6OFjPo",9,9,163],
["5990FjHKJPZvKpVb2IZq4sgPCcT5DTl5AnXNA4WO66eXGBsY85TS8bB28zxI68XwEQxi",7,8,161],
["69DG8dSH6l2j4IQLDfQLNFTTCxUU56GyBJDe7T4cEsbXCBK66l92Do1o8dZ13xk37a3B6KGlEe0FBEl79VgBDUOK",6,8,64],
["2IWf6zxdHGNaIkoxKEl98dVe3VRfCdn1GTyKJPfdDTn35YqkBlW88zzF79RcEH7m",7,7,63],
["BNgVHGNaIaAJHyub7WGALJNQ9fU84Wsx2lvs6xwS7kh62IeI5pMJHGUtDuiV5WSl7zuU",6,11,23],
["HGNaHys3KxV63t8x51kJCxVZBEgx7DMZ9koG4nfXJ8Lf7G3TBHPhBz6SCxaPEbtg",7,7,49],
["6l2jHGNaIFeZ8zskAnVXL7NQ59TZBS1K31tkF6jk8zwWE01S2eV8GmvH6mFb9krxF7KA",6,7,35],
["6l2jCxRvNGXXFqDy8dUm7Mfc8zuHF2yzCNJ46l9HIIPXCxYs4WuxEgOw9qCIAnba8HW1CJOu",9,9,160],
["HFa2FjHKIdd186CV6Syg3xwP61YbCEl8KMm9CxWQ7hkdEk6H8dZH5eB7Bsi3FjPDCxabAKIG7m4567Fr5lgB",6,8,62],
["HGNaHys3KxV5F7EmDTkf7K145NcTCUET4zeiAnYb2v0RBEk1EI928HT28datCTUb",7,9,177],
["FjHKId5z2pL12IZqLYXXDoWnC86V8zvTEf2fGGgTCxZ4DToMARUD8dbwC2KzBEni",6,7,156],
["HGNaHys3KxV54IRp6l6aF0qOFyna4WsE6T1X8CePEMOA8zwo7O3i4tp3F7IX2IffCN5k4fzpBdof66B2AncL9qDI",7,9,22],
["7vV7HBaIHys3Kvdx8dVSBEgxCjvl9RcY5LUp8dYH2Id34mL1GmNH7MBX6Eer2hQE5NOcCxaR7kzk",6,7,70],
["IqwpKEjKHGPo3eEcE8VE5jz2FjLz3GZKF7H17O2cCOeR2n1F9qAgARD2DToo7u3D",7,9,133],
["4WmgHGNaIAKF6SyjL4Av8ztE7H4iAnWh4pFJ2Ic48HyFBgxQ5pL86T2891nl9uPr43KQ8CwH4IWh74Lp6HbVE439",6,10,161],
["FjHKJPZvKpVb8BHODZKyCxVy3qmT9bkfCKuS69qi8dYsBEjP3mY47DvrEFDu4gml",7,7,86],
["8zpqILVvJP2t7sKj4WolBJTPGPAB6l8GLYZs9Jdb3SIRE02F6T3lA4Ys43M08CxZ",6,7,45],
["2IWfHGNa6l3kIIaFBEfvAnVXL8yfDqvt6T0z6l8D7apO4icLCxYiEeWc3GrUG3NX5VP5AnbQ3VH88zzT8FNB7bgv5noM",7,7,176],
["FjHKId5zLYXX7IfFDTk82qyPGThO2Icx8dYO8AWKBZlu40fC6T3H8zxMEHtR4zA7H5aV6sem",6,10,23],
["FjHKJPZvKpVb4ISGBEgR4zMW6T07H1nQ72S14WsdE7Ch2SlM4wD5A8oRCxZ72txH8DkwFjPmAnbp",7,7,141],
["2ppBDTgcHGNaIcYx793j8zsoLKyaGAVv4Wrj977rAnYs5mxe798w8GwCEBUX6lAl8dbB7yJOAVl09uTT",6,7,177],
["FjHKIdMV51T0LYXY9jif5eODHyw33c8PC0wVF7HeAEfL2tfr77Hh5DH67n73CawsBEmB9jXg",7,8,107],
["2u5R8dSHEFdWFjHK58Nf3IdvNgvpBFU0GDyBA4G89CiVAnYJ8DSG4WtsBnN55nlD6T3kDXoY",6,6,174],
["HGNaHys3KxV54IRpCxVz5zhMDTkfGDjUEillAnYh8zws5Ze476UG2xQT8daz4Wvn9ob0CRtU53At6T5s7NJV",7,8,79],
["6l2jHGNaIFeZ6l57L76u59TZBNTk2Z8xDwXpHGTL6l9XA8H69FgF4WvCBz6wCYYC6qWn9wbx",6,6,40],
["FjHKIdMV7DazLYXY8ztH2vE84sy7EI6F2Ic88dYPBeIGCTyn8zwH7btz4IWSAcemA2haFsCV",7,7,55],
["HGNaHys3Kxlc6Syk2qPs8ztm7D5dJOJX7r459hLc4qb06l8m4WuRC8xDDoqfCxa5AKHy8zyv7Vol4tal4IZD8LVZETek",6,6,122],
["FjHKIdMV2pL1LYXZ5bB9Hyvc4IUVC9Bg9aRK5oYE4WtzHGU66zomEJES8dcBCZtd",7,8,59],
["HGNaFjHKIdd14WpxAnVXGsiuKNqF8dXqCC8QChq16T2jBEkWGB6xHGWYCIqZ97is3CeD88DABe7O6lEi",6,9,26],
["FjHKJPZvKpVb2hcW8ztHAnW278p3CZoGBpDF8dYKDTmF69aMEVBq9eSPF7J1BQkiCBut7Mlh6lDE",7,7,109],
["8zpqHGNaILFPAnVXLAJNFjKh8dXp9bDT4WtL76CF2ws484wPC5DZ2TJ3CsEg4IXoBT9HABlg66y29gsA7m59Dodl",6,6,64],
["FjHKJPZvKpVb8BXuBEgRAnW27CYf7qGM9gocH6LXDWyn5Xlf7KrV3X6l3Bni4WvP4udOAnai2WGW",6,6,75],
["FjHKJPZvKpVb4sgP6SzB63wv44sr4ITkAFhTDTl5CqsbIYvT86XIBEkRAna5CbDF7oCCDnY38dcO",7,7,154],
["FjHKJPZvKpVb2IZq4ISG3kcn9EXh8dWt2rlmGz8kBEiJ4IUxEC027ACEAn2J8zxi59HLCM187725",6,6,33],
["FjHKIdMVLYXa3Q7G8ztHBdBj6l8IGSdq9JNG8dYR4WtxEodZ7JWqA0IpHGWkE2jf",7,8,72],
["FjHKJPZvKpVb6l668BHOCxVx3aG22vEj62NMFjMFEHasAnYfCZaJ7ISo8Zrk9mBx66QrDV9e",6,8,165],
["FjHKId5zLYXW6l663QNmGHAs8zuu82n3757t2IdlHGU0CBcD9YJu4dJ02elf3gi62Ifi6xi77XwUAnby",7,7,88],
["4WmgHGNaIc1vDYUs9S7y6l6TLKRXBsfaDZ67AnYp9xce9UaiCcWx8zxt7Yji57hw",6,6,91],
["FjHKIdMVLYXb6l663Q7GG1BH4WrlC9iK3g8S6srt2joA9d6OHGU4A8oN4WuL8dc9",7,7,63],
["HGNaHys3KxV54IRqDTkfHCBJGDjUA9KM6T2VBEk14IX37lVdEumU9OkR5Jwm8zzR",6,7,43],
["FjHKJPZvKpVb3kcn6SzC9EXh4Wr88cTIGwTbBv4jDXVNAnYx7GbPA0pI4Wuv9CUv2IgG",6,6,94],
["HGNaFjHKIdd186SxF7EmCFYfKLRb7ggTGxpO6lA352LdC4hZ9AtfCxaW7JpAEgQa6lD94uvk8ddO",6,6,126],
["HGNaHys3Kxlb2qPt6l6ZF7EmBUgTGNauAnYbEkutFkzP6T425azZBpXLAeHV3N1Q82JxBEnQCeBZ",7,7,91],
["HGNaHys3KxV54IRp2IaGAeib9OPD6qAy5ydQ3ZjTF7GtCNapIMPL8I0n7mqxAIyV",6,6,177],
["HGNaIkox4IRpKEl9Caag5OeuAnWE7qFN3CHrAFyx8zw7Dyx4F7HT7nta2dAD2IeyAJkP4IXe9nWeBXPr7urT",6,6,158],
["FjHKIdMV4WpyLYXY9PSU5bBABtC4FjM6A6v08F3DAnYK7eZ79VvC6lAtEbs84q6aCxaG7Znj4WwYATuF9yjz",7,7,32],
["4IOfFjHKJPaTKoRj8ztH4uYvF7Fr6l8ICPAeDs146T2v9tcrAXaZBEkB5oYrBlWt7qqu",6,6,114],
["8zpqHGNaILFP6l4q2ZtO8dVeLAZt9WOuBEh14ITi6I5h2Id73wOI6wry5sXxGE0p4WuOHGV0ETtT",6,6,37],
["AaOoHys3Kzsg8dTqAZuT4IRu2w0K3jZ98dWX5kFMFjLPE8W13VD8Esbs2IdvA6PVBf754hYzAnZUCco26seCEEyg8dbm",6,6,181],
["HGNaIkox4IRpKEl9EnWG7ceU8dWTCDz58DRuG7M1CxYn5YqUAHbwBElK8TU2C7eZ9Ucz",6,6,157],
["6SvSEtKQFjHKIdMV8dUPCWK85Za7KMm8F7Fg7vaF8DBzGXjWCxZMFjfgBqLR901779jp5HbF",6,6,18],
["FjHKIdMV7DKULYXX8ztH4xEVGSdA5xKJDTm855WMCxYE3q10A8oK2mDj7UiS55Hy5V83AXL8BElU7zug",6,6,106]/*END*/];
O.START = 20811;                                                     // 1번 문제 날짜(2026-12-24)
O.TRY = 5; O.TIER = 3;
O.day = (t = Date.now()) => Math.floor((t + 9 * 36e5) / 864e5);
O.no = t => Math.max(1, O.day(t) - O.START + 1);
O.q = no => O.L[(no - 1) % O.L.length];
O.snap = x => Math.round(T.clamp(x, R[O.TIER] + .02, W - R[O.TIER] - .02) * 20) / 20;
// 찜기 모양은 떡 하나에 네 글자(직급·가로·세로)로 적어 둔다
const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
O.pack = L => L.map(b => { let n = b.t * 524288 + Math.round(T.clamp(b.x / W, 0, 1) * 511) * 1024 + Math.round(T.clamp(b.y / 14, 0, 1) * 1023), s = ''; for (let i = 0; i < 4; i++) { s = AB[n % 62] + s; n = Math.floor(n / 62); } return s; }).join('');
O.board = c => { const L = []; for (let i = 0; i + 3 < c.length; i += 4) { let n = 0; for (let j = 0; j < 4; j++) n = n * 62 + AB.indexOf(c[i + j]); const q = n % 524288; L.push({ t: Math.floor(n / 524288), x: Math.floor(q / 1024) / 511 * W, y: (q % 1024) / 1023 * 14 }); } return L; };
// 삼각함수를 쓰지 않는 물리라 어느 폰에서나 같은 자리에 놓으면 똑같이 이어진다
O.sim = c => {
  const s = new Sim({ seed: 7, mode: 'sos', hero: 'garu', boost: {}, stamps: 0 }); Object.assign(s.s, { luck: 0, luckGain: 0, crit: 0, grace: 1e9 }); s.need = 1e9; s.nextWave = 1e9; s.bossI = 9; s.load(O.board(c)); for (let i = 0; i < 300; i++) s.step();
  s.ev.length = 0; for (const b of s.bodies) b.top = 0; s.queue = [O.TIER, 1, 1, 1, 1]; s.cool = 0; s.combo = s.comboT = 0; s.score = s.coins = 0; s.one = { n: 0, t: 0, q: 0, fly: 0, done: 0, m: s.merges };
  // 떡을 놓기 전에는 시간이 멈춰 있다: 생각하는 동안 찜기가 저절로 움직이거나 합쳐지지 않게 (놓을 때는 늘 새 찜기로 시작한다)
  const st = s.step.bind(s); s.step = () => { const o = s.one; if (!o.fly) { if (!o.z) { o.z = 1; for (const b of s.bodies) b.vx = b.vy = b.w = 0; } return; } if (s.combo) s.comboT = 9; st(); s.luckBar = 0; s.charge = 0; if (o.done) return; const m = s.merges - o.m; o.t += DT; if (m > o.n) { o.n = m; o.q = 0; } else o.q += DT; let v = 0; for (const b of s.bodies) v = Math.max(v, Math.abs(b.vx) + Math.abs(b.vy)); if ((o.t > 1.1 && o.q > 1.0 && (v < 1.6 || o.q > 2.2)) || o.t > 12) o.done = 1; };
  return s;
};
O.play = (c, x) => { const s = O.sim(c); s.drop(O.snap(x)); s.one.fly = 1; return s; };
O.run = (c, x) => { const s = O.play(c, x); while (!s.one.done) { s.step(); s.ev.length = 0; } return s.one.n; };   // 고를 때와 점검할 때
O.grade = (n, max) => n >= max ? 3 : n >= max * .7 ? 2 : n >= max * .4 ? 1 : 0; O.EMO = ['🟥', '🟧', '🟨', '🟩'];
if (typeof module !== 'undefined' && module.exports) module.exports = O; else root.ONE = O;
})(typeof self !== 'undefined' ? self : this);

// 그림판 위치표(자동 생성)
self.RECTS={"F_beam":{"k":0,"x":0.0009765625,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_clock":{"k":0,"x":0.2216796875,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_cloud":{"k":0,"x":0.4423828125,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_copier":{"k":0,"x":0.6630859375,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_king":{"k":0,"x":0.0009765625,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_menu":{"k":0,"x":0.2216796875,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_moon":{"k":0,"x":0.4423828125,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_siren":{"k":0,"x":0.6630859375,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_alarm":{"k":0,"x":0.0009765625,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_bubble":{"k":0,"x":0.1279296875,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_mail":{"k":0,"x":0.2548828125,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_meet":{"k":0,"x":0.3818359375,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_phone":{"k":0,"x":0.5087890625,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_ppt":{"k":0,"x":0.6357421875,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_ppt2":{"k":0,"x":0.7626953125,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_reject":{"k":0,"x":0.0009765625,"y":0.5060763888888888,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_sheet":{"k":0,"x":0.1279296875,"y":0.5060763888888888,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"b_arm":{"k":0,"x":0.2548828125,"y":0.5060763888888888,"w":0.04150390625,"h":0.08680555555555555,"pw":85,"ph":200},"b_arm7":{"k":0,"x":0.29833984375,"y":0.5060763888888888,"w":0.04150390625,"h":0.08680555555555555,"pw":85,"ph":200},"a_cup":{"k":0,"x":0.341796875,"y":0.5060763888888888,"w":0.07958984375,"h":0.08246527777777778,"pw":163,"ph":190},"i_ad":{"k":0,"x":0.42333984375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_bean":{"k":0,"x":0.50341796875,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_book":{"k":0,"x":0.58349609375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_calendar":{"k":0,"x":0.66357421875,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_chart":{"k":0,"x":0.74365234375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_chest":{"k":0,"x":0.82373046875,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_gem":{"k":0,"x":0.90380859375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_gift":{"k":0,"x":0.0009765625,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_id":{"k":0,"x":0.0810546875,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_lock":{"k":0,"x":0.1611328125,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_reroll":{"k":0,"x":0.2412109375,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_shop":{"k":0,"x":0.3212890625,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_sos":{"k":0,"x":0.4013671875,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_stamp":{"k":0,"x":0.4814453125,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_stampmark":{"k":0,"x":0.5615234375,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_trophy":{"k":0,"x":0.6416015625,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_tv":{"k":0,"x":0.7216796875,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_big":{"k":0,"x":0.8017578125,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_boost":{"k":0,"x":0.8818359375,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_coffee":{"k":0,"x":0.0009765625,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_combo":{"k":0,"x":0.0810546875,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_crit":{"k":0,"x":0.1611328125,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_gold":{"k":0,"x":0.2412109375,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_guard":{"k":0,"x":0.3212890625,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_honey":{"k":0,"x":0.4013671875,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_insure":{"k":0,"x":0.4814453125,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_luck":{"k":0,"x":0.5615234375,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_magnet":{"k":0,"x":0.6416015625,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_money":{"k":0,"x":0.7216796875,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_powder":{"k":0,"x":0.8017578125,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_rain":{"k":0,"x":0.8818359375,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_shout":{"k":0,"x":0.0009765625,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_slow":{"k":0,"x":0.0810546875,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_small":{"k":0,"x":0.1611328125,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_soft":{"k":0,"x":0.2412109375,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_spicy":{"k":0,"x":0.3212890625,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_start":{"k":0,"x":0.4013671875,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_twin":{"k":0,"x":0.4814453125,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_wide":{"k":0,"x":0.5615234375,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"a_night":{"k":0,"x":0.6416015625,"y":0.7612847222222222,"w":0.0859375,"h":0.06640625,"pw":176,"ph":153},"a_santa":{"k":0,"x":0.7294921875,"y":0.7612847222222222,"w":0.0859375,"h":0.06597222222222222,"pw":176,"ph":152},"a_pine":{"k":0,"x":0.8173828125,"y":0.7612847222222222,"w":0.05615234375,"h":0.06510416666666667,"pw":115,"ph":150},"a_wire":{"k":0,"x":0.0009765625,"y":0.8324652777777778,"w":0.146484375,"h":0.062065972222222224,"pw":300,"ph":143},"a_crown":{"k":0,"x":0.1494140625,"y":0.8324652777777778,"w":0.0859375,"h":0.05946180555555555,"pw":176,"ph":137},"a_gat":{"k":0,"x":0.2373046875,"y":0.8324652777777778,"w":0.0859375,"h":0.054253472222222224,"pw":176,"ph":125},"a_bean":{"k":0,"x":0.3251953125,"y":0.8324652777777778,"w":0.05859375,"h":0.04210069444444445,"pw":120,"ph":97},"a_bow":{"k":0,"x":0.3857421875,"y":0.8324652777777778,"w":0.0859375,"h":0.03602430555555555,"pw":176,"ph":83},"b_lid":{"k":0,"x":0.4736328125,"y":0.8324652777777778,"w":0.0732421875,"h":0.03515625,"pw":150,"ph":81},"a_shades":{"k":0,"x":0.548828125,"y":0.8324652777777778,"w":0.0859375,"h":0.029947916666666668,"pw":176,"ph":69},"b_brow8":{"k":0,"x":0.63671875,"y":0.8324652777777778,"w":0.0732421875,"h":0.0234375,"pw":150,"ph":54},"_front":{"top":0.86},"steam_back":{"k":2,"x":0.0009765625,"y":0.0009765625,"w":0.4931640625,"h":0.591796875,"pw":1010,"ph":1212},"room":{"k":2,"x":0.49609375,"y":0.0009765625,"w":0.4931640625,"h":0.56640625,"pw":1010,"ph":1160},"city":{"k":2,"x":0.0009765625,"y":0.5947265625,"w":0.49609375,"h":0.216796875,"pw":1016,"ph":444},"city_mask":{"k":2,"x":0.4990234375,"y":0.5947265625,"w":0.49609375,"h":0.216796875,"pw":1016,"ph":444},"steam_front":{"k":2,"x":0.0009765625,"y":0.8134765625,"w":0.4931640625,"h":0.0830078125,"pw":1010,"ph":170}};

// 배우마다 다른 몸 윤곽(각도 72칸, 자동 생성)
self.SHAPES=[[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],[1.01,1.015,1.021,1.028,1.039,1.041,1.045,1.046,1.046,1.045,1.042,1.036,1.032,1.024,1.018,1.011,1.006,1.002,1.0,1.002,1.006,1.011,1.018,1.024,1.032,1.036,1.043,1.044,1.046,1.046,1.045,1.041,1.039,1.028,1.021,1.015,1.011,1.007,1.005,1.003,1.002,1.0,0.998,0.995,0.99,0.985,0.981,0.975,0.968,0.961,0.955,0.949,0.944,0.941,0.939,0.941,0.944,0.95,0.955,0.962,0.968,0.975,0.981,0.985,0.991,0.995,0.998,1.0,1.001,1.003,1.005,1.007],[1.01,1.015,1.021,1.028,1.039,1.041,1.045,1.046,1.046,1.045,1.042,1.036,1.032,1.024,1.018,1.011,1.006,1.002,1.0,1.002,1.006,1.011,1.018,1.024,1.032,1.036,1.043,1.044,1.046,1.046,1.045,1.041,1.039,1.028,1.021,1.015,1.011,1.007,1.005,1.003,1.002,1.0,0.998,0.995,0.99,0.985,0.981,0.975,0.968,0.961,0.955,0.949,0.944,0.941,0.939,0.941,0.944,0.95,0.955,0.962,0.968,0.975,0.981,0.985,0.991,0.995,0.998,1.0,1.001,1.003,1.005,1.007],[1.03,1.03,1.034,1.039,1.046,1.052,1.057,1.057,1.057,1.054,1.048,1.06,1.126,1.13,1.125,1.078,1.022,0.98,0.974,0.981,1.024,1.077,1.125,1.13,1.126,1.058,1.048,1.054,1.057,1.057,1.057,1.052,1.046,1.039,1.034,1.03,1.03,1.034,1.062,1.128,1.131,1.129,1.123,1.112,1.106,1.09,1.067,1.042,1.024,1.009,0.987,0.962,0.956,0.948,0.944,0.948,0.954,0.968,0.987,1.007,1.035,1.053,1.071,1.088,1.101,1.114,1.129,1.136,1.137,1.133,1.066,1.034],[1.021,1.033,1.047,1.058,1.068,1.071,1.071,1.067,1.059,1.048,1.036,1.054,1.122,1.125,1.114,1.064,1.01,0.958,0.953,0.96,1.013,1.064,1.113,1.125,1.122,1.052,1.036,1.048,1.059,1.067,1.071,1.071,1.068,1.058,1.047,1.033,1.021,1.01,0.997,0.983,0.971,0.977,0.977,0.938,0.915,0.903,0.891,0.88,0.869,0.86,0.851,0.844,0.838,0.834,0.832,0.834,0.838,0.844,0.851,0.86,0.869,0.88,0.891,0.908,0.927,0.935,0.942,0.958,0.974,0.986,0.997,1.009],[0.877,0.912,0.92,0.933,0.94,0.962,0.983,1.003,1.022,1.04,1.048,1.07,1.143,1.149,1.145,1.101,1.067,1.048,1.046,1.049,1.07,1.1,1.145,1.149,1.143,1.07,1.048,1.04,1.022,1.003,0.983,0.962,0.94,0.933,0.92,0.912,0.877,0.873,0.868,0.871,0.876,0.885,0.898,0.913,0.933,0.956,0.982,1.01,1.043,1.074,1.102,1.128,1.148,1.156,1.157,1.156,1.148,1.128,1.102,1.074,1.043,1.01,0.982,0.956,0.934,0.913,0.897,0.885,0.876,0.871,0.868,0.873],[1.106,1.11,1.116,1.122,1.144,1.146,1.142,1.143,1.145,1.142,1.135,1.134,1.132,1.133,1.127,1.105,1.096,1.096,1.096,1.09,1.093,1.097,1.125,1.133,1.133,1.132,1.133,1.138,1.145,1.142,1.136,1.131,1.124,1.117,1.112,1.113,1.108,1.104,1.103,1.111,1.114,1.109,1.105,1.098,1.089,1.091,1.081,1.064,1.055,1.055,1.049,1.041,1.036,1.01,1.014,1.038,1.043,1.05,1.048,1.044,1.067,1.072,1.077,1.084,1.087,1.095,1.098,1.102,1.11,1.112,1.114,1.114],[1.128,1.132,1.134,1.136,1.136,1.136,1.131,1.122,1.113,1.095,1.105,1.186,1.19,1.183,1.13,1.068,1.011,0.979,0.974,0.979,1.015,1.068,1.13,1.184,1.19,1.186,1.104,1.095,1.11,1.123,1.132,1.136,1.139,1.138,1.133,1.131,1.132,1.135,1.135,1.134,1.129,1.117,1.1,1.08,1.051,1.026,0.998,0.971,0.945,0.923,0.903,0.888,0.875,0.868,0.864,0.869,0.876,0.888,0.904,0.923,0.945,0.971,0.997,1.026,1.052,1.083,1.101,1.116,1.129,1.134,1.135,1.135],[0.847,0.88,0.928,0.93,0.917,0.929,0.981,1.083,1.245,1.327,1.327,1.267,1.192,1.145,1.129,1.09,1.036,1.002,1.003,1.014,1.044,1.088,1.13,1.143,1.193,1.262,1.315,1.314,1.235,1.071,0.994,0.939,0.916,0.915,0.913,0.896,0.85,0.829,0.84,0.85,0.868,0.897,0.987,1.055,1.101,1.242,1.313,1.312,1.239,1.177,1.142,1.109,1.077,1.07,1.067,1.068,1.069,1.112,1.14,1.168,1.236,1.314,1.317,1.278,1.107,1.066,0.991,0.9,0.866,0.845,0.833,0.828],[0.972,0.973,0.978,1.001,1.03,1.076,1.131,1.21,1.277,1.284,1.278,1.227,1.181,1.16,1.146,1.083,1.038,0.997,0.992,0.99,1.036,1.083,1.146,1.16,1.179,1.212,1.277,1.281,1.278,1.226,1.14,1.077,1.04,1.007,0.984,0.969,0.952,0.956,0.973,0.993,1.017,1.042,1.088,1.167,1.218,1.249,1.249,1.212,1.135,1.082,1.043,1.021,0.999,0.988,0.98,0.987,0.99,1.016,1.046,1.089,1.134,1.214,1.238,1.238,1.221,1.156,1.09,1.041,1.013,0.986,0.974,0.972],[0.964,0.966,0.973,0.999,1.03,1.069,1.125,1.197,1.265,1.295,1.293,1.23,1.181,1.16,1.146,1.083,1.025,1.002,0.993,0.996,1.023,1.083,1.146,1.16,1.187,1.261,1.279,1.291,1.287,1.214,1.126,1.075,1.031,1.001,0.983,0.964,0.947,0.961,0.98,0.997,1.023,1.057,1.112,1.187,1.248,1.271,1.266,1.207,1.125,1.073,1.038,1.013,0.998,0.977,0.967,0.985,0.995,1.013,1.033,1.072,1.127,1.196,1.265,1.272,1.264,1.176,1.121,1.063,1.024,0.991,0.975,0.969],[1.03,1.03,1.034,1.053,1.053,1.052,1.057,1.057,1.057,1.054,1.048,1.06,1.126,1.13,1.125,1.078,1.022,0.98,0.974,0.981,1.024,1.077,1.125,1.13,1.126,1.058,1.048,1.054,1.057,1.057,1.057,1.052,1.046,1.039,1.034,1.03,1.03,1.034,1.063,1.127,1.131,1.127,1.123,1.114,1.109,1.087,1.068,1.044,1.025,1.01,0.988,0.968,0.954,0.949,0.948,0.95,0.955,0.966,0.988,1.009,1.034,1.052,1.068,1.087,1.1,1.111,1.13,1.138,1.138,1.131,1.068,1.034],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0]];

// 굳기 전에 퇴근 — 그리기 도구(WebGL2): 말랑한 떡 몸통(실시간 조명) + 그림 조각(한 번에 모아 그리기)
(function (root) {
'use strict';
const N = 40;                                  // 떡 둘레 점 개수
const CX = new Float32Array(N), SY = new Float32Array(N);
for (let i = 0; i < N; i++) { CX[i] = Math.cos(i / N * Math.PI * 2); SY[i] = Math.sin(i / N * Math.PI * 2); }

const VS_B = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec4 aT; layout(location=2) in vec4 aQ; layout(location=3) in vec4 aC;
uniform vec4 uV; out vec2 vT; out vec2 vD; out vec4 vQ; out vec4 vC;
void main(){ vT=aT.xy; vD=aT.zw; vQ=aQ; vC=aC; gl_Position=vec4(aP.x*uV.x+uV.z, aP.y*uV.y+uV.w, 0., 1.); }`;
const FS_B = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uSkin; uniform vec3 uL, uKey, uAmb, uRim, uBounce; uniform float uTime;
in vec2 vT; in vec2 vD; in vec4 vQ; in vec4 vC; out vec4 o;   // vQ: 겉감 번호, 윤기, 번쩍임, 투명도 · vC: 눌린 그늘, 얼음, 황금, 어둠(음수면 굳은 정도)
void main(){
  vec4 t=texture(uSkin, vec3(vT*.5+.5, vQ.x)); if(t.a<.02) discard; t.rgb/=max(t.a,.001);
  float r2=min(dot(vD,vD),1.), z=sqrt(1.-r2);
  vec3 n=normalize(vec3(vD, z*1.05+.10));
  float bk=1.-step(10.5,vQ.x);                                                        // 1이면 채널 배우(빛이 미리 구워진 겉감), 0이면 돌떡
  float l=dot(t.rgb,vec3(.3,.59,.11)); vec2 g=vec2(dFdx(l),-dFdy(l))*(1.-.62*bk); n=normalize(n-vec3(clamp(g*2.2,-.45,.45),0.));
  float nl=dot(n,uL), dif=clamp((nl+.38)/1.38,0.,1.); dif*=dif*(2.2-1.2*dif);
  vec3 b=t.rgb, sat=mix(vec3(dot(b,vec3(.33))),b,1.35); vec3 lit=uAmb*(.80+.20*n.y)+uKey*dif, avg=uAmb*.84+uKey*.70; lit=mix(lit,mix(avg,lit,.46)*1.13,bk);
  vec3 c=b*lit + b*uBounce*clamp(-n.y*.8+.1,0.,1.);
  float tm=exp(-pow((nl-.02)*3.0,2.)); c+=sat*b*uKey*tm*.24*(1.-.55*bk);                 // 떡 속으로 비치는 빛
  float fr=pow(1.-z,2.6); c+=uRim*fr*(.30+.70*smoothstep(-.2,.9,n.y))*mix(b,vec3(1.),.45)*(1.-.45*bk);
  vec3 hv=normalize(uL+vec3(0.,0.,1.)); float nh=max(dot(n,hv),0.); float gl=vQ.y;
  c+=vec3(1.,.98,.94)*(pow(nh,70.)*.85*gl + pow(nh,14.)*.16*(.35+gl));
  vec2 rf=reflect(vec3(0.,0.,-1.),normalize(vec3(vD,z+.02))).xy; vec2 w=abs(rf-uL.xy*1.02)-vec2(.17,.13); c+=vec3(1.)*gl*.75*smoothstep(.03,-.03,max(w.x,w.y))*step(.012,abs(rf.x-uL.x*1.02))*step(.010,abs(rf.y-uL.y*1.02));
  c*=mix(vec3(1.),vec3(.50,.34,.30),clamp(vC.x,0.,1.)*smoothstep(.45,1.,sqrt(r2)));
  c=mix(c,vec3(.72,.9,1.)*(.45+.6*dif)+fr*.5,vC.y*.75);
  float sw=smoothstep(.0,.14,.14-abs(fract(vD.x*.35+vD.y*.35-uTime*.45)-.5)); c+=vec3(1.,.82,.3)*vC.z*(.18+.55*sw*z+fr*.7);
  c*=1.-max(0.,vC.w)*.55; float hd=max(0.,-vC.w);
  if(hd>.002){                                                                        // 굳기: 위에서부터 돌떡 무늬가 번진다
    vec4 s=textureLod(uSkin,vec3(vT*.5+.5,11.),0.); vec3 sc=s.a>.5?s.rgb/s.a:vec3(.60,.60,.61); float lb=dot(b,vec3(.3,.59,.11)), ls=dot(sc,vec3(.3,.59,.11));
    vec3 q=mix(vec3(ls),sc,.55)*(.52+.62*lb)*(uAmb*.86+uKey*(.18+.95*dif))+uRim*fr*.16; float m=hd*1.42-.20-((.5-.5*vD.y)*.86+(ls-.5)*.30);
    c=mix(c,q,smoothstep(-.03,.05,m)); c+=vec3(1.,.90,.74)*.42*exp(-m*m*240.)*(1.-smoothstep(.85,1.,hd));
  }
  c=mix(c,vec3(1.),vQ.z);
  float a=t.a*vQ.w; o=vec4(c*a,a);
}`;
const VS_S = `#version 300 es
layout(location=0) in vec2 aP; layout(location=1) in vec2 aU; layout(location=2) in vec4 aC; layout(location=3) in vec4 aX;
uniform vec4 uV; out vec2 vU; out vec4 vC; out vec4 vX;
void main(){ vU=aU; vC=aC; vX=aX; gl_Position=vec4(aP.x*uV.x+uV.z, aP.y*uV.y+uV.w, 0., 1.); }`;
const FS_S = `#version 300 es
precision mediump float; uniform sampler2D u0,u1,u2,u3; in vec2 vU; in vec4 vC; in vec4 vX; out vec4 o;   // vX: 그림판 번호, 더하기, 번쩍임, 그늘
void main(){ float k=floor(vX.x*255.+.5); vec4 t; if(k<.5) t=texture(u0,vU); else if(k<1.5) t=texture(u1,vU); else if(k<2.5) t=texture(u2,vU); else t=texture(u3,vU);
  t.rgb=mix(t.rgb,vec3(t.a),vX.z); t.rgb*=1.-vX.w; vec4 c=t*vec4(vC.rgb*vC.a,vC.a); c.a*=1.-vX.y; o=c; }`;
const VS_Q = `#version 300 es
layout(location=0) in vec2 aP; out vec2 v; void main(){ v=aP*.5+.5; gl_Position=vec4(aP,0.,1.); }`;
// 창밖 하늘: 시계에 따라 아침 → 한낮 → 노을 → 밤
const FS_SKY = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform float uT,uDay,uH; uniform vec2 uR; uniform vec3 uA,uB,uC; uniform vec2 uSun; uniform float uNight;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*ns(p); p=p*2.03+7.1; a*=.5; } return s; }
void main(){ float y=clamp((v.y-uH)/(1.-uH),0.,1.); vec3 c=mix(uC,uB,smoothstep(0.,.45,y)); c=mix(c,uA,smoothstep(.35,1.,y));
  vec2 p=vec2(v.x*uR.x/uR.y,v.y); vec2 s=vec2(uSun.x*uR.x/uR.y,uSun.y); float d=length(p-s);
  c+=mix(vec3(1.,.80,.50),vec3(.75,.82,1.),uNight)*(exp(-d*9.)*.55+exp(-d*2.6)*.20); c=mix(c,mix(vec3(1.,.97,.86),vec3(1.,.98,.90),uNight),smoothstep(.036,.032,d));
  if(uNight>.01){ vec2 g=v*vec2(46.,90.); vec2 i=floor(g); float q=h(i); vec2 f=fract(g)-.5; c+=vec3(1.,.95,.85)*uNight*step(.965,q)*smoothstep(.16,.0,length(f))*(.5+.5*sin(uT*2.+q*90.))*y; }
  float k=fb(vec2(p.x*3.2+uT*.012,p.y*7.)); float cl=smoothstep(.50,.78,k)*smoothstep(1.02,.5,y); vec3 cc=mix(mix(vec3(1.),uC,.35),vec3(.20,.24,.42),uNight); c=mix(c,cc,cl*.72);
  o=vec4(c,1.); }`;

function sh(gl, t, s) { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
function prog(gl, v, f) { const p = gl.createProgram(); gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p, u }; }

class GFX {
  constructor(cv) {
    this.cv = cv; const gl = this.gl = cv.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!cv._keep });
    if (!gl) throw new Error('webgl2'); this.maxS = 4096; this.MB = 90;
    this.pb = prog(gl, VS_B, FS_B); this.ps = prog(gl, VS_S, FS_S); this.pq = prog(gl, VS_Q, FS_SKY); this.pc = prog(gl, VS_Q, `#version 300 es
precision mediump float; in vec2 v; out vec4 o; uniform sampler2D u0; void main(){ o=vec4(texture(u0,v).rgb,1.); }`);
    // 그림 조각 묶음
    this.sf = new Float32Array(this.maxS * 4 * 6); this.su = new Uint8Array(this.sf.buffer); this.n = 0;
    this.sv = gl.createVertexArray(); gl.bindVertexArray(this.sv); this.sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.sb); gl.bufferData(gl.ARRAY_BUFFER, this.sf.byteLength, gl.DYNAMIC_DRAW);
    const ix = new Uint16Array(this.maxS * 6); for (let i = 0, j = 0; i < this.maxS * 6; i += 6, j += 4) { ix[i] = j; ix[i + 1] = j + 1; ix[i + 2] = j + 2; ix[i + 3] = j; ix[i + 4] = j + 2; ix[i + 5] = j + 3; }
    this.si = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.si); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    // 떡 몸통: 가운데 점 + 안쪽 고리 + 둘레
    this.vb = 1 + N * 2; this.bf = new Float32Array(this.MB * this.vb * 14); this.bn = 0;
    this.bv = gl.createVertexArray(); gl.bindVertexArray(this.bv); this.bb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb); gl.bufferData(gl.ARRAY_BUFFER, this.bf.byteLength, gl.DYNAMIC_DRAW);
    const bi = new Uint16Array(this.MB * N * 9); let k = 0; for (let b = 0; b < this.MB; b++) { const o = b * this.vb; for (let i = 0; i < N; i++) { const j = (i + 1) % N; bi[k++] = o; bi[k++] = o + 1 + i; bi[k++] = o + 1 + j; bi[k++] = o + 1 + i; bi[k++] = o + 1 + N + i; bi[k++] = o + 1 + N + j; bi[k++] = o + 1 + i; bi[k++] = o + 1 + N + j; bi[k++] = o + 1 + j; } }
    this.bi = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.bi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bi, gl.STATIC_DRAW);
    for (const [l, s, of] of [[0, 2, 0], [1, 4, 2], [2, 4, 6], [3, 4, 10]]) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, gl.FLOAT, false, 56, of * 4); }
    this.qv = gl.createVertexArray(); gl.bindVertexArray(this.qv); const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.tex = [null, null, null, null]; this.rad = new Float32Array(N); this.rd0 = new Float32Array(N); this.view = [1, 1, 0, 0];
    this.light = { L: [-.5, .62, .6], key: [.62, .58, .50], amb: [.56, .54, .56], rim: [.55, .5, .45], bounce: [.10, .07, .05] };
    const e = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, e); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255])); this.white = e;
  }
  texture(slot, img, mip = true) {
    const gl = this.gl, t = this.tex[slot] || gl.createTexture(); this.tex[slot] = t; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  skins(img, size, count, cols) {                // 겉감 그림 한 장 → 층층이 쌓은 텍스처
    const gl = this.gl, t = this.skin = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); const lv = Math.floor(Math.log2(size)) + 1; gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, gl.RGBA8, size, size, count);
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    for (let i = 0; i < count; i++) { x.clearRect(0, 0, size, size); x.save(); x.translate(0, size); x.scale(1, -1); x.drawImage(img, (i % cols) * size, Math.floor(i / cols) * size, size, size, 0, 0, size, size); x.restore(); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  }
  size(w, h) { this.cv.width = w; this.cv.height = h; this.w = w; this.h = h; }
  begin() { const gl = this.gl; gl.viewport(0, 0, this.w, this.h); this.px(); }
  px(ox = 0, oy = 0, s = 1) { this.flush(); this.view = [2 / this.w * s, -2 / this.h * s, -1 + ox * 2 / this.w, 1 - oy * 2 / this.h]; }  // 화면 픽셀 좌표(왼쪽 위 0,0)
  sky(o) {                                       // 하늘은 작게 그려 두고 몇 장면마다만 새로 그린다(핸드폰 배터리)
    this.flush(); const gl = this.gl, u = this.pq.u, W = Math.max(64, this.w >> 2), H = Math.max(64, this.h >> 2);
    if (!this.sf0 || this.sw !== W || this.sh !== H) { if (this.sf0) { gl.deleteFramebuffer(this.sf0); gl.deleteTexture(this.st0); } this.sw = W; this.sh = H; const t = this.st0 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); this.sf0 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sf0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.sn = 0; }
    gl.disable(gl.BLEND); if (this.sn++ % 5 === 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.sf0); gl.viewport(0, 0, W, H); gl.useProgram(this.pq.p); gl.bindVertexArray(this.qv); gl.uniform1f(u.uT, o.t); gl.uniform1f(u.uH, o.horizon); gl.uniform2f(u.uR, this.w, this.h); gl.uniform3fv(u.uA, o.a); gl.uniform3fv(u.uB, o.b); gl.uniform3fv(u.uC, o.c); gl.uniform2fv(u.uSun, o.sun); gl.uniform1f(u.uNight, o.night); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.w, this.h); }
    gl.useProgram(this.pc.p); gl.bindVertexArray(this.qv); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.st0); gl.uniform1i(this.pc.u.u0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.enable(gl.BLEND);
  }
  // 그림 한 조각. r={k:그림판, x,y,w,h(0~1 좌표)} · 중심 기준 크기 w×h, 회전 a
  spr(r, x, y, w, h, a = 0, R = 255, G = 255, B = 255, A = 255, add = 0, flash = 0, dark = 0, ax = .5, ay = .5) {
    if (!r) return; if (this.n >= this.maxS) this.flush(); const f = this.sf, b = this.su; let i = this.n * 24, j = this.n * 96; const c = a ? Math.cos(a) : 1, s = a ? Math.sin(a) : 0; const x0 = -w * ax, y0 = -h * ay, x1 = x0 + w, y1 = y0 + h;
    f[i] = x + x0 * c - y0 * s; f[i + 1] = y + x0 * s + y0 * c; f[i + 2] = r.x; f[i + 3] = r.y;
    f[i + 6] = x + x1 * c - y0 * s; f[i + 7] = y + x1 * s + y0 * c; f[i + 8] = r.x + r.w; f[i + 9] = r.y;
    f[i + 12] = x + x1 * c - y1 * s; f[i + 13] = y + x1 * s + y1 * c; f[i + 14] = r.x + r.w; f[i + 15] = r.y + r.h;
    f[i + 18] = x + x0 * c - y1 * s; f[i + 19] = y + x0 * s + y1 * c; f[i + 20] = r.x; f[i + 21] = r.y + r.h;
    A = A < 0 ? 0 : A > 255 ? 255 : A; add *= 255; flash *= 255; dark *= 255; for (let q = 0; q < 4; q++, j += 24) { b[j + 16] = R; b[j + 17] = G; b[j + 18] = B; b[j + 19] = A; b[j + 20] = r.k; b[j + 21] = add; b[j + 22] = flash; b[j + 23] = dark; } this.n++;
  }
  // 네 꼭짓점이 다른 조각(꼬리·빔)
  quad(r, p, R, G, B, A, add = 0) { if (this.n >= this.maxS) this.flush(); const f = this.sf, b = this.su; let i = this.n * 24, j = this.n * 96; const U = [r.x, r.x + r.w, r.x + r.w, r.x], V = [r.y, r.y, r.y + r.h, r.y + r.h]; for (let q = 0; q < 4; q++, i += 6, j += 24) { f[i] = p[q * 2]; f[i + 1] = p[q * 2 + 1]; f[i + 2] = U[q]; f[i + 3] = V[q]; b[j + 16] = R; b[j + 17] = G; b[j + 18] = B; b[j + 19] = A; b[j + 20] = r.k; b[j + 21] = add * 255; b[j + 22] = 0; b[j + 23] = 0; } this.n++; }
  flush() {
    const gl = this.gl;
    if (this.bn) { const u = this.pb.u, l = this.light; gl.useProgram(this.pb.p); gl.bindVertexArray(this.bv); gl.bindBuffer(gl.ARRAY_BUFFER, this.bb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bf, 0, this.bn * this.vb * 14); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.skin); gl.uniform1i(u.uSkin, 0); gl.uniform4fv(u.uV, this.view); const L = l.L, m = Math.hypot(L[0], L[1], L[2]); gl.uniform3f(u.uL, L[0] / m, L[1] / m, L[2] / m); gl.uniform3fv(u.uKey, l.key); gl.uniform3fv(u.uAmb, l.amb); gl.uniform3fv(u.uRim, l.rim); gl.uniform3fv(u.uBounce, l.bounce); gl.uniform1f(u.uTime, this.time || 0); gl.drawElements(gl.TRIANGLES, this.bn * N * 9, gl.UNSIGNED_SHORT, 0); this.bn = 0; }
    if (this.n) { const u = this.ps.u; gl.useProgram(this.ps.p); gl.bindVertexArray(this.sv); gl.bindBuffer(gl.ARRAY_BUFFER, this.sb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.sf, 0, this.n * 24); for (let i = 0; i < 4; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[i] || this.white); gl.uniform1i(u['u' + i], i); } gl.uniform4fv(u.uV, this.view); gl.drawElements(gl.TRIANGLES, this.n * 6, gl.UNSIGNED_SHORT, 0); this.n = 0; }
  }
  capture(w, h, fn) {                            // 화면 밖에 그려 그림으로 꺼내기(초상화)
    const gl = this.gl; this.flush(); const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const W0 = this.w, H0 = this.h; this.w = w; this.h = h; gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.px(); fn(); this.flush(); const d = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); this.w = W0; this.h = H0;
    const o = new ImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((h - 1 - y) * w + x) * 4, j = (y * w + x) * 4, a = d[i + 3]; const k = a ? 255 / a : 0; o.data[j] = d[i] * k; o.data[j + 1] = d[i + 1] * k; o.data[j + 2] = d[i + 2] * k; o.data[j + 3] = a; } const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(o, 0, 0); return c;
  }
  // 말랑한 몸통 하나. planes: 눌린 면 [nx,ny,거리,굽음,...] (화면 좌표, y 아래로)
  blob(o) {
    if (this.n) this.flush(); if (this.bn >= this.MB) this.flush();
    const { x, y, r, ang, skin, planes, pn } = o, rad = this.rad, rd0 = this.rd0, sq = o.sq || 0, ac = o.ax || 0, as = o.ay || 1, st = o.st || 0, qa = 1 / Math.pow(Math.max(.4, 1 + sq), 2), qb = Math.max(.4, 1 + sq), ca = Math.cos(ang), sa = Math.sin(ang), k = o.shape, kn = k ? k.length : 0, k0 = kn ? ((-ang / 6.283185307 * kn) % kn + kn) % kn : 0; let sum = 0;
    for (let i = 0; i < N; i++) {
      const ux = CX[i], uy = SY[i]; const d = ux * ac + uy * as, d2 = d * d; let q = sq ? 1 / Math.sqrt(d2 * qa + (1 - d2) * qb) : 1;           // 눌림·늘어남(부피는 그대로)
      q += st * (uy > 0 ? uy * uy * .5 : -.25 * uy * uy);                                                                   // 처짐
      if (kn) { const f = (k0 + i * kn / N) % kn, j = f | 0, e = f - j; q *= k[j] + (k[(j + 1) % kn] - k[j]) * e; }          // 배우마다 다른 몸 윤곽
      if (o.w3) q += o.w3 * Math.cos(3 * (i / N * 6.28318) + o.p3);
      rad[i] = rd0[i] = q * r; sum += q * q;
    }
    let ao = 0;
    for (let pass = 0; pass < 2; pass++) {
      let s2 = 0;
      for (let i = 0; i < N; i++) { let q = rad[i]; for (let j = 0; j < pn; j += 4) {
        const c = CX[i] * planes[j] + SY[i] * planes[j + 1]; if (c < .02) continue; const t = planes[j + 2], h = planes[j + 3]; let m;
        if (!h) m = t / c; else { const R = 1 / h, D = t + R, w = R * R - D * D * (1 - c * c); if (w < 0) continue; m = h > 0 ? D * c - Math.sqrt(w) : D * c + Math.sqrt(w); }   // 작은 떡에 눌리면 둥글게 패이고, 큰 떡에 닿은 쪽은 둥글게 파고든다
        const e = r * .10, dd = q - m; if (dd > -e) q = dd > e ? m : q - (dd + e) * (dd + e) / (4 * e); } rad[i] = q; s2 += q * q; }
      if (pass === 0) { const g = Math.min(1.07, Math.sqrt(sum * r * r / Math.max(s2, 1e-6))); if (g < 1.002) break; for (let i = 0; i < N; i++) rad[i] *= g; }
    }
    if (pn > 4) { const t = this.tm || (this.tm = new Float32Array(N)); for (let k = 0; k < 2; k++) { for (let i = 0; i < N; i++) t[i] = rad[i] / rd0[i]; for (let i = 0; i < N; i++) { const q = (t[(i + N - 1) % N] + 2 * t[i] + t[(i + 1) % N]) / 4; if (q < t[i]) rad[i] = rd0[i] * q; } } }   // 두 떡 사이에 낀 뾰족한 모서리를 눅인다
    const f = this.bf; let i0 = this.bn * this.vb * 14, cx = 0, cy = 0; const gl = o.gloss || 0, fl = o.flash || 0, al = o.alpha === undefined ? 1 : o.alpha, ice = o.ice || 0, au = o.gold || 0, dk = o.dark || 0;
    const put = (px, py, dx, dy, a) => { f[i0] = px; f[i0 + 1] = py; f[i0 + 2] = dx * ca + dy * sa; f[i0 + 3] = -(-dx * sa + dy * ca); f[i0 + 4] = dx; f[i0 + 5] = -dy; f[i0 + 6] = skin; f[i0 + 7] = gl; f[i0 + 8] = fl; f[i0 + 9] = al; f[i0 + 10] = a; f[i0 + 11] = ice; f[i0 + 12] = au; f[i0 + 13] = dk; i0 += 14; };
    put(x, y, 0, 0, 0); for (let i = 0; i < N; i++) put(x + CX[i] * rad[i] * .58, y + SY[i] * rad[i] * .58, CX[i] * .58, SY[i] * .58, 0);
    for (let i = 0; i < N; i++) { const q = rad[i] * 1.012, pr = Math.min(1, Math.max(0, 1 - rad[i] / rd0[i]) * 6); ao = pr; put(x + CX[i] * q, y + SY[i] * q, CX[i], SY[i], .10 + ao * .9 + (SY[i] > 0 ? SY[i] * .25 : 0)); cx += CX[i] * (rad[i] - rd0[i]); cy += SY[i] * (rad[i] - rd0[i]); }
    this.bn++; const H = N / 2, Q = N / 4;
    return { cx: x + cx / N, cy: y + cy / N, sx: (rad[0] + rad[H]) / (2 * r) / ((this.s0x = kn ? (k[0] + k[kn >> 1]) / 2 : 1)), sy: (rad[Q] + rad[Q + H]) / (2 * r) / (this.s0y = kn ? (k[kn >> 2] + k[kn * 3 >> 2]) / 2 : 1) };
  }
}
root.GFX = GFX;
})(self);

// 굳기 전에 퇴근 — 얼굴 조각·빛·가루처럼 코드로 그리는 작은 그림과 글자
(function (root) {
'use strict';
// 오래된 아이폰(iOS 15)에는 둥근 네모 그리기가 없다
if (root.CanvasRenderingContext2D && !CanvasRenderingContext2D.prototype.roundRect) CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) { r = Math.min(Array.isArray(r) ? r[0] : r || 0, Math.abs(w) / 2, Math.abs(h) / 2); this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath(); return this; };
const INK = '#3a1d16';                                                      // 멘탈가루 채널의 눈·입 선 색
function sheet(size) { const c = document.createElement('canvas'); c.width = c.height = size; return { c, x: c.getContext('2d'), px: 2, py: 2, row: 0, size, R: {} }; }
function cell(s, name, w, h, draw, k) {
  if (s.px + w + 2 > s.size) { s.px = 2; s.py += s.row + 4; s.row = 0; } const x = s.x; x.save(); x.beginPath(); x.rect(s.px, s.py, w, h); x.clip(); x.translate(s.px + w / 2, s.py + h / 2); draw(x, w, h); x.restore();
  s.R[name] = { k, x: s.px / s.size, y: s.py / s.size, w: w / s.size, h: h / s.size, pw: w, ph: h }; s.px += w + 4; s.row = Math.max(s.row, h); return s.R[name];
}
const ell = (x, a, b, rx, ry, r = 0) => { x.beginPath(); x.ellipse(a, b, Math.abs(rx), Math.abs(ry), r, 0, 7); };
function buildSprites() {
  const s = sheet(2048), K = 1, C = 128;
  // ── 눈: 멘탈가루 배우들의 유리알 눈(창문이 비친다). 반지름 60 = 눈 하나 ──
  const bead = (x, sp) => {
    let g = x.createRadialGradient(0, 0, 44, 0, 0, 61); g.addColorStop(0, '#1b1412'); g.addColorStop(.52, '#2b211c'); g.addColorStop(.80, '#5d5040'); g.addColorStop(1, 'rgba(104,90,68,.0)'); x.fillStyle = g; ell(x, 0, 0, 56, 61); x.fill();
    g = x.createLinearGradient(0, -52, 0, 52); g.addColorStop(0, '#3a3a40'); g.addColorStop(.50, '#2a282b'); g.addColorStop(.60, '#1d1512'); g.addColorStop(1, '#33221a'); x.fillStyle = g; ell(x, 0, 0, 49.5, 54); x.fill(); x.save(); ell(x, 0, 0, 49.5, 54); x.clip();
    const P = (u, v) => { const L = [-.80 - .10 * Math.sin(v * Math.PI) + .38 * (1 - v), -.10 - .70 * (1 - v)], R = [.02 - .26 * v, -.56 + .50 * v]; return [(L[0] + (R[0] - L[0]) * u) * 50, (L[1] + (R[1] - L[1]) * u) * 54]; };                     // 창문 여섯 칸
    x.fillStyle = 'rgba(236,240,246,.96)'; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const u0 = i / 3 + .035, u1 = (i + 1) / 3 - .035, v0 = j / 2 + .045, v1 = (j + 1) / 2 - .045; x.beginPath(); for (let k = 0; k <= 6; k++) x[k ? 'lineTo' : 'moveTo'](...P(u0, v0 + (v1 - v0) * k / 6)); for (let k = 0; k <= 6; k++) x.lineTo(...P(u1, v1 + (v0 - v1) * k / 6)); x.closePath(); x.fill(); }
    x.fillStyle = 'rgba(232,236,242,.92)'; x.beginPath(); x.moveTo(17, -27); x.lineTo(26, -28); x.lineTo(29, -18); x.lineTo(20, -16); x.closePath(); x.fill();
    g = x.createRadialGradient(4, 62, 4, 4, 62, 44); g.addColorStop(0, 'rgba(196,128,78,.62)'); g.addColorStop(1, 'rgba(196,128,78,0)'); x.fillStyle = g; x.fillRect(-60, 0, 120, 60); if (sp) { x.fillStyle = 'rgba(255,255,255,.95)'; ell(x, 20, 26, 8, 6, .5); x.fill(); ell(x, 4, 36, 4, 3); x.fill(); } x.restore(); };
  const lash = (x, up, w = 11, r = 40) => { x.strokeStyle = INK; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); if (up) x.arc(0, 22, r, Math.PI * 1.14, Math.PI * 1.86); else x.arc(0, -26, r, Math.PI * .16, Math.PI * .84); x.stroke(); };
  cell(s, 'e_dot', C, C, x => bead(x), K); cell(s, 'e_spark', C, C, x => bead(x, 1), K);
  cell(s, 'e_happy', C, C, x => lash(x, true), K); cell(s, 'e_sleep', C, C, x => lash(x, false), K);
  cell(s, 'e_closed', C, C, x => { lash(x, false, 11); x.lineWidth = 6; for (const a of [-1, 0, 1]) { x.beginPath(); x.moveTo(a * 25, 11 + (a ? -5 : 4)); x.lineTo(a * 34, 26 + (a ? -5 : 3)); x.stroke(); } }, K);
  cell(s, 'e_squintL', C, C, x => { x.strokeStyle = INK; x.lineWidth = 12; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(-28, -28); x.lineTo(26, 0); x.lineTo(-28, 28); x.stroke(); }, K);
  cell(s, 'e_squintR', C, C, x => { x.strokeStyle = INK; x.lineWidth = 12; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(28, -28); x.lineTo(-26, 0); x.lineTo(28, 28); x.stroke(); }, K);
  cell(s, 'e_star', C, C, x => { const g = x.createLinearGradient(0, -46, 0, 46); g.addColorStop(0, '#fff6b8'); g.addColorStop(1, '#ff9d00'); x.fillStyle = g; x.strokeStyle = '#7a3a00'; x.lineWidth = 8; x.lineJoin = 'round'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 22 : 46, a = -Math.PI / 2 + i * Math.PI / 5; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r + 3); } x.closePath(); x.stroke(); x.fill(); }, K);
  cell(s, 'e_swirl', C, C, x => { x.strokeStyle = INK; x.lineWidth = 10; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * 13, r = 3 + i * .62; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } x.stroke(); }, K);
  // ── 입: 채널과 같은 붉은 갈색 ──
  const st = (x, w) => { x.strokeStyle = '#6b3128'; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); };
  const cres = (x, w, a, b) => { const g = x.createLinearGradient(0, a * .3, 0, b * .62); g.addColorStop(0, '#4c1c14'); g.addColorStop(.6, '#6b3128'); g.addColorStop(1, '#9a5f55'); x.fillStyle = g; x.beginPath(); x.moveTo(-w, 0); x.quadraticCurveTo(0, a, w, 0); x.quadraticCurveTo(w * .98, b * .16, w * .86, b * .22); x.quadraticCurveTo(0, b, -w * .86, b * .22); x.quadraticCurveTo(-w * .98, b * .16, -w, 0); x.fill(); };
  cell(s, 'm_smile', C, 96, x => { x.translate(0, -12); cres(x, 44, 26, 50); }, K);
  cell(s, 'm_flat', C, 96, x => { const g = x.createLinearGradient(0, -6, 0, 7); g.addColorStop(0, '#4c1c14'); g.addColorStop(1, '#93594e'); x.fillStyle = g; ell(x, 0, 0, 34, 6.5); x.fill(); }, K);
  cell(s, 'm_lens', C, 96, x => { const g = x.createLinearGradient(0, -9, 0, 11); g.addColorStop(0, '#4a1a15'); g.addColorStop(1, '#8a4038'); x.fillStyle = g; x.beginPath(); x.moveTo(-50, 0); x.quadraticCurveTo(0, -19, 50, 0); x.quadraticCurveTo(0, 21, -50, 0); x.fill(); }, K);
  cell(s, 'm_frown', C, 96, x => { x.translate(0, 14); x.scale(1, -1); cres(x, 36, 24, 44); }, K);
  cell(s, 'm_wavy', C, 96, x => { st(x, 10); for (let i = 0; i <= 24; i++) { const a = i / 24; x[i ? 'lineTo' : 'moveTo'](-34 + a * 68, Math.sin(a * Math.PI * 4) * 8); } x.stroke(); }, K);
  const mo = (x, w, h) => { const D = () => { x.beginPath(); x.moveTo(-w, -h * .62); x.quadraticCurveTo(0, -h * .50, w, -h * .62); x.quadraticCurveTo(w * 1.02, h * .30, w * .42, h * .84); x.quadraticCurveTo(0, h * 1.08, -w * .42, h * .84); x.quadraticCurveTo(-w * 1.02, h * .30, -w, -h * .62); x.closePath(); }; x.lineJoin = 'round'; x.strokeStyle = 'rgba(150,74,62,.85)'; x.lineWidth = 6; D(); x.stroke(); const g = x.createLinearGradient(0, -h * .6, 0, h); g.addColorStop(0, '#3c0d0d'); g.addColorStop(1, '#7c211f'); x.fillStyle = g; D(); x.fill(); x.save(); D(); x.clip(); const t = x.createLinearGradient(0, h * .2, 0, h); t.addColorStop(0, '#f09a8c'); t.addColorStop(1, '#cf6256'); x.fillStyle = t; ell(x, 0, h * .84, w * .60, h * .52); x.fill(); x.restore(); };
  cell(s, 'm_open', C, 96, x => mo(x, 36, 32), K); cell(s, 'm_big', C, 128, x => mo(x, 47, 46), K);
  const oo = (x, a, b) => { x.fillStyle = 'rgba(150,74,62,.85)'; ell(x, 0, 0, a + 4, b + 4); x.fill(); const g = x.createLinearGradient(0, -b, 0, b); g.addColorStop(0, '#3c0d0d'); g.addColorStop(1, '#7c211f'); x.fillStyle = g; ell(x, 0, 0, a, b); x.fill(); x.save(); x.clip(); x.fillStyle = '#d9776a'; ell(x, 0, b * .78, a * .74, b * .55); x.fill(); x.restore(); };
  cell(s, 'm_o', C, 96, x => oo(x, 18, 21), K); cell(s, 'm_yell', C, 128, x => oo(x, 42, 48), K);
  cell(s, 'm_grit', C, 96, x => { x.fillStyle = '#fffaf2'; x.strokeStyle = '#6b3128'; x.lineWidth = 8; x.lineJoin = 'round'; x.beginPath(); x.roundRect(-36, -15, 72, 30, 10); x.fill(); x.stroke(); x.lineWidth = 5; x.beginPath(); x.moveTo(-34, 0); x.lineTo(34, 0); for (const a of [-18, 0, 18]) { x.moveTo(a, -13); x.lineTo(a, 13); } x.stroke(); }, K);
  cell(s, 'm_grin', C, 96, x => { x.fillStyle = '#fffaf2'; x.strokeStyle = '#6b3128'; x.lineWidth = 7; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-40, -14); x.quadraticCurveTo(0, -6, 40, -14); x.quadraticCurveTo(36, 24, 0, 25); x.quadraticCurveTo(-36, 24, -40, -14); x.fill(); x.stroke(); }, K);
  // ── 볼·눈썹·땀·주름 ──
  cell(s, 'cheek', C, 96, x => { const g = x.createRadialGradient(0, 0, 2, 0, 0, 46); g.addColorStop(0, 'rgba(236,98,76,.62)'); g.addColorStop(.45, 'rgba(236,98,76,.40)'); g.addColorStop(.75, 'rgba(236,98,76,.14)'); g.addColorStop(1, 'rgba(236,98,76,0)'); x.fillStyle = g; x.scale(1.12, .98); ell(x, 0, 0, 46, 46); x.fill(); }, K);
  cell(s, 'brow', C, 64, x => { x.fillStyle = INK; x.beginPath(); x.roundRect(-40, -9, 80, 18, 9); x.fill(); }, K);
  cell(s, 'bag', C, 64, x => { st(x, 7); x.globalAlpha = .55; x.arc(0, -26, 34, .25 * Math.PI, .75 * Math.PI); x.stroke(); }, K);
  cell(s, 'sweat', 64, 96, x => { const g = x.createLinearGradient(0, -34, 0, 34); g.addColorStop(0, '#d9f4ff'); g.addColorStop(1, '#5cc3ff'); x.fillStyle = g; x.strokeStyle = '#2a7fb8'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -36); x.bezierCurveTo(8, -12, 20, 2, 20, 16); x.arc(0, 16, 20, 0, Math.PI); x.bezierCurveTo(-20, 2, -8, -12, 0, -36); x.fill(); x.stroke(); x.fillStyle = '#fff'; ell(x, -7, 14, 5, 8, .2); x.fill(); }, K);
  cell(s, 'vein', C, C, x => { x.strokeStyle = '#ff2d2d'; x.lineWidth = 13; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2 + .3); x.beginPath(); x.moveTo(12, 44); x.quadraticCurveTo(14, 14, 44, 12); x.stroke(); x.restore(); } }, K);
  cell(s, 'zzz', C, C, x => { x.font = '700 70px "Bagel Fat One"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = '#4b3a8c'; x.strokeText('Z', 0, 4); x.fillStyle = '#e9e2ff'; x.fillText('Z', 0, 4); }, K);
  // ── 빛과 입자 ──
  const rad = (name, S, stops) => cell(s, name, S, S, x => { const g = x.createRadialGradient(0, 0, 0, 0, 0, S / 2 - 1); for (const [p, c] of stops) g.addColorStop(p, c); x.fillStyle = g; x.fillRect(-S / 2, -S / 2, S, S); }, K);
  rad('glow', 256, [[0, 'rgba(255,255,255,1)'], [.18, 'rgba(255,255,255,.62)'], [.45, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']]);
  rad('soft', 128, [[0, 'rgba(255,255,255,1)'], [.5, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); rad('shadow', 256, [[0, 'rgba(0,0,0,.9)'], [.55, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]);
  cell(s, 'dot', 64, 64, x => { x.fillStyle = '#fff'; ell(x, 0, 0, 28, 28); x.fill(); }, K); cell(s, 'px', 16, 16, x => { x.fillStyle = '#fff'; x.fillRect(-8, -8, 16, 16); }, K);
  cell(s, 'crumb', 64, 64, x => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(-20, -12); x.lineTo(4, -24); x.lineTo(24, -4); x.lineTo(14, 20); x.lineTo(-14, 22); x.closePath(); x.fill(); x.fillStyle = 'rgba(0,0,0,.16)'; x.beginPath(); x.moveTo(24, -4); x.lineTo(14, 20); x.lineTo(-14, 22); x.lineTo(2, 2); x.fill(); }, K);
  cell(s, 'ring', 256, 256, x => { const g = x.createRadialGradient(0, 0, 84, 0, 0, 126); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.62, 'rgba(255,255,255,.95)'); g.addColorStop(.8, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-128, -128, 256, 256); }, K);
  cell(s, 'star4', 128, 128, x => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -62); x.quadraticCurveTo(6, -6, 62, 0); x.quadraticCurveTo(6, 6, 0, 62); x.quadraticCurveTo(-6, 6, -62, 0); x.quadraticCurveTo(-6, -6, 0, -62); x.fill(); }, K);
  cell(s, 'star5', 128, 128, x => { x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 25 : 56, a = -Math.PI / 2 + i * Math.PI / 5; x[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); }, K);
  cell(s, 'rays', 512, 512, x => { for (let i = 0; i < 16; i++) { x.save(); x.rotate(i / 16 * Math.PI * 2); const g = x.createLinearGradient(0, 0, 0, -250); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(-24 - (i % 2) * 12, -254); x.lineTo(24 + (i % 2) * 12, -254); x.fill(); x.restore(); } }, K);
  cell(s, 'beam', 128, 32, (x, w, h) => { const g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-w / 2, -h / 2, w, h); }, K);
  cell(s, 'trail', 32, 128, (x, w, h) => { const g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-w / 2 + 2, -h / 2, w - 4, h); }, K);
  cell(s, 'steam', 256, 256, x => { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26) * 62, S = 58 - i * .7; const g = x.createRadialGradient(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(a) * r, S); g.addColorStop(0, 'rgba(255,255,255,.17)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-128, -128, 256, 256); } }, K);
  cell(s, 'bean', 64, 64, x => { const g = x.createRadialGradient(-8, -10, 2, 0, 0, 26); g.addColorStop(0, '#fff7c9'); g.addColorStop(.5, '#ffd34d'); g.addColorStop(1, '#d9921a'); x.fillStyle = g; ell(x, 0, 0, 21, 25, .5); x.fill(); x.strokeStyle = 'rgba(120,60,0,.7)'; x.lineWidth = 3; x.stroke(); }, K);
  cell(s, 'needle', 32, 128, x => { const g = x.createLinearGradient(0, -60, 0, 60); g.addColorStop(0, '#c9ff8a'); g.addColorStop(1, '#2f8f3a'); x.fillStyle = g; x.beginPath(); x.moveTo(0, -62); x.lineTo(7, 40); x.lineTo(0, 62); x.lineTo(-7, 40); x.fill(); }, K);
  cell(s, 'snow', 96, 96, x => { x.strokeStyle = '#fff'; x.lineWidth = 7; x.lineCap = 'round'; for (let i = 0; i < 6; i++) { x.save(); x.rotate(i * Math.PI / 3); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -40); x.moveTo(0, -24); x.lineTo(-11, -34); x.moveTo(0, -24); x.lineTo(11, -34); x.stroke(); x.restore(); } }, K);
  cell(s, 'conf', 32, 48, (x, w, h) => { x.fillStyle = '#fff'; x.fillRect(-w / 2 + 3, -h / 2 + 3, w - 6, h - 6); }, K);
  cell(s, 'dash', 32, 64, x => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-7, -24, 14, 48, 7); x.fill(); }, K);
  cell(s, 'pill', 128, 64, x => { x.fillStyle = '#fff'; x.beginPath(); x.roundRect(-60, -28, 120, 56, 28); x.fill(); }, K);
  cell(s, 'arrow', 128, 128, x => { x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -56); x.lineTo(50, 2); x.lineTo(22, 2); x.lineTo(22, 52); x.lineTo(-22, 52); x.lineTo(-22, 2); x.lineTo(-50, 2); x.closePath(); x.fill(); }, K);
  // 처음 하는 사람에게 보여 주는 손가락
  cell(s, 'hand', 128, 160, x => { x.translate(-6, 6); const P = () => { x.beginPath(); x.moveTo(-14, -58); x.quadraticCurveTo(-14, -74, 0, -74); x.quadraticCurveTo(14, -74, 14, -58); x.lineTo(14, -14); x.quadraticCurveTo(26, -22, 34, -10); x.quadraticCurveTo(46, -16, 52, -2); x.quadraticCurveTo(62, 0, 60, 18); x.quadraticCurveTo(60, 52, 40, 70); x.lineTo(-10, 70); x.quadraticCurveTo(-26, 52, -40, 26); x.quadraticCurveTo(-46, 8, -32, 8); x.quadraticCurveTo(-22, 8, -14, 22); x.closePath(); }; x.lineJoin = 'round'; x.strokeStyle = '#3b1c10'; x.lineWidth = 11; P(); x.stroke(); const g = x.createLinearGradient(0, -74, 0, 70); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffe3c4'); x.fillStyle = g; P(); x.fill(); x.strokeStyle = 'rgba(59,28,16,.35)'; x.lineWidth = 5; x.lineCap = 'round'; for (const [a, b] of [[15, -4], [34, 0]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(a, b + 20); x.stroke(); } }, K);
  cell(s, 'lineglow', 256, 32, (x, w, h) => { const g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-w / 2, -h / 2, w, h); x.globalCompositeOperation = 'destination-in'; const q = x.createLinearGradient(-w / 2, 0, w / 2, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.12, '#000'); q.addColorStop(.88, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(-w / 2, -h / 2, w, h); }, K);
  return s;
}
// ── 글자: 처음 쓸 때 한 번만 그려 둔다 ──
class TextAtlas {
  constructor(gfx, slot, size = 2048) { this.g = gfx; this.slot = slot; this.S = size; this.c = document.createElement('canvas'); this.c.width = this.c.height = size; this.x = this.c.getContext('2d', { willReadFrequently: false }); this.reset(); }
  reset() { this.m = new Map(); this.px = 2; this.py = 2; this.row = 0; this.x.clearRect(0, 0, this.S, this.S); this.dirty = true; }
  get(txt, st) {
    const key = st.id + txt; let r = this.m.get(key); if (r) return r; const x = this.x, f = st.font || '"Bagel Fat One"', sz = st.size; x.font = `${st.w || 400} ${sz}px ${f}, "Jua", sans-serif`;
    const pad = (st.o || 0) + 6, w = Math.ceil(x.measureText(txt).width) + pad * 2, h = Math.ceil(sz * 1.22) + pad * 2;
    if (this.px + w + 2 > this.S) { this.px = 2; this.py += this.row + 3; this.row = 0; } if (this.py + h + 2 > this.S) { this.reset(); return this.get(txt, st); }
    x.save(); x.translate(this.px + w / 2, this.py + h / 2 + sz * .04); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    if (st.o) { if (st.o2) { x.lineWidth = st.o * 2 + 8; x.strokeStyle = st.o2; x.strokeText(txt, 0, 3); } x.lineWidth = st.o * 2; x.strokeStyle = st.oc; x.strokeText(txt, 0, 2); x.strokeText(txt, 0, 0); }
    if (Array.isArray(st.c)) { const g = x.createLinearGradient(0, -sz * .5, 0, sz * .5); st.c.forEach((c, i) => g.addColorStop(i / (st.c.length - 1), c)); x.fillStyle = g; } else x.fillStyle = st.c; x.fillText(txt, 0, 0); x.restore();
    r = { k: this.slot, x: this.px / this.S, y: this.py / this.S, w: w / this.S, h: h / this.S, pw: w, ph: h, sz }; this.m.set(key, r); this.px += w + 3; this.row = Math.max(this.row, h); this.dirty = true; return r;
  }
  sync() { if (this.dirty) { this.dirty = false; this.g.texture(this.slot, this.c, false); } }
}
const TS_ = {
  dmg: { id: 'd', size: 44, c: ['#ffffff', '#ffe9c2'], o: 5, oc: '#5a2a18' }, crit: { id: 'c', size: 60, c: ['#fff36b', '#ff7a00'], o: 7, oc: '#6b1200' }, burn: { id: 'b', size: 36, c: '#ffb05c', o: 5, oc: '#6b1200' },
  combo: { id: 'k', size: 76, c: ['#fff8d6', '#ffb400'], o: 9, oc: '#7a2600', o2: '#ffffff' }, jack: { id: 'j', size: 200, c: ['#fffbd1', '#ffd21f', '#ff7a00'], o: 18, oc: '#8c1200', o2: '#ffffff' }, jack2: { id: 'q', size: 84, c: ['#ffffff', '#ffe48a'], o: 10, oc: '#8c1200' },
  rank: { id: 'r', size: 64, c: ['#ffffff', '#ffe9b8'], o: 9, oc: '#4a1d10' }, pts: { id: 'p', size: 40, c: '#ffffff', o: 5, oc: '#3a1a10' }, say: { id: 's', size: 38, c: '#3a1a10', o: 0, font: '"Jua"' }, warn: { id: 'w', size: 120, c: ['#ffffff', '#ffb3a8'], o: 14, oc: '#c0121f', o2: '#ffffff' },
  boss: { id: 'z', size: 72, c: ['#ffffff', '#ffd9d0'], o: 10, oc: '#5a0d16' }, cool: { id: 'o', size: 60, c: ['#e8fbff', '#7fd4ff'], o: 8, oc: '#0d3a66' }, nep: { id: 'n', size: 84, c: ['#ffd84a', '#ff9a1f', '#f2641c'], o: 11, oc: '#3b1c10' }, talk: { id: 'v', size: 60, c: '#fffaf0', o: 9, oc: '#3b1c10', font: '"Jua"' }, tim: { id: 'g', size: 60, c: '#d3f2a8', o: 9, oc: '#3b1c10', font: '"Jua"' }, lbl: { id: 'l', size: 42, c: '#ffe1da', o: 7, oc: '#7d140f', font: '"Jua"' }, pow: { id: 'h', size: 56, c: ['#fffde8', '#ffe14a'], o: 9, oc: '#3b1c10', font: '"Jua"' }, sum: { id: 'u', size: 80, c: ['#ffffff', '#b6f7c2', '#4fd37c'], o: 11, oc: '#0c4a26', o2: '#ffffff' }, tag: { id: 't', size: 34, c: '#ffffff', o: 0, font: '"Jua"' },
};
root.ART2D = { buildSprites, TextAtlas, STYLES: TS_ };
})(self);

// 굳기 전에 퇴근 — 무대: 게임 상태를 받아 하늘·사무실·찜기·말랑한 떡·업무 괴물·효과를 그린다
(function (root) {
'use strict';
const { W, H, R, ROWS, NAMES, DROP_Y } = TS, ST = ART2D.STYLES, PI = Math.PI, TAU = PI * 2;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), lerp = (a, b, t) => a + (b - a) * t, clamp = TS.clamp, ease = t => 1 - (1 - t) * (1 - t) * (1 - t), back = t => { const c = 1.9; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const elastic = t => t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 9 - .75) * TAU / 3) + 1;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
// 직급별 색(가루·조각·후광)과 윤기 — 배우는 유튜브 채널 멘탈가루에 나오는 그대로
const COL = ['', '#f495ae', '#fac842', '#deb87c', '#bedc94', '#f7f0e2', '#8a463a', '#7c9040', '#93463a', '#f29ab4', '#fbf6ea', '#ffcf4a', '#a5abb3'].map(h => h && hex(h));
const GLOSS = [0, .06, .06, .0, .05, .02, 0, .07, 0, 0, 0, .10, .02], JIG = [0, 1.1, 1.2, 1.05, 1.1, 1.35, .9, .8, .75, .9, .85, 1.0, .2];
// 얼굴: 눈 간격·높이·크기(반지름 배수, 아래가 +), 입, 볼, 눈꺼풀(졸린 눈), 눈썹, 소품
const FACE = [null,
  { m: 'smile', ex: .27, ey: -.05, es: .34, my: .17, ms: .28, ck: .9, cx: .50, cy: .15, cr: .42 },
  { m: 'smile', ex: .27, ey: -.05, es: .34, my: .17, ms: .28, ck: .9, cx: .50, cy: .15, cr: .42 },
  { m: 'smile', ex: .345, ey: .05, es: .34, my: .23, ms: .29, ck: 1, cx: .61, cy: .27, cr: .46 },
  { m: 'smile', ex: .30, ey: -.02, es: .29, my: .17, ms: .25, ck: .8, cx: .52, cy: .16, cr: .38, acc: 'pine' },
  { m: 'flat',  ex: .305, ey: -.40, es: .29, my: -.215, ms: .27, ck: .8, cx: .51, cy: -.245, cr: .36, lid: .50, acc: 'cup' },
  { m: 'wavy',  ex: .27, ey: -.16, es: .26, my: .06, ms: .26, ck: .35, cx: .47, cy: .03, cr: .30, lid: .30, bag: 1 },
  { m: 'open',  ex: .335, ey: -.11, es: .275, my: .125, ms: .40, ck: 0 },
  { m: 'lens',  ex: .255, ey: -.265, es: .165, my: -.015, ms: .27, ck: 0, brow: .10, bw: 1, acc: 'wire' },
  { m: 'smile', ex: .30, ey: -.12, es: .28, my: .13, ms: .30, ck: .7, cx: .56, cy: .10, cr: .36, acc: 'shades' },
  { e: 'happy', m: 'smile', ex: .30, ey: -.10, es: .33, my: .15, ms: .32, ck: 1, cx: .54, cy: .12, cr: .42, acc: 'bow' },
  { m: 'open',  ex: .345, ey: .05, es: .34, my: .25, ms: .30, ck: 1, cx: .61, cy: .27, cr: .46, acc: 'crown' },
  { e: 'swirl', m: 'flat',  ex: .30, ey: -.02, es: .34, my: .26, ms: .30, ck: 0 },
];
// 팔: 어깨 자리, 길이, 굵기, 쉬는 각도(왼쪽·오른쪽), 색
const ARM = [null, null, null,
  { x: .88, y: .24, l: .56, w: .249, a: .62, b: .62, c: [246, 226, 197] }, { x: .92, y: .26, l: .50, w: .232, a: .70, b: .70, c: [198, 222, 154] },
  { x: .80, y: .02, l: .60, w: .241, a: .50, b: 1.25, c: [250, 244, 232] }, { x: .92, y: .26, l: .52, w: .241, a: .66, b: .66, c: [246, 222, 206] },
  { x: 1.0, y: .18, l: .62, w: .310, a: .74, b: .74, c: [255, 255, 255], k: 'b_arm7' }, { x: .78, y: .04, l: .86, w: .258, a: .40, b: .40, c: [250, 244, 232] },
  { x: .88, y: .20, l: .54, w: .241, a: .60, b: .60, c: [196, 170, 232] }, { x: .88, y: .16, l: .56, w: .249, a: .56, b: .56, c: [255, 252, 244] },
  { x: .88, y: .24, l: .56, w: .249, a: .62, b: .62, c: [246, 208, 122] }, null];
// 소품 놓는 자리: [그림, x, y, 크기(반지름 배수), 기울기]
const ACC = { cup: ['a_cup', .90, .07, .50, .03], wire: ['a_wire', 0, -.265, .93, 0], pine: ['a_pine', .52, -.66, .44, .55], shades: ['a_shades', 0, -.12, 1.16, 0], bow: ['a_bow', 0, .50, .66, 0], crown: ['a_crown', 0, -1.03, .82, 0], santa: ['a_santa', .08, -.92, 1.24, -.1], gat: ['a_gat', 0, -.86, 1.62, 0], night: ['a_night', .12, -.86, 1.24, -.1] };
const HATY = [0, 0, 0, 0, .06, -.14, 0, .05, -.10, -.06, -.04, 0, 0];      // 머리 높이가 다른 만큼 모자를 올린다
// 하늘과 빛: [분, 위, 가운데, 지평선, 해x, 해y, 밤, 열쇠빛, 바탕빛, 뒤빛, 그림 물들임]
const SKY = [
  [540,  '#58aef5', '#b9e4ff', '#fff0cc', .18, .70, 0, [.62, .57, .48], [.55, .54, .57], [.55, .50, .42], '#fffaf0'],
  [720,  '#3f9df0', '#a5dbff', '#eaf8ff', .50, .93, 0, [.60, .59, .56], [.58, .58, .60], [.55, .55, .52], '#ffffff'],
  [900,  '#4aa0ee', '#b7ddfb', '#fff3d2', .70, .84, 0, [.62, .58, .49], [.56, .55, .57], [.58, .52, .42], '#fff8ea'],
  [1020, '#6a78d8', '#ffb088', '#ffe09a', .84, .64, 0, [.70, .50, .32], [.52, .48, .55], [.80, .46, .30], '#ffe0c0'],
  [1080, '#4a4aa8', '#ff8a72', '#ffc56e', .88, .53, .10, [.72, .44, .28], [.48, .43, .54], [.90, .42, .30], '#ffc8a2'],
  [1140, '#141c56', '#4a4796', '#c9709a', .20, .62, .75, [.58, .50, .46], [.49, .45, .50], [.52, .44, .66], '#a79ad0'],
  [1260, '#070d33', '#1b2560', '#4b4a8f', .24, .82, 1, [.58, .50, .44], [.48, .44, .49], [.46, .44, .70], '#8a88c4'],
  [1560, '#050920', '#141a4a', '#3a3a7a', .70, .86, 1, [.57, .48, .43], [.47, .43, .49], [.46, .44, .70], '#7f7fbc'],
];
function mix3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
const SKYV = SKY.map(k => [k[0], ...[1, 2, 3].map(i => hex(k[i]).map(v => v / 255)), k[4], k[5], k[6], k[7], k[8], k[9], hex(k[10])]);
function skyAt(m) { let i = 0; while (i < SKYV.length - 2 && m > SKYV[i + 1][0]) i++; const a = SKYV[i], b = SKYV[i + 1], t = clamp((m - a[0]) / (b[0] - a[0]), 0, 1); return { a: mix3(a[1], b[1], t), b: mix3(a[2], b[2], t), c: mix3(a[3], b[3], t), sun: [lerp(a[4], b[4], t), lerp(a[5], b[5], t)], night: lerp(a[6], b[6], t), key: mix3(a[7], b[7], t), amb: mix3(a[8], b[8], t), rim: mix3(a[9], b[9], t), tint: mix3(a[10], b[10], t) }; }

const FOE_COL = { mail: '#fff3dc', bubble: '#ffd43b', sheet: '#46c47c', phone: '#ff4b52', ppt: '#ff8a3d', ppt2: '#ff5c5c', meet: '#ff8a8e', reject: '#d8323a', alarm: '#2cc6d8', menu: '#ffc93c', cloud: '#cfc7ff', clock: '#ffc233', moon: '#9a6bf0', beam: '#ffe27a', copier: '#dfe9f5', king: '#e0232e', siren: '#ff5a3a' };
for (const k in FOE_COL) FOE_COL[k] = hex(FOE_COL[k]);

class Stage {
  constructor(g, rects, text) { this.g = g; this.r = rects; this.t = text; this.time = 0; this.P = []; this.T = []; this.S = []; this.V = new Map(); this.F = new Map(); this.shake = 0; this.zoom = 0; this.flash = 0; this.flashC = [255, 255, 255]; this.low = false; this.min = 540; this.sk = skyAt(540); this.big = null; this.slow = 0; this.skin = 'none'; this.vign = 0; this.steamT = 0; this.sound = () => {}; this.hap = () => {}; this.beatP = 0; this.gd = null; this.hudH = 74; this.tl = this.culp = this.lm = null; this.sun = this.beatH = 0; }
  layout(w, h, dpr, ins) {
    this.w = w; this.h = h; this.d = dpr; const top = (ins.top + this.hudH) * dpr, bot = (ins.bottom + 70) * dpr, avail = h - top - bot, fmin = Math.min(180 * dpr, avail * .30);
    this.u = Math.min(w * .985 / (W + 1.62), (avail - fmin) / (H + 1.0)); const u = this.u; this.bx = (w - W * u) / 2; this.fy0 = h - bot - .92 * u; this.lift = this.lift === undefined ? 0 : this.lift; this.liftPx = 118 * dpr; this.fy = this.fy0 - this.lift * this.liftPx; this.top = top; this.y7 = top + 1.15 * u; this.y0 = this.fy - (H + .55) * u;
  }
  X(x) { return this.bx + x * this.u; } Y(y) { return this.fy - y * this.u; } rowY(r) { return lerp(this.y0, this.y7, r / ROWS); }
  toWorld(px, py) { return [(px - this.bx) / this.u, (this.fy - py) / this.u]; }
  reset() { this.V.clear(); this.F.clear(); this.P.length = this.T.length = this.S.length = 0; this.big = this.petr = this.out = this.tl = this.culp = this.lm = this.gd = null; this.shake = this.flash = this.vign = this.sun = this.beatH = 0; }
  // ── 입자 ──
  p(o) { if (this.P.length > (this.low ? 240 : 620)) return; o.t = 0; o.a = o.a === undefined ? 1 : o.a; o.r = o.r || 0; o.vr = o.vr || 0; o.g = o.g || 0; o.dr = o.dr || 0; o.add = o.add || 0; o.ds = o.ds || 0; o.k = o.k || 'soft'; this.P.push(o); }
  burst(x, y, n, c, sp, o = {}) { if (this.low) n = Math.ceil(n * .5); for (let i = 0; i < n; i++) { const a = rnd(TAU), v = sp * rnd(.35, 1) * this.u; this.p(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0) * this.u, l: rnd(.35, .8) * (o.life || 1), s: rnd(.10, .26) * this.u * (o.size || 1), c, k: 'crumb', g: 22 * this.u * (o.gr === undefined ? 1 : o.gr), dr: 1.6, r: rnd(TAU), vr: rnd(-9, 9) }, o.set || {})); } }
  puff(x, y, n, c, sz = 1, al = .5) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(.6, 2.6) * this.u; this.p({ x: x + Math.cos(a) * .3 * this.u, y: y + Math.sin(a) * .3 * this.u, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.u * .8, l: rnd(.4, .9), s: rnd(.7, 1.3) * this.u * sz, ds: 1.4, c, k: 'steam', a: al, dr: 3, r: rnd(TAU), vr: rnd(-1, 1) }); } }
  ring(x, y, s, c, l = .45, a = .9) { this.p({ x, y, vx: 0, vy: 0, l, s: s * .35, ds: 5.5, c, k: 'ring', add: .6, a }); }
  glow(x, y, s, c, l = .35, a = .9) { this.p({ x, y, vx: 0, vy: 0, l, s, c, k: 'glow', add: 1, a, ds: .8 }); }
  confetti(n, x = this.w / 2, y = this.h * .3) { const cs = ['#ff5a5f', '#ffc93c', '#3ecf8e', '#4aa8ff', '#c07bff', '#ffffff'].map(hex); for (let i = 0; i < n; i++) { const a = rnd(-PI, 0), v = rnd(6, 26) * this.u; this.p({ x: x + rnd(-1, 1) * this.u, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(1.4, 2.8), s: rnd(.22, .42) * this.u, c: cs[i % 6], k: 'conf', g: 17 * this.u, dr: 1.4, r: rnd(TAU), vr: rnd(-12, 12), flip: 1 }); } }
  text(s, st, x, y, o = {}) { if (this.T.length > 60) this.T.shift(); this.T.push(Object.assign({ s, st, x, y, t: 0, l: .9, vy: -1.6 * this.u, z: 1, pop: 1 }, o)); }
  title(s, sub, l = 1.2, c = [255, 206, 70]) { this.big = { t: 0, l, s, sub, x: this.w / 2, y: this.h * .5, c }; this.kick(.25); }
  kick(v) { this.shake = Math.min(1, this.shake + v); }
  // ── 사건 → 연출 ──
  on(e, sim) {
    const u = this.u; let x, y, c;
    switch (e.k) {
      case 'drop': { const v = this.v(e.id); v.sq = .10; v.ex = 'fall'; v.et = 1.2; this.sound('drop', e.t); break; }
      case 'merge': {
        x = this.X(e.x); y = this.Y(e.y); c = COL[e.t]; const r = R[e.t] * u, v = this.v(e.id), big = e.t >= 6; v.pop = 1; v.sq = -.24; v.ax = 0; v.ay = 1; v.sv = 3; v.flash = .85; v.ex = 'happy'; v.et = 1.3; v.fo = 0;
        const c0 = COL[e.from]; this.burst(x, y, 9 + e.t * 2, c0, 7 + e.t * .7, { up: 3, size: .8 + e.t * .05 }); this.puff(x, y, 3 + (e.t >> 1), c0.map(q => (q + 255) / 2), .8 + e.t * .1, .42); this.ring(x, y, r * 1.6, [255, 246, 220]); this.glow(x, y, r * 3.2, c.map(q => (q + 255) / 2), .3, .55);
        const G = this.gd, hush = G && G.over; this.lm = { id: e.id, t: e.t };
        if (e.combo >= 2 && !hush) { for (const q of this.T) if (q.cb) q.t = q.l; this.text(e.combo + '연쇄!', ST.combo, 0, -u * .55, { id: e.id, ax: x, ay: y - r, side: -1, z: .62 + Math.min(.6, e.combo * .07), l: .95, vy: -1.0 * u, cb: 1 }); }
        if (e.t >= (G ? 3 : 5) && !hush) { for (const q of this.T) if (q.rank) q.t = Math.max(q.t, q.l * (G ? .93 : .8)); this.text(NAMES[e.t] + (e.first ? ' 첫 승진!' : ' 승진!'), ST.rank, 0, 0, { id: e.id, ax: x, ay: y + r * .74, side: .74, z: .47 + e.t * .034, l: 1.05, vy: 0, rank: 1 }); }
        this.kick(.04 + e.t * .028); if (big) { this.zoom = Math.max(this.zoom, .012 + (e.t - 5) * .006); for (let i = 0; i < e.t * 2; i++) this.p({ x, y, vx: rnd(-9, 9) * u, vy: rnd(-13, -2) * u, l: rnd(.6, 1.1), s: rnd(.3, .6) * u, c: [255, 236, 170], k: 'star4', add: .8, g: 16 * u, dr: 1.2, r: rnd(TAU), vr: rnd(-5, 5) }); }
        this.sound('merge', e.t, e.combo); this.hap(e.t >= 7 ? 28 : e.t >= 5 ? 16 : 8); break;
      }
      case 'jackpot': {
        x = this.X(e.x); y = this.Y(e.y); const sub = { up: '두 계급 특진!', reorg: '하위 직원 전원 승진!', scout: '팀장 스카우트!', thaw: '굳은 떡 전부 해동!' }[e.kind];
        this.big = { t: 0, l: 1.45, s: '떡상!!', sub, x, y, c: [255, 214, 60] }; this.flash = .5; this.flashC = [255, 236, 150]; this.kick(.5); this.slow = .32; this.confetti(this.low ? 26 : 60, x, y); this.glow(x, y, 9 * u, [255, 200, 60], .8, .9);
        for (let i = 0; i < 26; i++) { const a = rnd(TAU), v = rnd(6, 20) * u; this.p({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(.6, 1.2), s: rnd(.4, .8) * u, c: [255, 220, 90], k: 'star5', add: .5, dr: 2.4, r: rnd(TAU), vr: rnd(-8, 8) }); } this.sound('jackpot'); this.hap([20, 30, 60]); break;
      }
      case 'up': { x = this.X(e.x); y = this.Y(e.y); const v = this.v(e.id); v.flash = 1; v.sq = -.3; v.sv = 4; v.ax = 0; v.ay = 1; v.ex = 'happy'; v.et = 1.4; this.ring(x, y, R[e.t] * u * 1.5, [255, 240, 190]); this.p({ x, y: y - R[e.t] * u * .4, vx: 0, vy: -4 * u, l: .8, s: R[e.t] * u, c: [255, 90, 80], k: 'arrow', dr: 2 }); this.sound('up', e.t); break; }
      case 'hand': { const b = sim.bodies.find(q => q.id === e.id); if (!b) break; x = this.X(b.x); y = this.Y(b.y); const v = this.v(b.id); v.ex = 'happy'; v.et = 3; v.sq = -.3; v.sv = 5; this.ring(x, y, R[b.t] * u * 1.9, [255, 226, 130]); this.text('인수인계!', ST.nep, 0, 0, { id: b.id, side: -1, z: .5, l: 2.4, vy: 0 }); this.sound('up', b.t); break; }
      case 'surge': this.ring(this.w / 2, this.Y(H * .92), 6.4 * u, [140, 235, 160]); this.ring(this.w / 2, this.Y(H * .92), 4.2 * u, [255, 240, 180]); this.sound('reorg'); break;
      case 'reorg': this.sound('reorg'); break;
      case 'cast': this.cast(e, sim); if (this.gd) this.power(e, sim); break;
      case 'shot': { const f = this.F.get(e.f); if (!f) break; const w = e.kind.startsWith('work'), t = w ? +e.kind.slice(4) : 0; if (['rainbow', 'shout', 'snow', 'gold', 'stamp'].includes(e.kind)) break; const x0 = this.X(e.x), y0 = this.Y(e.y); if (this.gd && !w) { const lt = { bean: 2, powder: 3, needle: 4, sticky: 5, redbean: 6 }[e.kind] || 3; this.S.push({ k: 'link', x0, y0, f, t: 0, l: .30 + e.dur, c: COL[lt], w: .10 + lt * .05 }); } this.S.push({ k: w ? 'work' : e.kind, x0, y0, f, t: 0, l: Math.max(.12, e.dur), c: w ? COL[t] : null, s: w ? .16 + t * .022 : this.gd ? .46 : .34, sw: rnd(-1, 1) * (w ? 1.2 : 2.2) * u, cr: e.cr }); if (w) { const v = this.near(sim, e.x, e.y); if (v) { v.sv += 1.0; v.ax = 0; v.ay = 1; } } break; }
      case 'hit': { const f = this.F.get(e.f); if (!f) break; const s = e.kind || ''; f.lk = s; f.flash = this.gd && s.startsWith('work') ? .45 : 1; f.sq = .16; f.px += rnd(-1, 1) * .12 * u; x = f.x; y = f.y; if (s === 'burn') { this.text('' + e.d, ST.burn, x + rnd(-.5, .5) * u, y - .3 * u, { l: .5, z: .62 }); break; } if (!s.startsWith('work') || e.cr) { const all = e.d > 99999, tt = all ? '완료!' : e.d + '', z = e.cr ? .85 : all ? .8 : .55 + Math.min(.4, e.d / 260), wd = (tt.length * (all ? .95 : .62) + .3) * z * u, tx = x + rnd(-.3, .3) * u; let ty = y - f.w * u * .5; for (let n = 0; n < 4; n++) { const c = this.T.find(q => q.dn && q.t < .22 && Math.abs(q.x - tx) < (q.dn + wd) / 2 && Math.abs(q.y - ty) < u * z * .95); if (!c) break; ty = c.y - u * z; } this.text(tt, e.cr ? ST.crit : ST.dmg, tx, ty, { l: e.cr ? .8 : .55, z, vx: 0, vy: -3.2 * u, g: 7 * u, dn: wd }); } this.burst(x, y, e.cr ? 8 : 3, FOE_COL[f.type] || [255, 255, 255], 6, { size: .7, life: .7 }); this.glow(x, y, (e.cr ? 3 : 1.6) * u, e.cr ? [255, 180, 60] : [255, 240, 210], .16, .8); this.sound(e.cr ? 'crit' : 'hit', e.d); break; }
      case 'die': { const f = this.F.get(e.f); if (!f) break; x = f.x; y = f.y; c = FOE_COL[f.type]; f.die = .001; if (this.gd && !e.boss) this.count(f); this.burst(x, y, e.boss ? 60 : 14, c, e.boss ? 18 : 10, { up: 3, size: e.boss ? 1.7 : 1.1 }); this.puff(x, y, e.boss ? 12 : 4, [255, 255, 255], e.boss ? 2.4 : 1.1, .55); this.ring(x, y, f.w * u * 2.2, [255, 255, 255]); this.kick(e.boss ? .8 : .10); if (e.boss) { this.flash = .7; this.flashC = [255, 255, 255]; this.slow = .55; this.confetti(this.low ? 40 : 110, x, y); this.hap([40, 40, 90]); } this.sound(e.boss ? 'bossdie' : 'die', f.type); break; }
      case 'spawn': { const f = sim.foes.find(o => o.id === e.f); if (f) this.F.set(f.id, { id: f.id, type: f.type, w: f.w, boss: f.boss, x: this.X(f.x), y: this.rowY(f.row) - 3 * u, tx: this.X(f.x), ty: this.rowY(f.row), hop: 1, px: 0, sq: 0, sv: 0, flash: 0, hp: 1, hs: 1, stun: 0, in: 0, ph: rnd(TAU), row: f.row }); break; }
      case 'beat': this.beatP = 1; for (const f of this.F.values()) f.hopped = 1; this.sound('beat', e.n); break;
      case 'leak': { const f = this.F.get(e.f); if (f) { this.puff(f.x, f.y, 5, [90, 90, 100], 1.1, .6); this.F.delete(e.f); } this.kick(.28); this.vign = this.gd ? .5 : 1; if (!this.T.some(q => q.lk && q.t < .5)) this.text('놓쳤다!', ST.cool, this.X(e.x), this.y0 - u, { z: .7, l: .9, lk: 1 }); this.sound('leak'); this.hap(30); break; }
      case 'stone': { const v = this.v(e.id); v.ex = 'none'; break; }
      case 'harden': x = this.X(e.x); y = this.Y(e.y); this.puff(x, y, 4, [150, 155, 165], 1, .6); if (e.stamp) { this.ring(x, y, 2.6 * u, [255, 70, 60]); this.burst(x, y, 12, [224, 40, 46], 10); this.text('반려!', ST.warn, x, y - 1.2 * u, { z: .42, l: 1 }); this.sound('stamp'); this.kick(.25); } else { this.text('굳었다…', ST.cool, x, y - u, { z: .55 }); this.sound('stone'); } break;
      case 'crack': x = this.X(e.x); y = this.Y(e.y); this.burst(x, y, e.left > 0 ? 7 : 18, [178, 184, 192], 8, { up: 3 }); if (e.left <= 0) { this.puff(x, y, 5, [255, 255, 255], 1, .6); this.text('말랑!', ST.pts, x, y - .5 * u, { z: .8 }); } this.sound('crack', e.left); break;
      case 'guard': if (!this.T.some(q => q.gd && q.t < .5)) this.text('막음!', ST.cool, this.X(e.x), this.y0, { z: .7, gd: 1 }); break;
      case 'pop': x = this.X(e.x); y = this.Y(e.y); this.burst(x, y, 12, COL[Math.min(12, e.t)], 9, { up: 3 }); this.puff(x, y, 3, [255, 255, 255], .9, .5); this.sound('pop', e.t); break;
      case 'absorb': x = this.X(e.x); y = this.Y(e.y); this.S.push({ k: 'suck', x0: x, y0: y, x1: this.X(e.tx), y1: this.Y(e.ty), t: 0, l: .30 + rnd(.14), c: COL[Math.min(12, e.t)], r: R[e.t] * u, sw: rnd(-1, 1) * 2.4 * u }); this.puff(x, y, 2, [255, 244, 210], .7, .4); this.sound('pop', e.t); break;
      case 'coin': x = this.X(e.x); y = this.Y(Math.min(e.y, H + 6)); { const n = Math.min(10, Math.ceil(e.n / 2)); for (let i = 0; i < n; i++) this.p({ x, y, vx: rnd(-6, 6) * u, vy: rnd(-10, -3) * u, l: rnd(.75, 1.05), s: .5 * u, c: [255, 255, 255], k: 'bean', g: 9 * u, r: rnd(TAU), vr: rnd(-7, 7), home: 1 }); } this.sound('coin'); break;
      case 'throw': { const f = this.F.get(e.f); if (f) { f.aim = 0; f.sq = -.25; f.sv = 4; this.sound('throw'); } break; }
      case 'windup': { const f = this.F.get(e.f); if (!f) break; f.aim = 1; f.aimT = 0; f.aimD = e.d; f.sq = .16; this.sound('windup'); if (this.tip > 0) { this.tip--; this.slow = Math.max(this.slow, .8); this.text('지금 2연쇄!', ST.nep, 0, 0, { f: e.f, z: .60, l: Math.min(2.2, e.d), vy: 0 }); } break; }
      case 'parry': { const f = this.F.get(e.f); if (!f) break; f.aim = 0; this.S.push({ k: 'back', x0: this.X(e.x), y0: this.Y(e.y), f, t: 0, l: .42 }); this.slow = Math.max(this.slow, .10); this.sound('parry'); this.hap([14, 20, 34]); break; }
      case 'rush': this.text(e.txt, ST.rush || ST.nep, this.w / 2, this.y0 - 3.4 * u, { z: Math.min(.74, .92 * this.w / u / Math.max(8, e.txt.length)), l: 1.9, vy: -.2 * u, top: 1 }); this.vign = Math.max(this.vign, .7); this.sound('danger'); this.hap([20, 30, 20]); break;
      case 'rage': this.text('업무 폭탄!', ST.warn, this.w / 2, this.y0 - 3 * u, { z: .6, top: 1 }); this.kick(.4); break;
      case 'boss': { this.bossIn = { t: 0, type: e.type }; this.sound('boss'); this.kick(.4); this.hap([30, 60, 30]); break; }
      case 'hero': this.heroFx = { t: 0, id: e.id }; this.sound('hero'); this.kick(.35); this.flash = .35; this.flashC = [255, 255, 255]; this.hap([15, 25, 40]); break;
      case 'stampuse': x = this.X(e.x); y = this.Y(e.y); this.stampFx = { t: 0, x, y }; this.sound('stamp'); this.kick(.35); this.hap(35); break;
      case 'ipo': this.big = { t: 0, l: 2.4, s: '상장!!', sub: e.fast ? '회장 탄생, 바로 상장!' : '회장 둘이 만나 나스닥 상장', x: this.X(e.x), y: this.Y(e.y), c: [255, 90, 80] }; this.flash = 1; this.flashC = [255, 220, 120]; this.kick(1); this.slow = .8; this.confetti(160); this.sound('ipo'); this.hap([50, 50, 120]); break;
      case 'danger': if (this.gd) { this.sound('danger'); this.hap(20); break; } this.vign = 1; this.text(e.left > 0 ? Math.ceil(e.left) + '' : '', ST.warn, this.w / 2, this.Y(H * .72), { z: 1.1, l: .9, vy: 0 }); this.sound('danger'); this.hap(20); break;
      case 'insure': this.text('산재 보험 처리!', ST.cool, this.w / 2, this.Y(H * .7), { z: 1, l: 1.4 }); this.flash = .5; this.sound('hero'); break;
      case 'revive': this.petr = null; for (const v of this.V.values()) { v.ex = 'happy'; v.et = 1.4; v.pop = 1; } this.flash = .8; this.flashC = [255, 255, 255]; this.confetti(50); this.sound('hero'); break;
      case 'hour': this.sound('hour', e.h); break;
      case 'overtime': this.text('야근 시작', ST.warn, this.w / 2, this.h * .32, { z: .9, l: 1.6, vy: 0 }); this.sound('boss'); break;
      case 'send': { const x = this.X(e.x), y = this.Y(e.y); this.text('떠넘기기 ' + e.n + '!', ST.cool, x, y - 2.4 * u, { z: .75, l: 1.1 }); for (let i = 0; i < Math.min(5, e.n + 1); i++) this.p({ x, y, vx: rnd(-7, 7) * u, vy: rnd(-9, -3) * u, l: rnd(.8, 1.1), s: rnd(.7, 1.1) * u, c: [168, 174, 184], k: 'crumb', g: 6 * u, r: rnd(TAU), vr: rnd(-9, 9), home: 1, hx: this.w - 56 * this.d, hy: this.top + 60 * this.d }); this.sound('throw'); break; }
      case 'full': { let y = 1; for (const b of sim.bodies) y = Math.max(y, b.y); this.petr = { t: 0, y, k: .95 / y, e: 0 }; if (this.gd) { this.culp = sim.bodies.filter(b => b.top > sim.s.grace * .8).map(b => b.id); this.T.length = 0; } } this.kick(.9); this.vign = 1.6; for (const v of this.V.values()) { v.ex = 'panic'; v.et = 9; } this.sound('fail'); this.hap([80, 60, 160]); break;
      case 'home': this.sound('win'); this.confetti(160); this.flash = .5; break;
    }
  }
  // 합친 떡이 쓰는 기술 이름을 떡에 붙이고, 이번 한 번으로 업무를 몇 건 끝냈는지 세기 시작한다
  power(e, sim) {
    const u = this.u, n = sim.foes.filter(f => !f.dead).length; if (!this.tl || this.time - this.tl.at > 1.5) this.tl = { n: 0, at: this.time, c: 0, eff: '' }; const q = this.tl; q.at = this.time; q.c = Math.max(q.c, e.combo || 0); q.eff = n && e.t === 7 ? `업무 ${n}건 밀어냄!` : n && e.t === 10 ? '업무 전부 얼림!' : ''; if (e.t === 7) for (const f of this.F.values()) if (!f.boss && !f.die) this.p({ x: f.x, y: f.y + f.w * u * 1.1, vx: 0, vy: -4.5 * u, l: .7, s: 1.1 * u, c: [170, 255, 150], k: 'arrow', dr: 2.4 });
    const m = this.lm; if (!n || e.t < 3 || !m || m.t !== e.t) return; const k = this.T.find(q => q.rank && q.id === m.id && q.t < .1); if (k) { k.sub = this.gd.pow[e.t][0]; k.l = 1.25; }
  }
  count(f) { const q = this.tl; if (!q || this.time - q.at > 1.3 || !f.lk || f.lk.startsWith('work') || f.lk === 'burn') return; q.n++; q.eff = ''; this.sum((q.c > 2 ? q.c + '연쇄! ' : '') + `업무 ${q.n}건 처리!`, .56 + Math.min(.3, q.n * .05)); }
  sum(s, z) { if (this.gd && this.gd.over) return; for (const q of this.T) if (q.tl) q.t = q.l; const r = this.t.get(s, ST.sum), m = .87 * this.w / (r.pw * this.u / 46); this.text(s, ST.sum, this.w / 2, this.Y(H * .90), { z: Math.min(z, m), l: 1.25, vy: -.3 * this.u, tl: 1 }); }
  sigh() { for (const v of this.V.values()) { v.ex = 'happy'; v.et = 1.3; v.ax = 0; v.ay = 1; v.sv += 3; } this.puff(this.w / 2, this.Y(H * .9), 9, [255, 255, 255], 1.6, .5); this.ring(this.w / 2, this.Y(H * .9), 5 * this.u, [150, 245, 170]); }
  near(sim, x, y) { let m = null, bd = 9; for (const b of sim.bodies) { const d = (b.x - x) * (b.x - x) + (b.y + b.r * .7 - y) * (b.y + b.r * .7 - y); if (d < bd) { bd = d; m = b; } } return m && this.v(m.id); }
  cast(e, sim) {
    const u = this.u, x = this.X(e.x), y = this.Y(e.y);
    if (e.kind === 'shout') { let id, bd = 1e9; for (const b of sim.bodies) { const d = (b.x - e.x) ** 2 + (b.y - e.y) ** 2; if (d < bd) { bd = d; id = b.id; } } for (let i = 0; i < 3; i++) this.p({ x, y, vx: 0, vy: 0, l: .55 + i * .12, s: (1.2 + i) * u, ds: 9, c: [190, 255, 170], k: 'ring', add: .5, a: .8 }); if (!(this.gd && (this.gd.over || this.T.some(q => q.tl || q.cb)))) { this.text(['그거 있잖아, 그거!', '가루야~ 잠깐만~!', '5분이면 돼~'][Math.floor(rnd(3))], ST.tim, 0, 0, { id, ax: x, ay: y, side: -1, z: .66, l: 1.15, vy: -.8 * u, tk: 1 }); const q = this.T[this.T.length - 1]; q.y = this.T.some(k => k.cb && k.t < .4) ? -u * 1.95 : -u * .7; } this.kick(.3); this.sound('shout'); }
    else if (e.kind === 'rainbow') { this.S.push({ k: 'rainbow', x0: x, y0: y, t: 0, l: .7 }); this.flash = .22; this.flashC = [255, 220, 255]; this.sound('rainbow'); }
    else if (e.kind === 'snow') { this.flash = .35; this.flashC = [210, 240, 255]; for (let i = 0; i < (this.low ? 24 : 54); i++) this.p({ x: rnd(this.w), y: this.top + rnd(-2, 2) * u, vx: rnd(-3, 3) * u, vy: rnd(5, 13) * u, l: rnd(.8, 1.7), s: rnd(.4, .9) * u, c: [235, 248, 255], k: 'snow', r: rnd(TAU), vr: rnd(-4, 4), a: .95 }); this.sound('snow'); }
    else if (e.kind === 'gold') { this.flash = .6; this.flashC = [255, 226, 120]; for (let i = 0; i < (this.low ? 40 : 90); i++) this.p({ x: rnd(this.w), y: this.top - rnd(0, 6) * u, vx: 0, vy: rnd(18, 30) * u, l: rnd(.7, 1.3), s: rnd(.5, .9) * u, c: [255, 255, 255], k: 'bean', r: rnd(TAU), vr: rnd(-8, 8) }); this.sound('gold'); this.kick(.6); }
    else if (e.kind === 'stamp') { this.S.push({ k: 'stamp', x0: x, y0: y, t: 0, l: .62, tgt: null }); this.sound('stamp'); }
  }
  v(id) { let v = this.V.get(id); if (!v) { v = { sq: 0, sv: 0, ax: 0, ay: 1, w3: 0, wv: 0, p3: rnd(TAU), fo: 0, bl: rnd(1, 4), bt: 0, ex: '', et: 0, pop: 0, lx: 0, ly: 0, flash: 0, sag: 0, ph: rnd(TAU), lk: 0, lkx: 0, lky: 0, seen: 0 }; this.V.set(id, v); } return v; }
  lit() { const L = this.g.light, v = [0, 1, 2].map(i => (L.amb[i] * .84 + L.key[i] * .70) * 1.13), m = Math.max(1, v[0], v[1], v[2]); return this.lt = v.map(q => q / m * 255); }   // 조각 그림도 떡과 같은 빛을 받는다
  // ── 몸 뒤: 팔과 머리 위 콩(이웃 떡에 자연스럽게 가려진다) ──
  back1(t, cx, cy, r, a, sx, sy, v, mood, o = {}) {
    const g = this.g, R_ = this.r, A = ARM[t], T = this.time, c = Math.cos(a), s = Math.sin(a), al = (o.alpha === undefined ? 1 : o.alpha) * 255, dk = o.dark || 0, Lt = this.lt || this.lit(), hd = o.hd > 0 ? o.hd : 0, gr = c => { const e = (c[0] * .3 + c[1] * .59 + c[2] * .11) * .80; return hd ? [lerp(c[0], e, hd), lerp(c[1], e, hd), lerp(c[2], e, hd)] : c; }; if (mood === 'stone') return;
    if (A) for (const q of [-1, 1]) {
      let w = q < 0 ? A.a : A.b; const cup = t === 5 && q > 0; const f = Math.sin(T * 2.1 + v.ph + q) * .06 * (1 - hd);                    // 말랑하게 흔들흔들
      if (mood === 'happy') w = 2.45 + Math.sin(T * 13 + v.ph) * .28; else if (mood === 'fall') w = 2.2 + Math.sin(T * 20 + q + v.ph) * .4; else if (mood === 'panic') w = 2.7 + Math.sin(T * 26 + q * 2) * .16; else if (mood === 'dry') w = 2.55; else if (mood === 'yell') w = q > 0 ? 1.75 + Math.sin(T * 17) * .12 : 2.5; else if (mood === 'squint') w = 1.35; else if (mood === 'tired' || mood === 'sleep') w = A.a * .55;
      if (cup && mood !== 'happy' && mood !== 'fall') w = A.b; if (o.arm) w = o.arm[q < 0 ? 0 : 1]; const k = q < 0 ? 'al' : 'ar'; v[k] = v[k] === undefined ? w : lerp(v[k], w, .22); w = (v[k] + f) * q;
      const x = (A.x * q + Math.sin(w) * A.l * .34) * sx * r, y = (A.y + Math.cos(w) * A.l * .34) * sy * r, C = gr(o.wild ? ARM[11].c : A.c); g.spr(R_[A.k || 'b_arm'], cx + x * c - y * s, cy + x * s + y * c, A.w * r, A.l * r, a - w, C[0] * Lt[0] / 255, C[1] * Lt[1] / 255, C[2] * Lt[2] / 255, al, 0, A.k ? hd * .60 : 0, dk + .04 + (A.k ? hd * .44 : 0));
    }
    if ((t === 3 || (o.wild && t === 3)) && !(o.hat)) { const j = clamp((v.sq || 0) * 1.6 + (v.w3 || 0) * 3, -.4, .4), q = R_.a_bean, x = (.01 + j * .10) * r, y = -(1.0 + Math.abs(j) * .04) * sy * r; g.spr(q, cx + x * c - y * s, cy + x * s + y * c, .33 * r, .33 * r * q.ph / q.pw, a + j * .8 + .04, Lt[0], Lt[1] * (o.wild ? .93 : 1), Lt[2] * (o.wild ? .6 : 1), al, 0, 0, dk); }
  }
  // ── 얼굴 ──
  face(t, cx, cy, r, a, sx, sy, v, mood, o = {}) {
    const g = this.g, R_ = this.r, F = FACE[t]; if (!F) return; const c = Math.cos(a), s = Math.sin(a), al = (o.alpha === undefined ? 1 : o.alpha) * 255, dk = o.dark || 0, hd = o.hd > 0 ? o.hd : 0, T = this.time, Lt = this.lt || this.lit();
    const put = (n, x, y, w, h, ro = 0, A = al, R0 = 255, G0 = 255, B0 = 255) => { const q = R_[n]; if (!q) return; if (hd) { const e = (R0 * .3 + G0 * .59 + B0 * .11) * .82; R0 = lerp(R0, e, hd); G0 = lerp(G0, e, hd); B0 = lerp(B0, e, hd); if (n === 'cheek') A *= 1 - hd * .85; } const px = x * sx * r, py = y * sy * r; g.spr(q, cx + px * c - py * s, cy + px * s + py * c, w * r * sx, (h || w * q.ph / q.pw) * r * sy, a + ro, R0, G0, B0, A, 0, 0, dk); };
    let e = F.e || 'dot', m = F.m, es = F.es, lid = F.lid || 0, sweat = 0, vein = 0, brow = F.brow, jx = 0; const blink = v.bt > 0 && mood !== 'dry' ? 1 - Math.abs(v.bt / .14 * 2 - 1) : 0, lx = v.lkx, ly = v.lky, C = ARM[t] && t !== 7 ? ARM[t].c : COL[t];
    if (mood === 'happy') { e = t === 11 ? 'star' : 'happy'; lid = 0; m = t === 5 ? 'smile' : t === 8 ? 'smile' : 'open'; } else if (mood === 'fall') { if (!F.e) e = 'spark'; lid *= .5; m = 'o'; es *= 1.08; } else if (mood === 'squint') { e = 'squint'; lid = 0; m = t === 5 ? 'flat' : 'grit'; } else if (mood === 'panic') { e = 'dot'; es *= .74; lid = 0; m = 'wavy'; sweat = 1; jx = Math.sin(T * 47 + v.ph) * .012; } else if (mood === 'tired') { if (F.e) e = 'sleep'; else lid = Math.max(lid, .52); m = t === 11 ? m : 'wavy'; sweat = t % 2; } else if (mood === 'sleep') { e = 'sleep'; lid = 0; m = 'o'; } else if (mood === 'yell') { if (F.e) e = 'dot'; lid = 0; m = 'yell'; brow = .34; vein = 1; } else if (mood === 'stone') { e = 'swirl'; m = 'flat'; lid = 0; } else if (mood === 'dry') { e = 'dot'; es *= .80; lid = 0; m = 'wavy'; }
    if (F.ck && mood !== 'stone') { const q = mood === 'happy' ? 1.12 : 1; put('cheek', -F.cx, F.cy, F.cr * q, F.cr * q * .86, 0, al * F.ck); put('cheek', F.cx, F.cy, F.cr * q, F.cr * q * .86, 0, al * F.ck); }
    if (F.bag && mood !== 'happy') { put('bag', -F.ex, F.ey + es * .52, es * .95); put('bag', F.ex, F.ey + es * .52, es * .95); }
    const op = e === 'dot' || e === 'spark', gx = op ? lx * .032 : 0, gy = op ? ly * .026 : 0;
    for (const q of [-1, 1]) { const x = q * F.ex + gx + jx, y = F.ey + gy; put(e === 'squint' ? 'e_squint' + (q < 0 ? 'L' : 'R') : 'e_' + e, x, y, es, op ? es * (1 - blink * .92) : es); if (lid && op && blink < .5) { const w = es * 1.02, q2 = R_.b_lid, h = w * q2.ph / q2.pw; put('b_lid', x, y - h * .5 + es * (lid - .47) * .95 + es * .03, w, h, 0, al, C[0] * Lt[0] / 255, C[1] * Lt[1] / 255, C[2] * Lt[2] / 255); } }
    if (brow !== undefined && mood !== 'happy' && mood !== 'stone') for (const q of [-1, 1]) { const w = F.bw ? .31 : es * .9, px = (q * F.ex + jx) * sx * r, py = (F.ey - (F.bw ? .20 : es * .62) - (mood === 'yell' ? -.03 : 0)) * sy * r, ro = q * (mood === 'panic' ? -.35 : brow); if (F.bw) { const z = R_.b_brow8; g.spr(z, cx + px * c - py * s, cy + px * s + py * c, w * r, w * r * z.ph / z.pw, a + ro, Lt[0], Lt[1], Lt[2], al, 0, 0, dk); } else g.spr(R_.brow, cx + px * c - py * s, cy + px * s + py * c, w * r, w * r * .42, a + ro, 255, 255, 255, al, 0, 0, dk); }
    if (o.m) m = o.m; const bigm = m === 'big' || m === 'yell'; put('m_' + m, jx, F.my + (bigm ? .04 : m === 'o' ? .02 : 0), Math.max(F.ms, m === 'open' ? .30 : m === 'o' ? .30 : 0) * (bigm ? 1.1 : 1));
    if (sweat) { const q = (T * .9 + v.ph) % 1; put('sweat', .66, F.ey - .22 + q * .25, .15, .22, .2, al * (1 - q)); }
    if (vein) put('vein', .52, F.ey - .40, .34);
    let acc = o.acc === undefined ? F.acc : o.acc; const hat = acc === 'santa' || acc === 'gat' || acc === 'night'; if (hat && (t === 8 || t === 5)) this.acc1(F.acc, put, R_, 0); if (acc && mood !== 'stone' && !(o.wild && acc === 'crown')) this.acc1(acc, put, R_, hat ? HATY[t] : 0);
  }
  acc1(k, put, R_, dy) { const A = ACC[k]; if (A && R_[A[0]]) { const q = R_[A[0]]; put(A[0], A[1], A[2] + dy, A[3], A[3] * q.ph / q.pw, A[4], undefined, ...this.lt); } }
  // 떡 하나(미리보기·대화창에서도 씀)
  piece(t, x, y, r, a = 0, mood = '', o = {}) { const v = o.v || (this._pv = this._pv || {})[t] || (this._pv[t] = { bt: 0, lkx: 0, lky: 0, ph: t }); const g = this.g, hat = o.acc === 'santa' || o.acc === 'gat' || o.acc === 'night'; if (mood !== v.pm) { v.pm = mood; v.al = v.ar = undefined; } this.back1(t, x, y, r, a, 1, 1, v, mood, { alpha: o.alpha, dark: o.dark, wild: o.wild, hat, hd: o.hd }); const m = g.blob({ x, y, r, ang: a, skin: (o.wild ? 11 : t) - 1, planes: [], pn: 0, sq: o.sq || 0, ax: 0, ay: 1, st: .02, shape: SHAPES[o.wild ? 11 : t], gloss: GLOSS[t], alpha: o.alpha, gold: o.wild ? .55 : 0, dark: o.hd ? -o.hd : o.dark || 0, flash: o.flash || 0 }); g.flush(); this.face(t, m.cx, m.cy, r, a, m.sx, m.sy, v, mood, o); }
  // ── 퇴근 행렬: 위에 있는 떡부터 차례로 찜기를 뛰어나가 오른쪽 문으로 나간다 ──
  leave(sim, o) {
    const L = sim.bodies.filter(b => b.kind !== 1).sort((a, b) => b.y - a.y), n = L.length; this.out = { o, L, n, i: 0, t: 0, gap: clamp(2 / Math.max(1, n), .055, .17), F: [], sp: 1, end: 0, hop: 0, left: sim.bodies.length - n };
    for (const v of this.F.values()) if (!v.die) { v.die = .001; this.puff(v.x, v.y, 3, [255, 255, 255], 1, .5); } sim.foes.length = 0; sim.boss = null; for (const b of L) { const v = this.v(b.id); v.ex = 'happy'; v.et = 9; }
  }
  leaveStep(sim, dt) {
    const q = this.out, u = this.u; dt = Math.min(dt, .05) * q.sp; q.dt = dt; q.t += dt;
    if (q.t > q.hop) { q.hop = q.t + .13; for (const b of sim.bodies) if (b.kind !== 1 && Math.random() < .5) { const v = this.v(b.id); v.ax = 0; v.ay = 1; v.sv += 2.4; } }   // 기다리는 떡은 들썩들썩
    while (q.i < q.n && q.t >= .28 + q.i * q.gap) {
      const b = q.L[q.i], v = this.v(b.id), x = this.X(b.x), y = this.Y(b.y); sim.bodies = sim.bodies.filter(e => e !== b); let a = (v.z && v.z.ang) || 0; a = ((a + PI) % TAU + TAU) % TAU - PI;
      q.F.push({ t: 0, k: b.t, w: b.kind === 2, v, x, y, a, r: b.rr * u * 1.05, D: Math.max(3.4 * u, y - this.Y(DROP_Y + rnd(.2, 1.5))), T: rnd(.90, 1.04), tr: 0, acc: this.skin !== 'none' && b.kind === 0 ? this.skin : undefined });
      this.burst(x, y + b.rr * u * .8, 5, COL[b.t], 5, { up: 1.5, size: .7 }); q.o.each(b, q.i, q.n, x, y); q.i++;
    }
    let j = 0; for (const f of q.F) { f.t += dt; if (f.t < f.T) q.F[j++] = f; } q.F.length = j;
    if (q.i >= q.n && !j) { if (!q.end) { q.end = q.t + 1.05; q.o.all(q.left); } else if (q.t >= q.end) { this.out = null; q.o.done(); } }
  }
  leaveDraw() {
    const q = this.out, W0 = .10; for (const f of q.F) {
      const s = clamp((f.t - W0) / (f.T - W0), 0, 1), B = f.D / .3025, x1 = this.w + f.r * 1.7, up = f.t < W0, e = s * s * (3 - 2 * s), sq = up ? -.24 * Math.sin(f.t / W0 * PI / 2) : .24 * Math.exp(-s * 10) * Math.cos(s * 16);
      const x = up ? f.x : lerp(f.x, x1, s * .60 + s * s * .40), y = up ? f.y - f.r * sq * .8 : f.y - 1.1 * B * s + B * s * s, r = f.r * (1 + .16 * s), a = f.k < 7 ? f.a * (1 - e) + TAU * e : f.a * (1 - e) + .30 * Math.sin(s * PI);
      this.piece(f.w ? 3 : f.k, x, y, r, a, 'happy', { v: f.v, sq, wild: f.w, acc: f.acc }); f.tr += q.dt; if (f.tr > .055 && !up) { f.tr = 0; this.puff(x, y + r * .5, 1, COL[f.k], .55, .30); }
    }
  }
  // ── 배경 ──
  back(sim, dt) {
    const g = this.g, w = this.w, h = this.h, u = this.u, target = sim && !sim.toy ? sim.clockMin() : this.menuMin || 600; this.min += (target - this.min) * Math.min(1, dt * (Math.abs(target - this.min) > 40 ? 2.5 : 1.2)); const k = this.sk = skyAt(this.min), T = k.tint;
    const hz = 1 - (this.fy - (H * .80) * u) / h; g.sky({ t: this.time, horizon: clamp(hz, .1, .8), a: k.a, b: k.b, c: k.c, sun: [k.sun[0], lerp(clamp(hz, .1, .8), 1 - this.top / h * .4, k.sun[1])], night: k.night });
    const L = g.light, s = k.sun[0] * 2 - 1; L.L = k.night > .5 ? [-.35, .62, .62] : [s * .95, .45 + .35 * (1 - Math.abs(s)), .62]; L.key = k.key; L.amb = k.amb; L.rim = k.rim; L.bounce = [.12, .08, .05]; g.time = this.time; this.lit();
    // 도시
    const c = this.r.city, cy = this.Y(H + .1), cw = Math.max(w * 1.15, (cy - this.top) * 1.45), chh = cw * c.ph / c.pw, dx = Math.sin(this.time * .05) * u * .2; g.spr(c, w / 2 + dx, cy, cw, chh, 0, T[0], T[1], T[2], 255, 0, 0, k.night * .42, .5, .86);
    if (k.night > .02 && this.r.city_mask) g.spr(this.r.city_mask, w / 2 + dx, cy, cw, chh, 0, 255, 214, 120, 255 * k.night, 1, 0, 0, .5, .86);
    // 12~2월에는 창밖에 눈
    if (this.winter === undefined) { const m = new Date().getMonth(); this.winter = m === 11 || m < 2; }
    if (this.winter && !this.low) { const top = this.top * .4, H1 = cy - top; for (let i = 0; i < 46; i++) { const q = (i * 61.803) % 1 || .37, f = ((i * 37.7) % 13) / 13, sp = .035 + f * .05, ph = ((this.time * sp + (i * .618) % 1) % 1), x = ((i * .754877 + Math.sin(this.time * (.3 + f * .5) + i) * .03 + this.time * .006 * (f - .4)) % 1 + 1) % 1, z = (.16 + f * .26) * u; g.spr(this.r.dot, x * w, top + ph * H1, z, z, 0, 255, 255, 255, 150 + 100 * f, .15); } }
    // 창틀·소품
    const rm = this.r.room, sill = this.Y(H + .20), rw = w * 1.03, rh = Math.max(rw * rm.ph / rm.pw, (sill + 6 * this.d) / .775); const bt = sill + rh * .225 - 2; if (bt < h) g.spr(this.r.px, w / 2, (bt + h) / 2, rw, h - bt + 2, 0, lerp(255, T[0], .7), lerp(255, T[1], .7) * .862, lerp(255, T[2], .7) * .69, 255, 0, 0, k.night * .30); g.spr(rm, w / 2, sill, rw, rh, 0, lerp(255, T[0], .7), lerp(255, T[1], .7), lerp(255, T[2], .7), 255, 0, 0, k.night * .30, .5, .775);
    if (k.night > .02) { g.spr(this.r.glow, w / 2 + rw * .34, sill - rh * .17, rw * .80, rw * .70, 0, 255, 200, 110, 150 * k.night, 1); }
  }
  // ── 전체 그리기 ──
  draw(sim, al, dt, ui) {
    const g = this.g, u = this.u, R_ = this.r, w = this.w, h = this.h, T = this.time += dt; this.beatP = Math.max(0, this.beatP - dt * 3.2); g.begin();
    this.shake = Math.max(0, this.shake - dt * 1.9); this.zoom *= Math.exp(-dt * 7); this.flash = Math.max(0, this.flash - dt * 2.6); this.vign = Math.max(0, this.vign - dt * 1.4); const s2 = this.shake * this.shake * 20 * this.d * (ui.still ? .15 : 1), ox = Math.sin(T * 71) * s2, oy = Math.cos(T * 83) * s2, z = 1 + this.zoom * (ui.still ? 0 : 1);
    { const L = sim && sim.toy ? 1 : 0; this.lift += (L - this.lift) * Math.min(1, dt * 7); if (Math.abs(L - this.lift) < .002) this.lift = L; this.fy = this.fy0 - this.lift * this.liftPx; this.y0 = this.fy - (H + .55) * u; }
    this.back(sim, dt); g.px(ox + (1 - z) * w / 2, oy + (1 - z) * h * .6, z);
    this.foesDraw(sim, dt, false);
    // 찜기 뒤판
    const sb = R_.steam_back, sW = 12.0 * u, sH = 14.4 * u, sx = this.X(5), sy = this.Y(5.7); const nt = this.sk.night, tt = [255 - nt * 50, 255 - nt * 62, 255 - nt * 40]; g.spr(sb, sx, sy, sW, sH, 0, tt[0], tt[1], tt[2]);
    g.spr(R_.px, sx, this.Y(H * .5 + .02), (W + .1) * u, (H + .06) * u, 0, 44, 16, 6, 96); g.spr(R_.shadow, sx, this.Y(-.2), W * 1.5 * u, 5 * u, 0, 255, 255, 255, 120);
    this.steam(dt, sim);
    if (this.petr) { const q = this.petr; q.t += dt; if (q.t > 1.28 && !q.e) { q.e = 1; this.kick(.55); this.sound('stone', 18); this.hap(70); } } if (this.out && sim) this.leaveStep(sim, dt); if (sim) this.bodiesDraw(sim, al, dt, ui);
    { const ft = RECTS._front.top, y0 = sy - sH / 2 + sH * ft; g.spr(R_.steam_front, sx, y0 + sH * (1 - ft) / 2, sW, sH * (1 - ft), 0, tt[0], tt[1], tt[2]); }
    this.beatH = Math.max(0, this.beatH - dt * 2.4); this.sun = Math.max(0, this.sun - dt * .7); if (this.tl && this.tl.eff && this.time - this.tl.at > .5) { this.sum(this.tl.eff, .62); this.tl.eff = ''; }
    if (sim && !sim.toy) { this.lineDraw(sim, ui); if (this.gd && !this.petr && !this.out) this.landDraw(sim); this.holdDraw(sim, dt, ui); if (this.gd) this.guideDraw(sim, dt); }
    this.shots(dt); this.foesDraw(sim, dt, true); if (this.gd && sim && !this.petr && !this.out) this.landNum(); if (this.out) this.leaveDraw(dt); this.partDraw(dt); this.textDraw(dt); g.px(); this.overlay(sim, dt); this.t.sync(); g.flush();
  }
  steam(dt, sim) { this.steamT -= dt; if (this.steamT < 0 && !this.low) { this.steamT = .16; const u = this.u; this.p({ x: this.X(rnd(.5, 9.5)), y: this.Y(rnd(0, 4)), vx: rnd(-.3, .3) * u, vy: -rnd(.9, 1.8) * u, l: rnd(2.4, 4), s: rnd(1.6, 3) * u, ds: .35, c: [255, 250, 240], k: 'steam', a: .20, r: rnd(TAU), vr: rnd(-.3, .3), back: 1 }); } for (const q of this.P) if (q.back) this.pd(q); }
  bodiesDraw(sim, al, dt, ui) {
    const g = this.g, u = this.u, R_ = this.r, B = sim.bodies, n = B.length, T = this.time, V = []; const late = sim.t / TS.HOUR; const LINE = sim.line;
    for (const b of B) g.spr(R_.shadow, this.X(b.x) + u * .10, this.Y(b.y) + b.rr * u * .22, b.rr * u * 2.75, b.rr * u * 2.6, 0, 40, 12, 4, 150);
    const M = [];
    for (let i = 0; i < n; i++) {
      const b = B[i], v = this.v(b.id); v.seen = T; V.push(v); const sp = Math.hypot(b.vx, b.vy), ex = sp > 1.2 ? al : 0, x = this.X(b.x + b.vx * ex), y = this.Y(b.y + b.vy * ex); let r = b.rr * u * 1.05;
      const dvx = b.vx - v.lx, dvy = b.vy - v.ly, dv = Math.hypot(dvx, dvy); v.lx = b.vx; v.ly = b.vy; 
      // 굳는 정도: 빨간 선을 넘은 떡은 버티는 만큼, 판이 끝나면 위에서부터 모두 굳는다
      let hg = 0; if (b.kind !== 1 && !sim.toy) hg = this.petr ? (this.petr.t > .10 + (this.petr.y - b.y) * this.petr.k ? 1 : v.hd || 0) : clamp((b.top || 0) / sim.s.grace, 0, 1) * .84; const h0 = v.hd || 0, hd = v.hd = h0 + clamp(hg - h0, -dt * 2.4, dt * (this.petr ? 5.5 : 3));
      if (this.petr && h0 < .5 && hd >= .5) { this.puff(x, y, 2, [205, 200, 194], .9, .5); this.burst(x, y, 4, [178, 174, 170], 4, { up: 1, size: .8 }); this.sound('dry', clamp((this.petr.y - b.y) / this.petr.y, 0, 1)); v.ex = ''; }
      const jg = JIG[b.kind === 1 ? 12 : b.t] * (1 - hd);
      if (dv > 2.2 && jg > .3) { v.ax = dvx / dv; v.ay = -dvy / dv; v.sv -= Math.min(3.4, dv * .19) * jg; v.wv += rnd(-1, 1) * Math.min(.8, dv * .04); if (dv > 11 && b.kind !== 1) { if (b.t === 3 || b.t === 6 || b.t === 8 || b.t === 11) this.burst(x, y + r * .7, Math.min(7, dv * .3), COL[b.t], 4, { up: 1.5, size: .55, life: .8 }); if (v.ex === 'fall') v.et = 0; this.sound('thud', b.t, dv); } if (b.kind === 1 && dv > 9) { this.burst(x, y + r, 6, [170, 176, 185], 5, { up: 2 }); this.kick(.14); this.sound('stone', dv); } }
      const st = Math.min(1 / 30, dt); for (let q = 0; q < 2; q++) { const hh = st / 2; v.sv += (-430 * v.sq - 13 * v.sv) * hh; v.sq += v.sv * hh; v.wv += (-620 * v.w3 - 12 * v.wv) * hh; v.w3 += v.wv * hh; } v.sq = clamp(v.sq, -.30, .30); v.w3 = clamp(v.w3, -.07, .07);
      let sq = v.sq * jg, ax = v.ax, ay = v.ay; if (sp > 7 && b.kind !== 1) { const q = Math.min(.15, (sp - 7) * .008); if (Math.abs(sq) < q) { sq = q; ax = b.vx / sp; ay = -b.vy / sp; } }
      const press = Math.min(.09, b.press * 1.6); v.sag += (press - v.sag) * Math.min(1, dt * 8); const br = b.kind === 1 ? 0 : Math.sin(T * 2.2 + v.ph) * .010 * (1 - hd); v.pop = Math.max(0, v.pop - dt * 3.4); r *= 1 + Math.sin(v.pop * PI) * .10; v.flash = Math.max(0, v.flash - dt * 4.2);
      // 얼굴을 스스로 바로 세운다
      let fa = -(b.a + v.fo); if (sp < 1.4 && Math.abs(b.w) < 1.2) { let d = ((-(b.a + v.fo) + PI) % TAU + TAU) % TAU - PI; const q = d * Math.min(1, dt * 4.5); v.fo += q; if (Math.abs(d) > .4 && !v.tw) { v.tw = 1; v.wv += .6; } if (Math.abs(d) < .1) v.tw = 0; }
      fa = -(b.a + v.fo) + Math.sin(T * 1.7 + v.ph) * .035 * (1 - hd);
      let m = 0; const pl = v.pl = v.pl || [], ra = b.rr * 1.05; for (let j = 0; j < n; j++) { if (j === i) continue; const o = B[j], dx = o.x - b.x, dy = o.y - b.y, rb = o.rr * 1.05, far = (ra + rb) * 1.15, d2 = dx * dx + dy * dy; if (d2 >= far * far) continue; const d = Math.sqrt(d2) || 1e-4; let pd = (d2 + ra * ra - rb * rb) / (2 * d); pd = Math.max(ra * .55, pd); const cv = (1 / rb - 1 / ra) / u; pl[m++] = dx / d; pl[m++] = -dy / d; pl[m++] = pd * u; pl[m++] = Math.abs(cv) * r < .06 ? 0 : cv; }
      if (b.y < b.rr * 1.4) { pl[m++] = 0; pl[m++] = 1; pl[m++] = Math.max(b.rr * .6, b.y) * u; pl[m++] = 0; } if (b.x < b.rr * 1.4) { pl[m++] = -1; pl[m++] = 0; pl[m++] = Math.max(b.rr * .6, b.x) * u; pl[m++] = 0; } if (b.x > W - b.rr * 1.4) { pl[m++] = 1; pl[m++] = 0; pl[m++] = Math.max(b.rr * .6, W - b.x) * u; pl[m++] = 0; }
      const Z = v.z = v.z || {}; Z.x = x; Z.y = y; Z.r = r; Z.ang = fa; Z.pn = m; Z.sq = sq + br; Z.ax = br && !sq ? 0 : ax; Z.ay = br && !sq ? 1 : ay;
      if (b.kind !== 1) this.back1(b.t, x + (v.mx || 0), y + (v.my || 0), r, fa, v.msx || 1, v.msy || 1, v, b.kind === 3 ? 'stone' : v.md || '', { wild: b.kind === 2, hat: this.skin !== 'none' && b.kind === 0, hd });
    }
    for (let i = 0; i < n; i++) {                // 팔을 먼저 모두 그린 뒤 몸통을 얹는다
      const b = B[i], v = V[i], Z = v.z, k = b.kind, sk = k === 1 ? 12 : k === 2 ? 11 : b.t, q = g.blob({ x: Z.x, y: Z.y, r: Z.r, ang: Z.ang, skin: sk - 1, planes: v.pl, pn: Z.pn, sq: Z.sq, ax: Z.ax, ay: Z.ay, st: v.sag + .02, w3: v.w3, p3: v.p3, shape: SHAPES[sk], gloss: k === 3 ? 0 : GLOSS[k === 1 ? 12 : b.t], flash: v.flash * .8, ice: k === 3 ? .15 : 0, gold: k === 2 ? .55 : (b.t === 11 ? .22 : 0), dark: k === 3 ? .55 : -v.hd });
      M.push(q); q.fa = Z.ang; q.r = Z.r; v.mx = q.cx - Z.x; v.my = q.cy - Z.y; v.msx = q.sx; v.msy = q.sy;
    }
    g.flush(); const cur = ui.aim, hx = this.X(cur), hy = this.Y(DROP_Y);
    for (let i = 0; i < n; i++) {
      const b = B[i], v = V[i], m = M[i]; v.bl -= dt; if (v.bl < 0) { v.bl = rnd(1.6, 5); v.bt = .14; } if (v.bt > 0) v.bt -= dt; if (v.et > 0) { v.et -= dt; if (v.et <= 0) v.ex = ''; }
      v.lk -= dt; if (v.lk < 0) { v.lk = rnd(.5, 2.2); const q = Math.random(); if (q < .55) { const dx = hx - m.cx, dy = hy - m.cy, d = Math.hypot(dx, dy) || 1; v.gx = dx / d; v.gy = dy / d; } else { v.gx = rnd(-1, 1); v.gy = rnd(-.6, .6); } } v.lkx = lerp(v.lkx, v.gx || 0, Math.min(1, dt * 9)); v.lky = lerp(v.lky, v.gy || 0, Math.min(1, dt * 9));
      let mood = v.ex; if (b.kind === 1 || b.kind === 3) mood = 'stone'; else if (!mood) { if (b.y + b.r * .4 > LINE - 1.1 && b.touch) mood = 'panic'; else if (b.press > .035) mood = 'squint'; else if (sim.overtime && b.t < 10) mood = 'tired'; else if (late > 5.6 && late < 6.5 && (b.id % 3 === 0)) mood = 'sleep'; }
      if (v.hd > .62) mood = 'dry'; v.md = mood; this.face(b.kind === 1 ? 12 : b.t, m.cx, m.cy, m.r, m.fa, m.sx, m.sy, v, mood, { wild: b.kind === 2, dark: b.kind === 3 ? .35 : 0, hd: v.hd, acc: this.skin !== 'none' && b.kind === 0 ? this.skin : undefined });
      if (mood === 'sleep' && Math.sin(T * 1.3 + v.ph) > .2) { const q = (T * .5 + v.ph) % 1; g.spr(R_.zzz, m.cx + m.r * (.6 + q * .4), m.cy - m.r * (.6 + q * .8), m.r * .5, m.r * .5, .2, 255, 255, 255, 255 * (1 - q)); }
    }
    if (this.V.size > n + 40) for (const [id, v] of this.V) if (T - v.seen > 2) this.V.delete(id);
  }
  lineDraw(sim, ui) {
    const g = this.g, u = this.u; let top = 0; for (const b of sim.bodies) if (b.touch) top = Math.max(top, b.y + b.r * .4); this.fill = top / sim.line; const G = this.gd; let p = clamp((this.fill - .72) / .28, 0, 1); const y = this.Y(sim.line), T = this.time, bl = sim.danger > 0 ? .6 + .4 * Math.sin(T * 16) : 1; if (sim.mode === 'sos' && !sim.one) p = Math.max(p, .85); if (G) p = Math.max(p, G.line > 0 ? .7 + .3 * Math.sin(T * 9) : G.nov ? [.72, .85, 1, 1][G.st] : [.5, .7, 1, 1][G.st]); if (p <= 0.01) return;
    if (G) { g.spr(this.r.px, this.X(5), y, W * u, .20 * u, 0, 70, 6, 4, 150 * p); for (let i = 0; i < 16; i++) g.spr(this.r.dash, this.X((i + .5) * W / 16), y, .40 * u, .66 * u, PI / 2, 255, 86, 72, 255 * p * bl); }
    else for (let i = 0; i < 20; i++) g.spr(this.r.dash, this.X((i + .5) * W / 20), y, .30 * u, .52 * u, PI / 2, 255, 70, 60, 255 * p * bl * .95); g.spr(this.r.lineglow, this.X(5), y, W * u, 1.1 * u, 0, 255, 50, 40, 150 * p * bl, 1);
    if (G && !this.petr) { const long = G.nov || G.line > 0, r = this.t.get(long ? '이 선을 넘으면 굳어요' : '굳는 선', ST.lbl), z = (G.line > 0 ? 1.12 + .08 * Math.sin(T * 9) : long ? .82 : .66) * u, w = z * r.pw / r.ph; g.spr(r, this.X(W) - w / 2 - .1 * u, y - z * .52, w, z, 0, 255, 255, 255, 255 * Math.min(1, p * 1.5)); }
    if (sim.danger > 0) { const q = clamp(sim.danger / sim.s.grace, 0, 1); g.spr(this.r.px, this.X(0) + W * u * (1 - q) / 2, y, W * u * (1 - q), .14 * u, 0, 255, 230, 90, 255); }
  }
  holdDraw(sim, dt, ui) {
    const g = this.g, u = this.u, R_ = this.r; if (sim.over || sim.state !== 'play' || (sim.one && sim.one.fly)) return; const c = sim.cur, wild = c === 13, t = wild ? 3 : c, r = R[t], fx = this.finger(dt), x = clamp(fx === null ? ui.aim : fx, r + .01, W - r - .01), T = this.time; this.hx = this.hx === undefined ? x : lerp(this.hx, x, Math.min(1, dt * 26)); const px = this.X(this.hx), py = this.Y(DROP_Y) - .1 * u;
    let ly = r, hit = null; for (const b of sim.bodies) { const dx = b.x - x, rs = b.rr + r; if (Math.abs(dx) < rs) { const yy = b.y + Math.sqrt(rs * rs - dx * dx); if (yy > ly) { ly = yy; hit = b; } } }
    const same = hit && hit.kind === 0 && (hit.t === t || wild) && (!this.gd || hit.touch); const n = Math.floor((DROP_Y - ly) / .62), re = sim.cool <= 0;
    for (let i = 1; i < n; i++) { const yy = DROP_Y - r - .1 - i * .62 - ((T * 1.4) % 1) * .62; if (yy < ly) break; g.spr(R_.dot, this.X(x), this.Y(yy), .15 * u, .15 * u, 0, 255, same ? 226 : 255, same ? 90 : 255, re ? 190 : 80); }
    if (re) g.spr(R_.ring, this.X(x), this.Y(ly), r * u * 2.3, r * u * 2.3, 0, 255, same ? 214 : 255, same ? 60 : 255, same ? 230 : 95, .4);
    if (same) { const q = 1 + Math.sin(T * 9) * .05; g.spr(R_.ring, this.X(hit.x), this.Y(hit.y), hit.rr * u * 2.75 * q, hit.rr * u * 2.75 * q, 0, 255, 214, 60, 220, .7); }
    if (same && re && this.gd) this.preview(sim, hit, wild ? hit.t : t, x, ly + r);
    this.hv = lerp(this.hv || 0, (x - (this.ho || x)) / Math.max(dt, .008), .2); this.ho = x; const pop = clamp(1 - sim.cool / .38, 0, 1), sc = back(pop) * (1 + Math.sin(T * 3) * .02); if (sc > .02) this.piece(t, px, py + (1 - pop) * -.6 * u, r * u * 1.05 * Math.max(.05, sc), clamp(-this.hv * .02, -.4, .4), '', { wild, sq: Math.sin(T * 6) * .015 });
    // 장갑 낀 집게 대신 김 오르는 방울
    g.spr(R_.glow, px, py, r * u * 4, r * u * 4, 0, 255, 246, 220, 60, 1);
  }
  // 여기 놓으면 누가 되고, 그 기술이 어느 업무에 닿는지 미리 보여 준다
  preview(sim, hit, t, x, top) {
    const g = this.g, u = this.u, R_ = this.r, T = this.time, nt = Math.min(11, t + (sim.s.skip ? 2 : 1)), k = .5 + .5 * Math.sin(T * 7); let bx = this.X(x), by = this.Y(top + 1.15); if (top + 2.3 > DROP_Y - .9) { bx = this.X(x > W / 2 ? x - 2.7 : x + 2.7); by = this.Y(DROP_Y); }
    g.spr(R_.glow, bx, by, 4.4 * u, 4.4 * u, 0, 255, 220, 110, 120, .8); g.spr(R_.dot, bx, by, 2.3 * u, 2.3 * u, 0, 255, 250, 236, 240); g.spr(R_.ring, bx, by, 2.75 * u, 2.75 * u, 0, 255, 190, 40, 255, .1); this.piece(nt, bx, by - .02 * u, .74 * u, 0, 'happy'); g.flush(); const n = this.t.get(NAMES[nt], ST.lbl), z = .74 * u; g.spr(n, bx, by + 1.12 * u, z * n.pw / n.ph, z, 0, 255, 255, 255, 255);
    for (const id of this.gd.hits(sim, nt, hit.x)) { const f = this.F.get(id); if (!f || f.die) continue; const S = (f.w * (f.boss ? 2.6 : 3.4) + k * .25) * u; g.spr(R_.ring, f.x, f.y, S, S, 0, 255, 222, 70, 235, .5); }
  }
  // 다음 박자에 떨어질 업무: 그 줄을 붉게 비추고 돌떡이 놓일 자리를 미리 보여 준다
  landDraw(sim) {
    const g = this.g, u = this.u, R_ = this.r, T = this.time; let n = 0; const full = sim.bodies.reduce((a, b) => a + (b.kind === 1), 0) >= sim.stoneCap;
    for (const q of this.gd.near) {
      const v = this.F.get(q.id); if (!v || v.die) continue; if (q.n > 1) { g.spr(R_.arrow, v.x, v.y + (1.35 + .14 * Math.sin(T * 8)) * u, .62 * u, .62 * u, PI, 255, 176, 40, 235); continue; } if (n++ > 2) continue;
      const x = v.x; let ly = .8; for (const b of sim.bodies) { const dx = b.x - q.x, rs = b.rr + .8; if (Math.abs(dx) < rs) ly = Math.max(ly, b.y + Math.sqrt(rs * rs - dx * dx)); }
      const y0 = v.y + .8 * u, y1 = this.Y(Math.min(ly, H + .4)), w = 1.05 * u, a = 105 + 60 * Math.sin(T * 9); if (y1 > y0) { g.quad(R_.beam, [x - w, y0, x - w, y1, x + w, y1, x + w, y0], 255, 40, 34, a, .2); g.quad(R_.beam, [x - w, y0, x - w, y1, x + w, y1, x + w, y0], 255, 90, 60, a * .8, .6); }
      for (let i = 0; i < 3; i++) { const k = (T * 1.3 + i / 3) % 1; g.spr(R_.arrow, x, lerp(y0, y1, k), .66 * u, .66 * u, PI, 255, 244, 230, 235 * Math.sin(k * PI)); }
      if (full) continue; const m = q.k > 1 ? [-.7, .7] : [0]; for (const d of m) { const z = 2.35 * u * (1 + .05 * Math.sin(T * 9)); g.spr(R_.ring, x + d * u, this.Y(ly), z, z, 0, 255, 70, 56, 240, .3); this.piece(12, x + d * u, this.Y(ly), .74 * u, 0, 'stone', { alpha: .5 }); } g.flush(); if (!this.gd.tip || Math.abs(this.gd.tip.x - q.x) > 1.8) { const r = this.t.get('돌떡 떨어져요', ST.lbl), z = .84 * u, w = z * r.pw / r.ph; g.spr(r, clamp(x, w / 2 + 3, this.w - w / 2 - 3), this.Y(ly) - 1.55 * u, w, z, 0, 255, 255, 255, 255); }
    }
  }
  // 떨어지기까지 남은 초(업무 그림 위에)
  landNum() { for (const q of this.gd.near) { const v = this.F.get(q.id); if (q.n > 1 || !v || v.die) continue; const c = this.t.get(Math.max(1, Math.ceil(q.t)) + '초', ST.warn), z = (1.42 + .12 * Math.sin(this.time * 9)) * this.u, w = z * c.pw / c.ph; this.g.spr(c, clamp(v.x + v.w * this.u * 1.05, w * .5 + 2, this.w - w * .5 - 2), v.y - v.w * this.u * .85, w, z, 0, 255, 255, 255, 255); } }
  // 손가락 시범: 든 떡이 손가락을 따라 움직인다(직접 만지면 바로 사라진다)
  finger(dt) { const f = this.gd && this.gd.fin; if (!f) return null; f.t += dt; const t = f.t; if (t < 0) return null; const c = t % 2.3, k = clamp((c - .35) / .85, 0, 1), e = k * k * (3 - 2 * k); f.c = c; f.x = lerp(f.x0, f.x1, e); return f.x; }
  guideDraw(sim, dt) {
    const g = this.g, u = this.u, R_ = this.r, T = this.time, G = this.gd;
    if (this.petr) { if (this.culp && this.petr.t < 2.2) { const k = .5 + .5 * Math.sin(T * 9); let y = 1e9, x = 0; for (const id of this.culp) { const v = this.V.get(id); if (!v || !v.z) continue; const z = v.z.r * (2.9 + k * .2); g.spr(R_.ring, v.z.x, v.z.y, z, z, 0, 255, 60, 50, 255, .3); if (v.z.y - v.z.r < y) { y = v.z.y - v.z.r; x = v.z.x; } } if (y < 1e9) { const r = this.t.get('이 떡이 선을 넘었어요', ST.lbl), z = 1.02 * u, w = z * r.pw / r.ph; g.spr(r, clamp(x, w / 2 + 6, this.w - w / 2 - 6), y - .9 * u, w, z, 0, 255, 255, 255, 255); } } return; }
    if (G.over) for (const b of sim.bodies) if (b.top > .2) { const v = this.V.get(b.id); if (v && v.z) { const z = v.z.r * (2.8 + .25 * Math.sin(T * 12)); g.spr(R_.ring, v.z.x, v.z.y, z, z, 0, 255, 50, 40, 255, .3); } }
    if (G.tip) { const v = this.V.get(G.tip.id), Z = v && v.z; if (Z) { const k = Math.sin(T * 8), z = Z.r * (2.75 + .12 * k); g.spr(R_.ring, Z.x, Z.y, z, z, 0, 255, 220, 60, 255, .5); g.spr(R_.arrow, Z.x, Z.y - Z.r - (1.0 + .22 * k) * u, 1.25 * u, 1.25 * u, PI, 120, 50, 10, 200); g.spr(R_.arrow, Z.x, Z.y - Z.r - (1.05 + .22 * k) * u, 1.05 * u, 1.05 * u, PI, 255, 220, 60, 255); if (G.tip.idle) { const r = this.t.get('여기에!', ST.nep), h = 1.15 * u; g.spr(r, Z.x, Z.y - Z.r - (2.2 + .22 * k) * u, h * r.pw / r.ph, h, 0, 255, 255, 255, 255); } } }
    const f = G.fin; if (f && f.t >= 0 && !sim.over) { const c = f.c, a = clamp(c / .2, 0, 1) * clamp((2.05 - c) / .25, 0, 1), up = clamp((c - 1.3) / .2, 0, 1), S = (2.7 + up * .5) * u, q = R_.hand; g.spr(q, this.X(f.x) + .35 * u, this.Y(DROP_Y) + (2.2 - up * .25) * u, S, S * q.ph / q.pw, -.12, 255, 255, 255, 255 * a); if (c < 1.3) g.spr(R_.ring, this.X(f.x), this.Y(DROP_Y) + 1.2 * u, 1.5 * u, 1.5 * u, 0, 255, 255, 255, 200 * a, .4); }
  }
  // 보스가 들고 있는 것: 돌떡 · 업무 · 반려 도장
  held(f, x, y, z, a) { const D = TS.BOSSES[f.type], k = D && D.act, g = this.g; g.flush(); if (!k) { this.piece(12, x, y, z, a, 'stone'); g.flush(); return; } const q = this.r[k === 'stamp' ? 'F_reject' : 'F_' + k]; if (q) g.spr(q, x, y, z * 3.2, z * 3.2, a); }
  foesDraw(sim, dt, top) {
    const g = this.g, u = this.u, R_ = this.r, T = this.time; if (!top) { if (sim) for (const f of sim.foes) { const v = this.F.get(f.id); if (!v) continue; v.tx = this.X(f.x); v.ty = this.rowY(f.row); v.hp = Math.max(0, f.hp / f.max); v.stun = f.stun; v.guard = f.guarded; v.burn = f.burnT > 0; if (v.row !== f.row) { v.row = f.row; v.hop = 0; v.ox = v.x; v.oy = v.y; } } return; }
    const L = [...this.F.values()].sort((a, b) => a.y - b.y), AIM = [];
    for (const v of L) {
      v.in = Math.min(1, v.in + dt * 2.2); if (v.die) { v.die += dt * 4.5; if (v.die >= 1) { this.F.delete(v.id); continue; } }
      if (v.hop < 1) { v.hop = Math.min(1, v.hop + dt * 4.2); const q = ease(v.hop); v.x = lerp(v.ox === undefined ? v.x : v.ox, v.tx, q); v.y = lerp(v.oy === undefined ? v.y : v.oy, v.ty, q) - Math.sin(q * PI) * .55 * u; if (v.hop >= 1) { v.sq = .20; v.sv = 0; this.p({ x: v.x, y: v.y + v.w * u * .8, vx: 0, vy: 0, l: .4, s: v.w * u, ds: 2.2, c: [255, 255, 255], k: 'steam', a: .5 }); } } else { v.x = lerp(v.x, v.tx, Math.min(1, dt * 7)); v.y = lerp(v.y, v.ty, Math.min(1, dt * 7)); }
      const hh = Math.min(dt, 1 / 30); v.sv += (-300 * v.sq - 11 * v.sv) * hh; v.sq += v.sv * hh; v.px *= Math.exp(-dt * 14); v.flash = Math.max(0, v.flash - dt * 7); v.hs = lerp(v.hs, v.hp, Math.min(1, dt * 6));
      const q = R_['F_' + v.type]; if (!q) continue; const bs = v.boss ? 3.0 : 2.6, S = v.w * u * (v.boss ? 2.9 : 4.1) * back(clamp(v.in, 0, 1)) * (v.die ? 1 + v.die * .5 : 1), bob = v.stun ? 0 : Math.sin(T * 3 + v.ph) * .05 * u * (v.boss ? 2.4 : 1), tl = (v.type === 'phone' || v.type === 'alarm') && !v.stun ? Math.sin(T * 34) * .06 * (Math.sin(T * 3 + v.ph) > 0 ? 1 : 0) : Math.sin(T * 2 + v.ph) * .05, a = v.die ? 255 * (1 - v.die) : 255; const beat = 1 + this.beatP * .05;
      const low = v.ty > lerp(this.y0, this.y7, .32) && !v.boss && !v.die; if (low) g.spr(R_.glow, v.x, v.y, S * 1.25, S * 1.25, 0, 255, 60, 40, 120 + 80 * Math.sin(T * 10), 1);
      g.spr(R_.shadow, v.x + .12 * u, v.y + S * .30, S * .72, S * .26, 0, 20, 10, 30, 90 * (a / 255));
      g.spr(q, v.x + v.px, v.y + bob, S * (1 + v.sq) * beat, S * (1 - v.sq) * beat, tl, v.stun ? 190 : 255, v.stun ? 225 : 255, 255, a, 0, clamp(v.flash, 0, 1) * .85, 0, .5, .5);
      if (v.aim && !v.die) AIM.push([v, S]);
      if (v.guard) g.spr(R_.ring, v.x, v.y, S * 1.05, S * 1.05, 0, 120, 210, 255, 200, .6); if (v.burn && Math.random() < .4) this.p({ x: v.x + rnd(-.4, .4) * S, y: v.y + rnd(-.2, .3) * S, vx: 0, vy: -3 * u, l: .4, s: .5 * u, ds: -1.4, c: [255, 140, 40], k: 'soft', add: .9 });
      if (v.stun && !v.die) for (let i = 0; i < 3; i++) { const aa = T * 4 + i * 2.1; g.spr(R_.star5, v.x + Math.cos(aa) * S * .3, v.y - S * .38 + Math.sin(aa) * S * .07, .38 * u, .38 * u, aa, 255, 226, 90, 255); }
      if (!v.die && (v.hp < 1 || v.boss)) { const bw = v.boss ? 6.4 * u : v.w * u * 1.9, bh = v.boss ? .42 * u : .20 * u, bx = v.boss ? this.w / 2 : v.x, by = v.boss ? this.top + .30 * u : v.y - S * .36; this.bar(bx, by, bw, bh, v.hs, v.hp, v.boss ? [255, 72, 72] : v.hp > .5 ? [96, 214, 110] : v.hp > .25 ? [255, 190, 50] : [255, 80, 70]); if (v.boss && sim) { const D = TS.BOSSES[v.type]; const tx = this.t.get(D.name, ST.boss); g.spr(tx, bx, by - .02 * u, tx.pw / tx.ph * .62 * u, .62 * u); } }
    }
    for (const [v, S] of AIM) { v.aimT += dt; const k = clamp(v.aimT / v.aimD, 0, 1), z = .88 * u, sx = v.x, sy = v.y + S * .10 + S * .24 * back(Math.min(1, v.aimT / .28)) + Math.sin(T * 26) * .06 * u * k; v.hx = sx; v.hy = sy; g.spr(R_.glow, sx, sy, z * 5.4, z * 5.4, 0, 255, 74, 40, 150 + 90 * Math.sin(T * 12), 1); this.held(v, sx, sy, z, Math.sin(T * 18) * .13); const rr = z * (6.4 - 3.7 * k); g.spr(R_.ring, sx, sy, rr, rr, 0, 255, k > .6 ? 110 : 226, k > .6 ? 60 : 90, 240, .55); const m = this.t.get('!', ST.warn); g.spr(m, sx + z * 1.35, sy - z * .95, m.pw / m.ph * 1.5 * u, 1.5 * u, Math.sin(T * 14) * .12); }   // 보스가 든 돌떡은 다른 업무에 가리지 않게 맨 나중에 그린다
  }
  bar(x, y, w, h, s, v, c) { const g = this.g, p = this.r.pill, q = h * .28; const seg = (x0, w0, h0, C, A = 255) => { if (w0 < h0 * .4) return; const cap = { k: p.k, x: p.x, y: p.y, w: p.w * .3, h: p.h }, mid = { k: p.k, x: p.x + p.w * .4, y: p.y, w: p.w * .2, h: p.h }, cp2 = { k: p.k, x: p.x + p.w * .7, y: p.y, w: p.w * .3, h: p.h }; const cw = Math.min(h0 * .6, w0 / 2); g.spr(cap, x0 + cw / 2, y, cw, h0, 0, C[0], C[1], C[2], A); g.spr(mid, x0 + w0 / 2, y, w0 - cw * 2 + 1, h0, 0, C[0], C[1], C[2], A); g.spr(cp2, x0 + w0 - cw / 2, y, cw, h0, 0, C[0], C[1], C[2], A); }; seg(x - w / 2 - q, w + q * 2, h + q * 2, [48, 20, 16], 235); seg(x - w / 2, w * s, h, [255, 244, 220]); seg(x - w / 2, w * v, h, c); }
  shots(dt) {
    const g = this.g, u = this.u, R_ = this.r, S = this.S;
    for (let i = S.length - 1; i >= 0; i--) {
      const s = S[i]; s.t += dt; const q = clamp(s.t / s.l, 0, 1);
      if (s.k === 'rainbow') { const cs = [[255, 90, 90], [255, 170, 60], [255, 236, 90], [110, 224, 120], [90, 170, 255], [190, 120, 255]], a = Math.sin(q * PI), y1 = this.top - u; for (let k = 0; k < 6; k++) { const ww = u * .62, x = s.x0 + (k - 2.5) * ww * (1 + q * .8); g.quad(R_.beam, [x - ww * .9, s.y0, x + ww * .9, s.y0, x * 1 + ww * 1.7 + (k - 2.5) * u * .6, y1, x - ww * 1.7 + (k - 2.5) * u * .6, y1], ...cs[k], 235 * a, .55); } g.spr(R_.glow, s.x0, s.y0, 7 * u * a, 7 * u * a, 0, 255, 255, 255, 220 * a, 1); if (q >= 1) S.splice(i, 1); continue; }
      if (s.k === 'link') { const f = s.f, dx = f.x - s.x0, dy = f.y - s.y0, d = Math.hypot(dx, dy) || 1, k = clamp(s.t / .16, 0, 1), a = q < .5 ? 1 : (1 - q) * 2, w = s.w * u * (1 + .5 * (1 - q)), nx = -dy / d * w, ny = dx / d * w, x1 = lerp(s.x0, f.x, k), y1 = lerp(s.y0, f.y, k), c = s.c; for (const [m, C, A] of [[1.9, c, 130], [.8, [255, 255, 240], 230]]) g.quad(R_.beam, [s.x0 - nx * m, s.y0 - ny * m, x1 - nx * m, y1 - ny * m, x1 + nx * m, y1 + ny * m, s.x0 + nx * m, s.y0 + ny * m], C[0], C[1], C[2], A * a, .6); if (q >= 1) S.splice(i, 1); continue; }
      if (s.k === 'back') { const f = s.f, S1 = f.w * u * 2.9, hx = f.x, hy = f.y + S1 * .34; if (q < .42) { const e = q / .42, x = lerp(s.x0, hx, e), y = lerp(s.y0, hy, e * e), a = Math.atan2(hy - s.y0, hx - s.x0) + PI / 2; g.spr(R_.trail, x, y, 1.0 * u, 5.4 * u, a, 255, 236, 130, 235, .6, 0, 0, .5, 0); g.spr(R_.glow, x, y, 3.6 * u, 3.6 * u, 0, 255, 226, 110, 235, 1); this.held(f, hx, hy, .88 * u, 0); } else { if (!s.b) { s.b = 1; this.ring(hx, hy, 2.6 * u, [255, 240, 170]); this.kick(.3); } const e = (q - .42) / .58, y = lerp(hy, f.y - S1 * .10, e * e); this.held(f, hx, y, .88 * u * (1 + e * .25), e * 7); } if (q >= 1) { const y = f.y; f.sq = .34; f.sv = -2; f.px = rnd(-1, 1) * .3 * u; this.burst(hx, y, 22, [178, 184, 192], 13, { up: 5, size: 1.15 }); this.puff(hx, y, 5, [255, 255, 255], 1.2, .6); this.ring(hx, y, 3.4 * u, [255, 214, 80]); for (let j = 0; j < 9; j++) { const a = rnd(TAU), vv = rnd(6, 14) * u; this.p({ x: hx, y, vx: Math.cos(a) * vv, vy: Math.sin(a) * vv, l: rnd(.4, .8), s: rnd(.4, .7) * u, c: [255, 226, 90], k: 'star5', add: .4, dr: 2.2, r: rnd(TAU), vr: rnd(-8, 8) }); } this.text('되받아치기!', ST.combo, this.w / 2, f.y + S1 * .66, { z: .92, l: 1.15, vy: -.5 * u }); this.kick(.42); S.splice(i, 1); } continue; }
      if (s.k === 'suck') { const e = q * q, dx = s.x1 - s.x0, dy = s.y1 - s.y0, d = Math.hypot(dx, dy) || 1, w = Math.sin(q * PI) * s.sw, x = lerp(s.x0, s.x1, e) - dy / d * w, y = lerp(s.y0, s.y1, e) + dx / d * w, z = s.r * 2.1 * (1 - e * .75), c = s.c; g.spr(R_.glow, x, y, z * 2.2, z * 2.2, 0, 255, 220, 110, 200, 1); g.spr(R_.dot, x, y, z, z * (1 + q * .5), Math.atan2(dy, dx) + PI / 2, c[0], c[1], c[2], 255); g.spr(R_.trail, x, y, z * .8, z * 2.6, Math.atan2(dy, dx) + PI / 2, 255, 226, 130, 150, .7, 0, 0, .5, 0); if (q >= 1) { this.burst(s.x1, s.y1, 4, c, 6, { size: .7, life: .6 }); S.splice(i, 1); } continue; }
      if (s.k === 'stamp') { let f = null; for (const o of this.F.values()) if (!o.die && (!f || o.hp * o.w > f.hp * f.w)) f = o; if (f && !s.f) s.f = f; const x = s.f ? s.f.x : this.w / 2, y = s.f ? s.f.y : this.y7 + 2 * u, k = q < .55 ? ease(q / .55) : 1, S0 = lerp(9, 4.4, k) * u, a = q > .8 ? (1 - q) * 5 : 1; if (R_.i_stampmark) g.spr(R_.i_stampmark, x, y, S0, S0, -.2, 255, 255, 255, 255 * a * Math.min(1, q * 5)); if (q >= .55 && !s.b) { s.b = 1; this.kick(.45); this.ring(x, y, 3 * u, [255, 80, 70]); this.burst(x, y, 16, [220, 40, 50], 12); } if (q >= 1) S.splice(i, 1); continue; }
      const f = s.f, tx = f.x, ty = f.y, e = q, x = lerp(s.x0, tx, e) + Math.sin(q * PI) * s.sw, y = lerp(s.y0, ty, e) - Math.sin(q * PI) * u * .6, dx = x - (s.lx === undefined ? s.x0 : s.lx), dy = y - (s.ly === undefined ? s.y0 : s.ly), a = Math.atan2(dy, dx) + PI / 2; s.lx = x; s.ly = y; const z = s.s * u;
      const c = s.c || { bean: [255, 206, 70], powder: [236, 190, 110], needle: [150, 230, 90], sticky: [255, 250, 244], redbean: [190, 70, 70] }[s.k] || [255, 230, 150], dim = this.gd && s.k === 'work' ? .5 : 1; g.spr(R_.trail, x, y, z * 1.1, z * 5.5, a, c[0], c[1], c[2], 170 * dim, .5, 0, 0, .5, 0); if (s.k === 'needle') g.spr(R_.needle, x, y, z * 1.1, z * 4, a); else { g.spr(R_.glow, x, y, z * 4.4, z * 4.4, 0, c[0], c[1], c[2], 170 * dim, 1); g.spr(R_[s.k === 'bean' || s.k === 'gold' ? 'bean' : 'dot'], x, y, z * 1.5, z * 1.5, s.t * 9, c[0], c[1], c[2], 255); }
      if (s.k === 'powder' && !this.low) this.p({ x, y, vx: rnd(-2, 2) * u, vy: rnd(-2, 2) * u, l: .35, s: .5 * u, c, k: 'steam', a: .6 }); if (q >= 1) S.splice(i, 1);
    }
  }
  pd(q) { const k = q.t / q.l, a = q.a * (k < .12 ? k / .12 : 1 - (k - .12) / .88), r = this.r[q.k], s = q.s * (1 + q.ds * k); if (s > 0) this.g.spr(r, q.x, q.y, s, s * (q.flip ? Math.abs(Math.cos(q.t * 9 + q.r)) * r.ph / r.pw : r.ph / r.pw), q.r, q.c[0], q.c[1], q.c[2], a * 255, q.add); }
  partDraw(dt) {
    const P = this.P, cx = this.coinX || this.w * .8, cy = this.coinY || this.top * .6; let j = 0;
    for (let i = 0; i < P.length; i++) { const q = P[i]; q.t += dt; if (q.t >= q.l) { if (q.home) this.coinHit = 1; continue; } const d = Math.exp(-q.dr * dt); q.vx *= d; q.vy = q.vy * d + q.g * dt; if (q.home && q.t > .38) { const k = (q.t - .38) / (q.l - .38), e = k * k; q.sx = q.sx || q.x; q.sy = q.sy || q.y; q.x = lerp(q.sx, q.hx || cx, e); q.y = lerp(q.sy, q.hy || cy, e); } else { q.x += q.vx * dt; q.y += q.vy * dt; } q.r += q.vr * dt; P[j++] = q; if (!q.back) this.pd(q); }
    P.length = j;
  }
  textDraw(dt) { const T = this.T, g = this.g, u = this.u; let j = 0; for (const q of T) { q.t += dt; if (q.t >= q.l || !q.s) continue; q.x += (q.vx || 0) * dt; q.y += q.vy * dt; q.vy += (q.g || 0) * dt; q.vy *= Math.exp(-dt * 1.5); let qx = q.x, qy = q.y; if (q.f !== undefined) { const z = this.F.get(q.f); if (!z || !z.aim) { q.t = q.l; continue; } qx = z.hx === undefined ? z.x : z.hx; qy = (z.hy === undefined ? z.y : z.hy) + 1.75 * u; } if (q.side) { const z = this.V.get(q.id); if (z && z.z && z.z.r) { q.ax = z.z.x; q.ay = z.z.y + q.side * z.z.r; } qx += q.ax; qy += q.ay; } const r = this.t.get(q.s, q.st), k = q.t / q.l, s = (q.pop ? back(Math.min(1, q.t / .20)) : 1) * q.z * u / 46, x = clamp(qx, r.pw * s / 2 + 4, this.w - r.pw * s / 2 - 4), yy = Math.min(q.top ? Math.max(qy, this.top + r.ph * s * .5 + 30 * this.d) : qy, this.fy - r.ph * s * .5); const al = 255 * (k > .7 ? (1 - k) / .3 : 1); g.spr(r, x, yy, r.pw * s, r.ph * s, 0, 255, 255, 255, al); if (q.sub && q.t > .10) { const p = this.t.get(q.sub, ST.pow), z = back(Math.min(1, (q.t - .10) / .18)) * q.z * .92 * u / 46, y2 = yy + r.ph * s * .60 + p.ph * z * .5 > this.fy ? yy - r.ph * s * .60 : yy + r.ph * s * .60; g.spr(p, clamp(x, p.pw * z / 2 + 4, this.w - p.pw * z / 2 - 4), y2, p.pw * z, p.ph * z, 0, 255, 255, 255, al); } T[j++] = q; } T.length = j; }
  overlay(sim, dt) {
    const g = this.g, w = this.w, h = this.h, u = this.u, R_ = this.r; const G = this.gd, dv = sim && sim.danger > 0 ? (G ? .26 + .30 * this.beatH : .5 + .3 * Math.sin(this.time * 12)) : 0, vv = Math.max(this.vign * .7, dv); if (vv > .01) { for (const [x, y, a, b] of [[0, h / 2, w * .7, h * 1.5], [w, h / 2, w * .7, h * 1.5], [w / 2, h, w * 1.6, h * .35]]) g.spr(R_.glow, x, y, a, b, 0, 255, 30, 30, 150 * vv, .55); }
    if (G && G.st && sim && !sim.over) { const h = this.beatH * this.beatH, [r, gr, b, a] = G.st === 1 ? [255, 160, 40, 74] : [255, 36, 28, 96 + 159 * h]; for (const x of [-.35, W + .35]) g.spr(R_.glow, this.X(x), this.Y(H * .5), (2.6 + h) * u, H * 1.5 * u, 0, r, gr, b, a, .55); }
    if (this.sun > .01) g.spr(R_.glow, w * .5, this.top, w * 2.1, h * .9, 0, 255, 238, 170, 190 * Math.min(1, this.sun * 1.6), .9);
    if (sim && sim.magT > 0) g.spr(R_.glow, w / 2, this.Y(H / 2), w * 1.5, H * 1.6 * u, 0, 255, 150, 220, 46 + 20 * Math.sin(this.time * 8), 1); if (sim && sim.luckT > 0) g.spr(R_.glow, w / 2, this.Y(H / 2), w * 1.5, H * 1.6 * u, 0, 255, 215, 90, 60 + 24 * Math.sin(this.time * 8), 1);
    if (this.stampFx) { const s = this.stampFx; s.t += dt; const q = s.t / .5, k = q < .35 ? ease(q / .35) : 1; if (R_.i_stamp) g.spr(R_.i_stamp, s.x, s.y - (1 - k) * 7 * u - (q > .35 ? ease((q - .35) / .65) * 4 * u : 0) - 1.2 * u, 3.6 * u, 3.6 * u, 0, 255, 255, 255, 255 * (q > .7 ? (1 - q) / .3 : 1)); if (q >= 1) this.stampFx = null; }
    if (this.big) {
      const b = this.big; b.t += dt; const q = b.t / b.l; if (q >= 1) this.big = null; else {
        const a = q > .78 ? (1 - q) / .22 : Math.min(1, b.t / .08), cx = w / 2, cy = this.Y(H * .80); g.spr(R_.px, w / 2, h / 2, w, h, 0, 30, 8, 0, 95 * a); g.spr(R_.rays, cx, cy, w * 2.3, w * 2.3, b.t * 1.1, b.c[0], b.c[1], b.c[2], 210 * a, .8); g.spr(R_.rays, cx, cy, w * 1.9, w * 1.9, -b.t * .8, 255, 255, 230, 120 * a, .8); g.spr(R_.glow, cx, cy, w * 1.4, w * 1.1, 0, 255, 230, 150, 230 * a, 1);
        const r = this.t.get(b.s, ST.jack), k = elastic(Math.min(1, b.t / .75)), W0 = Math.min(w * .95, w * .80 * Math.max(.05, k) * (1 + Math.sin(b.t * 22) * .012)), sh = b.t < .5 ? Math.sin(b.t * 90) * (0.5 - b.t) * 16 * this.d : 0; g.spr(r, cx + sh, cy, W0, W0 * r.ph / r.pw, Math.sin(b.t * 9) * .025, 255, 255, 255, 255 * a); if (b.sub && b.t > .18) { const r2 = this.t.get(b.sub, ST.jack2), k2 = back(Math.min(1, (b.t - .18) / .22)), h2 = u * 1.35 * k2; g.spr(r2, cx, cy + W0 * r.ph / r.pw * .5 + u * .55, h2 * r2.pw / r2.ph, h2, 0, 255, 255, 255, 255 * a); }
      }
    }
    if (this.bossIn) { const b = this.bossIn; b.t += dt; const q = b.t / 1.9; if (q >= 1) this.bossIn = null; else { const a = Math.min(1, b.t / .15) * (q > .85 ? (1 - q) / .15 : 1), cy = h * .40, D = TS.BOSSES[b.type]; g.spr(R_.px, w / 2, cy, w * 1.1, 5.2 * u * a, 0, 36, 8, 14, 225 * a); for (const s of [-1, 1]) for (let i = 0; i < 16; i++) g.spr(R_.px, ((i * .13 + this.time * .22 * s) % 1.1 - .03) * w, cy + s * 2.45 * u * a, w * .055, .34 * u, -.6, 255, 206, 50, 255 * a); const x0 = w * .205, ic = R_['F_' + b.type]; if (ic) g.spr(ic, lerp(-w * .3, x0, back(Math.min(1, b.t / .35))), cy - .1 * u, 5.6 * u, 5.6 * u, Math.sin(this.time * 9) * .04, 255, 255, 255, 255 * a); const n = this.t.get(D.name, ST.boss), k = back(clamp((b.t - .12) / .3, 0, 1)), wm = w * .53, hh = Math.min(1.5 * u, wm * n.ph / n.pw); g.spr(n, lerp(w * 1.5, w * .705, k), cy - .55 * u, hh * n.pw / n.ph, hh, 0, 255, 255, 255, 255 * a); const m = this.t.get('“' + D.say + '”', ST.tag), hm = Math.min(.92 * u, wm * m.ph / m.pw); g.spr(m, lerp(w * 1.5, w * .705, k), cy + .95 * u, hm * m.pw / m.ph, hm, 0, 255, 240, 200, 255 * a); } }
    if (this.heroFx) { const b = this.heroFx; b.t += dt; const q = b.t / 1.15; if (q >= 1) this.heroFx = null; else { const a = Math.min(1, b.t / .1) * (q > .8 ? (1 - q) / .2 : 1), Hh = TS.HEROES[b.id], cy = h * .46; g.spr(R_.px, w / 2, cy, w * 1.2, 4.6 * u * a, -.07, 255, 205, 60, 235 * a); g.spr(R_.px, w / 2, cy, w * 1.2, 4.0 * u * a, -.07, 214, 48, 46, 245 * a); const r = 2.2 * u, x = lerp(-r, w * .23, back(Math.min(1, b.t / .28))); g.flush(); if (a > .3) this.piece(Hh.tier, x, cy - .1 * u, r, -.08, 'yell'); const n = this.t.get(Hh.skill + '!', ST.boss), hh = Math.min(1.55 * u, w * .56 * n.ph / n.pw); g.spr(n, lerp(w * 1.4, w * .66, back(clamp((b.t - .08) / .26, 0, 1))), cy, hh * n.pw / n.ph, hh, -.07, 255, 255, 255, 255 * a); } }
    if (this.flash > .01) g.spr(R_.px, w / 2, h / 2, w, h, 0, this.flashC[0], this.flashC[1], this.flashC[2], 200 * Math.min(1, this.flash), .3);
  }
}
root.Stage = Stage; root.STAGE = { FACE, ACC, COL, GLOSS, skyAt };
})(self);

// 굳기 전에 퇴근 — 소리: 음악 두 겹(평소·긴박), 효과음, 목소리
(function (root) {
'use strict';
const A = { on: true, mus: true, ctx: null, ready: false, last: {}, buf: {}, map: null, off: 0 };
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31];          // 연쇄할수록 올라가는 우리 음계(계면조)
async function get(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.arrayBuffer(); }
A.raw = {};
// 소리는 첫 화면이 뜬 뒤에 받는다. 받는 중에 손가락이 먼저 닿으면 도착하는 대로 켠다
A.load = async function () { const map = fetch('sfx.json?v=a6dfd2f3').then(r => r.json()).then(j => { A.map = j; }).catch(() => {}); await Promise.all(['sfx', 'menu', 'play', 'hot'].map(async n => { try { const r = await get(({"sfx": "sfx.mp3?v=82812c76", "menu": "menu.mp3?v=cfc95c0d", "play": "play.mp3?v=116bf410", "hot": "hot.mp3?v=c5b9ae66"})[n]); await map; A.raw[n] = r; if (A.ctx) dec(n); } catch (e) { } })); };
function dec(n) {
  const r = A.raw[n], c = A.ctx; if (!r) return; A.raw[n] = null;
  c.decodeAudioData(r).then(b => {
    A.buf[n] = b; if (n !== 'sfx') { if (A.want && (A.want === n || (n === 'hot' && A.want === 'play'))) A.music(A.want, true); return; }
    const d = b.getChannelData(0), k = Math.min(d.length, b.sampleRate * .25); let p = 0, m = 0; for (let i = 0; i < k; i++) { const v = Math.abs(d[i]); if (v > m) { m = v; p = i; } } A.off = p / b.sampleRate - (A.map ? A.map.mark : .05) - .0004; if (Math.abs(A.off) > .12) A.off = 0; A.ready = true;
  }).catch(() => {});
}
A.hold = v => { if (A.ctx) (v ? A.ctx.suspend() : A.ctx.resume()).catch(() => {}); };   // 앱이 뒤로 가면 멈춘다
A.unlock = function () {                                                      // 첫 손가락 뒤에만 소리를 켤 수 있다
  if (A.ctx) { if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); return; }
  const C = root.AudioContext || root.webkitAudioContext; if (!C) return; const c = A.ctx = new C({ latencyHint: 'interactive' });
  const lim = c.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 8; lim.attack.value = .003; lim.release.value = .16; lim.connect(c.destination);
  A.g = c.createGain(); A.g.gain.value = .9; A.g.connect(lim); A.mg = c.createGain(); A.mg.gain.value = A.mus ? .55 : 0; A.mg.connect(lim);
  for (const n of ['sfx', 'play', 'hot', 'menu']) dec(n);
};
function trim(b, len) { return { s: Math.max(0, (b.duration - len) > .02 ? .0253 : 0), e: 0 }; }
A.music = function (n, force) {
  A.want = n; if (!A.ctx) return; if (A.cur === n && !force) return; const c = A.ctx, t = c.currentTime;
  if (A.src) { for (const s of A.src) { try { s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, .25); s.n.stop(t + 1.2); } catch (e) { } } } A.src = null; A.cur = n; if (!n) return;
  const st = t + .06, mk = (k, v) => { const b = A.buf[k]; if (!b) return null; const s = c.createBufferSource(), g = c.createGain(), L = k === 'menu' ? 19.2 : 38.4, z = trim(b, L); s.buffer = b; s.loop = true; s.loopStart = z.s; s.loopEnd = Math.min(b.duration, z.s + L); g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(v, t, .2); s.connect(g); g.connect(A.mg); s.start(st, z.s); return { n: s, g, k }; };
  A.src = (n === 'menu' ? [mk('menu', 1)] : [mk('play', 1), mk('hot', 0)]).filter(Boolean); A.t0 = st; A.hotv = 0;
};
A.hot = function (v) { if (!A.src || !A.ctx) return; if (Math.abs((A.hotv || 0) - v) < .02) return; A.hotv = v; const h = A.src.find(s => s.k === 'hot'); if (h) h.g.gain.setTargetAtTime(v * .85, A.ctx.currentTime, .4); };
A.rate = function (r) { if (!A.src) return; for (const s of A.src) s.n.playbackRate.setTargetAtTime(r, A.ctx.currentTime, .3); };
A.duck = function (v, d) { if (!A.ctx || !A.mus) return; const t = A.ctx.currentTime; A.mg.gain.cancelScheduledValues(t); A.mg.gain.setTargetAtTime(.55 * v, t, .03); A.mg.gain.setTargetAtTime(.55, t + d, .3); };
A.set = function (on, mus) { A.on = on; A.mus = mus; if (A.mg) A.mg.gain.setTargetAtTime(mus ? .55 : 0, A.ctx.currentTime, .1); };
A.sfx = function (n, o = {}) {
  if (!A.on || !A.ready || !A.map) return; const m = A.map.s[n]; if (!m) return; const c = A.ctx, t = c.currentTime, gap = o.gap === undefined ? .035 : o.gap; if (A.last[n] && t - A.last[n] < gap) return; A.last[n] = t; if ((A.voices || 0) > 26 && !o.top) return;
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = A.buf.sfx; s.playbackRate.value = o.r || 1; g.gain.value = o.v === undefined ? 1 : o.v; s.connect(g); if (c.createStereoPanner && o.p) { const p = c.createStereoPanner(); p.pan.value = Math.max(-.7, Math.min(.7, o.p)); g.connect(p); p.connect(A.g); } else g.connect(A.g);
  A.voices = (A.voices || 0) + 1; s.onended = () => A.voices--; s.start(t + (o.d || 0), Math.max(0, m[0] + A.off), m[1]);
};
// 위험할 때만 나는 심장 소리(파일 없이 만든다)
A.heart = function (v) { if (!A.on || !A.ctx || !A.g) return; const c = A.ctx, t = c.currentTime; for (const [d, f, k] of [[0, 92, 1], [.17, 74, .72]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f * 1.8, t + d); o.frequency.exponentialRampToValueAtTime(f * .8, t + d + .09); g.gain.setValueAtTime(.0001, t + d); g.gain.linearRampToValueAtTime(v * k, t + d + .012); g.gain.exponentialRampToValueAtTime(.001, t + d + .19); o.connect(g); g.connect(A.g); o.start(t + d); o.stop(t + d + .22); } };
const semi = k => Math.pow(2, k / 12);
A.ev = function (n, a, b) {                                                   // 무대에서 오는 소리 신호
  const S = A.sfx;
  switch (n) {
    case 'drop': S('drop' + Math.min(2, (a - 1) >> 1), { r: 1.15 - a * .03 }); if (Math.random() < .07) S('v_neb', { v: .55, r: .95 + Math.random() * .15, gap: 6, d: .05 }); break;
    case 'thud': S('thud', { r: 1.5 - a * .07, v: Math.min(1, b / 26), gap: .05 }); break;
    case 'merge': { const k = SCALE[Math.min(SCALE.length - 1, b - 1 + Math.floor(a / 3))]; S('squish', { r: 1.35 - a * .055, v: .9, gap: .02 }); S('gaya', { r: semi(k), v: .8, gap: .02, top: 1 }); if (b >= 3) S('gaya', { r: semi(k + 7), v: .45, d: .06, gap: .02 }); if (a >= 7) S('v_up', { v: .75, r: 1.06 - (a - 7) * .05, d: .08, gap: 2 }); break; }
    case 'jackpot': A.duck(.35, 1); S('jackpot', { top: 1 }); S('v_jack', { d: .40, v: 1.1, top: 1, gap: .5 }); break;
    case 'up': S('up', { r: 1.2 - a * .03, v: .8, gap: .08 }); break; case 'reorg': S('reorg'); break;
    case 'hit': S('hit', { r: .85 + Math.random() * .35, v: Math.min(1, .35 + a / 140), gap: .045 }); break; case 'crit': S('crit', { gap: .06 }); break;
    case 'die': S('die', { r: .9 + Math.random() * .25, gap: .05 }); break; case 'bossdie': A.duck(.3, 1.4); S('bossdie', { top: 1 }); break;
    case 'leak': S('leak'); break; case 'stone': S('stone', { gap: .12, v: a ? Math.min(1, a / 18) : .8 }); break; case 'crack': S('crack', { r: a > 0 ? 1.15 : .9 }); break; case 'dry': S('crack', { r: 1.35 - a * .65, v: .75, gap: .035 }); break; case 'leave': { const k = SCALE[Math.min(SCALE.length - 1, Math.round(a * 10))]; S('gaya', { r: semi(k), v: .75, gap: .02, top: 1 }); S('pop', { r: .9 + a * .5, v: .7, gap: .03 }); break; } case 'pop': S('pop', { r: 1.4 - a * .06, gap: .03 }); break;
    case 'coin': S('coin', { r: .95 + Math.random() * .12, gap: .09 }); break; case 'throw': S('throw'); break; case 'windup': S('throw', { r: .62, v: .75 }); S('tick', { r: .8, v: .8, d: .3 }); S('tick', { r: .95, v: .8, d: .9, gap: 0 }); break; case 'parry': S('gaya', { r: semi(24), v: .9, top: 1 }); S('gaya', { r: semi(31), v: .7, d: .07, gap: 0, top: 1 }); S('stone', { r: 1.25, d: .17, top: 1 }); S('crit', { d: .38, v: 1.1, top: 1 }); S('thud', { r: .85, d: .4 }); break; case 'boss': A.duck(.25, 1.6); S('boss', { top: 1 }); break; case 'hero': A.duck(.5, .8); S('hero', { top: 1 }); break;
    case 'stamp': S('stamp', { top: 1, d: .12 }); break; case 'danger': S('danger', { top: 1, gap: .3 }); break; case 'hour': S('hour', { v: .7 }); break; case 'shout': S('shout'); S('v_gae', { v: .9, gap: 7 }); break;
    case 'rainbow': S('rainbow'); break; case 'snow': S('snow'); break; case 'gold': S('gold'); break; case 'ipo': A.duck(.2, 2.4); S('ipo', { top: 1 }); S('v_ipo', { d: .5, top: 1 }); break;
    case 'fail': A.duck(0, 2.6); S('fail', { top: 1 }); S('v_full', { d: .35, v: .8, top: 1 }); break; case 'win': A.duck(.15, 2.4); S('win', { top: 1 }); S('v_home', { d: .3, top: 1 }); break; case 'beat': break;
    default: S(n, { v: a === undefined ? 1 : a });
  }
};
root.addEventListener && document.addEventListener('visibilitychange', () => { if (!A.ctx) return; if (document.hidden) A.ctx.suspend().catch(() => {}); else A.ctx.resume().catch(() => {}); });
root.AUD = A;
})(self);

// 굳기 전에 퇴근 — 회사 성장: 주가, 직원, 투자, 출근 도장, 오늘 업무, 사원증, 저장
(function (root) {
'use strict';
const KEY = 'tteoksang-v1', DAY = 864e5;
const GRADES = [[0, '동네 방앗간'], [2000, '떡볶이 포차'], [5000, '소문난 떡집'], [12000, '떡 프랜차이즈'], [30000, '코스닥 상장사'], [70000, '코스피 상장사'], [160000, '떡 대기업'], [380000, '나스닥 상장사'], [900000, '시가총액 1위']];
const HERO_IDS = Object.keys(TS.HEROES);
const HERO_GET = { garu: ['start'], chal: ['grade', 1], song: ['gem', 180], gae: ['grade', 2], heuk: ['gem', 320], muji: ['grade', 4], baek: ['gem', 480], gold: ['pass', 0] };
const INVEST = {
  atk:  { name: '업무 능력', icon: 'p_big',    txt: '전 직원 공격력', per: 5, unit: '%', max: 60, base: 90, k: 1.135, set: (s, l) => { s.dmg = (s.dmg || 0) + l * .05; } },
  luck: { name: '떡상 기운', icon: 'p_luck',   txt: '떡상 확률', per: .15, unit: '%p', max: 30, base: 160, k: 1.17, set: (s, l) => { s.luck = (s.luck || 0) + l * .0015; } },
  coin: { name: '복지 예산', icon: 'p_money',  txt: '콩 획득', per: 4, unit: '%', max: 40, base: 120, k: 1.14, set: (s, l) => { s.coin = (s.coin || 0) + l * .04; } },
  wide: { name: '찜기 확장', icon: 'p_wide',   txt: '넘침 선 높이', per: 6, unit: 'cm', max: 10, base: 400, k: 1.5, set: (s, l) => { s.line = (s.line || 0) + l * .06; } },
  desk: { name: '도장 지급', icon: 'i_stamp',  txt: '시작할 때 승진 도장', per: 1, unit: '개', max: 3, base: 900, k: 3.2, set: () => {} },
};
const QUESTS = { merge: ['떡 합치기', 160, 'i_book'], win: ['칼퇴하기', 1, 'i_trophy'], jack: ['떡상 터뜨리기', 6, 'p_luck'], kill: ['업무 처리하기', 90, 'p_shout'], boss: ['보스 물리치기', 2, 'p_crit'], run: ['출근하기', 3, 'i_id'], dae: ['대리 이상 만들기', 25, 'p_boost'], share: ['도전장·떡 보내기', 1, 'i_gift'], nep: ['가루 눌러서 넵! 듣기', 30, 'i_id'] };
const ATT = [['bean', 300], ['gem', 20], ['stamp', 2], ['bean', 700], ['gem', 40], ['chest', 1], ['gem', 120]];
const SKINS = { none: { name: '기본 소품', txt: '직급마다 다른 소품' }, santa: { name: '산타 모자', txt: '전 직원이 산타 모자를 써요', won: 2900 }, gat: { name: '선비 갓', txt: '품위 있는 떡집의 상징', gem: 260 }, night: { name: '수면 모자', txt: '재택근무 분위기', gem: 180 }, crown: { name: '전원 왕관', txt: '오늘은 모두가 회장님', pass: 1 } };
const PASS = []; for (let i = 1; i <= 20; i++) PASS.push({ f: i % 5 === 0 ? ['gem', 30] : i % 3 === 0 ? ['stamp', 1] : ['bean', 150 + i * 30], p: i === 1 ? ['hero', 'gold'] : i === 20 ? ['skin', 'crown'] : i % 4 === 0 ? ['gem', 60] : i % 3 === 0 ? ['chest', 1] : i % 2 ? ['bean', 500 + i * 60] : ['stamp', 2] });
const M = { GRADES, HERO_IDS, HERO_GET, INVEST, QUESTS, ATT, SKINS, PASS };
const today = () => { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };
M.today = today; M.dayNum = () => Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / DAY);
const fresh = () => ({ v: 1, name: '', price: 1000, hist: [], best: 0, runs: 0, wins: 0, streak: 0, bean: 200, gem: 60, heroes: { garu: { l: 1, f: 0 } }, hero: 'garu', inv: { atk: 0, luck: 0, coin: 0, wide: 0, desk: 0 }, stamp: 2, chest: 1, skins: ['none'], skin: 'none', noads: 0, premium: 0, pass: 0, pf: 0, pp: 0, att: { d: 0, n: 0 }, q: { d: 0, l: [], p: {}, c: [] }, daily: { d: 0, best: 0, n: 0 }, free: { d: 0, chest: 0, gift: 0 }, seen: Date.now(), lim: { m: 0, won: 0, max: 70000 }, set: { snd: 1, mus: 1, vib: 1, shake: 1, low: 0 }, tut: 0, max: 1, first: 0, gifts: [], pity: 0, at: 0, ep: 0, codes: [], nep: { d: 0, n: 0, t: 0 }, guest: 0, rec: '', wk: { w: 1, d: 0, f: 0, st: [0, 0, 0, 0, 0, 0, 0], lt: [0, 0, 0, 0, 0, 0, 0], log: [], ace: 0 }, met: {}, gd: {}, par: 0, typ: 0, pals: [] });
let S = fresh();
M.get = () => S;
M.load = function () { try { const j = localStorage.getItem(KEY); if (j) S = merge(fresh(), JSON.parse(j)); } catch (e) { } roll(); return S; };
function merge(a, b) { for (const k in b) if (b[k] !== null && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') merge(a[k], b[k]); else if (b[k] !== undefined) a[k] = b[k]; return a; }
M.save = function () { S.at = Date.now(); S.seen = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
M.wipe = function () { S = fresh(); roll(); M.save(); };
function roll() {                                                            // 날짜가 바뀌면 새 업무
  const d = today(); if (S.q.d !== d) { const r = TS.rng(d * 7919), ids = Object.keys(QUESTS), l = []; while (l.length < 3) { const k = ids[(r() * ids.length) | 0]; if (!l.includes(k)) l.push(k); } S.q = { d, l, p: {}, c: [] }; }
  if (S.free.d !== d) S.free = { d, chest: 0, gift: 0 }; if (S.daily.d !== d) S.daily = { d, best: 0, n: 0 }; const m = Math.floor(d / 100); if (S.lim.m !== m) { S.lim.m = m; S.lim.won = 0; }
} M.roll = roll;
M.grade = p => { p = p === undefined ? S.price : p; let i = 0; while (i < GRADES.length - 1 && p >= GRADES[i + 1][0]) i++; return i; };
M.rule = (off = 0) => TS.DAILY[(M.dayNum() + off) % TS.DAILY.length]; M.dailySeed = () => (today() * 2654435761) >>> 0;
M.dividend = function () { const mn = Math.min(480, (Date.now() - S.seen) / 6e4); if (mn < 10 || S.runs < 1) return null; const g = M.grade(); return { min: Math.floor(mn), bean: Math.max(1, Math.round(mn / 60 * (45 + g * 38) * (1 + S.inv.coin * .04))) }; };
M.boost = function () { const s = { foeHp: 0 }; for (const k in INVEST) INVEST[k].set(s, S.inv[k]); const g = M.grade(), h = S.heroes[S.hero]; s.foeHp = 1 + g * .24 + Math.max(0, g - 4) * .16; s.dmg = (s.dmg || 0) + ((h && h.l) || 1) * .02 - .02; return s; };
M.stamps = () => 1 + S.inv.desk; M.cost = (k) => { const I = INVEST[k]; return Math.round(I.base * Math.pow(I.k, S.inv[k]) / 10) * 10; };
M.invest = function (k) { const I = INVEST[k], c = M.cost(k); if (S.inv[k] >= I.max || S.bean < c) return false; S.bean -= c; S.inv[k]++; M.save(); return true; };
M.give = function (r, mul = 1) { const [k, n] = r; if (k === 'bean') S.bean += n * mul; else if (k === 'gem') S.gem += n * mul; else if (k === 'stamp') S.stamp += n * mul; else if (k === 'chest') S.chest += n; else if (k === 'hero') { if (!S.heroes[n]) S.heroes[n] = { l: 1, f: 0 }; else S.heroes[n].f += 30; } else if (k === 'skin') { if (!S.skins.includes(n)) S.skins.push(n); } M.save(); };
const RN = { bean: ['i_bean', '콩'], gem: ['i_gem', '금콩'], stamp: ['i_stamp', '승진 도장'], chest: ['i_chest', '간식상자'] };
M.rname = r => r[0] === 'hero' ? ['p_gold', TS.HEROES[r[1]].name] : r[0] === 'skin' ? ['a_crown', SKINS[r[1]].name] : [RN[r[0]][0], RN[r[0]][1] + ' ' + r[1].toLocaleString()];
M.quest = function (k, n = 1) { roll(); if (!S.q.l.includes(k)) return; S.q.p[k] = Math.min(QUESTS[k][1], (S.q.p[k] || 0) + n); };
M.qdone = () => S.q.l.filter(k => (S.q.p[k] || 0) >= QUESTS[k][1] && !S.q.c.includes(k)).length;
M.qclaim = function (k) { if (S.q.c.includes(k) || (S.q.p[k] || 0) < QUESTS[k][1]) return null; S.q.c.push(k); S.pass += 40; const r = S.q.c.length === 3 ? ['gem', 35] : ['bean', 220 + M.grade() * 80]; M.give(r); return r; };
M.attReady = () => S.att.d !== today(); M.attend = function () { if (!M.attReady()) return null; const i = S.att.n % 7, r = ATT[i]; S.att.d = today(); S.att.n++; S.pass += 20; if (S.premium) S.gem += 20; M.give(r); return r; };
M.plv = () => Math.min(PASS.length, Math.floor(S.pass / 60));
M.passReady = () => { const l = M.plv(); return (l > S.pf ? 1 : 0) + (S.premium && l > S.pp ? 1 : 0); };
// 간식상자: 공짜 재화로만 열고 확률은 화면에 그대로 적는다. 10번 안에 새 직원 조각을 꼭 준다.
M.CHEST = [['금콩 3~8', 46], ['승진 도장 1개', 22], ['직원 조각 6~12개', 24], ['금콩 15~30', 7], ['직원 조각 40개', 1]];
M.openChest = function () {
  if (S.chest < 1) return null; S.chest--; S.pity++; let k = Math.random() * 100, i = 0; while (k >= M.CHEST[i][1]) { k -= M.CHEST[i][1]; i++; } if (S.pity >= 10 && i !== 2 && i !== 4) i = 2; let r;
  const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1)); if (i === 0) r = ['gem', ri(3, 8)]; else if (i === 1) r = ['stamp', 1]; else if (i === 3) r = ['gem', ri(15, 30)]; else { S.pity = 0; const id = HERO_IDS.filter(h => h !== 'gold')[ri(0, HERO_IDS.length - 2)], n = i === 4 ? 40 : ri(6, 12); r = ['frag', id, n]; if (!S.heroes[id]) S.heroes[id] = { l: 0, f: 0 }; S.heroes[id].f += n; if (S.heroes[id].l === 0 && S.heroes[id].f >= 30) { S.heroes[id].f -= 30; S.heroes[id].l = 1; r.push(1); } M.save(); return r; }
  M.give(r); return r;
};
M.hlv = id => (S.heroes[id] && S.heroes[id].l) || 0; M.hneed = id => { const l = M.hlv(id); return l ? [8 + l * 6, 150 * l * l + 200] : [30, 0]; };
M.hup = function (id) { const h = S.heroes[id]; if (!h || !h.l || h.l >= 10) return false; const [f, b] = M.hneed(id); if (h.f < f || S.bean < b) return false; h.f -= f; S.bean -= b; h.l++; M.save(); return true; };
M.hbuy = function (id) { const g = HERO_GET[id]; if (g[0] !== 'gem' || S.gem < g[1]) return false; S.gem -= g[1]; const h = S.heroes[id] || (S.heroes[id] = { l: 0, f: 0 }); h.l = Math.max(1, h.l); M.save(); return true; };
M.checkHero = function () { const g = M.grade(), n = []; for (const id of HERO_IDS) { const q = HERO_GET[id]; if (q[0] === 'grade' && g >= q[1] && !M.hlv(id)) { const h = S.heroes[id] || (S.heroes[id] = { l: 0, f: 0 }); h.l = 1; n.push(id); } } return n; };
// 한 판이 끝나면: 점수 → 주가 봉 하나
// ── 한 주 버티기: 18시까지 버티면 다음 요일. 별은 하루에 셋(칼퇴 · 깔끔 · 그날의 목표), 토·일은 한 번씩만 오는 보너스 ──
M.week = () => S.wk; const bits = n => (n & 1) + (n >> 1 & 1) + (n >> 2 & 1);
M.stars = (a = 0, b = 4) => S.wk.st.slice(a, b + 1).reduce((x, n) => x + bits(n), 0);
M.help = () => S.wk.f >= 4 ? 1.5 : S.wk.f >= 2 ? 1.25 : 1;                   // 같은 요일에서 두 번 굳으면 업무를 덜어 준다(화면에 그대로 알린다)
M.newWeek = () => { const w = S.wk; w.log.push([w.w, M.stars()]); if (w.log.length > 12) w.log.shift(); w.w++; w.d = 0; w.f = 0; w.st = [0, 0, 0, 0, 0, 0, 0]; w.lt = [0, 0, 0, 0, 0, 0, 0]; M.save(); };
M.weekEnd = function (sim, d, six) {
  const w = S.wk, mk = sim.marks(six), old = w.st[d] || 0, now = old | mk[0] | mk[1] << 1 | mk[2] << 2, m = sim.clockMin();
  const r = { d, w: w.w, six, cur: d === w.d, mk, old, now, add: bits(now) - bits(old), prev: w.lt[d] || 0, min: m, end: 0, f: 0 }; w.st[d] = now; if (r.add) S.bean += r.add * 100;
  if (six) { w.lt[d] = 0; if (r.cur) { w.f = 0; if (d === 4) { r.end = 1; r.stars = M.stars(); if (r.stars >= 15) w.ace++; S.gem += r.gem = 10 + r.stars * 2; } } } else { w.lt[d] = m; if (r.cur) w.f++; }
  if (r.cur && (six || d > 4)) { if (d >= 6) { r.wk = 1; M.newWeek(); } else w.d++; } r.f = w.f; M.save(); return r;
};
M.weekGoal = function (sim, r) { const mk = sim.marks(1); if (!r || !r.six || r.wk || !mk || !mk[2] || (r.now & 4)) return; r.now |= 4; r.mk[2] = 1; r.add++; S.wk.st[r.d] |= 4; S.bean += 100; M.save(); };   // 야근하다 목표를 채워도 별을 준다
// ── 오늘의 출근 사내 순위: 직원 점수는 자동 플레이로 잰 초보·보통·고수 점수(규칙별)에 맞춘 그날의 목표 ──
const LV = { skip: [42100, 55800, 218600], magnet: [17600, 24200, 40800], lucky: [18000, 23500, 44700], moon: [15400, 21000, 38900], interns: [13900, 17100, 58600], career: [21300, 26000, 36600], bosses: [13100, 22100, 36000] };
M.staff = () => { const [a, b, c] = LV[M.rule()] || LV.magnet, r = TS.rng((today() * 104729) >>> 0); return [[3, a * .4], [7, a * .75], [5, a * 1.05], [8, b * 1.1], [10, c], [11, c * 2.2]].map(([t, s]) => ({ t, n: Object.values(TS.HEROES).find(h => h.tier === t).name, s: Math.round(s * (.92 + .16 * r()) / 10) * 10 })); };
M.ranks = () => { const l = M.staff(); if (S.daily.best) l.push({ me: 1, n: S.name || '나', s: S.daily.best }); return l.sort((x, y) => y.s - x.s); };
M.aim = (s = S.daily.best) => M.staff().find(x => x.s > s) || null;
M.finish = function (sim, o) {
  const g = M.grade(), day = sim.t / TS.HOUR, E = 9000 * (1 + g * .30), q = sim.score / E; let c;
  if (sim.win) c = 7 + 9 * Math.min(1.6, q) + (sim.overtime ? Math.min(14, (sim.mult - 1) * 9) : 0) + Math.min(4, sim.jack * .4); else if (sim.overtime) c = 4 + 4 * Math.min(1.5, q); else c = -5 + day * 1.15 + Math.min(4, q * 4);
  c /= 1 + g * .10; if (S.runs < 6) c = Math.max(c, 6 + (6 - S.runs)) * 1.6; else if (S.runs < 14) c = Math.max(c, 1.5); if (o.noloss) c = Math.max(c, .5); c = Math.max(-8, Math.min(30, c)); if (S.runs === 0) c = 30; const lim = c >= 29.9;
  const op = S.price, cl = Math.max(500, Math.floor(op * (1 + c / 100) / 10 + 1e-6) * 10), hi = Math.round(Math.max(op, cl) * (1 + (.01 + sim.maxCombo * .004))), lo = Math.round(Math.min(op, cl) * (1 - .01 - sim.leaks * .002)); const k = { o: op, c: cl, h: hi, l: lo };
  const best = sim.score > S.best, g0 = M.grade(); let bean = Math.round((sim.coins + sim.score / 260 + (sim.win ? 60 : 0)) * (sim.win || !sim.overtime ? 1 : .5) * (sim.overtime && sim.win ? sim.mult : 1));
  S.price = cl; S.hist.push(k); if (S.hist.length > 40) S.hist.shift(); S.runs++; if (sim.win) { S.wins++; S.streak++; } else S.streak = 0; S.best = Math.max(S.best, sim.score); S.max = Math.max(S.max, sim.maxTier); S.bean += bean; S.pass += 14 + Math.round(day * 1.6) + (sim.win ? 14 : 0);
  M.quest('run'); M.quest('merge', sim.merges); M.quest('jack', sim.jack); M.quest('kill', sim.kills); if (sim.win) M.quest('win'); M.quest('dae', sim.tierMade.slice(5, 12).reduce((a, b) => a + b, 0)); M.quest('boss', sim.bossKill || 0);
  if (o.mode === 'daily') { S.daily.n++; S.daily.best = Math.max(S.daily.best, sim.score); } const g1 = M.grade(), up = g1 > g0; if (up) { S.gem += 40 + g1 * 10; } const heroes = M.checkHero(); M.save(); return { k, c: (cl / op - 1) * 100, lim, bean, best, up, g1, heroes };
};
M.buy = function (won) { if (S.lim.max && S.lim.won + won > S.lim.max) return false; S.lim.won += won; return true; };
root.META = M;
})(self);

// 굳기 전에 퇴근 — 친구 기능: 도전장·구조 요청·떡 돌리기 링크, 실시간 대결 방
(function (root) {
'use strict';
const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', N = {};
const enc = (n, l) => { n = Math.max(0, Math.floor(n)); let s = ''; for (let i = 0; i < l; i++) { s = AB[n % 62] + s; n = Math.floor(n / 62); } return s; };
const dec = s => { let n = 0; for (const c of s) { const i = AB.indexOf(c); if (i < 0) throw new Error('bad'); n = n * 62 + i; } return n; };
const nameEnc = s => { const a = [...(s || '')].slice(0, 6).join('').slice(0, 6); let o = enc(a.length, 1); for (let i = 0; i < a.length; i++) o += enc(a.charCodeAt(i), 3); return o; };
class Rd { constructor(s) { this.s = s; this.i = 0; } n(l) { const q = this.s.slice(this.i, this.i += l); if (q.length < l) throw new Error('short'); return dec(q); } name() { const l = this.n(1); let o = ''; for (let i = 0; i < Math.min(6, l); i++) o += String.fromCharCode(this.n(3)); return (root.HOST ? '' : o.replace(/[<>&"'\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, '')) || '친구'; } end() { return this.i >= this.s.length; } }
const RULE = Object.keys(TS.RULES);
// 도전장: 같은 떡 순서 + 시간대별 점수(따라잡기 표시용)
N.vs = o => 'vs-1' + nameEnc(o.name) + enc(o.seed, 6) + enc(RULE.indexOf(o.rule || 'none'), 1) + enc(o.score, 5) + enc(o.clock, 2) + enc(o.max, 1) + o.tl.slice(0, 9).map(v => enc(Math.min(238000, v / 20), 3)).join('');
// 구조 요청: 넘치기 직전 찜기를 그대로 담는다
N.sos = o => 'sos-1' + nameEnc(o.name) + enc(o.clock, 2) + enc(o.score, 5) + o.next.slice(0, 6).map(t => enc(t, 1)).join('') + o.board.slice(0, 46).map(b => { const x = Math.round(TS.clamp(b.x / TS.W, 0, 1) * 511), y = Math.round(TS.clamp(b.y / 14, 0, 1) * 1023); return enc(b.t * 524288 + x * 1024 + y, 4); }).join('');
N.gung = o => 'gung-1' + nameEnc(root.HOST ? '' : o.name) + enc(o.t, 1);   // 떡 유형(궁합 보기)
N.gift = o => 'gift-1' + nameEnc(o.name) + enc(o.id, 5);
// 오늘의 한 방 출근부: 맨 앞이 보낸 사람. 이름 + 문제 번호 + 연속 성공 날 + 놓을 때마다의 색(0~3)
N.one = L => { L = L.slice(0, 8); return 'one-2' + enc(L.length, 1) + L.map(o => nameEnc(o.n) + enc(o.no, 3) + enc(Math.min(61, o.st || 0), 1) + enc(Math.min(5, o.g.length), 1) + o.g.slice(0, 5).map(v => enc(v, 1)).join('')).join(''); };
N.read = function (s) {
  try {
    const w = /one-2([0-9A-Za-z]+)/.exec(String(s || '')); if (w) { const r = new Rd(w[1]), L = []; let k = Math.min(8, r.n(1)); while (k-- > 0) { const o = { n: r.name(), no: r.n(3), st: r.n(1), g: [] }; let c = Math.min(5, r.n(1)); while (c-- > 0) o.g.push(TS.clamp(r.n(1), 0, 3)); if (o.no > 0 && o.no < 9999) L.push(o); } return L.length ? { k: 'one', L } : null; }
    const m = /(vs|sos|gift|gung)-1([0-9A-Za-z]+)/.exec(String(s || '')); if (!m) return null; const r = new Rd(m[2]);
    if (m[1] === 'vs') { const o = { k: 'vs', name: r.name(), seed: r.n(6) >>> 0, rule: RULE[r.n(1)] || 'none', score: r.n(5), clock: r.n(2), max: TS.clamp(r.n(1), 1, 11), tl: [] }; while (!r.end() && o.tl.length < 9) o.tl.push(r.n(3) * 20); return o; }
    if (m[1] === 'gung') { const o = { k: 'gung', name: r.name(), t: r.n(1) }; return o.t < 8 ? o : null; }
    if (m[1] === 'gift') return { k: 'gift', name: r.name(), id: r.n(5) };
    const o = { k: 'sos', name: r.name(), clock: r.n(2), score: r.n(5), next: [], board: [] }; for (let i = 0; i < 6; i++) o.next.push(TS.clamp(r.n(1), 1, 13)); while (!r.end() && o.board.length < 60) { const v = r.n(4), t = Math.floor(v / 524288), q = v % 524288; if (t < 1 || t > 12) continue; o.board.push({ t, x: Math.floor(q / 1024) / 511 * TS.W, y: (q % 1024) / 1023 * 14 }); } return o.board.length ? o : null;
  } catch (e) { return null; }
};
N.url = c => (root.SHARE_URL || location.href.split('#')[0]) + (root.SHARE_SUB && /^(sos|vs|gift|one|gung)/.test(c) ? /^[a-z]+/.exec(c)[0] + '.html' : '') + '#' + c;   // 새 주소에서는 카톡 미리보기 그림을 따로 보여 준다
N.copy = async t => { try { if (root.HOST) throw 0; await navigator.clipboard.writeText(t); return true; } catch (e) { try { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px;user-select:text;-webkit-user-select:text'; a.readOnly = true; document.body.append(a); a.focus(); a.select(); a.setSelectionRange(0, t.length); const ok = document.execCommand('copy'); a.remove(); return ok; } catch (e2) { return false; } } };
N.share = async function (text, code) { const u = N.url(code), t = text + '\n' + u; if (navigator.share && !root.claude) { try { await navigator.share({ text, url: u }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'no'; } } return (await N.copy(t)) ? 'copied' : t; };
// ── 이 게임을 여는 곳이 제공하는 기능(없으면 조용히 건너뛴다) ──
const use = async (n, ms = 9000) => { try { if (!root.claude || !root.claude.use) return null; return await Promise.race([root.claude.use(n), new Promise(r => setTimeout(() => r(null), ms))]); } catch (e) { return null; } };
N.init = async () => { N.live = !!(await use('room', 15000)); };   // 저장은 이 폰에만: 로그인해야 쓰는 저장소를 선언하면 손님 화면에 로그인 안내가 떠서 뺐다
// ── 실시간 대결 방(초대받은 친구끼리) ──
N.join = async function (code, me, on) {
  const room = await use('room', 12000); if (!room) return null; let r; try { r = await room.join('g-' + code); } catch (e) { return null; } const mine = Object.assign({ v: 1, n: me, r: 0, s: 0, g: 0, o: 0, b: [] }, {}); let peer = null;
  const pick = () => { const l = r.peers().filter(p => !p.sameTab && p.presence && p.presence.v === 1); peer = l.find(p => peer && p.peer === peer.peer) || l[0] || null; on(peer ? { id: peer.peer, n: String(peer.presence.n || '친구').slice(0, 8), r: +peer.presence.r || 0, s: +peer.presence.s || 0, g: +peer.presence.g || 0, o: +peer.presence.o || 0, b: Array.isArray(peer.presence.b) ? peer.presence.b.slice(0, 180) : [], sd: +peer.presence.sd || 0 } : null); };
  const off = r.onPeers(pick, () => on(null, 'end')); let last = 0; const send = (p, force) => { Object.assign(mine, p); const t = performance.now(); if (!force && t - last < 130) return; last = t; r.presence(mine).catch(() => {}); }; send({}, true); return { send, leave() { try { off(); r.leave(); } catch (e) { } }, me: () => (r.peers().find(p => p.sameTab) || {}).peer || '' };
};
root.NET = N;
})(self);

// 굳기 전에 퇴근 — 화면 창들: 상점·직원·투자·친구·사원증·출근 도장·설정
(function (root) {
'use strict';
const $ = s => document.querySelector(s), M = META, U = {}, fmt = n => Math.round(n).toLocaleString('ko-KR'), esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
U.$ = $; U.fmt = fmt; U.esc = esc; U.cb = {};
U.icons = function (el) { const R = root.RECTS; for (const i of (el || document).querySelectorAll('.ic[data-i]')) { const r = R[i.dataset.i]; if (!r) continue; const m = Math.max(r.pw, r.ph), W = 1 / r.w * r.pw / m, H = 1 / r.h * r.ph / m; i.style.backgroundSize = W + 'em ' + H + 'em'; i.style.backgroundPosition = (-r.x * W + (1 - r.pw / m) / 2) + 'em ' + (-r.y * H + (1 - r.ph / m) / 2) + 'em'; i.style.width = '1em'; i.style.height = '1em'; if (r.pw !== r.ph) i.style.clipPath = `inset(${(1 - r.ph / m) / 2 * 100}% ${(1 - r.pw / m) / 2 * 100}%)`; i.removeAttribute('data-i'); } };
const ic = n => `<i class="ic" data-i="${n}"></i>`;
let tt = 0; U.toast = (s, ms = 1900) => { const t = $('#toast'); t.textContent = s; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); };
const PC = {}; U.portrait = function (t, mood = '', acc, px = 176) { const k = t + mood + (acc || '') + px; if (PC[k]) return PC[k]; const s = root.STG; if (!s) return ''; const c = s.g.capture(px, px, () => { const L = s.g.light, o = JSON.stringify(L); Object.assign(L, { L: [-.5, .62, .6], key: [.62, .58, .50], amb: [.56, .54, .56], rim: [.55, .5, .45], bounce: [.10, .07, .05] }); s.lit(); s.piece(t, px / 2, px * (t === 11 || acc ? .60 : .565), px * (t === 11 || acc ? .345 : t === 7 || t === 8 ? .335 : .37), 0, mood, { acc, hd: mood === 'dry' ? 1 : 0 }); s.g.flush(); Object.assign(L, JSON.parse(o)); s.lit(); }); return PC[k] = c.toDataURL(); };
// ── 창 ──
U.sheet = function (title, html, on) { const b = $('#sbody'); b.innerHTML = `<div class="hd"><h2>${title}</h2><button class="x" data-x aria-label="닫기"></button></div>${html}`; U.icons(b); $('#sheet').hidden = false; $('#sheet .card').scrollTop = 0; U.on = on || null; AUD.sfx('click'); };
U.close = function () { $('#sheet').hidden = true; U.on = null; U.home(); };
U.modal = function (html, on) { const m = $('#modal'); m.innerHTML = html; U.icons(m); m.hidden = false; m.onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { AUD.unlock(); AUD.sfx('click'); on && on(b.dataset.a, b); } }; };
U.shut = () => { $('#modal').hidden = true; $('#modal').innerHTML = ''; };
document.addEventListener('click', e => { const b = e.target.closest('[data-x],.dim'); if (b && !$('#sheet').hidden) { AUD.sfx('click'); U.close(); return; } const g = e.target.closest('[data-go]'); if (g) { AUD.unlock(); U.go(g.dataset.go); return; } const q = e.target.closest('#sbody [data-a]'); if (q && U.on && !q.disabled) { AUD.sfx('click'); U.on(q.dataset.a, q); } });
// ── 무료 공개판: 돈 받는 상품과 광고 자리를 감춘다(정식 판매를 시작할 때 0으로) ──
const FREE = root.FREE = 1;
// ── 광고 자리·시범 결제 ──
// 진짜 보상형 광고: HOST.adOn 이 켜진 곳(원스토어·토스)에서만. 하루 한도는 AD, 표에 없는 것과 첫 두 판의 부활은 그냥 준다. 꺼져 있으면 지금처럼 광고 없이 보상을 준다
const AD = { rv: 2, x2: 2, chest: 1 }; U.adOn = () => !!(root.HOST && HOST.adOn && HOST.adOn());
const adFree = k => !U.adOn() || !AD[k] || (k === 'rv' && M.get().runs < 2); U.adUsed = k => M.get().free['ad_' + k] || 0;
U.adCan = k => adFree(k) || (HOST.adOk() && U.adUsed(k) < AD[k]);          // 이 보상을 지금 권해도 되나(광고가 없거나 오늘 다 봤으면 단추를 숨긴다)
U.adTag = k => adFree(k) ? '' : '<span class="adt">광고</span>';
U.ad = function (why, done, k) { if (M.get().noads || root.HOST && adFree(k)) { done(); return; }
  if (root.HOST) { if (U.adBusy) return; U.adBusy = 1; const w = document.createElement('div'); w.id = 'adw'; w.innerHTML = '<b>광고를 여는 중</b>'; $('#game').append(w); const t = m => { w.firstChild.textContent = m; };
    HOST.ad(t).then(r => { if (r.ok) { const f = M.get().free; f['ad_' + k] = U.adUsed(k) + 1; M.save(); done(); } else U.toast(r.why || '지금은 광고를 볼 수 없어요', 2600); }).catch(() => U.toast('지금은 광고를 볼 수 없어요')).then(() => { U.adBusy = 0; w.remove(); }); return; } const g = $('#game'), d = document.createElement('div'); d.id = 'ad'; const e = FREE && root.SHOW && SHOW.last(); d.innerHTML = FREE ? `<div class="hs">${e ? `<img alt="" src="${SHOW.poster(e)}"><b>${esc(e.t)}</b><p>유튜브 멘탈가루 ${e.n}화</p>` : ic('i_tv') + '<b>잠깐만요, 넵!</b>'}<div class="bar"><i style="width:0;transition:width 2.4s linear"></i></div><small>${esc(why)} 준비 중</small></div>` : `<div>${ic('i_ad')}<b>광고 자리</b><p>${esc(why)}</p><div class="bar"><i style="width:0;transition:width 2.4s linear"></i></div><small>시범판이라 광고 대신 잠깐 기다립니다</small></div>`; g.append(d); U.icons(d); { const q = d.querySelector('.ic'); if (q) q.style.fontSize = '90px'; } requestAnimationFrame(() => requestAnimationFrame(() => d.querySelector('.bar i').style.width = '100%')); setTimeout(() => { d.remove(); done(); }, 2500); };
U.pay = function (name, won, done) { const S = M.get(); U.modal(`<div class="box"><h2>${esc(name)}</h2><p><b style="font-size:26px;color:var(--ink)">${fmt(won)}원</b><br>시범판이라 돈은 나가지 않습니다.<br>산 것처럼 지급해서 느낌만 확인합니다.</p><p class="note">이번 달 쓴 금액(시범) ${fmt(S.lim.won)}원 / 내가 정한 한도 ${S.lim.max ? fmt(S.lim.max) + '원' : '없음'}</p><div class="bs2"><button class="btn gray" data-a="no"><b>그만두기</b></button><button class="btn green" data-a="ok"><b>받아 보기</b></button></div></div>`, a => { U.shut(); if (a !== 'ok') return; if (!M.buy(won)) { U.toast('이번 달 결제 한도를 넘어요. 설정에서 바꿀 수 있어요.'); return; } AUD.sfx('cash'); done(); M.save(); U.home(); }); };
U.reward = function (list, title = '받았어요!') { AUD.sfx('pick'); U.modal(`<h2>${title}</h2><div class="g3 rw">${list.map(r => { const [i, n] = r[0] === 'frag' ? [null, TS.HEROES[r[1]].name + ' 조각 ' + r[2]] : r[0] === 'hero' ? [null, TS.HEROES[r[1]].name] : M.rname(r); return `<div class="cell">${i ? ic(i) : `<img alt="" src="${U.portrait(TS.HEROES[r[1]].tier, 'happy')}">`}<b>${esc(n)}</b>${r[3] ? '<span class="tag">새 직원!</span>' : ''}</div>`; }).join('')}</div><button class="btn gold" data-a="ok" style="min-width:200px"><b>좋아요</b></button>`, () => { U.shut(); U.home(); if (U.again) { const f = U.again; U.again = null; f(); } }); };
// ── 주가 차트 ──
U.chart = function (cv, hist, o = {}) {
  const d = Math.min(2, devicePixelRatio || 1), r = cv.getBoundingClientRect(), w = cv.width = Math.max(10, r.width * d), h = cv.height = Math.max(10, r.height * d), x = cv.getContext('2d'); x.clearRect(0, 0, w, h); const L = hist.slice(-(o.n || 18)); if (!L.length) { x.fillStyle = '#b99c84'; x.font = `${13 * d}px Jua`; x.textAlign = 'center'; x.fillText('첫 출근을 하면 여기에 주가 봉이 그려져요', w / 2, h / 2); return; }
  let lo = 1e12, hi = 0; for (const k of L) { lo = Math.min(lo, k.l); hi = Math.max(hi, k.h); } const p = (hi - lo) * .12 || hi * .1; lo -= p; hi += p; const Y = v => h - (v - lo) / (hi - lo) * h, n = Math.max(L.length, o.min || 9), cw = w / n;
  x.strokeStyle = '#f0dfc6'; x.lineWidth = d; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(0, h * i / 4); x.lineTo(w, h * i / 4); x.stroke(); }
  L.forEach((k, i) => { const last = i === L.length - 1, t = last && o.t !== undefined ? o.t : 1, c = k.o + (k.c - k.o) * t, up = c >= k.o, cx = cw * (i + .5), col = up ? '#ff4438' : '#2f7bff'; x.strokeStyle = x.fillStyle = col; x.lineWidth = Math.max(1.5, 1.6 * d); x.beginPath(); x.moveTo(cx, Y(k.o + (k.h - k.o) * t)); x.lineTo(cx, Y(k.o + (k.l - k.o) * t)); x.stroke(); const y0 = Y(Math.max(k.o, c)), y1 = Y(Math.min(k.o, c)); x.beginPath(); x.roundRect(cx - cw * .32, y0, cw * .64, Math.max(2 * d, y1 - y0), 2 * d); x.fill(); });
};
// ── 첫 화면 ──
U.WIC = ['F_mail', 'F_meet', 'F_phone', 'F_reject', 'F_ppt2', 'i_bean', 'F_moon'];
U.home = function () {
  const S = M.get(), g = M.grade(), nx = M.GRADES[g + 1], w = M.week(), d = TS.DAYS[w.d]; $('#hbean').textContent = fmt(S.bean); $('#hgem').textContent = fmt(S.gem); $('#grade').textContent = M.GRADES[g][1]; $('#price').textContent = fmt(S.price) + '원'; const k = S.hist[S.hist.length - 1], c = k ? (k.c / k.o - 1) * 100 : 0, e = $('#chg'); e.textContent = (c >= 0 ? '▲ ' : '▼ ') + Math.abs(c).toFixed(1) + '%'; e.className = c < 0 ? 'dn' : '';
  $('#gpf').style.width = nx ? Math.max(3, (S.price - M.GRADES[g][0]) / (nx[0] - M.GRADES[g][0]) * 100) + '%' : '100%'; $('#gpt').textContent = nx ? nx[1] : '최고 등급'; $('#drule').textContent = TS.RULES[M.rule()].name; $('#natt').hidden = !M.attReady(); $('#nquest').hidden = !M.qdone(); $('#npass').hidden = !M.passReady();
  { const q = root.SHOW, l = q && q.last(), n = q && q.isNew(); $('#nshow').hidden = !n; $('#epb').hidden = !l; if (l) { $('#epb').textContent = n ? l.n + '화 공개!' : l.n + '화 보기'; $('#tvimg').src = q.poster(l); } }
  // 처음 온 사람에게는 출근 단추만: 한 판, 두 판 하면서 나머지가 하나씩 열린다
  $('#home').className = S.runs ? S.runs < 2 ? 'lv1' : '' : 'lv0';
  $('#wkno').textContent = w.w + '주차'; $('#wktag').textContent = S.runs ? d.tag : '굳기 전에 18시까지 버티기'; $('#wkst').innerHTML = `<i class="star"></i>${M.stars()}<small>/15</small>`;
  $('#wdays').innerHTML = TS.DAYS.map((q, i) => { const n = w.st[i], st = i < w.d ? (n || i > 4 ? n ? 'ok' : 'gone' : 'ok') : i === w.d ? 'now' : 'lk'; return `<button class="wd ${st}${i > 4 ? ' we' : ''}" data-d="${i}" aria-label="${q.name}"><b>${q.n}</b>${ic(U.WIC[i])}<span class="stars">${[0, 1, 2].map(j => `<i class="${n & 1 << j ? 'on' : ''}"></i>`).join('')}</span>${st === 'ok' ? '<em>퇴근</em>' : ''}</button>`; }).join(''); U.icons($('#wdays'));
  $('#bskip').hidden = w.d < 5; $('#bskip').textContent = `${w.w + 1}주차로 건너뛰기`; $('#gomain').textContent = d.name + (w.d > 4 ? ' 특근' : ' 출근'); $('#gosub').textContent = w.f >= 2 ? '업무를 덜어 드렸어요' : w.lt[w.d] ? `지난번 ${String(Math.floor(w.lt[w.d] / 60)).padStart(2, '0')}:${String(Math.floor(w.lt[w.d] % 60)).padStart(2, '0')}에 굳음` : S.runs ? '18시 칼퇴 도전' : '18시까지 버티면 승리!';
};
const P = {};
U.go = n => { AUD.sfx('click'); P[n] && P[n](); };
const row = (i, h, p, b, cls = '', im) => `<div class="it ${cls}">${im ? `<img alt="" src="${im}">` : ic(i)}<div class="t"><h3>${h}</h3><p>${p}</p></div>${b || ''}</div>`;
const btn = (a, t, c = 'green', dis) => `<button class="btn ${c}" data-a="${a}" ${dis ? 'disabled' : ''}><b>${t}</b></button>`;
const XMAS = () => { const d = new Date(); return FREE && d < new Date(2027, 0, 1); };   // 12월 31일까지 산타 모자는 선물
P.shop = function () {
  const S = M.get(), day = S.first ? '' : 1; U.sheet('상점', `
  ${day ? row('i_gift', FREE ? '첫 칼퇴 축하 선물' : '첫 출근 묶음 <span class="tag">한 번만</span>', '찰떡 대리 + 금콩 150 + 승진 도장 5 + 콩 3,000', FREE ? btn('first', S.wins ? '받기' : '칼퇴하면', 'red', !S.wins) : btn('first', '1,900원', 'red'), 'hot') : ''}
  ${S.premium ? '' : row('i_id', '사원증 PASS', FREE ? '세 번 칼퇴하면 보상 두 배 줄이 열려요. 금가루 회장도 입사!' : '금가루 회장 바로 입사 · 보상 두 배 줄 · 매일 금콩 20', btn('pass', FREE ? `칼퇴 ${Math.min(3, S.wins)}/3` : '4,900원', 'gold'))}
  ${S.noads || FREE ? '' : row('i_ad', '광고 건너뛰기', '부활·보상 2배·카드 다시 뽑기를 광고 없이 바로. 한 번 사면 계속', btn('noads', '5,900원', 'purple'))}
  <h3 style="margin:14px 4px 8px">간식상자 <small style="color:var(--mute);font:13px Jua">가진 상자 ${S.chest}개 · 돈으로 팔지 않아요</small></h3>
  ${row('i_chest', '간식상자 열기', '직원 조각·도장·금콩이 나와요. 10번 안에 직원 조각은 꼭 나와요', btn('open', S.chest ? '열기' : '없음', 'gold', !S.chest))}
  <div class="g3"><button class="cell" data-a="cad" ${U.adOn() && !U.adCan('chest') ? 'disabled' : ''}>${ic('i_ad')}<b>${U.adOn() ? '광고 보고 1개' : FREE ? '공짜 상자' : '광고 보고 1개'}</b>${U.adOn() ? (U.adCan('chest') ? '하루 1번' : '내일 또 만나요') : `오늘 ${3 - S.free.chest}번 남음`}</button><button class="cell" data-a="cbean">${ic('i_bean')}<b>콩 900</b>상자 1개</button><button class="cell" data-a="odds">${ic('i_book')}<b>확률표</b>그대로 공개</button></div>
  <h3 style="margin:14px 4px 8px">소품</h3>${Object.entries(M.SKINS).map(([k, v]) => { const own = S.skins.includes(k); return row(k === 'none' ? 'a_tie' : 'a_' + k, v.name + (S.skin === k ? '<span class="tag">착용 중</span>' : ''), v.txt, own ? btn('wear:' + k, S.skin === k ? '착용 중' : '착용', 'blue', S.skin === k) : v.won && !FREE ? btn('skin:' + k, fmt(v.won) + '원', 'red') : v.won && XMAS() ? btn('skin:' + k, '선물 받기', 'red') : v.won || v.gem ? btn('skin:' + k, '금콩 ' + (v.gem || 150), 'gold') : btn('go:pass', '사원증', 'gray')); }).join('')}
  ${FREE ? `<p class="note" style="text-align:center">${U.adOn() ? '돈을 받는 상품은 없어요. 광고는 보고 싶을 때만 보면 됩니다.' : '지금은 모두 무료예요. 돈을 받는 상품이 없습니다.'}</p>` : `<h3 style="margin:14px 4px 8px">금콩</h3><div class="g3">${[[100, 1200], [550, 5900], [1200, 12000]].map(([n, w]) => `<button class="cell" data-a="gem:${n}:${w}">${ic('i_gem')}<b>금콩 ${fmt(n)}</b>${fmt(w)}원</button>`).join('')}</div>
  <p class="note">시범판이라 실제 결제는 되지 않아요. 돈을 내고 뽑는 확률 상품은 없습니다.</p>`}`, a => {
    const S = M.get(), [k, v, w] = a.split(':');
    if (k === 'first') (FREE ? (n, w, f) => { if (S.wins) f(); } : U.pay)('첫 출근 묶음', 1900, () => { S.first = 1; M.give(['hero', 'chal']); M.give(['gem', 150]); M.give(['stamp', 5]); M.give(['bean', 3000]); U.again = P.shop; U.reward([['hero', 'chal'], ['gem', 150], ['stamp', 5], ['bean', 3000]]); });
    else if (k === 'pass') P.pass(); else if (k === 'noads') U.pay('광고 건너뛰기', 5900, () => { S.noads = 1; M.save(); P.shop(); U.toast('이제 광고 없이 바로 받아요'); });
    else if (k === 'open') { const r = M.openChest(); if (r) { U.again = P.shop; U.reward([r], '간식상자!'); } } else if (k === 'cad') { if (S.free.chest >= 3) return U.toast('내일 다시 받을 수 있어요'); U.ad('간식상자 1개', () => { S.free.chest++; S.chest++; M.save(); P.shop(); U.toast('간식상자 +1'); }, 'chest'); } else if (k === 'cbean') { if (S.bean < 900) return U.toast('콩이 모자라요'); S.bean -= 900; S.chest++; M.save(); P.shop(); }
    else if (k === 'odds') P.odds(); else if (k === 'wear') { S.skin = v; M.save(); U.cb.skin && U.cb.skin(); P.shop(); } else if (k === 'skin') { const q = M.SKINS[v], give = () => { S.skins.push(v); S.skin = v; M.save(); U.cb.skin && U.cb.skin(); P.shop(); }; const gm = q.gem || 150; if (q.won && !FREE) U.pay(q.name, q.won, give); else if (q.won && XMAS()) { give(); U.toast('모두 산타 모자를 썼어요!'); } else if (S.gem >= gm) { S.gem -= gm; give(); } else U.toast('금콩이 모자라요'); } else if (k === 'go') P[v](); else if (k === 'gem') U.pay('금콩 ' + fmt(+v), +w, () => { S.gem += +v; M.save(); P.shop(); });
  });
};
P.odds = () => U.sheet('확률 안내', `<p class="note">게임 안에서 운으로 정해지는 것은 모두 여기 적힌 그대로입니다.</p><h3>간식상자</h3><table class="od"><tr><th>나오는 것</th><th>확률</th></tr>${M.CHEST.map(c => `<tr><td>${c[0]}</td><td>${c[1]}%</td></tr>`).join('')}</table><p class="note">10번째까지 직원 조각이 안 나오면 10번째에 반드시 나옵니다. 직원은 7명 중 같은 확률입니다(금가루 회장 제외).</p><h3>떡상(합칠 때)</h3><table class="od"><tr><td>기본 확률</td><td>${(TS.TUNE.luck * 100).toFixed(1)}%</td></tr><tr><td>떡상 기운이 가득 차면</td><td>100%</td></tr><tr><td>두 계급 특진</td><td>72%</td></tr><tr><td>하위 직원 전원 승진</td><td>13%</td></tr><tr><td>팀장 스카우트</td><td>10%</td></tr><tr><td>굳은 떡 전부 해동</td><td>5%</td></tr></table><p class="note">조건이 안 맞는 결과(예: 굳은 떡이 없을 때 해동)는 특진으로 바뀝니다. 바로 옆에 연쇄 상대가 있으면 연쇄가 먼저입니다. 처음 14번 합칠 때까지는 두 계급 특진만 나옵니다. 떡상하면 가까운 작은 떡과 굳은 떡을 여섯 개까지 빨아들여 자리가 생겨요.</p><h3>사내 복지 카드</h3><table class="od"><tr><th>등급</th><th>평소</th><th>보스 보상</th></tr><tr><td>일반</td><td>62%</td><td>0%</td></tr><tr><td>희귀</td><td>32.5%</td><td>55%</td></tr><tr><td>전설</td><td>5.5%</td><td>45%</td></tr></table><p class="note">같은 등급 안에서는 모두 같은 확률이고, 남은 카드가 없는 등급은 다른 등급으로 채워집니다. 다시 뽑기도 같은 확률입니다.</p><h3>다음 떡</h3><table class="od"><tr>${[1, 2, 3, 4, 5].map(i => `<th>${TS.NAMES[i]}</th>`).join('')}</tr><tr><td>30%</td><td>28%</td><td>22%</td><td>14%</td><td>6%</td></tr></table><p class="note">‘경력직 채용’ 카드나 오늘의 규칙에 따라 나오는 떡이 달라집니다. 3배 피해는 기본 4%, ‘성과급 한 방’ 카드 한 장에 12%p씩 늘어요.</p>`);
P.staff = function () {
  const S = M.get(); U.sheet('직원', `<p class="note" style="margin-top:0">대표 직원 한 명의 기술을 가지고 출근해요. 합칠 때마다 기술이 차오릅니다.</p><button class="tv" data-go="show">${ic('i_tv')}<span><b>이 게임을 만드는 떡들이에요</b>유튜브 멘탈가루에서 회사 생활 보기</span></button>${M.HERO_IDS.map(id => { const h = TS.HEROES[id], l = M.hlv(id), q = M.HERO_GET[id], st = S.heroes[id] || { f: 0 }, [nf, nb] = M.hneed(id), sel = S.hero === id; const im = U.portrait(h.tier, l ? '' : 'stone'); let b; if (!l) b = q[0] === 'gem' ? btn('buy:' + id, '금콩 ' + q[1], 'gold') : q[0] === 'grade' ? btn('x', M.GRADES[q[1]][1], 'gray', 1) : btn('pass', '사원증', 'gray'); else b = sel ? btn('x', '출근 중', 'blue', 1) : btn('pick:' + id, '대표로', 'blue'); return `<div class="it ${sel ? 'hot' : ''}"><img alt="" src="${im}"><div class="t"><h3>${h.name}${l ? ` <small style="font:13px Jua;color:var(--mute)">Lv.${l}</small>` : ''}</h3><p><b style="color:var(--red)">${h.skill}</b> — ${h.txt}</p>${l && l < 10 ? `<div class="pgb"><i style="width:${Math.min(100, st.f / nf * 100)}%"></i><span>조각 ${st.f}/${nf}</span></div>` : !l && st.f ? `<div class="pgb"><i style="width:${Math.min(100, st.f / 30 * 100)}%"></i><span>조각 ${st.f}/30</span></div>` : ''}</div><div style="display:grid;gap:6px">${b}${l && l < 10 && st.f >= nf ? btn('up:' + id, '콩 ' + fmt(nb), 'green', S.bean < nb) : ''}</div></div>`; }).join('')}
  <h3 style="margin:16px 4px 8px">승진 도감 <small style="font:13px Jua;color:var(--mute)">가장 높이 올려 본 직급: ${TS.NAMES[S.max]}</small></h3><div class="g4">${TS.NAMES.slice(1).map((n, i) => `<div class="cell ${i + 1 > S.max ? 'lock' : ''}"><img alt="" src="${U.portrait(i + 1, '', undefined)}" style="width:58px;height:58px"><b>${i + 1 > S.max ? '???' : n}</b>${i + 1 > S.max ? '' : TS.TTEOK[i + 1]}${[3, 5, 7, 8].includes(i + 1) && i + 1 <= S.max ? `<button class="on" data-a="ep:${i + 1}">나온 영상</button>` : ''}</div>`).join('')}</div>`, a => { const [k, id] = a.split(':'); if (k === 'pick') { S.hero = id; M.save(); AUD.sfx('squish'); P.staff(); } else if (k === 'buy') { if (M.hbuy(id)) { U.again = P.staff; U.reward([['hero', id]], '새 직원 입사!'); } else U.toast('금콩이 모자라요'); } else if (k === 'up') { if (M.hup(id)) { AUD.sfx('up'); P.staff(); } } else if (k === 'pass') P.pass(); else if (k === 'ep') SHOW.watch(+id); });
};
P.invest = function () { const S = M.get(); U.sheet('회사 투자', `<p class="note" style="margin-top:0">콩으로 회사를 키워요. 한 번 올린 것은 계속 남습니다. <b>가진 콩 ${fmt(S.bean)}</b></p>${Object.entries(M.INVEST).map(([k, v]) => { const l = S.inv[k], c = M.cost(k), mx = l >= v.max; return row(v.icon, `${v.name} <small style="font:13px Jua;color:var(--mute)">Lv.${l}</small>`, `${v.txt} +${+(l * v.per).toFixed(2)}${v.unit} → <b style="color:var(--green2)">+${+((l + 1) * v.per).toFixed(2)}${v.unit}</b>`, btn(k, mx ? '최고' : '콩 ' + fmt(c), 'gold', mx || S.bean < c)); }).join('')}`, k => { if (M.invest(k)) { AUD.sfx('up'); const t = $('#sheet .card').scrollTop; P.invest(); $('#sheet .card').scrollTop = t; } }); };
P.attend = function () { const S = M.get(), n = S.att.n % 7, r = M.attReady(); U.sheet('출근 도장', `<div class="g4">${M.ATT.map((a, i) => { const d = i < n || (!r && n === 0 && S.att.n > 0), [q, t] = M.rname(a); return `<div class="cell ${d ? 'done' : ''} ${i === n && r ? 'sel' : ''}">${ic(q)}<b>${i + 1}일째</b>${t}</div>`; }).join('')}</div>${btn('ok', r ? '오늘 도장 찍기' : '내일 다시 만나요', 'red', !r).replace('class="btn', 'class="btn wide')}<p class="note">하루 빠져도 처음으로 돌아가지 않아요.</p>`, () => { const x = M.attend(); if (x) { U.again = P.attend; U.reward([x], '출근 완료!'); } }); };
P.quest = function () { M.roll(); const S = M.get(); U.sheet('오늘 업무', S.q.l.map(k => { const q = M.QUESTS[k], p = Math.min(q[1], S.q.p[k] || 0), c = S.q.c.includes(k), d = p >= q[1]; return `<div class="it">${ic(q[2])}<div class="t"><h3>${q[0]}</h3><div class="pgb"><i style="width:${p / q[1] * 100}%"></i><span>${fmt(p)} / ${q[1]}</span></div></div>${btn(k, c ? '완료' : '받기', 'green', c || !d)}</div>`; }).join('') + '<p class="note">세 개를 다 하면 마지막에 금콩 35개를 드려요. 내일 새 업무가 나옵니다.</p>', k => { const r = M.qclaim(k); if (r) { U.again = P.quest; U.reward([r]); } }); };
P.pass = function () { const S = M.get(), l = M.plv(), c = r => { const [i, n] = M.rname(r); return ic(i) + `<span>${esc(n)}</span>`; }; U.sheet('사원증 PASS', `<div class="it hot">${ic('i_id')}<div class="t"><h3>시즌 1 · 떡국 시즌</h3><p>출근하고 업무를 하면 올라가요</p><div class="pgb"><i style="width:${l >= 20 ? 100 : (S.pass % 60) / 60 * 100}%"></i><span>${l}단계 · ${S.pass % 60}/60</span></div></div>${S.premium ? '' : FREE ? btn('buy', S.wins >= 3 ? '열기' : `칼퇴 ${S.wins}/3`, 'red', S.wins < 3) : btn('buy', '4,900원', 'red')}</div>${M.passReady() ? btn('all', '받을 수 있는 것 모두 받기', 'green').replace('class="btn', 'style="margin-bottom:10px" class="btn wide') : ''}<div class="pr"><b>모두</b><b></b><b style="color:#c97800">사원증</b></div>${M.PASS.map((p, i) => { const n = i + 1; return `<div class="pr"><div class="${n <= S.pf ? 'got' : n > l ? 'off' : ''}">${c(p.f)}</div><b>${n}</b><div class="prem ${S.premium && n <= S.pp ? 'got' : n > l || !S.premium ? 'off' : ''}">${c(p.p)}</div></div>`; }).join('')}`, a => { if (a === 'buy') (FREE ? (n, w, f) => { if (S.wins >= 3) { AUD.sfx('cash'); f(); } } : U.pay)('사원증 PASS', 4900, () => { S.premium = 1; M.save(); P.pass(); U.toast('사원증이 나왔어요. 회장님도 입사!'); }); else if (a === 'all') { const g = {}; const add = r => { M.give(r); const k = r[0] + (typeof r[1] === 'string' ? r[1] : ''); if (g[k] && typeof r[1] === 'number') g[k][1] += r[1]; else g[k] = r.slice(); }; while (S.pf < l) add(M.PASS[S.pf++].f); if (S.premium) while (S.pp < l) add(M.PASS[S.pp++].p); M.save(); U.again = P.pass; U.reward(Object.values(g)); } }); };
P.gift = function () { const S = M.get(); U.sheet('떡 돌리기', `<div style="text-align:center">${ic('i_gift').replace('class="ic"', 'class="ic" style="font-size:130px"')}</div><p class="note" style="text-align:center;font-size:15px">좋은 일이 생기면 떡을 돌리는 게 우리 전통!<br>링크를 받은 친구는 <b>콩 300 + 금콩 10</b>을 받아요.</p>${btn('go', S.free.gift ? '한 번 더 돌리기' : '떡 돌리고 금콩 15 받기', 'red').replace('class="btn', 'class="btn wide')}<p class="note">보낸 사람 보상은 하루 한 번이에요.</p>`, async () => { const r = await NET.share(`${S.name || '친구'}님이 떡을 돌렸어요! 받으면 콩 300 + 금콩 10`, NET.gift({ name: S.name, id: Math.floor(Math.random() * 9e8) })); U.shared(r); if (r !== 'no') { if (!S.free.gift) { S.free.gift = 1; S.gem += 15; U.toast('떡을 돌렸어요! 금콩 +15'); } M.quest('share'); M.save(); P.gift(); } }); };
U.over = (html, cb) => { const d = document.createElement('div'); d.className = 'over'; d.innerHTML = html; $('#game').append(d); U.icons(d); d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { AUD.sfx('click'); cb(b.dataset.a, b); } }); return d; };
U.shared = r => {                                                            // 복사가 막힌 곳에서는 글을 직접 보여 준다(뒤에 있던 창은 그대로 둔다)
  if (r === 'copied') U.toast('링크를 복사했어요. 카톡에 붙여 넣으세요!', 2600); else if (r !== 'shared' && r !== 'no') { const d = document.createElement('div'); d.className = 'over'; d.innerHTML = `<div class="box"><h2>링크 보내기</h2><p>아래 글을 길게 눌러 복사해 주세요.</p><textarea class="code" rows="7" readonly>${esc(r)}</textarea><div class="bs"><button class="btn gray wide"><b>닫기</b></button></div></div>`; $('#game').append(d); const t = d.querySelector('textarea'); t.onclick = () => { t.focus(); t.setSelectionRange(0, t.value.length); }; d.querySelector('button').onclick = () => { AUD.sfx('click'); d.remove(); }; }
};
const QP = { 3: '또 졌습니다. 넵!', 5: '버그 확인하다 나온 점수입니다', 7: '5분만 하려고 했는데~', 8: '이 점수, 오늘까지 넘어 봐!', 10: '회의 시간에 했어요. 비밀이에요', 11: '천천히 올라오게' };
P.friend = function () {
  const S = M.get(); U.sheet('친구', `${root.HOST ? '' : `<div class="it">${ic('i_id')}<div class="t"><h3>내 이름</h3><input class="code" id="nick" maxlength="6" placeholder="친구에게 보일 이름" value="${esc(S.name)}"></div></div>`}${row('i_trophy', '도전장 보내기', '같은 떡 순서로 내 점수에 도전! 한 판이 끝나면 결과 화면에서 보낼 수 있어요')}${row('i_sos', '구조 요청', '넘치기 직전 찜기를 친구에게 보내면 친구가 떡 6개로 살려 줘요')}<div class="it">${ic('i_book')}<div class="t"><h3>받은 링크 열기</h3><input class="code" id="incode" placeholder="친구가 보낸 링크 붙여 넣기"></div>${btn('open', '열기', 'blue')}</div>${NET.live ? `<div class="it">${ic('p_twin')}<div class="t"><h3>실시간 대결 방</h3><p>친구와 같은 방 번호를 넣으면 바로 겨뤄요</p><input class="code" id="rcode" inputmode="numeric" maxlength="4" placeholder="숫자 4자리"></div>${btn('room', '입장', 'green')}</div>` : ''}${root.HOST && HOST.rank ? btn('rank', '토스 순위표 보기', 'yellow').replace('class="btn', 'class="btn wide') : ''}<h3 style="margin:16px 4px 8px">오늘의 출근 · 사내 순위</h3>${M.ranks().map((x, i) => `<div class="it rk${x.me ? ' me' : ''}"><b class="no">${i + 1}</b><img alt="" src="${U.portrait(x.me ? TS.HEROES[S.hero].tier : x.t, x.me ? 'happy' : '')}"><div class="t"><h3>${esc(x.n)}</h3><p>${x.me ? (i ? `${M.aim().n}까지 ${fmt(M.aim().s - x.s)}점` : root.HOST ? '오늘의 1등 직원!' : '오늘의 1등 테스터!') : QP[x.t]}</p></div><b>${fmt(x.s)}</b></div>`).join('')}${btn('dy', '오늘의 출근 하러 가기', 'red').replace('class="btn', 'class="btn wide')}<p class="note">직원 점수는 게임이 정한 목표 점수예요. 날마다 새로 바뀝니다.</p>`, a => { if (a === 'open') { const c = NET.read($('#incode').value); if (!c) return U.toast('링크를 다시 확인해 주세요'); $('#sheet').hidden = true; U.cb.code(c); } else if (a === 'room') { const v = $('#rcode').value.replace(/\D/g, ''); if (v.length !== 4) return U.toast('숫자 4자리를 넣어 주세요'); $('#sheet').hidden = true; U.cb.room(v); } else if (a === 'dy') { $('#sheet').hidden = true; U.cb.daily(); } else if (a === 'rank') HOST.rank(); });
  if (!root.HOST) $('#nick').addEventListener('change', e => { S.name = e.target.value.replace(/[<>&"'\\]/g, '').trim().slice(0, 6); M.save(); U.toast('이름을 저장했어요'); });
};
P.stock = function () { const S = M.get(); U.sheet('우리 회사 주가', `<canvas id="bigc" style="width:100%;height:210px;background:#fff;border-radius:18px;display:block;margin-bottom:12px"></canvas><p class="note">출근할 때마다 봉이 하나씩 생겨요. 칼퇴하고 떡상을 많이 할수록 크게 오르고, 오전에 일찍 굳으면 조금 내려요. 게임 속 가짜 회사 이야기입니다.</p><div class="g3">${M.GRADES.map((g, i) => `<div class="cell ${i === M.grade() ? 'sel' : ''}"><b>${g[1]}</b>${fmt(g[0])}원~</div>`).join('')}</div>`); U.chart($('#bigc'), S.hist, { n: 40, min: 14 }); };
P.set = function () { const S = M.get(), on = k => S.set[k] && !(root.QUIET && (k === 'snd' || k === 'mus')), sw = (k, t, d) => `<div class="it" style="padding:11px 14px"><div class="t"><h3>${t}</h3>${d ? `<p>${d}</p>` : ''}</div><button class="sw ${on(k) ? 'on' : ''}" data-a="${k}" role="switch" aria-checked="${!!on(k)}" aria-label="${t}"></button></div>`; U.sheet('설정', sw('snd', '효과음') + sw('mus', '음악') + sw('vib', '진동', '아이폰에서는 진동이 안 될 수 있어요') + sw('shake', '화면 흔들림') + sw('low', '가볍게 보기', '오래된 폰에서 버벅이면 켜 주세요') + (root.INSTALL ? `<div class="it" style="padding:11px 14px"><div class="t"><h3>${root.INSTALL_T || '홈 화면에 추가'}</h3><p>${root.INSTALL_T ? '거기서 홈 화면에 추가할 수 있어요' : '앱처럼 바로 열 수 있어요'}</p></div>${btn('inst', root.INSTALL_T ? '열기' : '추가', 'green')}</div>` : '') + `${FREE ? '' : `<div class="it" style="padding:11px 14px"><div class="t"><h3>한 달 결제 한도</h3><p>스스로 정하는 한도예요</p></div>${btn('lim', S.lim.max ? fmt(S.lim.max) + '원' : '없음', 'gray')}</div>`}${btn('how', '게임 방법', 'purple').replace('class="btn', 'class="btn wide')}<div style="height:9px"></div>${btn('odds', '확률 안내', 'blue').replace('class="btn', 'class="btn wide')}${root.SHARE_SUB && !root.HOST ? `<div style="height:9px"></div><a class="btn green wide" target="_blank" rel="noopener" href="${root.SHARE_URL}about.html" style="text-decoration:none"><b>게임 소개와 요령</b></a>` : ''}<div style="height:9px"></div>${btn('tut', '처음 설명 다시 보기', 'gray').replace('class="btn', 'class="btn wide')}<div style="height:9px"></div>${btn('wipe', '처음부터 다시 시작', 'gray').replace('class="btn', 'class="btn wide')}<p class="note">오늘 놀이 시간 ${Math.floor((U.played || 0) / 60)}분 · 1시간마다 쉬어 가라고 알려 드려요. 무료 공개판 1.7 · 제작 멘탈상사<br>지금 화면 1초에 ${U.fps || 60}장 · 선명도 ${U.sharp || 4}/4<br>글꼴: Bagel Fat One, 주아(SIL OFL)</p>`, a => { if (a === 'odds') P.odds(); else if (a === 'inst') root.INSTALL && root.INSTALL(); else if (a === 'lim') { const L = [30000, 70000, 150000, 0], i = L.indexOf(S.lim.max); S.lim.max = L[(i + 1) % L.length]; M.save(); P.set(); } else if (a === 'how') GUIDE.how(); else if (a === 'tut') { S.tut = 0; S.gd = {}; M.save(); U.toast('다음 출근 때 설명이 나와요'); } else if (a === 'wipe') U.modal(`<div class="box"><h2>정말 처음부터?</h2><p>주가와 직원, 콩이 모두 사라지고 되돌릴 수 없어요.</p><div class="bs2">${btn('no', '아니요', 'green')}${btn('yes', '모두 지우기', 'red')}</div></div>`, k => { U.shut(); if (k === 'yes') { M.wipe(); U.cb.set(); U.close(); } }); else { if (root.QUIET && (a === 'snd' || a === 'mus')) { root.QUIET = 0; S.set[a] = 1; } else S.set[a] = S.set[a] ? 0 : 1; M.save(); U.cb.set(); P.set(); } }); };
U.P = P; root.UI = U;
})(self);

// 굳기 전에 퇴근 — 안내: 이기는지 지는지(퇴근·굳음 두 막대), 급한지 여유인지(상황 세 단계), 지금 할 일 한 줄
// 규칙은 건드리지 않고 보기만 한다. 그래서 도전장·오늘의 출근은 예전과 똑같이 돌아간다.
(function (root) {
'use strict';
const { W, H, R, HOUR, DAY_END, NAMES, HEROES, BOSSES } = TS, clamp = TS.clamp, $ = s => document.querySelector(s), sq = v => v * v;
// 직급마다 합치는 순간 나가는 기술: [이름, 하는 일]
const POW = [null, null, ['콩 던지기', '업무 하나를 톡 때려요'], ['가루 뿌리기', '옆 업무까지 같이 때려요'], ['세로줄 찌르기', '그 줄의 업무를 모두 찔러요'], ['붙잡아 두기', '업무를 못 움직이게 붙잡아요'], ['팥 다섯 발', '여기저기 다섯 발을 쏴요'], ['전부 밀어내기', '모든 업무를 한 칸 밀어내요'], ['반려 도장 쾅', '제일 센 업무를 크게 때려요'], ['무지개 빔', '모든 업무를 한꺼번에 때려요'], ['전부 얼리기', '모든 업무를 때리고 얼려요'], ['전부 완료', '업무를 싹 끝내 버려요']];

// ── 맥박: 봇 240판에서 '20초 안에 굳는가'를 가장 잘 맞힌 값(제일 높은 떡과 찜기 평균 높이를 반씩)으로 상황을 셋으로 나눈다 ──
const LV = { hi: .80, lo: .74, bi: .50, bo: .45 };
// 이대로 두면 몇 박자 뒤에 찜기에 닿나(규칙의 _beat와 같은 셈)
function beats(f) { let row = f.row, k = f.n, st = f.stun; for (let n = 1; n < 9; n++) { k++; if (st > 0) { st--; continue; } if (k % f.def.every) continue; row -= f.def.hop && k % 2 === 0 ? 2 : 1; if (row <= 0) return n; } return 9; }
class Pulse {
  constructor() { this.p = this.raw = this.hard = this.st = this.up = this.dn = this.held = 0; this.over = false; this.near = []; this.first = 1; }
  read(s, dt) {
    const col = new Float32Array(20); let top = 0;
    for (const b of s.bodies) { if (!b.touch || b.age < .5) continue; top = Math.max(top, b.y + b.r * .4); for (let c = Math.max(0, Math.floor((b.x - b.rr) * 2)); c < 20 && c <= (b.x + b.rr) * 2; c++) { const dx = (c + .5) / 2 - b.x; if (Math.abs(dx) < b.rr) col[c] = Math.max(col[c], b.y + Math.sqrt(b.rr * b.rr - dx * dx)); } }
    let av = 0; for (const v of col) av += v; this.raw = .5 * Math.min(top / s.line, 1.15) + .025 * av / H; if (this.first) { this.p = this.raw; this.first = 0; } this.p += (this.raw - this.p) * Math.min(1, dt * 5);
    this.over = s.danger > 0; let h = clamp((this.p - .10) / .82, 0, 1) * .92; if (this.over) h = Math.max(h, .92 + .08 * clamp(s.danger / s.s.grace, 0, 1)); this.hard = h;
    const beat = TS.TUNE.beat * s.s.beat * (s.overtime ? Math.max(.62, 1 - (s.t - DAY_END) / 420) : 1), rest = beat - s.beatT + (s.freeze || 0) * beat; this.near = [];
    for (const f of s.foes) { if (f.boss || f.dead || f.hp <= f.inc) continue; const n = beats(f); if (n < 3) this.near.push({ id: f.id, x: f.x, n, t: rest + (n - 1) * beat, k: f.def.stones, name: f.def.name }); } this.near.sort((a, b) => a.t - b.t);
    const aim = s.foes.some(f => f.boss && f.aim && !f.dead), busy = this.near.length > 1 || aim, want = this.over || this.p >= LV.hi ? 2 : this.p >= LV.bi || busy ? 1 : 0; this.held += dt;
    if (want > this.st) { this.dn = 0; this.up += dt; if (this.over || aim || this.up >= .25) { this.st = want; this.up = this.held = 0; return 1; } }
    else { this.up = 0; const ok = this.st === 2 ? !this.over && this.p < LV.lo : this.st === 1 && this.p < LV.bo && !busy; this.dn = ok ? this.dn + dt : 0; if (this.dn >= 1.2) { this.st--; this.dn = 0; const k = this.held; this.held = 0; this.was = k; return -1; } }
    return 0;
  }
}
// t 직급이 되면 누구를 때리나(규칙의 _attack과 같은 고르기)
function targets(s, t, x) {
  const F = s.foes.filter(f => !f.dead); if (!F.length) return []; let m = null, bs = 1e9; for (const f of F) { if (f.hp <= f.inc) continue; const q = f.row * 2.2 + Math.abs(f.x - x) * .55 + (f.boss ? 3 : 0); if (q < bs) { bs = q; m = f; } } m = m || F[0];
  const L = t <= 2 || t === 5 ? [m] : t === 3 ? F.filter(o => o === m || sq(o.x - m.x) + sq(o.row - m.row) < 5) : t === 4 ? (q => q.length ? q : [m])(F.filter(f => Math.abs(f.x - x) < 1.1 + f.w)) : t === 8 ? (q => F.filter(o => o === q || sq(o.x - q.x) + sq(o.row - q.row) < 7))(F.reduce((a, b) => b.hp > a.hp ? b : a)) : F; return L.map(f => f.id);
}
// 지금 든 떡을 놓으면 바로 합쳐지는 자리(위험할 때는 높이 있는 짝부터)
function spot(s, high, red) {
  const c = s.cur, wild = c === 13, t = wild ? 3 : c, r = R[t]; let best = null;
  for (let i = 0; i <= 60; i++) {
    const x = r + (W - 2 * r) * i / 60; let y = r, h = null; for (const b of s.bodies) { const dx = b.x - x, q = b.rr + r; if (Math.abs(dx) < q) { const yy = b.y + Math.sqrt(q * q - dx * dx); if (yy > y) { y = yy; h = b; } } } if (!h || h.kind !== 0 || h.t > 10 || !(wild || h.t === t) || (!high && red && red.some(q => q.n === 1 && (Math.abs(q.x - x) < 1.9 || Math.abs(q.x - h.x) < 1.6)))) continue;   // 한가할 때는 곧 돌떡이 떨어질 줄을 권하지 않는다
    let v = (high ? h.y * 1.4 : 0) - Math.abs(h.x - x) * 3; for (const b of s.bodies) if (b !== h && b.kind === 0 && b.t === h.t + 1 && sq(b.x - h.x) + sq(b.y - h.y) < sq(b.rr + h.rr + .9)) v += 5; if (!best || v > best.v) best = { v, x, y, id: h.id };
  }
  return best;
}

const G = { POW, Pulse, targets, spot, beats, LV }; let P = null, C = {}, run = null, stage = null, dpr = 1, nov = 0, on = 0, cur = { p: 0, at: 0, end: 0 }, hid = 0, lastCo = 0, idle = 0, fin = null, line = 0, heart = 0, ovT = 0, ovD = 0, rel = 0, foeMx = 0, clr = -99, tipT = 0, relN = 0, Q = [], hitN = 0;
const yp = y => Math.round((stage.fy0 - y * stage.u) / dpr) + 'px';   // 찜기 안 높이 → 화면 위치(첫 화면에서 내려오는 중에도 제자리)
const now = () => performance.now(), S = () => META.get(), set = (k, v, f) => { if (C[k] !== v) { C[k] = v; f(v); } }, mmss = t => { t = Math.max(0, Math.ceil(t - .001)); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); };
const HR = { 10: '한 시간 버텼어요!', 11: '점심까지 한 시간!', 12: '점심시간까지 생존!', 13: '졸음과의 싸움 시작', 14: '오후 업무는 더 단단해요', 15: '간식 먹을 힘은 남았다', 16: '퇴근까지 두 시간!' };   // 한 시간(25초)마다 한마디
const FACE = ['happy', '', 'panic', 'dry'], WORD = ['여유', '바쁨', '위험!', '넘침!'];

// ── 한 줄 안내: 화면에 하나만. 급한 것이 덜 급한 것을 밀어내고, 밀려난 말은 나중에 다시 띄우지 않는다 ──
// p: 4 곧 떨어질 업무·보스 · 3 처음 배우는 것 · 2 알려 주는 말 · 1 혼잣말
G.say = function (t, o = {}) {
  const e = $('#hint'), p = o.p || 2, n = now(); if (P && P.over && p < 5 && on) return false; if (!e.hidden && n < cur.end && (p < cur.p || (p === cur.p && n - cur.at < 1100 && !o.force))) return false;
  const ms = o.ms || 2400; e.className = 'p' + p + (o.c ? ' ' + o.c : ''); e.innerHTML = UI.esc(t) + (o.s ? `<small>${UI.esc(o.s)}</small>` : ''); e.style.top = '';
  if (on && stage && (o.pos === 'mid' || (!o.pos && P && P.p < .50))) { e.classList.add('mid'); e.style.top = yp(H * .70); }
  e.hidden = true; void e.offsetWidth; e.hidden = false; cur = { p, at: n, end: n + ms }; clearTimeout(hid); hid = setTimeout(() => { e.hidden = true; }, ms); return true;
};
G.hush = function () { $('#hint').hidden = true; cur.end = 0; clearTimeout(hid); };
// 한 번만 가르치는 말. 못 띄웠으면 다음 기회에 다시 시도한다
const known = k => (S().gd || (S().gd = {}))[k];
function coach(k, t, o = {}) { if (known(k) || now() - lastCo < (o.gap === undefined ? 3300 : o.gap)) return false; if (!G.say(t, Object.assign({ p: 3, ms: 2700, c: 'co' }, o))) return false; S().gd[k] = 1; META.save(); lastCo = now(); AUD.sfx('pick', { v: .5, r: 1.2 }); return true; }
const later = (d, f) => { const r = run; Q.push(setTimeout(() => { if (run === r && on) f(); }, d)); };
const reveal = k => { const h = $('#hud'); if (h.classList.contains('n-' + k)) { h.classList.remove('n-' + k); const e = $({ hero: '#bhero', stamp: '#bstamp', luck: '#luckw', xp: '#xpw' }[k]); e.classList.add('newb'); setTimeout(() => e.classList.remove('newb'), 2600); } };
const point = (k, ms = 2700) => { const e = $(k); e.classList.add('newb'); setTimeout(() => e.classList.remove('newb'), ms); };

G.start = function (s, r, st) {
  P = new Pulse(); C = {}; run = r; stage = st; dpr = st.d; on = 1; cur = { p: 0, at: 0, end: 0 }; idle = heart = line = ovT = ovD = rel = foeMx = tipT = relN = hitN = 0; clr = -99; fin = null; lastCo = 0; Q.forEach(clearTimeout); Q = []; { const g = S().gd || (S().gd = {}); g.n = (g.n || 0) + 1; nov = g.n < 4 ? 1 : 0; }
  const h = $('#hud'); for (const k of ['hero', 'stamp', 'luck', 'xp']) h.classList.toggle('n-' + k, !!(r.tut && s.t < 20)); h.classList.remove('sos'); $('#dz').hidden = true; P.read(s, .1); G.frame(s, 0, 0);
};
G.off = function (cls) { on = 0; P = null; run = null; C = {}; if (stage) stage.gd = null; const h = $('#hud'); h.classList.remove('n-hero', 'n-stamp', 'n-luck', 'n-xp'); h.classList.toggle('sos', cls === 'sos'); $('#dz').hidden = true; Q.forEach(clearTimeout); Q = []; };
G.touch = function () { idle = 0; if (fin) fin.t = 0; };
Object.defineProperty(G, 'pulse', { get: () => P });

// ── 0.1초마다: 상황 읽기 ──
G.tick = function (s) {
  if (!on || !P || s.over) return; const k = P.read(s, .1), t = s.now;
  if (k > 0 && P.st === 2) { if (!P.over) coach('tight', '꽉 찼어요! 합쳐서 낮추세요', { p: 4, gap: 0 }); point('#mood', 900); if (s.charge >= HEROES[s.hero].need) point('#bhero'); else if (s.stamps > 0) point('#bstamp'); reveal('stamp'); }
  if (k < 0 && P.st === 1 && P.was > 3) relief(s, '휴, 고비 넘겼다!');
  // 처음 배우는 것들: 그 일이 실제로 생겼을 때만 한 줄
  const fr = s.foes.find(f => !f.boss && f.row <= 6.1), nr = P.near[0]; if (run.tut && t < 3) return;
  if (nr && nr.n === 1 && nr.t < 2.3) coach('land', '찜기에 닿으면 돌떡이 돼요!', { p: 4, gap: 1200 });
  if (fr && known('merge')) coach('foe', '업무는 위에서 한 칸씩 내려와요');
  if ((P.p > .34 && t > 12) || t > 30) { if (coach('line', '떡이 이 선을 넘으면 굳어요!')) line = 3.4; }
  if (s.charge >= HEROES[s.hero].need) { reveal('hero'); if (coach('hero', '기술이 찼어요! 얼굴을 누르세요', { s: HEROES[s.hero].txt, ms: 3400 })) point('#bhero', 5000); }
  if (s.stamps > 0 && t > 44) { reveal('stamp'); if (coach('stamp', '도장을 찍으면 바로 승진!', { s: '아래 도장을 누르고 떡을 콕' })) point('#bstamp', 5000); }
  if (s.luckBar > 78 && t > 8 && known('foe')) { reveal('luck'); if (coach('luck', '합칠수록 차올라 떡상이 터져요!')) point('#luckw', 3200); }
  if (s.xp / s.need > .55 && t > 8 && known('foe')) { reveal('xp'); if (coach('xp', '업무를 처리하면 복지 카드가 와요!')) point('#xpw', 3200); }
  // 큰 흐름: 보스 10초 전 · 절반 · 퇴근 25초 전 · 업무를 싹 비웠을 때
  if (!s.overtime && s.plan[s.bossI] && s.mode !== 'duel') { const q = s.plan[s.bossI], l = q[0] - s.t; if (l > 0 && l <= 10 && run.bw !== s.bossI && l > 4) { if (G.say(`${Math.ceil(l)}초 뒤 보스가 와요!`, { p: 4, ms: 2300, s: BOSSES[q[1]].name })) { run.bw = s.bossI; AUD.sfx('tick', { r: .8 }); } } }
  if (!s.overtime && s.t > DAY_END / 2 && !run.half) { run.half = 1; if (s.t < DAY_END / 2 + 4) { G.say('절반 왔어요! 이대로 퇴근까지', { p: 2, ms: 1900 }); AUD.sfx('hour', { r: 1.2 }); } }
  if (!s.overtime && s.t > DAY_END - 25 && !run.l25) { run.l25 = 1; if (s.t < DAY_END - 18) { G.say('퇴근까지 25초! 조금만 더', { p: 4, ms: 1900 }); AUD.sfx('hour', { r: 1.35 }); } }
  const n = s.foes.length; foeMx = Math.max(foeMx, n); if (!n && foeMx >= 3 && t - clr > 20) { clr = t; foeMx = 0; if (P.st < 2 && G.say('업무 0건! 잠깐 커피 타임', { p: 2, ms: 1700 })) { stage.sun = 1; AUD.sfx('cash', { v: .7 }); } } if (!n) foeMx = 0;
};
function relief(s, t) { if (s.now - rel < 9 && rel) return; rel = s.now; if (G.say(t, { p: 4, ms: 1500, c: 'ok', force: 1 })) { AUD.sfx('cash', { v: .8 }); AUD.sfx('up', { v: .6, r: .9 }); stage.sigh(); if (relN++ < 3) s._coin(5, W / 2, H * .8); } }

// ── 무대에서 벌어진 일 ──
G.on = function (e, s) {
  if (!on) return;
  switch (e.k) {
    case 'drop': idle = 0; fin = null; break;
    case 'merge': if (!known('merge')) later(run.tut ? 1250 : 500, () => coach('merge', '합치면 승진! 업무도 공격해요', { gap: 0 })); break;
    case 'stone': later(700, () => coach('stone', '돌떡은 옆에서 합치면 깨져요', { gap: 800 })); break;
    case 'hour': if (HR[e.h] && !s.overtime) G.say(`${e.h}:00  ${HR[e.h]}`, { p: 1, ms: 1700, pos: 'top', c: 'hr' }); break;
    case 'jackpot': reveal('luck'); break; case 'perk': reveal('xp'); break;
    case 'chose': G.say(TS.PERKS[e.id].name + ' 적용!', { p: 2, ms: 1500 }); break;
    case 'die': if (e.boss && !s.overtime) later(500, () => G.say(s.plan.length > (s.bossKill || 1) ? `보스 ${s.bossKill}/${s.plan.length} 처치!` : '마지막 보스 처치!', { p: 4, ms: 1700, c: 'ok' })); break;
    case 'full': case 'home': case 'sixpm': $('#dz').hidden = true; G.hush(); break;
  }
};

// ── 매 화면: 위쪽 상황판과 무대에 넘길 그림 ──
G.frame = function (s, dt, aim) {
  if (!on || !P) return; const lost = s.over && !s.win, ov = s.danger > 0 && !s.over, st = ov || lost ? 3 : P.st, l = DAY_END - s.t; idle += dt; line = Math.max(0, line - dt);
  set('st', st, v => { $('#bd').className = 's' + v; $('#mface').src = UI.portrait(3, FACE[v]); $('#mword').textContent = lost ? '굳음' : WORD[v]; });
  set('lab', s.overtime ? '야근 중' : s.holding ? '보스를 이겨야' : '퇴근까지', v => $('#tlab').textContent = v); set('num', s.overtime ? '' : s.holding ? '퇴근!' : mmss(l), v => $('#tnum').textContent = v || G.clock(s)); if (s.overtime) set('num2', G.clock(s), v => $('#tnum').textContent = v);
  // 퇴근 막대가 굳음보다 앞서면 금빛으로
  set('run', Math.max(3, s.maxTier) * 2 + (st > 1 ? 1 : 0), v => $('#runner').src = UI.portrait(v >> 1, v & 1 ? 'panic' : 'happy')); set('win', s.t > DAY_END * .3 && st < 2 && s.t / DAY_END > P.hard + .15 ? 1 : 0, v => $('.day').classList.toggle('win', !!v)); set('d', Math.round(clamp(s.t / DAY_END, 0, 1) * 400) / 4, v => { $('#dayf').style.width = v + '%'; $('#runner').style.left = Math.max(3.5, v) + '%'; $('.day').classList.toggle('wide', v > 24); });
  const hv = lost ? 100 : Math.round(P.hard * 100); if (C.hd !== undefined && hv < C.hd - 5 && dt) { if (hv > 12 && s.now > 16) coach('down', '합치면 굳음이 내려가요!', { gap: 1500, ms: 2100, c: 'co ok' }); $('#hardw').classList.remove('dn'); void $('#hardw').offsetWidth; $('#hardw').classList.add('dn'); } set('hd', hv, v => { $('#hardf').style.width = v + '%'; $('#hardn').textContent = v + '%'; });
  set('soon', !s.overtime && s.plan[s.bossI] && s.plan[s.bossI][0] - s.t < 10 ? s.bossI : -1, v => document.querySelectorAll('.day em').forEach((e, i) => e.classList.toggle('soon', i === v)));
  // 선을 넘은 순간부터: 다른 말은 모두 숨기고 남은 초만
  const dz = $('#dz'); if (ov) { if (dz.hidden) { G.hush(); stage.T.length = 0; dz.hidden = false; dz.style.top = yp(TS.DROP_Y + 2.5); } ovT += dt; ovD = 0; const q = Math.max(0, s.s.grace - s.danger); set('dz', q.toFixed(1), v => { $('#dzn').textContent = v; $('#dzf').style.width = clamp(q / s.s.grace, 0, 1) * 100 + '%'; }); }
  else if (!dz.hidden) { ovD += dt; if (ovD > .3) { dz.hidden = true; if (ovT > .5 && !s.over) relief(s, '휴, 살았다!'); ovT = 0; } }
  const use = !ov ? 0 : s.charge >= HEROES[s.hero].need ? 1 : s.stamps > 0 ? 2 : 3; set('use', use, v => { $('#bhero').classList.toggle('prs', v === 1); $('#bstamp').classList.toggle('prs', v === 2); if (v) $('#dzt').textContent = ['', '왼쪽 아래 기술을 누르세요!', '도장을 누르고 맨 위 떡에 콕!', '위쪽 떡을 합치면 살아요'][v]; });
  // 소리: 여유(기본) → 바쁨(북 하나 더) → 위험(더 빠르게 + 심장 소리)
  AUD.hot(Math.max([0, .42, 1, 1][st], s.boss ? .6 : 0, s.overtime ? .8 : 0)); const rt = st === 3 ? 1.11 : st === 2 ? 1.06 : 1; set('rate', rt, v => AUD.rate(v)); if (st > 1 && dt && !lost) { heart -= dt; if (heart <= 0) { heart = st === 3 ? .6 : 1.2; AUD.heart(st === 3 ? .8 : .45); stage.beatH = 1; } } else heart = .3;
  // 5초 동안 가만히 있거나 위험하면 바로 합쳐지는 자리를 비춰 준다
  tipT -= dt; if (tipT <= 0) { tipT = .25; const want = s.canDrop() && !s.over && (st > 1 || idle > (nov ? 3.5 : 5)); G._tip = want ? spot(s, st > 1, P.near) : null; if (G._tip) G._tip.idle = idle > (nov ? 3.5 : 5) ? 1 : 0; }
  stage.gd = { st, over: ov, nov, line, near: s.over ? [] : P.near, tip: s.canDrop() ? G._tip : null, fin, hits: targets, pow: POW };
};
G.clock = s => { const m = s.clockMin(), h = Math.floor(m / 60) % 24; return String(h).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); };
G.finger = function (x0, x1) { fin = { x0, x1, t: 0 }; };

// ── 처음 한 번: 이 게임이 무엇과 무엇의 달리기인지 큰 그림으로 ──
const DOOR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 21V3h11v18" fill="#7a4524" stroke="#ffe6bd" stroke-width="2" stroke-linejoin="round"/><path d="M16 5h3v16M2.500 21h19" fill="none" stroke="#ffe6bd" stroke-width="2" stroke-linecap="round"/><circle cx="12.600" cy="12.500" r="1.500" fill="#ffd84a"/></svg>'; G.DOOR = DOOR;
G.needRace = () => !known('race');
G.race = function (done) {
  const d = document.createElement('div'); d.id = 'race'; d.innerHTML = `<div class="rc"><h2>굳기 전에 퇴근!</h2><div class="rl a"><span>퇴근</span><div><i></i><img alt="" src="${UI.portrait(3, 'happy')}"></div><u>${DOOR}</u></div><p class="a">18시까지 버티면 <b>승리!</b></p><div class="rl b"><span>굳음</span><div><i></i></div><u><img alt="" src="${UI.portrait(3, 'dry')}"></u></div><p class="b">쌓일수록 차올라요. 꽉 차면 <b>끝…</b></p><small>화면을 누르면 바로 시작</small></div>`;
  $('#game').append(d); let ok = 0; const T = [[350, 'hour', 1], [1350, 'cash', 1], [2150, 'stone', .9], [3050, 'crack', .8]].map(q => setTimeout(() => AUD.sfx(q[1], { r: q[2], v: .8 }), q[0])); const end = () => { if (ok) return; ok = 1; T.forEach(clearTimeout); S().gd.race = 1; META.save(); d.classList.add('up'); setTimeout(() => d.remove(), 420); setTimeout(done, 300); }; d.addEventListener('pointerdown', e => { e.stopPropagation(); end(); }); setTimeout(end, 4300);
};

// ── 왜 졌나: 한 줄 까닭과 다음에 쓸 요령 하나 ──
G.why = function (s) {
  const B = s.bodies, n = B.length || 1, st = B.filter(b => b.hard).length, sm = B.filter(b => b.kind === 0 && b.t <= 3).length, h = s.charge >= HEROES[s.hero].need;
  if (h && s.stamps > 0) return ['기술과 도장을 남긴 채 굳었어요', '위험할 때 아래 두 단추를 누르세요']; if (h) return ['기술을 아껴 둔 채 굳었어요', `위험하면 '${HEROES[s.hero].skill}'부터 누르세요`]; if (s.stamps > 0) return ['승진 도장을 남긴 채 굳었어요', '맨 위 떡에 도장을 찍으면 시간을 벌어요'];
  if (st > 4 || st > n * .28) return [`돌떡 ${st}개가 자리를 뺏었어요`, '돌떡 바로 옆에서 합치면 깨져요']; if (s.leaks > 9) return [`업무 ${s.leaks}건을 놓쳐 돌떡이 됐어요`, '붉은 줄의 업무부터 처리하세요']; if (sm > n * .5) return ['작은 떡이 여기저기 흩어졌어요', '작은 떡은 한쪽에 모아 두세요']; return ['큰 떡들이 짝을 못 만났어요', '큰 떡은 한쪽 구석에 모아 두세요'];
};

// ── 게임 방법(멈춤 화면·설정에서 연다) ──
G.how = function () {
  const im = (t, m = '', z = 46) => `<img alt="" src="${UI.portrait(t, m)}" style="width:${z}px;height:${z}px">`, ic = (n, z = 40) => `<i class="ic" data-i="${n}" style="font-size:${z}px"></i>`, row = (a, h, p) => `<div class="hw"><div class="pic">${a}</div><div><b>${h}</b><p>${p}</p></div></div>`;
  const d = UI.over(`<div class="box how"><h2>게임 방법</h2><div class="hwl">${row(im(3, 'happy') + DOOR, '18시까지 버티면 퇴근', '맨 위 <em class="g">퇴근</em> 막대가 문에 닿으면 이겨요. <em class="r">굳음</em> 막대가 100%가 되면 져요.')}${row(im(1) + im(1) + '<q>→</q>' + im(2), '같은 떡끼리 닿으면 승진', '합치면 자리가 비고, 직급마다 다른 기술로 업무를 때려요.')}${row(ic('F_mail') + '<q>→</q>' + im(12, 'stone', 40), '업무가 찜기에 닿으면 돌떡', '붉은 줄은 곧 떨어진다는 뜻이에요. 돌떡은 바로 옆에서 합치면 깨져요.')}${row('<span class="lnx"></span>', '이 선을 3초 넘기면 굳어요', '숫자가 뜨면 위쪽 떡부터 합치거나 기술과 도장을 쓰세요.')}${row(im(HEROES[S().hero].tier) + ic('i_stamp'), '급할 땐 아래 두 단추', '왼쪽은 합칠수록 차는 기술, 오른쪽은 아무 떡이나 바로 승진시키는 도장이에요.')}<h3>직급마다 나가는 기술</h3><div class="pws">${POW.map((q, i) => q ? `<div>${im(i, '', 38)}<span><b>${NAMES[i]}</b> ${q[0]}<small>${q[1]}</small></span></div>` : '').join('')}</div></div><div class="bs"><button class="btn green wide" data-a="no"><b>알겠어요</b></button></div></div>`, a => { if (a === 'no') d.remove(); }); return d;
};
root.GUIDE = G;
})(self);

// 굳기 전에 퇴근 × 유튜브 멘탈가루 — 극장(영상 편성표)·영상 암호·오늘의 넵·채널에서 온 손님
(function (root) {
'use strict';
const CH = 'https://www.youtube.com/channel/UCbnM8t1eHfV75To4cjeHWyQ', M = META, U = UI, S = { CH, eps: [], next: [], codes: [], log: [] }, WHO = { 3: '가루 신입 · 테스트', 5: '찰떡 대리 · 개발', 7: '개떡 팀장 · 기획', 8: '시루떡 부장 · 출시' };
const T = s => Date.parse(s + ':00+09:00'), now = () => Date.now() + (S.shift || 0), num = (v, a, b) => Math.min(b, Math.max(a, +v || 0));
S.load = async function () {                                                  // 편성표는 show.json 하나만 고치면 바뀐다
  try {
    let r = null; if (self.SHOW_URL) r = await fetch(self.SHOW_URL, { credentials: 'omit' }).catch(() => null); if (!r || !r.ok) r = await fetch('show.json'); if (!r.ok) return; const d = await r.json();
    S.eps = (d.eps || []).filter(e => /^[\w-]{11}$/.test(e.id) && T(e.at)).map(e => ({ n: num(e.n, 0, 9999), id: e.id, at: T(e.at), t: String(e.t || '').slice(0, 80), b: e.b, c: e.c, s: e.s, f: e.f, a: e.a || [], g: String(e.g || '').slice(0, 40) })).sort((a, b) => a.at - b.at);
    S.next = (d.next || []).map(T).filter(Boolean); S.codes = (d.codes || []).filter(c => Array.isArray(c) && Array.isArray(c[1]));
    S.log = (d.log || []).filter(l => T(l.at) && Array.isArray(l.m)).map(l => ({ at: T(l.at), m: l.m.filter(q => WHO[q[0]]).slice(0, 4).map(q => [q[0], String(q[1] || '').slice(0, 60)]) })).sort((a, b) => a.at - b.at);
  } catch (e) { }
};
S.out = () => S.eps.filter(e => e.at <= now()); S.last = () => S.out().pop() || null; S.soon = () => S.eps.find(e => e.at > now()) || null;
S.when = t => { const d = new Date(t + 324e5), n = new Date(now() + 324e5), k = x => Math.floor(x.getTime() / 864e5), g = k(d) - k(n), h = d.getUTCHours(), hm = `${h < 12 ? '아침' : '저녁'} ${h % 12 || 12}시${d.getUTCMinutes() ? ' ' + d.getUTCMinutes() + '분' : ''}`; return (g === 0 ? '오늘' : g === 1 ? '내일' : `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`) + ' ' + hm; };
S.seen = () => { const s = M.get(), l = S.last(); if (l && s.ep !== l.n) { s.ep = l.n; M.save(); } }; S.isNew = () => { const l = S.last(); return !!l && M.get().ep !== l.n; };
const url = id => 'https://www.youtube.com/shorts/' + id, PC = {};
S.poster = function (e, off) {                                                // 배우들로 그 자리에서 만드는 포스터
  const k = e.n + (off ? 'x' : ''); if (PC[k]) return PC[k]; const s = root.STG; if (!s) return ''; const w = 210, h = 280, R = s.r, hx = c => { const m = /^#(..)(..)(..)$/.exec(c || '') || [0, 'f0', 'c0', '90']; return [1, 2, 3].map(i => parseInt(m[i], 16)); }, b = hx(e.b), c = hx(e.c);
  const cv = s.g.capture(w, h, () => { const L = s.g.light, o = JSON.stringify(L); Object.assign(L, { L: [-.5, .62, .6], key: [.62, .58, .50], amb: [.56, .54, .56], rim: [.55, .5, .45], bounce: [.10, .07, .05] }); s.lit(); const g = s.g;
    g.spr(R.px, w / 2, h / 2, w, h, 0, c[0], c[1], c[2], 255); g.spr(R.glow, w / 2, h * .30, w * 2.6, h * 1.9, 0, b[0], b[1], b[2], 255); g.spr(R.rays, w / 2, h * .42, h * 1.7, h * 1.7, .2, 255, 255, 255, 34);
    if (e.s) for (let i = 0; i < 26; i++) { const q = 5 + (i * 7) % 9; g.spr(R.dot, (i * 61.8) % w, (i * 97.3) % h, q, q, 0, 255, 255, 255, 170); }
    if (e.f && R['F_' + e.f[0]]) { const q = num(e.f[3], .1, 1.2) * w; g.spr(R['F_' + e.f[0]], num(e.f[1], 0, 1) * w, num(e.f[2], 0, 1) * h, q, q, .08); }
    for (const a of e.a.slice(0, 4)) { const t = num(a[0], 1, 11), x = num(a[1], 0, 1) * w, y = num(a[2], 0, 1) * h, r = num(a[3], .05, .7) * w; g.spr(R.shadow, x, y + r * .98, r * 2.3, r * .5, 0, 20, 8, 4, 130); g.flush(); s.piece(t, x, y, r, 0, a[4] || '', { v: { bt: 0, lkx: 0, lky: 0, ph: t } }); } g.flush(); Object.assign(L, JSON.parse(o)); s.lit(); });
  return PC[k] = cv.toDataURL('image/jpeg', .86);
};
// ── 멘탈가루 TV: 게임을 나가지 않고 이어서 본다. 영상을 끼워 넣을 수 없는 곳(원스토어 앱·클로드)에서는 유튜브로 열어 준다 ──
// 방금 나온 업무나 보스가 등장하는 편(편성표의 '게임에 생긴 것'에 그 이름이 있으면 그 편이다)
S.about = type => { const d = type === 'beam' ? TS.FOES.meet : TS.BOSSES[type] || TS.FOES[type]; return d ? S.out().find(e => e.g.includes(d.name)) || null : null; };
S.inside = () => (!root.HOST || root.HOST.inside) && !root.claude && /^http/.test(location.protocol);
S.watch = function (who, at) {                                                // who: 그 떡이 나온 편만 · at: 처음 볼 편 번호
  const all = S.out(), A = who ? all.filter(e => e.a.some(q => q[0] === who)) : all; if (!A.length) return U.toast(who ? '이 떡이 나온 편은 곧 공개돼요' : '첫 영상을 준비하고 있어요'); let i = Math.max(0, at ? A.findIndex(e => e.n === at) : A.length - 1), play = 0;
  AUD.sfx('click'); AUD.hold(1); try { root.HIT && root.HIT('tv'); } catch (e) { }
  const d = document.createElement('div'); d.className = 'over tvo'; d.innerHTML = `<div class="tvb"><header><b>멘탈가루 TV</b><button class="x" data-a="no" aria-label="닫기"></button></header><div class="scr"></div><div class="inf"><small></small><h3></h3><p></p></div><div class="ctl"><button class="btn gray" data-a="pv"><b>이전 편</b></button><a class="btn red" target="_blank" rel="noopener"><b>유튜브에서 보기</b></a><button class="btn green" data-a="nx"><b>다음 편</b></button></div></div>`; document.querySelector('#game').append(d);
  const q = c => d.querySelector(c), msg = e => { if (!/^https:\/\/www\.youtube(-nocookie)?\.com$/.test(e.origin)) return; try { const m = JSON.parse(e.data), st = m.event === 'onStateChange' ? m.info : m.info && m.info.playerState; if (st === 0) q('[data-a=nx]').classList.add('call'); if (st === 1) q('[data-a=nx]').classList.remove('call'); } catch (x) { } }; addEventListener('message', msg);
  const draw = () => {
    const e = A[i], scr = q('.scr'); q('.inf small').textContent = `${e.n}화 · ${S.when(e.at).replace(/ [아침저녁]+ .*/, '')}`; q('.inf h3').textContent = e.t; q('.inf p').innerHTML = e.g ? `이 편에서 게임에 생긴 것: <b>${U.esc(e.g)}</b>` : ''; q('a').href = 'https://www.youtube.com/shorts/' + e.id; q('[data-a=pv]').disabled = i < 1; { const n = q('[data-a=nx]'); n.classList.remove('call'); const up = S.soon(); n.disabled = i >= A.length - 1; n.querySelector('b').textContent = i < A.length - 1 ? '다음 편' : up && !who ? up.n + '화 곧 공개' : '최신 편'; }
    if (S.inside()) { scr.innerHTML = ''; const f = document.createElement('iframe'); f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; f.title = e.t; f.src = `https://www.youtube-nocookie.com/embed/${e.id}?autoplay=1&mute=${M.get().set.snd && !root.QUIET ? 0 : 1}&playsinline=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`; f.onload = () => { try { f.contentWindow.postMessage('{"event":"listening","id":1,"channel":"widget"}', '*'); } catch (x) { } }; scr.append(f); }
    else scr.innerHTML = `<a class="pst" target="_blank" rel="noopener" href="https://www.youtube.com/shorts/${e.id}"><img alt="" src="${S.poster(e)}"><i></i></a>`;
    const s = M.get(); if (i === A.length - 1 && !who && s.ep !== e.n) { s.ep = e.n; M.save(); }
  };
  d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const a = b.dataset.a; if (a === 'no') { S.off(); return; } i = Math.max(0, Math.min(A.length - 1, i + (a === 'nx' ? 1 : -1))); draw(); });
  S.off = () => { removeEventListener('message', msg); d.remove(); S.off = null; AUD.hold(0); if (!document.querySelector('#home').hidden) U.home(); }; draw();
};
// ── 극장 ──
S.sheet = function () {
  const o = S.out().slice().reverse(), up = S.eps.find(e => e.at > now()), nt = up ? up.at : S.next.find(t => t > now()), im = (t, m) => `<img alt="" src="${U.portrait(t, m)}">`;
  const row = e => `<div class="ep"><img alt="" src="${S.poster(e)}"><div class="t"><em>${e.n}화</em><h3>${U.esc(e.t)}</h3>${e.g ? `<p class="gm">게임에 생긴 것 <b>${U.esc(e.g)}</b></p>` : `<p>${S.when(e.at)}</p>`}<button class="btn red" data-a="ep${e.n}"><b>바로 보기</b></button></div></div>`;
  const code = S.codes.some(c => (!c[2] || now() <= T(c[2] + 'T23:59')) && (!c[3] || now() >= T(c[3]))) ? '<div class="it"><i class="ic" data-i="i_gift"></i><div class="t"><h3>영상 암호</h3><p>영상 끝에 나오는 암호를 넣으면 선물이 와요</p><input class="code" id="vcode" maxlength="16" placeholder="암호"></div><button class="btn green" data-a="code"><b>넣기</b></button></div>' : '';
  const lg = S.log.filter(l => l.at <= now()).pop(), le = S.last(), chat = lg ? `<div class="dv"><h3>멘탈상사 개발 단톡방</h3>${lg.m.map(([w, s]) => `<div class="bb${w === 3 ? ' me' : ''}"><img alt="" src="${U.portrait(w)}"><p><small>${WHO[w]}</small>${U.esc(s)}</p></div>`).join('')}</div>` : '';
  U.sheet('멘탈가루 극장', `<div class="mg"><div class="cast">${im(7)}${im(3, 'happy')}${im(5)}</div><p><b>이 게임을 만드는 떡들이에요</b>가루가 “넵!” 하고 떠안은 일이<br>게임 속 괴물이 됩니다. 깨야 퇴근해요.</p>${o.length ? '<button class="btn red wide" data-a="first"><b>1화부터 이어 보기</b><small>한 편에 30초, 게임은 그대로 두고 봐요</small></button>' : ''}<a class="btn gold wide" style="margin-top:9px" target="_blank" rel="noopener" href="${CH}?sub_confirmation=1"><b>유튜브 채널 구독하러 가기</b></a></div>
  ${nt ? `<div class="nx"><span>다음 편${up ? ` ${up.n}화` : ''}</span><b>${S.when(nt)} 공개</b></div>` : ''}${code}${chat}${o.slice(0, 6).map(row).join('') || '<p class="note">첫 영상을 준비하고 있어요.</p>'}${o.length > 6 ? `<a class="btn gold wide" style="margin-bottom:14px" target="_blank" rel="noopener" href="${CH}/shorts"><b>지난 이야기 더 보기</b></a>` : ''}
  ${le ? `<div class="it"><img alt="" src="${U.portrait(5)}"><div class="t"><h3>버그를 찾았다면</h3><p>영상 댓글로 알려 주세요. 버그인지 기능인지 찰떡 대리가 확인합니다</p></div><a class="btn blue" target="_blank" rel="noopener" href="${url(le.id)}"><b>댓글</b></a></div>` : ''}
  <div class="it"><img alt="" src="${U.portrait(3, 'fall')}"><div class="t"><h3>말랑송</h3><p>꾹꾹 누르면 넵! 말랑말랑 넵!</p></div><button class="btn blue" data-a="song"><b>듣기</b></button></div>
  <div class="it"><i class="ic" data-i="i_trophy"></i><div class="t"><h3>댓글로 자랑하기</h3><p>${M.get().rec ? U.esc(M.get().rec) : '한 판 놀고 오면 기록이 여기에 생겨요'}</p></div><button class="btn gold" data-a="brag" ${M.get().rec ? '' : 'disabled'}><b>복사</b></button></div>
  <p class="note">멘탈가루 채널과 이 게임은 같은 곳에서 만들어요.</p>`, a => {
    if (/^ep\d+$/.test(a)) return S.watch(0, +a.slice(2)); if (a === 'first') return S.watch(0, o.length ? o[o.length - 1].n : 0);
    if (a === 'code') { const r = S.redeem($v('#vcode')); if (typeof r === 'string') return U.toast(r); U.again = S.sheet; U.reward(r, '암호 해제!'); } else if (a === 'song') { AUD.duck(.12, 5.6); AUD.sfx('song', { top: 1, gap: 5 }); }
    else if (a === 'brag') NET.copy(M.get().rec).then(ok => U.toast(ok ? '복사했어요. 멘탈가루 영상 댓글에 붙여 넣어 보세요!' : '복사가 막혀 있어요. 화면을 찍어 올려 주세요', 2800));
  }); S.seen(); const n = document.querySelector('#nshow'); if (n) n.hidden = true;
};
const $v = q => { const e = document.querySelector(q); return e ? e.value : ''; };
// ── 영상 암호 ──
S.hash = s => { let h = 2166136261; for (const c of '멘탈상사' + String(s).replace(/[\s!.~]/g, '').toLowerCase()) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
S.redeem = function (s) {
  if (!String(s || '').trim()) return '암호를 넣어 주세요'; const h = S.hash(s), c = S.codes.find(q => q[0] === h), g = M.get(); if (!c) return '암호가 맞지 않아요'; if (c[2] && now() > T(c[2] + 'T23:59')) return '기간이 지난 암호예요'; if (g.codes.includes(h)) return '이미 쓴 암호예요';
  const ok = ['bean', 'gem', 'stamp', 'chest'], r = c[1].filter(q => Array.isArray(q) && ok.includes(q[0])).map(q => [q[0], Math.round(num(q[1], 1, 5000))]); g.codes.push(h); for (const q of r) M.give(q); M.save(); return r;
};
// ── 채널에서 온 손님 ──
S.guest = function () {
  const g = M.get(), first = !g.guest; const R = [['bean', 500], ['gem', 20], ['stamp', 1]]; AUD.sfx('v_neb');
  U.modal(`<div class="box"><div class="cast">${`<img alt="" src="${U.portrait(5)}"><img alt="" class="big" src="${U.portrait(3, 'happy', undefined, 264)}"><img alt="" src="${U.portrait(7)}">`}</div><h2>멘탈가루에서 오셨군요!</h2><p>영상 속 그 떡들이 만드는 게임이에요.<br>${first ? '테스트하러 오셨죠? 첫 출근 선물 챙겨 왔습니다. 넵!' : '오늘도 같이 테스트해요. 넵!'}</p><div class="bs"><button class="btn red wide" data-a="ok"><b>${first ? '선물 받고 시작' : '출근하러 가기'}</b></button></div></div>`, () => { U.shut(); if (first) { g.guest = 1; for (const q of R) M.give(q); M.save(); U.reward(R, '첫 출근 선물!'); } });
};
// ── 오늘의 넵 ──
S.nep = function (n = 1) { const g = M.get(), d = M.today(); if (!g.nep || g.nep.d !== d) g.nep = { d, n: 0, t: (g.nep && g.nep.t) || 0 }; g.nep.n += n; g.nep.t += n; M.quest('nep', n); return g.nep.n; };
S.SAY = [[], ['저 알바인데요?', '꿀~', '시급 주세요'], ['배우겠습니다!', '인턴입니다!', '적어 둘게요'], ['넵!', '넵!', '넵!', '또 졌습니다. 넵!', '퇴근은요…?'], ['연차 쓸게요', '속은 안 보여요'], ['넵.', '버그 아니고, 기능입니다.', '퇴근은, 저쪽입니다.', '커피 식어요'], ['눈이 안 떠져요…', '팥 떨어진다…'], ['가루야~ 잠깐만~!', '그거 있잖아, 그거', '하나만 더 넣자~', '5분이면 돼~'], ['어이, 신입!', '이거, 오늘까지!', '출시도 오늘까지!', '건물 아니다'], ['보너스 줄까?', '컬러풀하게 가자'], ['허허, 눈이 오네', '가족 같은 회사~'], ['나도 콩가루였지', '내일 상한가야']];
S.VO = [, , , 'v_neb', , 'v_dae', , 'v_tim', 'v_bu'];
root.SHOW = S; const P0 = U.go; U.go = n => n === 'show' ? (AUD.sfx('click'), S.sheet()) : P0(n);
})(self);

// 굳기 전에 퇴근 — 떡 유형과 찰떡궁합: 놓는 버릇으로 유형을 정하고, 친구 링크로 둘의 궁합을 본다(서버 없음: 유형 번호만 링크에 담는다)
(function (root) {
'use strict';
const Y = {}, U = UI, M = META, H = TS.HEROES, ID = ['garu', 'chal', 'gae', 'song', 'heuk', 'muji', 'baek', 'gold'];
// n 유형 이름 · t 한 줄 · w 무엇을 보고 정했나
Y.L = [
  { n: '넵봇형', t: '생각보다 손이 먼저 나가요', w: v => `떡을 ${v.gap.toFixed(1)}초에 하나씩 놓았어요` },
  { n: '척하면 척형', t: '말 안 해도 알아서 이어 붙여요', w: v => `한 번에 ${v.combo}연쇄까지 이었어요` },
  { n: '5분만 더형', t: '꼭 퇴근 직전에 일을 벌여요', w: v => v.ot ? '18시에 퇴근 안 하고 야근을 골랐어요' : `빨간 선 근처에서 ${Math.max(1, Math.round(v.risk))}초를 버텼어요` },
  { n: '연차 사수형', t: '위험한 일은 애초에 안 만들어요', w: () => '빨간 선 근처에는 거의 가지 않았어요' },
  { n: '꼼꼼 결재형', t: '서류 한 장도 그냥 안 넘겨요', w: v => v.leaks ? `놓친 업무가 ${v.leaks}건뿐이에요` : '놓친 업무가 하나도 없어요' },
  { n: '보너스 인생형', t: '운도 실력이라고 믿어요', w: v => `떡상을 ${v.jack}번이나 터뜨렸어요` },
  { n: '느긋한 사장형', t: '급한 일일수록 천천히 해요', w: v => `떡 하나에 ${v.gap.toFixed(1)}초씩 고민했어요` },
  { n: '야망 승진형', t: '올라갈 수 있으면 끝까지 올라가요', w: v => `${TS.NAMES[v.tier]}까지 승진시켰어요` },
];
Y.L.forEach((q, i) => { q.t0 = H[ID[i]].tier; q.who = H[ID[i]].name; });
// 둘의 궁합: 36가지 짝마다 점수와 한 줄. 어중간한 숫자는 이야깃거리가 안 되므로 88 이상 아니면 35 이하만 쓴다
const G = {
  '00': [19, '둘 다 “넵!” 하는데 일은 아무도 안 함'], '01': [98, '넵!과 넵.의 만남. 말 안 해도 통함'], '02': [11, '일은 가루가 하고 박수는 팀장님이 받음'], '03': [91, '연차 쓰는 법을 처음 알려 준 선배'],
  '04': [17, '“오늘까지!” “넵!” 오늘이 안 끝남'], '05': [88, '일은 넵, 보너스는 반반'], '06': [33, '사장님은 느긋한데 신입만 바쁨'], '07': [94, '회장님도 옛날엔 콩가루였음'],
  '11': [100, '이게 바로 진짜 찰떡궁합'], '12': [28, '개떡같이 말해도 찰떡같이 알아들음. 대신 피곤함'], '13': [92, '서로 간섭 안 함. 그래서 오래감'], '14': [24, '결재는 한 번에 나는데 웃음이 없음'],
  '15': [90, '한 명은 실력, 한 명은 운. 지는 법이 없음'], '16': [95, '사장님이 제일 아끼는 대리'], '17': [92, '회장실로 발령 날 사이'],
  '22': [4, '회의가 안 끝나서 아무도 퇴근 못 함'], '23': [14, '퇴근 5분 전에 부르면 이미 자리에 없음'], '24': [23, '위에서는 오늘까지, 옆에서는 5분만'], '25': [91, '둘이 만나면 점심시간이 두 시간'],
  '26': [34, '사장님은 허허 웃고 팀장님은 땀을 흘림'], '27': [21, '목소리는 제일 크고 승진은 제일 느림'],
  '33': [96, '둘 다 연차라 서로 본 적이 없음'], '34': [20, '연차 신청서가 세 번째 반려됨'], '35': [93, '연휴에 같이 놀면 최고'], '36': [97, '사장님이 먼저 쉬라고 함'], '37': [32, '회장님이 찾는데 자리에 없음'],
  '44': [26, '서로 결재해 주느라 하루가 다 감'], '45': [30, '운으로 된 일도 증빙 서류를 달라고 함'], '46': [88, '사장님은 믿고 부장님은 지킴'], '47': [90, '회장님이 제일 오래 믿은 부장님'],
  '55': [91, '일은 모르겠고 분위기는 최고'], '56': [89, '둘이 있으면 매일이 창립 기념일'], '57': [98, '만나기만 하면 상한가'],
  '66': [27, '아무도 안 급해서 회사가 안 돌아감'], '67': [94, '여기부터는 우리가 낄 자리가 아님'], '77': [99, '회장 둘이 만나면 나스닥 상장'],
};
Y.pair = (a, b) => { const [p, t] = G[a <= b ? '' + a + b : '' + b + a]; return { p, t, g: p >= 94 ? '찰떡궁합' : p >= 50 ? '꿀떡궁합' : p >= 15 ? '개떡궁합' : '돌떡궁합' }; };
// 놓는 버릇 재기. 기준값은 자동 플레이 450판의 평균과 퍼짐
Y.stat = (sim, run) => { const sec = Math.max(5, sim.now); return { gap: sec / Math.max(1, sim.drops), combo: sim.maxCombo, risk: run.risk || 0, sec, leaks: sim.leaks || 0, jack: sim.jack, tier: Math.max(1, sim.maxTier), ot: !!sim.overtime, n: sim.drops }; };
Y.judge = function (sim, run) {
  const v = Y.stat(sim, run), q = Math.min(1, v.sec / 200), z = [(1.25 - v.gap) / .28, (v.combo - (4 + 3.4 * q)) / 1.5, (v.risk / v.sec - .16) / .11 + (v.ot ? 1.6 : 0), (.07 - v.risk / v.sec) / .055 - .35, q < .4 ? -1 : (5 * q - v.leaks) / 3.2, (v.jack - (.6 + 6 * q)) / 2.3, (v.gap - 1.75) / .42, (v.tier - (6 + 4 * q)) / .85];
  let k = 0; for (let i = 1; i < 8; i++) if (z[i] > z[k]) k = i; return { k, w: Y.L[k].w(v) };
};
// 친구 링크로 온 사람은 떡 10개(15초쯤)만 놓는다: 빠른가 · 벽 쪽인가 · 놓자마자 합쳤나, 세 가지 버릇의 여덟 갈래
Y.N = 10; Y.quick = function (L) {
  const n = L.length || 1, gap = n > 1 ? (L[n - 1].t - L[0].t) / (n - 1) : 1.5, e = L.filter(q => q.x < 2.7 || q.x > TS.W - 2.7).length, m = L.filter(q => q.m).length, F = gap <= 1.45, E = e >= n / 2, C = m >= n / 2, g1 = gap.toFixed(1);
  const k = F ? (E ? (C ? 7 : 2) : C ? 1 : 0) : E ? (C ? 4 : 3) : C ? 6 : 5;
  return { k, w: [`떡을 ${g1}초에 하나씩 놓았어요`, `떡 ${n}개 가운데 ${m}개를 놓자마자 합쳤어요`, `떡 ${e}개를 구석에 미뤄 뒀어요`, `벽 쪽에 ${e}개, 조용히 붙어 있었어요`, `${g1}초씩 보고 ${m}개를 정확히 합쳤어요`, '가운데에 놓고 운에 맡겼어요', `떡 하나에 ${g1}초씩 고민했어요`, `구석부터 착착 ${m}번 승진시켰어요`][k] };
};
const face = (k, m = 'happy', z) => U.portrait(Y.L[k].t0, m, undefined, z || 264), ic = n => `<i class="ic" data-i="${n}"></i>`, btn = (a, t, c = 'green', s = '', cls = '') => `<button class="btn ${c} ${cls}" data-a="${a}"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</button>`;
const hit = k => { try { root.HIT && root.HIT(k); } catch (e) { } }, best = k => { let b = -1, w = -1; for (let i = 0; i < 8; i++) { if (i === k) continue; if (b < 0 || Y.pair(k, i).p > Y.pair(k, b).p) b = i; if (w < 0 || Y.pair(k, i).p < Y.pair(k, w).p) w = i; } return [b, w]; };
const mine = () => { const t = M.get().typ; return t && Y.L[t.k] ? t : null; }; Y.mine = mine; Y.set = t => { M.get().typ = { k: t.k, w: t.w }; M.save(); };
const share = async (txt) => { const S = M.get(), r = await NET.share(txt, NET.gung({ name: S.name, t: mine().k })); if (r !== 'no') { M.quest('share'); M.save(); hit('share'); hit('gung-share'); } U.shared(r); };
const epi = q => SHOW.out().some(e => e.a.some(z => z[0] === q.t0)) ? `<button class="tvl" data-a="ep"><i></i><span>회사에서 <b>${q.who}</b>의 실제 모습</span></button>` : '';   // 그 떡이 나온 멘탈가루 영상
// ── 내 유형 ──
Y.show = function () {
  const t = mine(); if (!t) return U.toast('한 판 하고 오면 떡 유형이 나와요'); const q = Y.L[t.k], [b, w] = best(t.k); AUD.sfx('pick'); hit('type');
  const d = U.over(`<div class="box ty"><p class="who">${q.who}</p><img alt="" src="${face(t.k)}"><h2>${q.n}</h2><p>${q.t}<br><small>${t.w}</small></p><div class="bw"><div><img alt="" src="${face(b, '', 132)}"><span><small>찰떡 짝꿍</small><b>${Y.L[b].n}</b></span></div><div><img alt="" src="${face(w, 'panic', 132)}"><span><small>환장 짝꿍</small><b>${Y.L[w].n}</b></span></div></div><div class="bs">${epi(q)}${btn('go', '친구와 찰떡궁합 보기', 'red', '친구가 떡 10개만 놓으면 나와요', 'wide')}<div class="bs2">${root.HOST ? '' : btn('save', '그림 저장', 'green')}${btn('no', '닫기', 'gray')}</div></div></div>`, a => { if (a === 'no') d.remove(); else if (a === 'go') share(Y.text()); else if (a === 'ep') SHOW.watch(q.t0); else if (a === 'save') Y.draw().then(c => save(c, '나의_떡_유형.png')); });
};
Y.text = () => `내 직장인 떡 유형 나왔는데 일부러 가려 놨어 ㅋㅋ\n떡 10개만 놓으면 우리가 찰떡인지 손절각인지 바로 나와`;
// ── 궁합 ──
Y.gung = function (c, on) {
  const t = mine(); if (!t) return; const p = Y.pair(t.k, c.t), a = Y.L[t.k], b = Y.L[c.t], S = M.get(), good = p.p >= 50; hit('gung'); AUD.sfx(good ? 'v_jack' : 'v_full', { d: .55, top: 1 }); const L = S.pals || (S.pals = []); if (!root.HOST && c.name) { const o = L.find(x => x.n === c.name); if (o) o.t = c.t; else L.unshift({ n: c.name, t: c.t }); L.length = Math.min(L.length, 12); M.save(); }
  U.modal(`<div class="box ty gg"><p class="who">우리 궁합</p><div class="duo2"><figure><img alt="" src="${face(t.k, good ? 'happy' : 'panic')}"><figcaption><small>나</small>${a.n}</figcaption></figure><b class="pc" id="gpc">0%</b><figure><img alt="" src="${face(c.t, good ? 'happy' : 'yell')}"><figcaption><small>${U.esc(c.name || '친구')}</small>${b.n}</figcaption></figure></div><span class="gt ${good ? 'hi' : ''}">${p.g}</span><h2 class="ln">“${p.t}”</h2><div class="bs">${btn('sh', '단톡방에 박제하기', 'red', '내 링크도 같이 가요. 다음 사람은 누구?', 'wide')}${on ? btn('on', '이 판 이어서 퇴근 도전', 'green', '18시까지 버티면 칼퇴!', 'wide') : ''}<div class="bs2">${root.HOST ? '' : btn('save', '그림 저장', 'blue')}${btn(on ? 'home' : 'no', on ? '그만하기' : '닫기', 'gray')}</div></div></div>`, k => { if (k === 'sh') share(Y.gtext(c)); else if (k === 'save') Y.draw(c).then(v => save(v, '찰떡궁합.png')); else { U.shut(); if (on) on(k === 'on'); } });
  const t0 = performance.now(), an = () => { const e = document.querySelector('#gpc'); if (!e) return; const q = Math.min(1, (performance.now() - t0) / 1100); e.textContent = Math.round(p.p * (1 - Math.pow(1 - q, 3))) + '%'; if (q < 1) { AUD.sfx('tick', { v: .5, gap: .05, r: 1 + q }); requestAnimationFrame(an); } else { AUD.sfx(good ? 'gold' : 'thud'); if (root.STG) STG.confetti(good ? 90 : 14); } }; requestAnimationFrame(an);
};
Y.gtext = c => { const t = mine(), p = Y.pair(t.k, c.t); return `${c.name && c.name !== '친구' ? c.name + '님이랑' : '친구랑'} 나 궁합 ${p.p}% ㅋㅋㅋ\n“${p.t}”\n\n나는 ‘${Y.L[t.k].n}’ 나왔는데, ${p.p >= 50 ? '이거 이길 사람?' : '나랑 90% 넘는 사람 없어?'}\n떡 10개만 놓으면 바로 나와`; };
const save = (cv, nm) => cv.toBlob(async b => { try { const fl = new File([b], nm, { type: 'image/png' }); if (/iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [fl] })) { await navigator.share({ files: [fl] }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = nm; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 9e3); U.toast('그림을 저장했어요'); }, 'image/png');
// ── 저장할 그림: 유형 한 장 또는 궁합 한 장 ──
const lines = (x, s, w, z, f) => { x.font = `${z}px ${f}`; if (x.measureText(s).width <= w) return [s]; const W = s.split(' '); let b = 1, m = 1e9; for (let i = 1; i < W.length; i++) { const d = Math.max(x.measureText(W.slice(0, i).join(' ')).width, x.measureText(W.slice(i).join(' ')).width); if (d < m) { m = d; b = i; } } return [W.slice(0, b).join(' '), W.slice(b).join(' ')]; };
const pic = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
Y.draw = async function (c) {
  const W = 1080, Hh = 1350, v = document.createElement('canvas'); v.width = W; v.height = Hh; const x = v.getContext('2d'), B = '"Bagel Fat One"', J = '"Jua","Apple SD Gothic Neo","Noto Sans KR"', t = mine(), a = Y.L[t.k], p = c && Y.pair(t.k, c.t), good = !c || p.p >= 50;
  try { await Promise.all([document.fonts.load('60px ' + B, '찰떡궁합 0123%'), document.fonts.load('40px "Jua"', '유형')]); } catch (e) { }
  const [f1, f2, logo, qr] = await Promise.all([pic(face(t.k, good ? 'happy' : 'panic', 460)), c ? pic(face(c.t, good ? 'happy' : 'yell', 460)) : null, pic('logo.webp?v=215ff01d'), pic('qr.svg?v=f5b63f0d')]);
  const rr = (q, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(q, b, w, h, r); else x.rect(q, b, w, h); }, tx = (s, q, b, z, col, fn = B, al = 'center', mw = 900) => { do { x.font = `${z}px ${fn}`; } while (x.measureText(s).width > mw && (z -= 2) > 20); x.fillStyle = col; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(s, q, b); return z; };
  const g = x.createLinearGradient(0, 0, 0, Hh); if (good) { g.addColorStop(0, '#ffb14a'); g.addColorStop(1, '#f0553a'); } else { g.addColorStop(0, '#7f93b8'); g.addColorStop(1, '#3d4a6b'); } x.fillStyle = g; x.fillRect(0, 0, W, Hh); x.fillStyle = 'rgba(255,255,255,.08)'; for (let j = 0; j < 16; j++) for (let i = 0; i < 13; i++) { x.beginPath(); x.arc(i * 92 + (j % 2) * 46 - 10, j * 92, 17, 0, 7); x.fill(); }
  x.save(); x.shadowColor = 'rgba(60,15,5,.4)'; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = '#fff8e8'; rr(64, 54, 952, 1030, 40); x.fill(); x.restore(); const ink = '#3b1c10', mu = '#a08672', hot = good ? '#d8341f' : '#2f5bb0';
  tx('멘탈상사 인사팀', W / 2, 136, 36, mu, J);
  if (c) {
    tx('우리 궁합', W / 2, 232, 84, ink); if (f1) x.drawImage(f1, 96, 262, 400, 400); if (f2) x.drawImage(f2, 584, 262, 400, 400);
    const nm = M.get().name; tx(nm && !root.HOST ? nm : '나', 296, 700, 38, mu, J, 'center', 380); tx(a.n, 296, 754, 50, ink, B, 'center', 400); tx(c.name || '친구', 784, 700, 38, mu, J, 'center', 380); tx(Y.L[c.t].n, 784, 754, 50, ink, B, 'center', 400);
    x.fillStyle = hot; x.beginPath(); x.arc(W / 2, 470, 104, 0, 7); x.fill(); x.lineWidth = 10; x.strokeStyle = '#fff8e8'; x.stroke(); tx(p.p + '%', W / 2, 494, 74, '#fff', B, 'center', 180); tx(p.g, W / 2, 880, 92, hot); { const L = lines(x, '“' + p.t + '”', 860, 60, B); L.forEach((q, i) => tx(q, W / 2, (L.length > 1 ? 962 : 990) + i * 72, 60, ink, B, 'center', 880)); }
  } else { tx('나의 떡 유형은', W / 2, 226, 56, ink, J); if (f1) x.drawImage(f1, W / 2 - 250, 240, 500, 500); tx(a.who, W / 2, 782, 44, mu, J); tx(a.n, W / 2, 896, 124, hot); tx(a.t, W / 2, 966, 50, ink, J); tx(t.w, W / 2, 1030, 38, mu, J, 'center', 860); }
  if (logo) { const h = 176, w = h * logo.width / logo.height; x.drawImage(logo, 66, 1128, w, h); } x.fillStyle = '#fff'; rr(838, 1118, 178, 178, 22); x.fill(); if (qr) x.drawImage(qr, 850, 1130, 154, 154); tx(c ? '나랑도 맞춰 볼래?' : '너는 무슨 떡이야?', 812, 1200, 40, '#fff', J, 'right', 460); tx((root.SHARE_URL || '').replace(/^https?:\/\//, '').replace(/\/$/, ''), 812, 1248, 32, '#fff1c4', J, 'right', 430);
  return v;
};
root.TYPE = Y;
})(self);

// 굳기 전에 퇴근 — 자랑 카드: 퇴근 신청서에 '승인'(이김) 또는 '반려'(짐) 도장
(function (root) {
'use strict';
const C = {}, W = 1080, H = 1350, N = TS.NAMES, T = TS.TTEOK, f = n => Math.floor(n).toLocaleString();
const CO = ['#5fcf6a', '#ffd23f', '#ff9838', '#ff4a38', '#4b4340', '#5d55d6'], EM = ['🟩', '🟨', '🟧', '🟥', '⬛', '🌙'];
const hm = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
// 시간마다 찜기가 얼마나 위험했는지: 여유 · 바쁨 · 아슬 · 넘칠 뻔 · 굳음 · 야근
C.strip = o => { const L = Math.min(8, Math.floor((o.clock - 540) / 60)), a = []; for (let i = 0; i <= (o.win || o.ot ? 8 : L); i++) a.push(Math.min(3, o.dg[i] || 0)); if (o.ot) for (let i = 0, n = Math.min(4, 1 + Math.floor((o.clock - 1080) / 60)); i < n; i++) a.push(5); if (!o.win) { if (o.ot) a.push(4); else a[a.length - 1] = 4; } return a; };
C.html = o => '<span class="st">' + C.strip(o).map(v => `<i style="background:${CO[v]}"></i>`).join('') + '</span>';
C.why = o => {
  const m = 1080 - Math.floor(o.clock);
  if (o.win) return o.ot ? `야근하다 ${hm(o.clock)}에 겨우 탈출함` : o.max >= 11 ? '신입이 회장이 되고 정시에 퇴근함' : o.revived ? '한 번 굳었다가 다시 말랑해짐' : o.max >= 10 ? '어쩌다 보니 사장까지 올라감' : o.jack >= 3 ? `떡상을 ${o.jack}번 함. 운도 실력임` : !o.leaks ? '놓친 업무 0건. 내일 더 시킬 듯함' : o.n7 >= 2 ? `팀장님 ${o.n7}명이 붙잡았으나 퇴근함` : `“넵”을 ${f(o.merges)}번 하고 정시에 퇴근함`;
  return o.ot ? '야근까지 하다가 결국 굳음' : m <= 60 ? `퇴근 ${Math.max(1, m)}분 전에 방심함` : o.stones >= 3 && o.leaks > 1 ? `놓친 업무 ${o.leaks}건이 돌이 되어 돌아옴` : o.n8 >= 2 ? '부장님이 둘이라 회의가 안 끝남' : o.n7 >= 2 ? `팀장님이 ${o.n7}명이라 자리가 없음` : o.small >= 12 ? `신입을 한꺼번에 ${o.small}명이나 뽑음` : o.clock < 720 ? '점심도 못 먹고 굳음' : `“넵”을 ${f(o.merges)}번 하다가 굳음`;
};
const day = () => { const d = new Date(); return d.getMonth() + 1 + '/' + d.getDate(); };
const end = o => o.win ? (o.ot ? hm(o.clock) + ' 야근 끝 퇴근' : '18:00 칼퇴!') : hm(o.clock) + '에 굳음';
// 한 주 버티기에서는 첫 줄이 '나 아직도 수요일이야'
C.head = o => { const w = o.wk; return !w ? `퇴근 신청 ${o.win ? '승인' : '반려'}${o.daily ? ` (${day()} 오늘의 출근)` : ''}` : w.six ? (o.win ? `${w.n} 칼퇴 성공!${w.nx ? ` 내일은 ${w.nx}` : ''}` : `${w.n}은 넘겼는데 야근하다 굳음`) : w.f > 1 ? `나 아직도 ${w.n}이야 ㅋㅋ (${w.f}번째)` : `나 ${w.n}에 굳었어 ㅋㅋ`; };
C.text = o => `${C.head(o)}\n${C.strip(o).map(v => EM[v]).join('')}\n${end(o)} · ${f(o.score)}점 · 최고 ${N[Math.max(1, o.max)]}\n${o.win ? '승인' : '반려'} 사유: ${C.why(o)}\n\n${o.win || o.ot ? '같은 떡으로 이겨 볼래?' : '떡 6개로 나 대신 퇴근시켜 줄래?'}`;
const pic = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = s; });
C.draw = async function (o) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), B = '"Bagel Fat One"', J = '"Jua","Apple SD Gothic Neo","Noto Sans KR"', rr = (a, b, w, h, r) => { x.beginPath(); if (x.roundRect) x.roundRect(a, b, w, h, r); else x.rect(a, b, w, h); };
  try { await Promise.all([document.fonts.load('60px ' + B, '퇴근 신청서 승인 반려 0123'), document.fonts.load('40px "Jua"', '사유')]); } catch (e) { }
  const [ch, logo, qr] = await Promise.all([pic(UI.portrait(Math.max(3, o.max), o.win ? 'happy' : 'dry', undefined, 460)), pic('logo.webp?v=215ff01d'), pic('qr.svg?v=f5b63f0d')]);
  const tx = (s, a, b, z, col, fn = B, al = 'left') => { x.font = `${z}px ${fn}`; x.fillStyle = col; x.textAlign = al; x.textBaseline = 'alphabetic'; x.fillText(s, a, b); }, fit = (s, a, b, z, col, mw, fn = B, al = 'left') => { do { x.font = `${z}px ${fn}`; } while (x.measureText(s).width > mw && (z -= 2) > 20); tx(s, a, b, z, col, fn, al); };
  // 바탕
  let g = x.createLinearGradient(0, 0, 0, H); if (o.win) { g.addColorStop(0, '#ff8f4a'); g.addColorStop(1, '#e8492a'); } else { g.addColorStop(0, '#8b7f7a'); g.addColorStop(1, '#4d4340'); } x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = 'rgba(255,255,255,.07)'; for (let j = 0; j < 16; j++) for (let i = 0; i < 13; i++) { x.beginPath(); x.arc(i * 92 + (j % 2) * 46 - 10, j * 92, 17, 0, 7); x.fill(); }
  // 종이
  x.save(); x.translate(W / 2, 560); x.rotate(o.win ? -.012 : .014); x.translate(-W / 2, -560); x.shadowColor = 'rgba(60,15,5,.45)'; x.shadowBlur = 40; x.shadowOffsetY = 18; x.fillStyle = '#fff8e8'; rr(64, 54, 952, 1020, 34); x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = o.win ? '#e9b98a' : '#c9beb6'; x.lineWidth = 5; rr(88, 78, 904, 972, 22); x.stroke(); x.lineWidth = 2; rr(99, 89, 882, 950, 16); x.stroke();
  const ink = '#3b1c10', mu = '#a08672', hot = o.win ? '#178a44' : '#d8341f'; tx('멘탈상사 총무팀', 134, 146, 34, mu, J); tx(`제 ${new Date().getFullYear()}-${String(o.runs).padStart(4, '0')}호`, 946, 146, 34, mu, J, 'right');
  tx('퇴근 신청서', W / 2, 268, 118, ink, B, 'center'); const tag = o.wk ? `${o.wk.w}주차 ${o.wk.n}${!o.wk.six && o.wk.f > 1 ? ` ${o.wk.f}번째` : ''}` : o.daily ? day() + ' 오늘의 출근' : ''; if (tag) { x.save(); x.font = `32px ${J}`; const tw = Math.max(250, x.measureText(tag).width + 60); x.fillStyle = '#ffd23f'; rr(W / 2 - tw / 2, 292, tw, 50, 25); x.fill(); tx(tag, W / 2, 328, 32, ink, J, 'center'); x.restore(); }
  x.fillStyle = o.win ? '#ffe3b8' : '#e4dcd6'; x.beginPath(); x.ellipse(W / 2, 640, 210, 30, 0, 0, 7); x.fill(); if (ch) x.drawImage(ch, W / 2 - 222, 290 + (tag ? 18 : 0), 430, 430);
  if (o.wk) for (let i = 0; i < 3; i++) { const on = o.wk.now & 1 << i, cx = 186 + (i === 1 ? 62 : i === 2 ? 0 : 0) + (i === 2 ? 124 : 0), cy = 398 - (i === 1 ? 26 : 0), z = i === 1 ? 50 : 42; x.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k % 2 ? z * .46 : z; x[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = on ? '#c97800' : '#d8c7ac'; x.stroke(); x.fillStyle = on ? '#ffc62e' : '#f1e6d2'; x.fill(); }
  // 시간마다 찜기 상태
  const S = C.strip(o), z = Math.min(74, 846 / S.length - 10), wd = S.length * (z + 10) - 10; S.forEach((v, i) => { const a = W / 2 - wd / 2 + i * (z + 10); x.fillStyle = 'rgba(60,20,0,.16)'; rr(a, 726, z, z, 16); x.fill(); x.fillStyle = CO[v]; rr(a, 720, z, z, 16); x.fill(); x.fillStyle = 'rgba(255,255,255,.28)'; rr(a + 7, 726, z - 14, z * .28, 10); x.fill(); tx(v === 5 ? '야근' : v === 4 && o.ot ? '굳음' : (i + 9 > 12 ? i - 3 : i + 9) + '시', a + z / 2, 726 + z + 32, 25, mu, J, 'center'); });
  const row = (y, a, b) => { tx(a, 140, y, 35, mu, J); fit(b, 940, y + 2, 50, ink, 600, B, 'right'); x.strokeStyle = '#ead7bd'; x.lineWidth = 3; x.setLineDash([4, 9]); x.beginPath(); x.moveTo(138, y + 20); x.lineTo(942, y + 20); x.stroke(); x.setLineDash([]); };
  { const y = 896; tx('성명', 140, y, 35, mu, J); fit(o.name || '이름 없는 떡', 232, y + 1, 44, ink, 270, J); tx(o.win ? '퇴근 시각' : '굳은 시각', 540, y, 35, mu, J); tx(hm(o.clock), 940, y + 2, 50, hot, B, 'right'); x.strokeStyle = '#ead7bd'; x.lineWidth = 3; x.setLineDash([4, 9]); x.beginPath(); x.moveTo(138, y + 20); x.lineTo(942, y + 20); x.stroke(); x.setLineDash([]); }
  row(960, '점수', `${f(o.score)}점 · ${N[Math.max(1, o.max)]}`); fit((o.win ? '승인 사유: ' : '반려 사유: ') + C.why(o), W / 2, 1026, 42, hot, 800, J, 'center');
  // 도장
  x.save(); x.translate(826, 440); x.rotate(-.24); x.globalAlpha = .9; const sc = o.win ? '#1c9a4e' : '#e0301e'; x.strokeStyle = sc; x.lineWidth = 14; x.beginPath(); x.arc(0, 0, 122, 0, 7); x.stroke(); x.lineWidth = 5; x.beginPath(); x.arc(0, 0, 102, 0, 7); x.stroke(); tx(o.win ? '승인' : '반려', 0, 32, 96, sc, B, 'center'); tx('멘탈상사', 0, -50, 27, sc, J, 'center'); x.restore(); x.restore();
  // 아래: 게임 이름과 바로 가기
  if (logo) { const h = 190, w = h * logo.width / logo.height; x.drawImage(logo, 66, 1118, w, h); } x.fillStyle = '#fff'; rr(838, 1112, 178, 178, 22); x.fill(); if (qr) x.drawImage(qr, 850, 1124, 154, 154); tx('설치 없이 바로 하기', 812, 1196, 38, '#fff', J, 'right'); fit((root.SHARE_URL || '').replace(/^https?:\/\//, '').replace(/\/$/, ''), 812, 1244, 32, '#ffe08a', 430, J, 'right');
  return c;
};
root.CARD = C;
})(self);

// 새 주소 전용: 홈 화면에 추가 · 빠르게 다시 열기 · 몇 번 했는지 숫자 세기(이름이나 기록은 보내지 않음)
(function (root) {
'use strict';
if (/^(os|toss)$/.test(root.PACK)) { root.HIT = () => {}; return; }                      // 원스토어·토스판은 숫자를 하나도 보내지 않는다('수집하는 정보 없음'으로 신고)
// 시험할 때는 주소에 ?s=test 를 붙인다: 그 기기는 그 뒤로 세지 않는다
let mute = 0; try { if (/[?&]s=test\b/.test(location.search)) localStorage.setItem('mute', '1'); mute = +localStorage.getItem('mute') || 0; } catch (e) { }
const bot = mute || navigator.webdriver || /^(localhost|127\.)/.test(location.hostname) || /bot|crawl|spider|preview/i.test(navigator.userAgent), day = new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10).replace(/-/g, '');
root.HIT = k => { if (bot) return; k = String(k).replace(/[^a-z0-9-]/g, '').slice(0, 24); for (const n of [k, k + '-' + day]) fetch('https://abacus.jasoncameron.dev/hit/toegeun-live/' + n, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true, cache: 'no-store' }).catch(() => {}); };
root.COUNT = k => fetch('https://abacus.jasoncameron.dev/get/toegeun-live/' + k, { credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' }).then(r => r.ok ? r.json() : { value: 0 }).then(j => +j.value || 0).catch(() => 0);
let seen = 0; try { seen = sessionStorage.getItem('hit') ? 1 : 0; sessionStorage.setItem('hit', '1'); } catch (e) { }
if (!seen) { root.HIT('open'); const s = root.PACK || new URLSearchParams(location.search).get('s') || (/youtube|youtu\.be/.test(document.referrer) ? 'yt' : /threads|instagram/.test(document.referrer) ? 'th' : /google|naver|daum|bing/.test(document.referrer) ? 'search' : document.referrer && !document.referrer.includes(location.host) ? 'site' : 'direct'); root.HIT('from-' + s.toLowerCase()); let old = 0; try { old = localStorage.getItem('been'); localStorage.setItem('been', '1'); } catch (e) { } if (!old) root.HIT('new'); }
// 다음 날 다시 왔는지(이 폰에만 날짜를 적어 두고 횟수만 센다) · 3분 넘게 놀았는지
try { const n = Math.floor((Date.now() + 9 * 36e5) / 864e5), f = +localStorage.getItem('d0') || 0, l = +localStorage.getItem('d1') || 0; if (!f) localStorage.setItem('d0', n); if (l !== n) { localStorage.setItem('d1', n); root.HIT('day'); if (f && f < n) root.HIT('back'); if (f && f === n - 1) root.HIT('back1'); } } catch (e) { }
let sec = 0; const tm = setInterval(() => { if (document.hidden) return; if (++sec === 180) { root.HIT('min3'); clearInterval(tm); } }, 1000);
// 홈 화면에 추가
let ev = null; const app = matchMedia('(display-mode: standalone)').matches || navigator.standalone, ios = /iP(hone|ad|od)/.test(navigator.userAgent);
const add = () => { if (ev) { ev.prompt(); ev.userChoice.then(c => { if (c.outcome === 'accepted') { root.HIT('install'); root.INSTALL = null; root.INST && root.INST(); } ev = null; }); } else if (ios) UI.modal(`<div class="box"><h2>홈 화면에 추가</h2><p>아래쪽 <b>공유</b> 단추를 누르고<br><b>홈 화면에 추가</b>를 고르세요.<br>다음부터 앱처럼 바로 열려요.</p><button class="btn green wide" data-a="ok"><b>알겠어요</b></button></div>`, () => UI.shut()); };
if (root.PACK) return;                                                       // 다른 게임 사이트에 올리는 묶음: 홈 화면 추가·저장은 쓰지 않는다
if (!app && ios && !/KAKAOTALK|NAVER|Instagram|FBAN|Threads/i.test(navigator.userAgent)) root.INSTALL = add;
if (/KAKAOTALK/i.test(navigator.userAgent)) { root.INSTALL = () => { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href.split('#')[0]); }; root.INSTALL_T = '인터넷 앱으로 열기'; }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ev = e; root.INSTALL = add; root.INST && root.INST(); }); addEventListener('appinstalled', () => { root.INSTALL = null; root.INST && root.INST(); });
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})(self);

// 굳기 전에 퇴근 — 시작·조작·한 판의 흐름
(function () {
'use strict';
const { Sim, W, H, R, DT, HOUR, NAMES, HEROES, PERKS, RULES } = TS, U = UI, $ = U.$, M = META, fmt = U.fmt, clamp = TS.clamp;
let g, stage, sim = null, toy = null, mode = 'load', paused = false, acc = 0, last = 0, aim = W / 2, down = false, arm = false, run = null, hud = {}, slowN = 0, ft = 16, q = 0;
const DPRS = [2, 1.6, 1.3, 1]; const vib = v => { if (M.get().set.vib && navigator.vibrate) try { navigator.vibrate(v); } catch (e) { } };
const img = (u, f) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { f && f(); ok(i); }; i.onerror = () => no(new Error(u)); i.src = u; });
const btn = (a, t, c = 'green', sub = '', cls = '') => `<button class="btn ${c} ${cls}" data-a="${a}"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`, ic = (n, z) => `<i class="ic" data-i="${n}" ${z ? `style="font-size:${z}px"` : ''}></i>`;

async function boot() {
  M.load(); SHOW.load().then(() => { if (mode === 'home') U.home(); }); let n = 0; const tot = 4, tick = () => { n++; $('#ldbar').style.width = Math.round(6 + n / tot * 94) + '%'; self.HOST && HOST.progress(n / tot * 95); };
  const fo = Promise.all([document.fonts.load('30px "Bagel Fat One"', '떡상'), document.fonts.load('20px "Jua"', '떡상')]).catch(() => {}).then(tick);
  const [skins, atlas, scene] = await Promise.all([img('skins.webp?v=f040808e', tick), img('atlas.webp?v=45efaa4f', tick), img('scene.webp?v=288ba83c', tick), fo]); AUD.load();
  g = new GFX($('#cv')); g.texture(0, atlas); const v = ART2D.buildSprites(); g.texture(1, v.c); g.texture(2, scene); g.skins(skins, 512, 12, 4); const text = new ART2D.TextAtlas(g, 3); text.get('0', ART2D.STYLES.dmg); text.sync();
  stage = window.STG = new Stage(g, Object.assign({}, v.R, RECTS), text); stage.hudH = 85; stage.sound = AUD.ev; stage.hap = vib; $('#door').innerHTML = GUIDE.DOOR; $('#stf').src = U.portrait(3, 'dry'); stage.skin = M.get().skin;
  U.icons(document); settings(); size(); addEventListener('resize', size); new ResizeObserver(size).observe($('#game'));
  $('#cv').addEventListener('webglcontextlost', e => { e.preventDefault(); if (self.HOST && HOST.reload) HOST.reload(); else location.reload(); });
  input(); newToy(); $('#load').classList.add('off'); setTimeout(() => $('#load').remove(), 500); home(); requestAnimationFrame(loop); self.HOST && HOST.ready();
  NET.init(); const dv = M.dividend(); M.checkHero(); M.save();
  const gh = () => /mentalgaru/i.test(location.hash), c = NET.read(location.hash), kj = kept(); if (/#one\b/.test(location.hash)) { hit('in-one'); oneIn(c); setTimeout(() => one(), 350); } else if (c) setTimeout(() => code(c), 500); else if (gh() && !kj) setTimeout(SHOW.guest, 500); else if (kj) setTimeout(() => { if (dv) M.give(['bean', dv.bean]); const m = 540 + kj.sim.v.t / HOUR * 60; U.modal(`<div class="box"><img alt="" src="${U.portrait(Math.max(1, kj.sim.v.maxTier || 3), 'happy')}" style="width:120px;height:120px"><h2>하던 출근이 있어요</h2><p>${kj.run.wd >= 0 ? TS.DAYS[kj.run.wd].name + ' ' : ''}${clk(m)} · ${fmt(kj.sim.v.score)}점${dv ? `<br>자리 비운 사이 배당금 <b>콩 ${fmt(dv.bean)}</b>을 받았어요` : ''}</p><div class="bs">${btn('ok', '이어서 하기', 'red', '', 'wide')}${btn('no', '그만하기', 'gray', '이 판은 사라져요', 'wide')}</div></div>`, a => { U.shut(); if (a === 'ok') resume(kj); else { unkeep(); U.home(); } }); }, 500); else if (dv) setTimeout(() => { M.give(['bean', dv.bean]); U.reward([['bean', dv.bean]], '자리 비운 사이 배당금!'); }, 700); addEventListener('hashchange', () => { const c = NET.read(location.hash); if (mode !== 'home') return; if (/#one\b/.test(location.hash)) { oneIn(c); one(); } else if (c) code(c); else if (gh()) SHOW.guest(); });
}
function settings() { const s = M.get().set; AUD.set(!!s.snd && !self.QUIET, !!s.mus && !self.QUIET); if (stage) { stage.low = !!s.low; stage.skin = M.get().skin; } }
U.cb.set = settings; U.cb.skin = settings; U.cb.code = c => code(c); U.cb.daily = () => daily(); U.cb.room = r => room(r);
function size() {
  const b = $('#game').getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, DPRS[q]), w = Math.max(200, Math.round(b.width * d)), h = Math.max(300, Math.round(b.height * d)), cs = getComputedStyle(document.documentElement), px = k => { const e = document.createElement('div'); e.style.cssText = `position:absolute;height:${cs.getPropertyValue(k) || '0px'}`; document.body.append(e); const v = e.offsetHeight; e.remove(); return v; };
  if (g.w === w && g.h === h) return; g.size(w, h); stage.layout(w, h, d, { top: px('--st'), bottom: px('--sb') }); hud = {}; stage.coinX = w - 28 * d; stage.coinY = (px('--st') + 27) * d;
}
// ── 첫 화면: 찜기 안 떡을 톡톡 건드릴 수 있다 ──
function newToy() { toy = new Sim({ mode: 'sos', seed: 7 }); toy.toy = 1; toy.s.grace = 1e9; const S = M.get(), ht = HEROES[S.hero].tier, L = ($('#game').clientHeight < $('#game').clientWidth * 2.12 ? [8, 7, 3, 2, ht] : [8, 7, 9, 5, 3, 4, 2, 1, ht]).filter((t, i, a) => a.indexOf(t) === i); L.forEach((t, i) => { const b = toy._body(t, 1.8 + (i * 3.3) % 6.8, 2 + i * 2.1, 0); b.age = 2; }); for (let i = 0; i < 260; i++) { toy._merge = []; toy._phys(); for (const b of toy.bodies) b.dead = false; } toy.queue = [1, 1, 1, 1]; }
// 홈 화면에 추가: 한 번이라도 해 본 사람에게만 첫 화면 단추를 보여 준다
self.INST = () => { const S = M.get(); $('#binst').hidden = !self.INSTALL || !!self.INSTALL_T || !(S.runs || S.one && S.one.t.length); };
function home() { mode = 'home'; sim = null; run = null; paused = false; $('#hud').hidden = true; $('#home').hidden = false; $('#rival').hidden = $('#ghost').hidden = $('#otbar').hidden = true; GUIDE.hush(); U.shut(); stage.reset(); GUIDE.off(); newToy(); U.home(); oneHome(); self.INST(); AUD.music('menu'); AUD.rate(1); const t = new Date(), m = t.getHours() * 60 + t.getMinutes(); stage.menuMin = m < 360 ? 1440 + m / 3 : m < 540 ? 540 : m; }
// ── 하던 판 이어하기 ──
const RK = 'tteoksang-run'; let sv = 0;
function keep(force) { if (!sim || !run || run.duel || run.sos || run.done || sim.over || mode !== 'play') return; const t = performance.now(); if (!force && t - sv < 2500) return; sv = t; try { localStorage.setItem(RK, JSON.stringify({ at: Date.now(), d: M.today(), run: { mode: run.mode, tl: run.tl, dg: run.dg, daily: run.daily, vs: run.vs, revived: run.revived, re: run.re, rule: run.rule, seed: run.seed, bestTier: run.bestTier, tut: run.tut, step: run.step, six: run.six, wd: run.wd, lt: run.lt, ltd: run.ltd, help: run.help, risk: run.risk, p1: run.p1, p2: run.p2, wr: run.wr }, sim: sim.dump() })); } catch (e) { } }
function unkeep() { try { localStorage.removeItem(RK); } catch (e) { } }
function kept() { try { const j = JSON.parse(localStorage.getItem(RK) || 'null'); if (!j || !j.sim || Date.now() - j.at > 864e5 || (j.run.daily && j.d !== M.today()) || !j.sim.B.length) return null; return j; } catch (e) { return null; } }
function resume(j) {
  AUD.unlock(); $('#home').hidden = true; $('#hud').hidden = false; U.shut(); $('#sheet').hidden = true; stage.reset(); sim = Sim.restore(j.sim); run = Object.assign({ mode: 'day', tl: [], t0: Date.now(), revived: 0 }, j.run); $('#ghost').hidden = !run.vs; $('#otbar').hidden = !sim.overtime; $('#rival').hidden = true; face();
  GUIDE.start(sim, run, stage); dayBar(sim.bossKill || 0); stage.tip = M.get().par < 3 ? 3 : 0; mode = 'play'; paused = false; acc = 0; arm = false; hud = {}; AUD.music('play'); AUD.rate(1); AUD.hot(0); stage.min = sim.clockMin(); hint('이어서 출근!', '하던 자리 그대로예요', 2600);
}
const hit = k => { try { self.HIT && self.HIT(k); } catch (e) { } };   // 새 주소에서만 '몇 번 했나' 숫자를 센다
const face = () => { $('#himg').src = U.portrait(HEROES[sim.hero].tier); $('#hname').textContent = HEROES[sim.hero].skill; };
// ── 출근 ──
// 위쪽 시간 막대: 보스가 오는 시각과 지난번에 굳은 자리
function dayBar(done = 0) { const P = sim.plan, E = document.querySelectorAll('.day em'); E.forEach((e, i) => { const q = run.duel ? 0 : P[i]; e.hidden = !q; if (q) { e.innerHTML = ic('F_' + q[1]); U.icons(e); } if (q) e.style.left = Math.min(96, q[0] / TS.DAY_END * 100 + .4) + '%'; e.classList.toggle('done', i < done); }); const l = $('#lastm'), m = run.lt || 0; l.hidden = !m; if (m) l.style.left = clamp((m - 540) / 540 * 100, 2, 97) + '%'; l.classList.toggle('done', !!run.ltd); }
const D = () => run && run.wd >= 0 ? TS.DAYS[run.wd] : null, GOAL = { combo: n => `${n}연쇄 하기`, parry: n => `받아치기 ${n}번`, jack: n => `떡상 ${n}번`, crack: n => `돌떡 ${n}개 깨기`, tier: n => `${NAMES[n]} 만들기` };
function start(o = {}, ui) {
  unkeep(); hit(o.vs ? 'start-vs' : o.daily ? 'start-daily' : o.duel ? 'start-duel' : 'start');
  const wk = !o.vs && !o.daily && !o.duel, W7 = M.week(); if (wk) { o = Object.assign({}, o, { wd: o.wd === undefined ? W7.d : o.wd }); o.lt = W7.lt[o.wd] || 0; o.help = o.wd === W7.d ? M.help() : 1; hit('wd' + o.wd); }
  const S = M.get(); AUD.unlock(); $('#home').hidden = true; $('#hud').hidden = false; U.shut(); $('#sheet').hidden = true; stage.reset(); const tut = !S.tut && !o.vs && !o.daily && !o.duel; run = Object.assign({ mode: 'day', tl: [], t0: Date.now(), revived: 0 }, o);
  const seed = o.vs ? o.vs.seed : o.sd ? o.sd >>> 0 : o.daily ? M.dailySeed() : (Math.random() * 4294967296) >>> 0, rule = o.vs ? o.vs.rule : o.daily ? M.rule() : wk ? TS.DAYS[o.wd].k : 'none', fair = o.daily || o.duel || (o.vs && o.vs.rule !== 'none' && RULES[o.vs.rule].day === undefined); const boost = fair ? { foeHp: o.duel ? .7 : 1.25 } : M.boost();
  sim = new Sim({ seed: tut ? 20261223 : seed, rule, hero: S.hero, boost, stamps: fair || o.vs ? 1 : M.stamps(), tutorial: tut, week: wk ? W7.w : 1, help: o.help || 1, mode: o.duel ? 'duel' : o.daily ? 'daily' : 'day' }); stage.tip = S.par < 3 ? 3 : 0; run.rule = rule; run.seed = seed; run.tut = tut; run.bestTier = S.max; sim.maxTier = 0;
  if (!fair && !o.vs) { const add = Math.min(2, S.stamp); if (add && !tut) { S.stamp -= add; sim.stamps += add; } } const hd = wk && !tut && o.hand && o.wd === W7.d ? o.hand : null; if (hd) sim.handover(hd.t, hd.late);
  if (tut) { sim.load([{ t: 5, x: 1.6, y: 1.08 }, { t: 4, x: 3.75, y: .9 }, { t: 3, x: 5.5, y: .73 }, { t: 2, x: 7, y: .58 }]); sim.s.magnet = 3; sim.luckBar = 58; sim.need = 34; run.step = 0; aim = 7; [[5, 2.9, 12], [3.2, 3.6, 16], [6.9, 3.5, 18]].forEach(q => { const f = sim._foe('mail', q[0], q[1]); f.stun = 99; f.hp = f.max = 60; f.tu = q[2]; }); sim.nextWave = 1e9; }
  GUIDE.start(sim, run, stage); if (tut) { GUIDE.say('같은 떡 위로 끌어다 놓으세요', { p: 3, ms: 6e4, c: 'co', pos: 'mid' }); GUIDE.finger(3.2, 7); } else if (!S.tut) hint('같은 떡끼리 닿으면 승진!', '18시까지 넘치지 않게 버티세요', 5000); else if (wk) { const d = TS.DAYS[o.wd]; hint(hd ? `인수인계: ${ga(NAMES[hd.t])} 같이 출근했어요` : d.txt, o.help > 1 ? '업무도 조금 덜어 드렸어요' : hd ? '지난번 굳은 자리를 넘으면 보너스가 있어요' : '', hd ? 4200 : 3400, 'sm'); } else if (rule !== 'none') { hint(RULES[rule].name, RULES[rule].txt, 4200); } $('#ghost').hidden = !o.vs && !o.gung; if (o.gung) $('#ghost').innerHTML = `내 유형까지 <b>${TYPE.N}</b>개`; $('#otbar').hidden = true; $('#rival').hidden = !o.duel; $('#himg').src = U.portrait(HEROES[S.hero].tier); $('#hname').textContent = HEROES[S.hero].skill; dayBar();
  const race = ui && GUIDE.needRace(); mode = 'play'; paused = false; acc = 0; arm = false; hud = {}; AUD.music('play'); AUD.rate(1); AUD.hot(0); AUD.sfx('v_go', { v: .9 }); AUD.sfx('stamp', { d: .1 }); stage.min = sim.clockMin(); if (o.duel) duelSet(o.duel);
  if (race) { const me = run; paused = true; GUIDE.race(() => { if (run === me && mode === 'play' && $('#modal').hidden) paused = false; }); }
  else if (wk) stage.title(TS.DAYS[o.wd].name + (hd && hd.late ? ' 10시 출근!' : ' 출근!'), tut ? '18시까지 굳지 마세요' : TS.DAYS[o.wd].tag, tut ? .95 : 1.25);
  else if (!tut) { stage.title('출근!', o.duel ? '업무를 떠넘기세요' : rule !== 'none' ? RULES[rule].name : '18시까지 굳지 마세요', 1.05); if (o.duel && !o.duel.net) { } }
}
// 안내 한 줄(js/guide.js). 급한 말일수록 p가 크다
const hint = (t, s, ms = 3000, c = '', p = 2) => GUIDE.say(t, { s, ms, c, p });
// 처음 만나는 업무는 이름과 버릇을 한 줄로 알려 준다
const MEET = { bubble: '단톡방 알림이 울려요', sheet: '엑셀 정리는 느리지만 단단해요', phone: '급한 전화는 두 칸씩 뛰어내려요', ppt: '최종.ppt는 잡으면 둘로 늘어나요', meet: '회의는 옆 업무를 지켜 줘요', reject: '반려는 놓치면 돌떡이 두 개!', alarm: '마감 알람은 두 칸씩 뛰어요' };
function meet(e) { const S = M.get(); if (e.k !== 'spawn' || e.boss || !MEET[e.type] || S.met[e.type] || run.duel || (run.tut && sim.now < 40)) return; S.met[e.type] = 1; hint(MEET[e.type], '', 2600, 'sm'); }
function tutor(e) {   // 첫 판은 첫 연쇄를 본 뒤에 업무가 온다
  if (e.k === 'drop' && run.step === 0) { run.step = 1; GUIDE.hush(); } if (e.k === 'merge' && !run.m1) { run.m1 = 1; if (sim.nextWave > 1e8) { sim.nextWave = sim.now + 4.6; for (const f of sim.foes) { f.stun = 0; if (f.tu) f.hp = f.max = Math.min(f.hp, f.tu); } } } if (sim.now > 14 && sim.s.magnet >= 3) sim.s.magnet -= 3;
}
function dispatch() {
  const L = sim.ev; if (!L.length) return; sim.ev = [];
  for (const e of L) {
    if (!(e.k === 'home' && run && run.six && !sim.overtime)) stage.on(e, sim); if (run && run.tut) tutor(e); if (run && !run.sos) { GUIDE.on(e, sim); if (e.k === 'spawn') meet(e); }
    switch (e.k) {
      case 'drop': if (run.gung && !run.gd) { const L = run.dq || (run.dq = []); L.push({ x: e.x, t: sim.now, m: 0 }); $('#ghost').innerHTML = `내 유형까지 <b>${Math.max(0, TYPE.N - L.length)}</b>개`; if (L.length === 5) hint('벌써 본성이 보이기 시작…', '', 1500, 'sm'); } break; case 'jackpot': run.jk = performance.now(); break; case 'merge': if (e.t >= 5 || e.combo >= 2) run.mg = performance.now(); if (run.gung && !run.gd && run.dq && run.dq.length) { const q = run.dq[run.dq.length - 1]; if (sim.now - q.t < 1.1) q.m = 1; } break;
      case 'coin': $('#coins').classList.remove('pop'); void $('#coins').offsetWidth; $('#coins').classList.add('pop'); break;
      case 'perk': if (run.tut && !run.p1) { run.p1 = 1; sim.choose('coffee'); hint('복지 도착! 공격이 빨라져요', '', 2200, '', 3); AUD.sfx('pick'); break; } if (run.tut && !run.p2) { run.p2 = 1; sim.pending = sim.pending.slice(0, 2); } { const w = performance.now(), n = (k, ms) => w - (run[k] || -1e9) < ms; setTimeout(() => perk(e), e.boss ? 900 : run.duel ? 260 : n('jk', 900) ? 1250 : n('mg', 650) ? 850 : 260); } break;   // 큰 떡을 합친 순간이면 효과를 다 보여 준 뒤에 카드를 띄운다
      case 'parry': M.get().par++; break; case 'windup': if (M.get().par < 2 && !run.duel && (run.wt = (run.wt || 0) + 1) < 3) hint('보스가 돌떡을 들면 2연쇄!', '되받아쳐서 보스를 때려요', 3000, '', 4); break;
      case 'sixpm': run.six = 1; if (D() && !run.wr) run.wr = M.weekEnd(sim, run.wd, 1); stage.title('18:00!!', '굳기 전에 퇴근!', 1.5, [255, 150, 90]); stage.on({ k: 'home' }, sim); setTimeout(six, 1500); keep(1); break; case 'hour': run.tl[e.h - 10] = sim.score; break;
      case 'overtime': $('#otbar').hidden = false; break; case 'home': leave(); break; case 'full': unkeep(); if (run.duel && run.won === undefined) run.won = 0; setTimeout(() => end(false), 1950); break; case 'timeup': end(true); break;
      case 'die': if (e.boss) { const i = Math.min(2, (sim.bossKill || 1) - 1); const m = document.querySelectorAll('.day em')[i]; if (m && !sim.overtime) m.classList.add('done'); if (run.tut && run.step < 4) run.step = 4; } break;
      case 'send': if (run.duel) duelSend(e.n); break;
    }
  }
}
// ── 복지 카드 ──
function perk(e, again) {
  if (!sim || !sim.pending) return; if (!again && (paused || !$('#modal').hidden)) { const me = sim; setTimeout(() => { if (sim === me) perk(e); }, 250); return; } AUD.duck(.45, 9e3); AUD.sfx('card'); const own = Object.entries(sim.perks).map(([k]) => ic(k === 'stamp' ? 'i_stamp' : 'p_' + k)).join(''), RN = ['일반', '희귀', '전설'];
  U.modal(`<h2>${e.boss ? '보스 처치 보상!' : '사내 복지 도착!'}</h2><p>하나를 고르세요</p><div class="cards">${sim.pending.map((k, i) => { const p = PERKS[k], l = sim.perks[k] || 0; return `<button class="pk k${p.r}" data-a="${k}" style="animation-delay:${i * .07}s${p.r === 2 ? ',0s' : ''}">${ic(k === 'stamp' ? 'i_stamp' : 'p_' + k)}<span><b>${p.name}${p.max > 1 ? `<span class="lv">${Array.from({ length: p.max }, (_, j) => `<i class="${j <= l ? 'a' : ''}"></i>`).join('')}</span>` : ''}</b><p>${p.txt}</p></span><em>${RN[p.r]}</em></button>`; }).join('')}</div>${run.re || sim.pending.length < 3 ? '' : `<button class="btn purple row" data-a="re" style="margin-top:16px;padding:9px 18px 13px">${ic('i_reroll')}<b style="font-size:16px">다시 뽑기</b><small>${self.FREE ? '한 번 공짜' : '광고'}</small></button>`}<div class="own">${own}</div>`, k => {
    if (k === 're') { U.ad('복지 카드 다시 뽑기', () => { run.re = 1; sim.reroll(); sim.ev = sim.ev.filter(x => x.k !== 'perk'); perk(e, 1); }); return; } sim.choose(k); U.shut(); AUD.sfx('pick'); AUD.duck(1, .1); stage.confetti(18, stage.w / 2, stage.h * .5); if (PERKS[k].r === 2) stage.kick(.4);
  });
  if (e.boss) stage.confetti(40);
}
// 별 셋: 칼퇴 · 깔끔 · 그날의 목표
const ST3 = w => { const d = TS.DAYS[w.d], [k, n] = d.goal, v = Math.min(n, sim.goalv(k)), L = [['칼퇴', w.six ? '18:00 통과' : clk()], ['깔끔', `놓침 ${sim.leaks}건 / ${d.leak}`], [GOAL[k](n), k === 'tier' ? NAMES[v] + '까지' : `${v} / ${n}`]]; return `<div class="st3">${L.map((q, i) => `<div class="${w.now & 1 << i ? 'on' : ''}" style="--i:${i}"><i class="star"></i><b>${q[0]}</b><small>${q[1]}</small></div>`).join('')}</div>`; };
// ── 18시: 칼퇴냐 야근이냐 ──
function six() {
  if (!sim) return; const bean = Math.round(sim.coins + sim.score / 260 + 60), out = sim.bodies.reduce((a, b) => a + sim.exit(b), 0); AUD.sfx('v_exit', { d: .25, top: 1 }); U.modal(`<h2>${run.wr ? D().name + ' 통과!' : '18:00 퇴근 시간!'}</h2><p>${run.wr ? '통과는 확정! 이제 나갈지 더 벌지 고르세요' : '지금 나가면 보상이 확정돼요'}</p><div class="box">${run.wr ? ST3(run.wr) : ''}<div class="res"><div><small>점수</small><b>${fmt(sim.score)}</b></div><div><small>받을 콩</small><b>${fmt(bean)}</b></div><div><small>최고 직급</small><b>${NAMES[sim.maxTier]}</b></div></div><div class="duo"><button data-a="home"><q>퇴근은,<br>저쪽입니다.</q><img alt="" src="${U.portrait(5, '', undefined, 264)}"><span class="btn green wide"><b>칼퇴하기</b><small>${out ? `퇴근 보너스 +${out}` : '보상 확정!'}</small></span></button><button data-a="ot"><q>가루야~<br>잠깐만~!</q><img alt="" src="${U.portrait(7, 'yell', undefined, 264)}"><span class="btn red wide"><b>야근하기</b><small>배율 계속 상승</small></span></button></div><p class="note" style="margin-bottom:0">야근하다 넘치면 콩은 절반이에요</p></div>`, a => { U.shut(); if (a === 'home') sim.goHome(); else { sim.startOvertime(); AUD.sfx('v_tim', { top: 1 }); AUD.sfx('v_night', { d: 1.5 }); keep(1); } });
}
// ── 퇴근 행렬: 남은 떡이 모두 뛰어나간 뒤에 결과를 보여 준다(화면을 누르면 빨리 감기) ──
function leave() {
  const R = run, sg = $('#exit'), c = $('#coins'); if (!R || R.out) return; R.out = 1; let sum = 0; $('#otbar').hidden = true; GUIDE.hush(); sg.hidden = false; sg.classList.remove('bye'); AUD.music('menu');
  stage.leave(sim, {
    each(b, i, n, x, y) { const k = sim.exit(b); sum += k; sim.coins += k; AUD.ev('leave', n > 1 ? i / (n - 1) : 1); if (b.t === 3 && b.kind === 0) AUD.sfx('v_neb', { v: .8, gap: .5, r: .96 + Math.random() * .12 }); stage.text('+' + k, ART2D.STYLES.nep, x, y - b.rr * stage.u, { z: Math.min(.95, .42 + k * .03), l: .8, vy: -3 * stage.u }); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); vib(8); },
    all(left) { sg.classList.add('bye'); if (!sum && !left) return; stage.title(left ? '퇴근!' : '전원 퇴근!', left ? (sum ? `콩 +${sum} · ` : '') + `굳은 떡 ${left}명은 야근` : `퇴근 보너스 +${sum}`, 1.15, [110, 225, 140]); stage.confetti(90); AUD.sfx('gold', { top: 1 }); AUD.sfx('v_home', { d: .12, top: 1 }); vib([20, 40, 60]); },
    done() { sg.hidden = true; if (run === R) end(true, 1); },
  });
}
// ── 판 끝 ──
function end(win, now) {
  if (!sim || !run || run.done) return; if (run.duel) return duelEnd(); if (run.sos) return;
  if (!win && !sim.overtime && !run.revived && !run.vs && !run.daily) { const wy = GUIDE.why(sim), dn = clamp(sim.t / TS.DAY_END, 0, 1) * 100; U.modal(`<div class="box"><h2>굳어 버렸어요…</h2><p>${D() ? D().name + ' ' : ''}${clk()}, 퇴근까지 <b style="color:var(--red)">${ms(TS.DAY_END - sim.t)}</b> 남기고 굳었어요</p><div class="lk3"><i><i style="width:${dn}%"></i></i><span>퇴근 ${Math.floor(dn)}%</span></div><div class="whyb"><b>${U.esc(wy[0])}</b><small><u>다음엔</u> ${U.esc(wy[1])}</small></div><img alt="" src="${U.portrait(Math.max(3, sim.maxTier), 'dry', undefined, 264)}" style="width:96px;height:96px"><div class="bs">${U.adCan('rv') ? btn('rv', '다시 말랑해지기' + U.adTag('rv'), 'red', '위쪽 떡 8개를 치우고 이어서', 'wide') : ''}${btn('sos', '친구에게 구조 요청', 'blue', '친구가 살려 주면 둘 다 보상', 'wide')}${btn('no', '결과 보기', 'gray', '', 'wide')}</div></div>`, a => { if (a === 'rv') { U.ad('굳은 회사 되살리기', () => { run.revived = 1; U.shut(); sim.revive(); AUD.music('play', true); }, 'rv'); } else if (a === 'sos') sos(); else { U.shut(); result(false); } }); return; }
  setTimeout(() => result(win), win && !now ? 700 : 60);
}
const ms = t => { t = Math.ceil(t); return t > 59 ? Math.floor(t / 60) + '분 ' + t % 60 + '초' : t + '초'; }, clk = m => { m = m === undefined ? sim.clockMin() : m; const h = Math.floor(m / 60) % 24; return String(h).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0'); };
// 결과 아래 한 줄: 방금 나를 굳힌 보스가 나온 편이 있으면 그 편, 없으면 최신 편
const epl = (t, k) => { const b = t && SHOW.about(t), e = b || SHOW.last(); if (run) run.ep = b ? b.n : 0; return e && (M.get().runs > 1 || k) ? `<button class="epl" data-a="tv"><img alt="" src="${SHOW.poster(e)}"><span><small>${k || (b ? '몰래 보기 · 방금 그 녀석이 나온 이야기' : `멘탈가루 ${e.n}화 · 바로 보기`)}</small>${U.esc(e.t)}</span></button>` : ''; };
const fin3 = n => (n.charCodeAt(n.length - 1) - 44032) % 28, ga = n => n + (fin3(n) ? '이' : '가'), wa = n => n + (fin3(n) ? '과' : '와');
const eul = n => n + ((n.charCodeAt(n.length - 1) - 44032) % 28 ? '을' : '를');
function beat(pb) { const w = M.staff().filter(x => x.s > pb && x.s < sim.score).pop(), n = M.aim(Math.max(pb, sim.score)); return w ? `${eul(w.n)} 이겼어요! 사내 ${M.ranks().findIndex(x => x.me) + 1}위` : n ? `${n.n}까지 ${fmt(n.s - Math.max(pb, sim.score))}점` : '오늘의 사내 1등이에요!'; }
function result(win) {
  if (run.done) return; run.done = 1; unkeep(); const S = M.get(), before = S.price, d = D(), w = d && (run.wr || (run.wr = M.weekEnd(sim, run.wd, 0))); if (w) M.weekGoal(sim, w); if (sim.drops > 14 || !TYPE.mine()) TYPE.set(TYPE.judge(sim, run));
  S.rec = `굳기 전에 퇴근 ${d ? d.name + ' ' : ''}${fmt(sim.score)}점 · ${NAMES[sim.maxTier]}까지 승진 · ${win ? (sim.overtime ? '야근까지 버팀' : '18:00 칼퇴') : clk() + '에 굳음'} #멘탈가루`; const pb = S.daily.best, f = M.finish(sim, { mode: run.daily ? 'daily' : 'day' }); if (run.tut) { S.tut = 1; M.save(); } AUD.music('menu'); const vs = run.vs ? (sim.score > run.vs.score ? `${U.esc(run.vs.name)}님을 이겼어요!` : `${U.esc(run.vs.name)}님까지 ${fmt(run.vs.score - sim.score)}점`) : run.daily ? beat(pb) : '';
  const o = facts(win), sc = win || sim.overtime ? '' : sosCode(); hit(win ? 'win' : 'lose'); if (w && w.six && w.cur) hit('wd' + w.d + 'ok'); fin(); if (f.lim) { stage.confetti(140); AUD.sfx('v_jack', { d: .5 }); }
  const W7 = M.week(), nx = TS.DAYS[W7.d], go = w && w.cur && (w.six || w.d > 4), g = run.gung && !run.gd ? run.gung : null, hd = w && w.cur && !w.six ? { t: clamp(sim.maxTier - 2, 2, 6), late: !d.from && sim.t >= 6 * HOUR ? 1 : 0 } : null;
  const t = w ? (w.six ? (win ? `${d.name} ${sim.overtime ? '야근 끝 퇴근!' : '칼퇴!'}` : `${d.name} 통과, 야근하다 굳음`) : `${d.name} ${clk()}에 굳음`) : f.lim ? '상한가!!' : win ? (sim.overtime ? '야근 끝 퇴근!' : '칼퇴 성공!') : sim.overtime ? '야근하다 굳었어요' : '오늘은 여기까지';
  const sub = !w ? vs : w.six ? (w.end ? '한 주를 끝까지 버텼어요!' : w.cur ? '' : w.add ? `별 ${w.add}개를 더 받았어요` : '') : w.prev && w.min > w.prev + 1 ? `지난번보다 ${Math.round(w.min - w.prev)}분 더 버텼어요!` : sim.t > 5 * HOUR ? `퇴근까지 ${ms(TS.DAY_END - sim.t)} 남았었는데!` : '';
  const main = !w ? btn('again', '다시 출근', 'red', run.daily ? '오늘의 판 한 번 더' : '바로 한 판 더', 'wide huge') : w.end ? btn('eval', '이번 주 인사평가 받기', 'red', `별 ${w.stars} / 15`, 'wide huge') : go ? btn('next', nx.name + ' 출근하기', 'red', w.wk ? `${W7.w}주차 시작!` : nx.tag, 'wide huge') : btn('again', w.cur ? d.name + ' 다시 출근' : '한 번 더', 'red', hd ? `${wa(NAMES[hd.t])} 함께${hd.late ? ' 10시부터' : ' 출근'}${w.f >= 2 ? ', 업무는 덜고' : ''}` : '못 받은 별 받으러 가기', 'wide huge' + (hd ? ' hd' : '')).replace('<b>', hd ? `<img alt="" src="${U.portrait(hd.t, 'happy')}"><b>` : '<b>');
  U.modal(`<div class="box rs"><h2>${t}</h2>${sub ? `<p class="sub">${sub}</p>` : ''}${w ? ST3(w) : ''}<div class="res"><div><small>점수${f.best ? ' <span class="tag">최고</span>' : ''}</small><b>${fmt(sim.score)}</b></div><div><small>최고 직급</small><b>${NAMES[sim.maxTier]}</b></div><div><small>떡상</small><b>${sim.jack}번</b></div></div><div class="wy">${CARD.html(o)}<p>${U.esc(CARD.why(o))}</p></div><div class="mny"><div>${ic('i_bean', 26)}<b id="rb">+${fmt(f.bean)}</b>${U.adCan('x2') ? `<button class="btn purple" data-a="x2"><b>${U.adTag('x2') ? '<small>광고 보고</small>' : ''}2배로</b></button>` : ''}</div><div class="pr1"><small>우리 회사 주가</small><b id="rprice">${fmt(before)}원</b><em id="rchg">▲ 0.0%</em></div></div>${main}<div class="bs2">${btn('brag', '퇴근 신청서', 'blue', o.win ? '승인! 자랑하기' : '반려! 하소연하기')}${btn('type', '내 떡 유형', 'gold', TYPE.L[TYPE.mine().k].n)}</div>${btn('home', '회사로', 'gray', '', 'wide sm')}${epl(!win && !sim.overtime && (sim.boss && !sim.boss.dead ? sim.boss.type : sim.foes.length ? sim.foes.slice().sort((p, q) => p.row - q.row)[0].type : 0))}</div>`, (a, b) => {
    if (a === 'x2') U.ad('콩 두 배', () => { S.bean += f.bean; M.save(); $('#rb').textContent = '+' + fmt(f.bean * 2); b.disabled = true; AUD.sfx('cash'); }, 'x2'); else if (a === 'brag') { o.name = S.name; brag(o, win || o.ot ? NET.vs({ name: S.name, seed: run.seed, rule: run.rule, score: sim.score, clock: sim.clockMin(), max: sim.maxTier, tl: fill(run.tl, sim.score) }) : sc); } else if (a === 'type') TYPE.show(); else if (a === 'tv') SHOW.watch(0, run && run.ep); else if (a === 'home') { U.shut(); after(f); } else if (a === 'eval') { U.shut(); after(f, () => weekly(w)); } else { const o = run; U.shut(); after(f, () => start(o.daily ? { daily: 1 } : o.vs ? { vs: o.vs } : a === 'next' ? {} : w && w.cur ? { hand: hd } : { wd: o.wd })); }
  });
  if (w && w.add) [0, 1, 2].filter(i => w.now & 1 << i).forEach((_, i) => { AUD.sfx('stamp', { d: .25 + i * .22, gap: 0, r: 1 + i * .12, top: 1 }); }); if (g) setTimeout(() => { if (run && run.done) TYPE.gung(g, 0, 1); }, 900);
  const pe = $('#rprice'), t0 = performance.now(), dur = 1300; const an = () => { if (!document.body.contains(pe)) return; const k = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - k, 3), wb = k < 1 ? Math.sin(k * 26) * (1 - k) * .25 : 0, v = before + (f.k.c - before) * clamp(e + wb, -.3, 1.3), c = (v / before - 1) * 100; pe.textContent = fmt(v) + '원'; const p = $('#rchg'); p.textContent = (c >= 0 ? '▲ ' : '▼ ') + Math.abs(c).toFixed(1) + '%' + (k >= 1 ? f.lim ? ' 상한가!' : f.c > 8 ? ' 떡상!' : '' : ''); p.className = c < 0 ? 'dn' : ''; if (k < 1) requestAnimationFrame(an); else AUD.sfx(f.c >= 0 ? 'cash' : 'leak'); }; requestAnimationFrame(an);
}
// ── 금요일을 넘기면: 주간 인사평가 ──
const EV = [[15, 'S', '전설의 직장인'], [13, 'A', '내년에 승진합니다'], [10, 'B', '없으면 곤란한 직원'], [7, 'C', '묵묵히 버틴 직원'], [0, 'D', '일단 월급은 나갑니다']], ev = n => EV.find(q => n >= q[0]);
function weekly(w) {
  const [, g, t] = ev(w.stars), st = M.week().st.slice(0, 5), rows = st.map((n, i) => `<div><b>${TS.DAYS[i].n}</b><span class="stars">${[0, 1, 2].map(j => `<i class="${n & 1 << j ? 'on' : ''}"></i>`).join('')}</span></div>`).join(''); AUD.sfx('win', { top: 1 }); AUD.sfx('v_home', { d: .4, top: 1 }); stage.confetti(150); hit('week' + Math.min(9, w.w));
  U.modal(`<div class="box evl"><p class="who">${w.w}주차 인사평가</p><div class="gr g${g}">${g}</div><h2>${t}</h2><div class="w5">${rows}</div><p>별 ${w.stars} / 15 · 금콩 +${w.gem}</p><div class="bs">${btn('sh', '친구에게 자랑하기', 'blue', '', 'wide')}${btn('go', '토요일 특근하기', 'red', '떡상 세 배, 콩 두 배 · 한 번만', 'wide')}<div class="bs2">${btn('nw', `${w.w + 1}주차 시작`, 'green')}${btn('home', '회사로', 'gray')}</div></div>${epl(0, '금요일을 넘긴 사람만 보는 쿠키 영상')}</div>`, a => {
    if (a === 'tv') return SHOW.watch();
    if (a === 'sh') { const S = M.get(); NET.share(`${w.w}주차 인사평가 ${g}등급 받음\n${st.map((n, i) => TS.DAYS[i].n + ' ' + '⭐'.repeat((n & 1) + (n >> 1 & 1) + (n >> 2 & 1))).join('\n')}\n“${t}”\n\n너는 금요일까지 갈 수 있어? 떡 하나 같이 보낸다`, NET.gift({ name: S.name, id: Math.floor(Math.random() * 9e8) })).then(r => { if (r !== 'no') { M.quest('share'); M.save(); hit('share'); } U.shared(r); }); }
    else { U.shut(); if (a === 'go') start(); else if (a === 'nw') { M.newWeek(); start(); } else home(); }
  });
}
const fill = (a, s) => { const o = []; let p = 0; for (let i = 0; i < 9; i++) { p = a[i] == null ? s : a[i]; o.push(p); } return o; };
function after(f, next0) { const next = () => offer(next0 || home), go = () => { if (f.heroes.length) { U.again = next; U.reward(f.heroes.map(h => ['hero', h]), '새 직원 입사!'); } else next(); }; if (f.up) { AUD.sfx('ipo'); stage.confetti(150); U.modal(`<h2>회사가 커졌어요!</h2><p>${M.GRADES[f.g1][1]}</p>${ic('i_trophy', 170)}<div class="box" style="margin-top:16px"><p>금콩 +${40 + f.g1 * 10}<br>업무도 조금 더 세지지만, 주가도 더 크게 움직여요.</p>${btn('ok', '좋아!', 'gold', '', 'wide')}</div>`, () => { U.shut(); go(); }); } else go(); }
function offer(next) {
  const S = M.get(); if (S.first || S.off1 || (!self.FREE && S.runs < 3) || !(sim && sim.win)) return next(); S.off1 = 1; M.save(); AUD.sfx('pick');
  U.modal(`<h2>${self.FREE ? '첫 칼퇴 축하 선물' : '첫 칼퇴 축하 묶음'}</h2><p>${self.FREE ? '멘탈상사가 드려요' : '이 묶음은 한 번만 살 수 있어요'}</p><div class="box"><img alt="" src="${U.portrait(5, 'happy')}" style="width:150px;height:150px"><h2>찰떡 대리 입사</h2><p>6.5초 동안 같은 떡끼리 착착 달라붙는 직원</p><div class="g3">${[['i_gem', '금콩 150'], ['i_stamp', '도장 5'], ['i_bean', '콩 3,000']].map(q => `<div class="cell">${ic(q[0])}<b>${q[1]}</b></div>`).join('')}</div><div class="bs">${self.FREE ? btn('ok', '넵! 받을게요', 'red', '', 'wide') : btn('ok', '1,900원에 받기', 'red', '시범판이라 돈은 나가지 않아요', 'wide') + btn('no', '괜찮아요', 'gray', '상점에 계속 있어요', 'wide')}</div></div>`, a => { U.shut(); if (a !== 'ok') return next(); if (!self.FREE && !M.buy(1900)) { U.toast('이번 달 결제 한도를 넘어요'); return next(); } S.first = 1; M.give(['hero', 'chal']); M.give(['gem', 150]); M.give(['stamp', 5]); M.give(['bean', 3000]); U.again = next; U.reward([['hero', 'chal'], ['gem', 150], ['stamp', 5], ['bean', 3000]]); });
}
// ── 자랑: 확인서 그림 + 같은 떡 순서로 도전하는 링크 ──
function feel() { if (!run || run.sos || run.duel || sim.over) return; const D = run.dg || (run.dg = []), h = Math.min(8, Math.floor(sim.t / HOUR)); if (sim.overtime) return; let t = 0; for (const b of sim.bodies) if (b.touch) t = Math.max(t, b.y + b.r * .4); const k = t / sim.line, v = sim.danger > 0 ? 3 : k > .88 ? 2 : k > .66 ? 1 : 0; if (v > 1) run.risk = (run.risk || 0) + 12 * DT; if (!(D[h] >= v)) D[h] = v; }
function facts(win) { const n = f => sim.bodies.filter(f).length; const w = run.wr, d = D(); return { win, ot: !!sim.overtime, wk: w ? { w: w.w, d: w.d, n: d.name, now: w.now, six: w.six, f: w.f, nx: w.cur && w.six && !w.end ? TS.DAYS[M.week().d].name : '' } : null, name: M.get().name, runs: M.get().runs, score: sim.score, max: sim.maxTier, clock: win && !sim.overtime ? 1080 : sim.clockMin(), merges: sim.merges, leaks: sim.leaks || 0, jack: sim.jack, revived: run.revived, daily: run.daily, dg: run.dg || [], n7: n(b => b.kind === 0 && b.t === 7), n8: n(b => b.kind === 0 && b.t === 8), small: n(b => b.kind === 0 && b.t <= 3), stones: n(b => b.kind === 1) }; }
function brag(o, code) {
  const d = U.over(`<div class="box brag"><div id="bragi"></div><div class="bs">${btn('send', '친구에게 보내기', 'blue', o.win || o.ot ? '친구는 같은 떡 순서로 도전해요' : '친구가 떡 6개로 대신 퇴근시켜요', 'wide')}${self.HOST ? btn('copy', '글 복사', 'gray', '', 'wide') : `<div class="bs2">${btn('save', '그림 저장', 'green')}${btn('copy', '글 복사', 'gray')}</div>`}${btn('no', '닫기', 'gray', '', 'wide')}</div></div>`, async a => {
    if (a === 'no') return d.remove(); const S = M.get(), did = () => { M.quest('share'); M.save(); hit('share'); };
    if (a === 'send') { const r = await NET.share(CARD.text(o), code); if (r !== 'no') did(); U.shared(r); }
    else if (a === 'copy') { if (await NET.copy(CARD.text(o) + '\n' + NET.url(code))) { did(); U.toast('글을 복사했어요. 붙여 넣기만 하세요!', 2400); } else U.toast('복사가 막힌 곳이에요. 그림을 길게 눌러 저장하세요', 3000); }
    else if (a === 'save' && cv) cv.toBlob(async b => { const nm = `퇴근신청서_${o.win ? '승인' : '반려'}.png`; try { const fl = new File([b], nm, { type: 'image/png' }); if (/iP(hone|ad|od)|Macintosh.*Mobile/.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [fl] })) { await navigator.share({ files: [fl] }); did(); return; } } catch (e) { if (e && e.name === 'AbortError') return; } const l = document.createElement('a'); l.href = URL.createObjectURL(b); l.download = nm; document.body.append(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 9e3); did(); U.toast('안 받아지면 그림을 길게 눌러 저장하세요', 3000); }, 'image/png');
  });
  let cv = null; AUD.sfx('stamp'); CARD.draw(o).then(c => { cv = c; const i = new Image(); i.alt = '퇴근 신청서 ' + (o.win ? '승인' : '반려'); i.src = c.toDataURL('image/png'); const h = d.querySelector('#bragi'); if (h) h.append(i); });
}
// ── 구조 요청 ──
function sosCode() { const S = M.get(), top = sim.bodies.filter(b => b.kind === 0 && b.t <= 6).sort((a, b) => b.y - a.y), nx = []; for (const b of top) { if (nx.length >= 5) break; if (!nx.includes(b.t)) nx.push(b.t); } while (nx.length < 5) nx.push(1 + nx.length % 4); nx.splice(2, 0, 13); const bd = sim.board().sort((a, b) => a.y - b.y); return NET.sos({ name: S.name, clock: sim.clockMin(), score: sim.score, next: nx, board: bd }); }
function sos() { NET.share(`살려 줘! ${clk()}에 굳기 직전이야. 떡 6개로 우리 회사 좀 구해 줘`, sosCode()).then(r => { if (r !== 'no') { M.quest('share'); M.save(); } U.shared(r); if (r === 'copied' || r === 'shared') return; }); }
function sosPlay(c) {
  AUD.unlock(); $('#home').hidden = true; $('#hud').hidden = false; U.shut(); stage.reset(); sim = new Sim({ mode: 'sos', seed: c.score + 5, hero: M.get().hero, stamps: 1 }); sim.s.grace = 1e9; sim.load(c.board); sim.queue = c.next.slice(); sim.s.magnet = .6; run = { sos: c, left: 6, q: c.next.slice(), calm: 0, tl: [] }; mode = 'play'; paused = false; acc = 0; hud = {}; sim.clockMin = () => c.clock; GUIDE.off('sos'); $('#rival').hidden = $('#otbar').hidden = true; $('#ghost').hidden = false; $('#himg').src = U.portrait(HEROES[sim.hero].tier); $('#hname').textContent = ''; AUD.music('play'); AUD.hot(1); hint(`${c.name}님의 회사를 구해 주세요!`, '떡 6개 안에 빨간 선 아래로 내리면 성공', 6000);
}
function sosCheck() {
  if (run.one) { if (sim.one.done) oneDone(); return; }
  const top = sim.bodies.reduce((a, b) => b.touch ? Math.max(a, b.y + b.r * .4) : a, 0), sp = sim.bodies.reduce((a, b) => Math.max(a, Math.abs(b.vy) + Math.abs(b.vx)), 0); run.calm = sp < 1.6 ? run.calm + DT : 0; $('#ghost').innerHTML = `남은 떡 <b>${run.left}</b>개`; const ok = run.used && top < sim.line - .45 && run.calm > .7, no = run.left <= 0 && run.calm > 1.1; if (!ok && !no) return; run.done = 1; paused = true; const S = M.get(), k = run.sos.score * 97 + run.sos.clock, first = !S.gifts.includes(k); if (ok) { stage.on({ k: 'home' }, sim); if (first) { S.gifts.push(k); M.give(['bean', 300]); M.give(['gem', 10]); } }
  else AUD.ev('fail'); const c = run.sos; setTimeout(() => U.modal(`<div class="box"><h2>${ok ? '구조 성공!' : '아깝다…'}</h2><p>${ok ? `${U.esc(c.name)}님의 회사가 다시 말랑해졌어요.${first ? '<br><b>콩 300 + 금콩 10</b>을 받았어요!' : ''}` : '한 번 더 해 볼까요?'}</p><div class="bs">${ok ? btn('tell', '구했다고 알려 주기', 'blue', '', 'wide') : btn('re', '다시 구하기', 'red', '', 'wide')}${btn('go', '나도 출근하기', 'green', '', 'wide')}${btn('home', '회사로', 'gray', '', 'wide')}</div></div>`, a => { if (a === 'tell') NET.share(`내가 ${c.name}님 회사 구했다! 굳기 전에 퇴근 구조 성공`, NET.gift({ name: S.name, id: Math.floor(Math.random() * 9e8) })).then(U.shared); else if (a === 're') sosPlay(c); else if (a === 'go') start(); else home(); }), ok ? 1100 : 500);
}
function code(c) {
  hit('in-' + c.k);
  if (c.k === 'gung') { const q = TYPE.L[c.t]; if (TYPE.mine()) return TYPE.gung(c); return U.modal(`<div class="box ty"><p class="who">${U.esc(c.name)}님의 떡 유형</p><span class="mys"><img alt="" src="${U.portrait(q.t0, '', undefined, 264)}"><b>?</b></span><h2>아직 비밀이에요</h2><p>떡 놓는 버릇을 보면 회사 본성이 나와요.<br>둘의 궁합도 바로 보여 드려요.</p><div class="bs">${btn('ok', '떡 10개 놓아 보기', 'red', '15초면 나와요', 'wide')}${btn('no', '다음에', 'gray', '', 'wide')}</div></div>`, a => { U.shut(); if (a === 'ok') start({ gung: c }); }); }
  const S = M.get(); if (c.k === 'gift') { const key = 'g' + c.id; if (S.gifts.includes(key)) return U.toast('이미 받은 떡이에요'); if (S.gifts.filter(x => String(x)[0] === 'g').length >= 60) return U.toast('떡을 너무 많이 받았어요'); S.gifts.push(key); M.give(['bean', 300]); M.give(['gem', 10]); return U.reward([['bean', 300], ['gem', 10]], `${U.esc(c.name)}님이 돌린 떡!`); }
  if (c.k === 'sos') U.modal(`<div class="box">${ic('i_sos', 110)}<h2>${U.esc(c.name)}님의 구조 요청</h2><p>${clk(c.clock)}에 굳기 직전이에요!<br>같은 떡끼리 닿으면 합쳐져 자리가 생겨요.<br>떡 6개로 빨간 선 아래까지 내려 주세요.</p><div class="bs">${btn('ok', '구하러 가기', 'red', '성공하면 콩 300 + 금콩 10', 'wide')}${btn('no', '다음에', 'gray', '', 'wide')}</div></div>`, a => { U.shut(); if (a === 'ok') sosPlay(c); });
  else U.modal(`<div class="box">${ic('i_trophy', 110)}<h2>${U.esc(c.name)}님의 도전장</h2><p><b style="font-size:26px;color:var(--red)">${fmt(c.score)}점</b><br>${clk(c.clock)}까지 · 최고 ${NAMES[c.max]}${c.rule !== 'none' ? '<br>규칙: ' + RULES[c.rule].name : ''}<br>같은 떡이 같은 순서로 나와요.</p><div class="bs">${btn('ok', '도전 받기', 'red', '', 'wide')}${btn('no', '다음에', 'gray', '', 'wide')}</div></div>`, a => { U.shut(); if (a === 'ok') start({ vs: c }); });
}
// ── 오늘의 한 방: 가루 하나를 어디에 놓을까(모두에게 같은 문제, 하루 다섯 번) ──
let oneF = null, finD = 0;   // 문제를 보낸 사람 · 이번에 끝까지 해 봤나
const fin = () => { if (!finD) { finD = 1; hit('fin'); } }, oneOk = g => g[g.length - 1] === 3 ? g.length : 0, oneRank = st => NAMES[Math.min(11, 2 + Math.max(1, st))], oneSay = (g, no, n) => no !== n ? '아직 미출근' : oneOk(g) ? (g.length === 1 ? '한 방에 퇴근' : g.length + '번 만에 퇴근') : g.length >= ONE.TRY ? '굳어서 야근' : '푸는 중';
// 받은 출근부를 내 출근부에 더한다(이름은 이 폰과 보낸 링크 안에만 있다)
function oneIn(c) { oneF = null; if (!c || c.k !== 'one') return; if (self.HOST) { oneF = c.L[0]; return; } const S = M.get(), L = S.mates || (S.mates = []); for (const r of c.L) { if (r.n === S.name) continue; const q = L.find(x => x.n === r.n); if (!q) L.push(r); else if (r.no > q.no || (r.no === q.no && r.g.length >= q.g.length)) Object.assign(q, r); } L.sort((a, b) => b.no - a.no); S.mates = L.slice(0, 11); M.save(); oneF = c.L[0].n === S.name ? null : c.L[0]; }
const oneMe = o => { const q = ONE.q(o.no); return { n: M.get().name || '친구', no: o.no, st: o.st || 0, g: o.t.map(v => ONE.grade(v, q[1])) }; }, oneMates = no => (M.get().mates || []).filter(m => no - m.no <= 6).sort((a, b) => (b.no === no) - (a.no === no) || (oneOk(a.g) || 9) - (oneOk(b.g) || 9));
function oneRoster(o) { const L = oneMates(o.no); if (!L.length) return ''; const row = (r, me) => `<div${me ? ' class="me"' : r.no !== o.no ? ' class="off"' : ''}><b>${me && !M.get().name ? '나' : U.esc(r.n)}</b><em>${r.no === o.no && !oneOk(r.g) ? '알바' : r.no >= o.no - 1 && r.st ? oneRank(r.st) : '알바'}</em><u>${r.no === o.no ? r.g.map(v => `<i class="g${v}"></i>`).join('') : ''}</u><span>${oneSay(r.g, r.no, o.no)}</span></div>`; const me = oneMe(o), A = [me, ...L].sort((a, b) => (b.no === o.no) - (a.no === o.no) || (oneOk(a.g) || 9) - (oneOk(b.g) || 9)); return `<div class="ros"><small>오늘의 출근부</small>${A.map(r => row(r, r === me)).join('')}</div>`; }
function oneS() { const S = M.get(), no = ONE.no(); let o = S.one; if (!o || o.no !== no) o = S.one = { no, t: [], ok: 0, st: o && o.no === no - 1 && o.ok ? o.st : 0 }; return o; }
const oneBox = (o, q, n) => Array.from({ length: ONE.TRY }, (_, i) => { const v = o.t[i]; return v === undefined ? `<i${i === n ? ' class="now"' : ''}>${i === n ? '?' : ''}</i>` : `<i class="g${ONE.grade(v, q[1])}">${v}</i>`; }).join('');
function oneHome() { const o = oneS(), q = ONE.q(o.no), b = $('#bone'); b.hidden = false; $('#onesub').textContent = o.ok ? o.t.map(v => ONE.EMO[ONE.grade(v, q[1])]).join('') : o.t.length ? `${ONE.TRY - o.t.length}번 남았어요` : o.st ? `${oneRank(o.st)} 자리 지키기` : `떡 하나로 ${q[1]}연쇄?`; }
function one(f) {
  const o = oneS(), q = ONE.q(o.no), free = o.ok || o.t.length >= ONE.TRY; AUD.unlock(); if (free && !f) return oneEnd();
  $('#home').hidden = true; $('#hud').hidden = false; $('#sheet').hidden = $('#rival').hidden = $('#otbar').hidden = $('#ghost').hidden = true; U.shut(); const cont = run && run.one; stage.reset(); sim = ONE.sim(q[0]); sim.clockMin = () => 1079; run = { one: { q, free, show: f === 'show' }, sos: { one: 1 }, left: 1, tl: [] }; GUIDE.off('one'); mode = 'play'; paused = false; acc = 0; arm = false; hud = {}; qd = null; stage.min = 1079;
  $('#ghost').hidden = false; $('#ghost').innerHTML = `떡 하나로 <b>${q[1]}연쇄</b> 만들기`; $('#onebar').innerHTML = `<small>오늘의<br>한 방</small>` + oneBox(o, q, free ? -1 : o.t.length); if (!cont) { aim = W / 2; AUD.music('play'); AUD.rate(1); AUD.hot(0); AUD.sfx('stamp', { d: .1 }); hit('one-start'); if (oneF && oneF.no === o.no && oneF.g.length) hint(`${oneF.n}님은 ${oneSay(oneF.g, o.no, o.no)}!`, '가루를 어디에 떨어뜨릴까요?', 6000); else hint(oneF ? `${oneF.n}님이 부른 오늘의 문제` : '가루를 어디에 떨어뜨릴까요?', '같은 떡끼리 닿으면 합쳐지며 줄줄이 이어져요', 5200); } else AUD.sfx('throw', { r: 1.3, v: .6 });
  const r = run; setTimeout(() => { if (run === r) r.one.next = ONE.sim(q[0]); }, 60); if (f === 'show') { aim = q[3] / 20; const n = ONE.run(q[0], aim); hint('정답은 여기!', n < q[2] ? `${n}연쇄로 퇴근! 최고 기록은 ${q[2]}연쇄` : `${n}연쇄까지 이어져요`, 2600); setTimeout(() => { if (run === r) drop(); }, 1300); }
}
function oneDrop() { const r = run.one; if (r.fly || paused) return; if (r.show && Math.abs(aim - r.q[3] / 20) > .01) aim = r.q[3] / 20; r.fly = 1; run.left = 0; const s = r.next || ONE.sim(r.q[0]); s.clockMin = sim.clockMin; sim = s; sim.drop(ONE.snap(aim)); sim.one.fly = 1; GUIDE.hush(); dispatch(); }
function oneDone() {
  const r = run.one, n = sim.one.n, q = r.q, g = n >= q[1], o = oneS(), me = run; run.done = 1; if (!r.free) { o.t.push(n); if (g) { o.ok = 1; o.st = (o.st || 0) + 1; M.give(['bean', 200]); M.give(['gem', 5]); } else if (o.t.length >= ONE.TRY) { o.st = 0; M.give(['bean', 80]); } M.save(); $('#onebar').innerHTML = `<small>오늘의<br>한 방</small>` + oneBox(o, q, -1); if (g || o.t.length >= ONE.TRY) { hit('one-end'); hit(`one${o.no}`); if (g) { hit('one-ok'); hit(`one${o.no}ok`); } } }
  stage.title(n ? n + '연쇄' + (g ? '!!' : '') : '이런…', g ? (n >= q[2] ? '더는 없는 최고 기록!' : '퇴근 승인!') : n ? `목표까지 ${q[1] - n}연쇄 모자라요` : '하나도 안 이어졌어요', g ? 1.7 : 1.15, g ? [110, 225, 140] : [255, 206, 70]); if (g) { stage.confetti(110); AUD.sfx('win', { top: 1 }); AUD.sfx('v_home', { d: .35, top: 1 }); vib([30, 40, 60]); } else AUD.sfx('thud', { r: .8 });
  setTimeout(() => { if (run !== me) return; if (r.free || g || o.t.length >= ONE.TRY) oneEnd(n); else one(1); }, g ? 1750 : 1250);
}
function oneEnd() {
  const o = oneS(), q = ONE.q(o.no), k = o.t.length, S = M.get(), ros = oneRoster(o); paused = true; fin();
  U.modal(`<div class="box"><h2>${o.ok ? (k === 1 ? '한 방에 퇴근!' : k + '번 만에 퇴근!') : '오늘은 야근…'}</h2><p>오늘의 한 방 #${o.no} · 떡 하나로 ${q[1]}연쇄</p><div class="ob">${oneBox(o, q)}</div><p class="ork">${o.ok ? `연속 ${o.st}일 · <b>${oneRank(o.st)}</b>${o.st < 9 ? ` <small>내일도 퇴근하면 ${oneRank(o.st + 1)}</small>` : ''}` : '연속 기록이 끊겨 <b>알바</b>부터 다시!'}</p>${ros || '<p class="note">친구에게 보내면 오늘의 출근부가 생겨요</p>'}<p id="onest" class="note">새 문제는 밤 12시에 열려요</p><div class="bs">${btn('sh', ros ? '출근부 돌리기' : '친구에게 문제 보내기', 'blue', ros ? '누가 아직 미출근인지 알려 주기' : '이 떡, 어디에 놓을래?', 'wide')}${btn('go', '출근하기', 'red', '09:00 → 18:00 칼퇴 도전', 'wide')}${self.INSTALL ? btn('inst', self.INSTALL_T || '홈 화면에 추가', 'gold', '내일 문제를 잊지 않게', 'wide') : ''}<div class="bs2">${btn(o.ok ? 're' : 'show', o.ok ? '다시 놓기' : '정답 보기', 'gray')}${btn('home', '회사로', 'gray')}</div></div></div>`, a => {
    if (a === 'sh') { if (S.name || self.HOST) oneShare(o, q); else oneAsk(() => oneShare(o, q)); }
    else if (a === 'inst') self.INSTALL && self.INSTALL(); else if (a === 'go') { run = null; start(); } else if (a === 're') one(1); else if (a === 'show') one('show'); else { run = null; home(); }
  });
  if (self.COUNT) Promise.all([COUNT(`one${o.no}`), COUNT(`one${o.no}ok`)]).then(([a, b]) => { const e = $('#onest'); if (e && a > 4) e.innerHTML = `지금까지 <b>${fmt(a)}명</b> 도전 · <b>${fmt(b || 0)}명</b> 성공<br>새 문제는 밤 12시에 열려요`; });
}
function oneAsk(cb) { const d = U.over(`<div class="box"><h2>출근부에 적을 이름</h2><p>여섯 글자까지, 별명도 좋아요</p><input id="onick" maxlength="6" placeholder="예: 박과장" autocomplete="off"><div class="bs">${btn('ok', '적고 보내기', 'blue', '', 'wide')}${btn('no', '이름 없이 보내기', 'gray', '', 'wide')}</div></div>`, a => { const v = (d.querySelector('#onick').value || '').replace(/[<>&"'\\]/g, '').trim().slice(0, 6); if (a === 'ok' && !v) { d.querySelector('#onick').focus(); return U.toast('이름을 적어 주세요'); } if (v && a === 'ok') { M.get().name = v; M.save(); } d.remove(); cb(); }); setTimeout(() => { const e = d.querySelector('#onick'); e && e.focus(); }, 60); }
function oneShare(o, q) {
  const me = oneMe(o), L = oneMates(o.no), row = me.g.map(v => ONE.EMO[v]).join(''), who = M.get().name ? `${o.ok ? oneRank(o.st) : '알바'} ${M.get().name}, ` : '', ro = L.slice(0, 6).map(m => `${m.n} ${oneSay(m.g, m.no, o.no)}`).join('\n'); hit('share'); hit('one-share');
  NET.share(`굳기 전에 퇴근 · 오늘의 한 방 #${o.no}\n${row} ${who}${oneSay(me.g, o.no, o.no)}${ro ? '\n\n[출근부]\n' + ro + '\n' : ''}\n떡 하나로 ${q[1]}연쇄, 어디에 놓을래?`, NET.one([me, ...L])).then(r => { if (r !== 'no') { M.quest('share'); M.save(); } U.shared(r); });
}
// ── 대결: 콤보를 하면 상대 찜기로 돌떡이 간다 ──
let rv = null; const BOTS = [['가루 신입(봇)', .30, 1.65, 3], ['찰떡 대리(봇)', .62, 1.25, 5], ['개떡 팀장(봇)', .92, .98, 7]];
function duelMenu() { U.modal(`<h2>업무 떠넘기기</h2><p>2연쇄부터 상대 찜기에 돌떡이 떨어져요</p><div class="box"><div class="bs">${BOTS.map((b, i) => `<button class="btn ${['green', 'blue', 'red'][i]} vsb" data-a="b${i}"><img alt="" src="${U.portrait(b[3])}"><span><b>${b[0]}</b><small>${['가볍게', '적당히', '진땀 나게'][i]} · 콩 ${[150, 300, 600][i]}</small></span></button>`).join('')}${NET.live ? btn('fr', '친구와 실시간 대결', 'purple', '같은 방 번호를 넣으면 시작', 'wide') : ''}${btn('no', '닫기', 'gray', '', 'wide')}</div><p class="note">봇은 컴퓨터예요. 사람인 척하지 않아요.</p></div>`, a => { U.shut(); if (a[0] === 'b') start({ duel: { bot: +a[1] } }); else if (a === 'fr') U.go('friend'); }); }
function duelSet(d) { if (d.bot !== undefined) { const s = new Sim({ seed: run.seed, mode: 'duel', hero: 'garu', boost: { foeHp: .7 }, stamps: 0 }); rv = { sim: s, wait: 1, name: BOTS[d.bot][0], sk: BOTS[d.bot][1], pace: BOTS[d.bot][2], r: TS.rng(run.seed ^ 99) }; } else rv = { net: d.net, name: d.name, got: 0, peer: d.peer }; $('#rname').textContent = rv.name; }
function duelSend(n) { if (rv.sim) rv.sim.receive(Math.min(3, n)); else rv.net.send({ g: sim.sent }, true); }
function botAim(s, sk, rnd) { const t = s.cur === 13 ? 3 : s.cur, r = R[t]; if (rnd() < (1 - sk) * .35) return r + rnd() * (W - 2 * r); let bx = W / 2, bs = -1e9; for (let i = 0; i < 21; i++) { const x = r + (W - 2 * r) * i / 20; let y = r, h = null; for (const b of s.bodies) { const dx = b.x - x, rs = b.rr + r; if (Math.abs(dx) < rs) { const yy = b.y + Math.sqrt(rs * rs - dx * dx); if (yy > y) { y = yy; h = b; } } } let v = -y * .9; if (h) { if (h.kind === 0 && h.t === t) v += 14 + h.t; else if (h.t === t + 1) v += 3; else if (h.t < t) v -= 3; } for (const b of s.bodies) if (b.kind === 0 && b.t === t && (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y) < (b.rr + r + .5) * (b.rr + r + .5)) v += 6; v += (rnd() - .5) * (1.05 - sk) * 16; if (v > bs) { bs = v; bx = x; } } return bx; }
function duelStep() {
  if (rv.sim) { const s = rv.sim; if (!s.over) { s.step(); for (const e of s.ev) if (e.k === 'send') sim.receive(Math.min(3, e.n)); s.ev.length = 0; if ((rv.wait -= DT) <= 0 && s.canDrop()) { s.drop(botAim(s, rv.sk, rv.r)); rv.wait = rv.pace * (.7 + .6 * rv.r()); } if (s.charge >= HEROES.garu.need && s.danger > 0) s.useHero(); } if (s.over && !s.win && !run.done && run.won === undefined) { run.won = 1; duelEnd(); } }
  else { const p = rv.peer; if (p) rv.gone = 0; else if (!run.done) { rv.gone = (rv.gone || 0) + DT; if (rv.gone > 1.5 && !rv.told) { rv.told = 1; U.toast('친구 연결이 끊겼어요. 잠깐 기다려 볼게요', 4000); } if (rv.gone > 15) { run.won = 1; return duelEnd(); } } if (p) { if (p.g > rv.got) { sim.receive(Math.min(4, p.g - rv.got)); rv.got = p.g; } if (p.o && !run.done && run.won === undefined) { run.won = p.o === 2 ? (sim.score > p.s ? 1 : 0) : 1; duelEnd(); } } if (sim.tick % 9 === 0) rv.net.send({ s: sim.score, g: sim.sent, b: sim.bodies.slice(0, 48).flatMap(b => [b.kind === 1 ? 12 : b.t, Math.round(b.x * 10), Math.round(b.y * 10)]) }); }
}
function duelEnd() {
  if (run.done) return; run.done = 1; const os = rv.sim ? rv.sim.score : (rv.peer ? rv.peer.s : 0); if (run.won === undefined) run.won = sim.over && !sim.win ? 0 : sim.score > os ? 1 : 0; if (rv.net) { rv.net.send({ o: sim.win ? 2 : 1, s: sim.score }, true); setTimeout(() => rv.net.leave(), 4000); } paused = true; const S = M.get(), b = run.won ? (run.duel.bot !== undefined ? [150, 300, 600][run.duel.bot] : 400) : 60; S.bean += b; S.pass += run.won ? 16 : 6; M.quest('merge', sim.merges); M.quest('jack', sim.jack); M.save(); AUD.music('menu'); if (run.won) stage.on({ k: 'home' }, sim); else AUD.ev('fail');
  setTimeout(() => U.modal(`<div class="box"><h2>${run.won ? '이겼어요!' : '졌어요…'}</h2><p>${U.esc(rv.name)} ${fmt(os)}점 · 나 ${fmt(sim.score)}점</p><img alt="" src="${U.portrait(Math.max(3, sim.maxTier), run.won ? 'happy' : 'panic')}" style="width:120px;height:120px"><p>콩 +${b}</p><div class="bs">${btn('re', '한 판 더', 'red', '', 'wide')}${btn('home', '회사로', 'gray', '', 'wide')}</div></div>`, a => { const d = run.duel; U.shut(); if (a === 're') { if (d.bot !== undefined) start({ duel: d }); else room(d.code); } else home(); }), 900);
}
async function room(cd) {
  const S = M.get(); let net = null, peer = null, go = false; U.modal(`<div class="box"><h2>${cd}번 방</h2><p id="rmsg">방에 들어가는 중…</p><div class="bs">${btn('no', '나가기', 'gray', '', 'wide')}</div></div>`, () => { U.shut(); if (net && !go) net.leave(); go = true; });
  const sd = (Math.random() * 1e9) | 0; net = await NET.join(cd, S.name || '친구', (p, st) => { if (st === 'end') { if (!run || !run.duel) { U.shut(); U.toast('연결이 끊겼어요'); } return; } peer = p; if (rv && rv.net === net) rv.peer = p; const m = $('#rmsg'); if (!p) { if (m && net) m.textContent = '친구를 기다리는 중… 친구도 같은 번호로 들어와야 해요'; return; } if (!go && net) { const a = net.me() < p.id ? sd : p.sd; if (!a) return; go = true; if (m) m.textContent = p.n + '님 도착! 곧 시작해요'; setTimeout(() => { U.shut(); start({ duel: { net, name: p.n, peer: p, code: cd }, sd: a }); }, 1600); } });
  if (!net) { if (!go) { U.modal(`<div class="box"><h2>아직은 못 들어가요</h2><p>실시간 대결은 이 게임을 함께 쓰도록 초대받은 친구끼리, Claude에 로그인한 상태에서 됩니다.<br>지금은 도전장이나 봇 대결을 이용해 주세요.</p>${btn('ok', '알겠어요', 'green', '', 'wide')}</div>`, U.shut); } return; } net.send({ sd }, true); const m = $('#rmsg'); if (m && !peer) m.textContent = '친구를 기다리는 중… 친구도 같은 번호로 들어와야 해요';
}
function rivalDraw() { const c = $('#rcv'), x = c.getContext('2d'), s = 120 / W; x.fillStyle = '#6b3f20'; x.fillRect(0, 0, 120, 150); const L = rv.sim ? rv.sim.bodies.map(b => [b.kind === 1 ? 12 : b.t, b.x, b.y]) : (() => { const o = [], b = rv.peer ? rv.peer.b : []; for (let i = 0; i + 2 < b.length; i += 3) o.push([clamp(b[i] | 0, 1, 12), b[i + 1] / 10, b[i + 2] / 10]); return o; })(); for (const [t, bx, by] of L) { const q = STAGE.COL[t], r = R[t] * s, px = bx * s, py = 146 - by * s; x.fillStyle = `rgb(${q[0]},${q[1]},${q[2]})`; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.fillStyle = t === 8 || t === 6 ? '#fff' : '#2a1411'; x.beginPath(); x.arc(px - r * .3, py, r * .13, 0, 7); x.arc(px + r * .3, py, r * .13, 0, 7); x.fill(); } x.strokeStyle = '#ff4438'; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(0, 146 - H * s); x.lineTo(120, 146 - H * s); x.stroke(); x.setLineDash([]); }
// ── 손가락 ──
function input() {
  const c = $('#cv'), pos = e => { const b = c.getBoundingClientRect(), d = g.w / b.width; return stage.toWorld((e.clientX - b.left) * d, (e.clientY - b.top) * d); };
  c.addEventListener('pointerdown', e => { if (run && run.one) GUIDE.hush(); AUD.unlock(); if (mode === 'home') { AUD.music('menu'); const [x, y] = pos(e); let m = null, bd = 1e9; for (const b of toy.bodies) { const d = (b.x - x) * (b.x - x) + (b.y - y) * (b.y - y); if (d < b.rr * b.rr * 1.6 && d < bd) { bd = d; m = b; } } if (m) { m.vy += 15; m.vx += (m.x - x) * 9; const v = stage.v(m.id), L = SHOW.SAY[m.t], nep = m.t === 3 || m.t === 5; v.sv = -5; v.ax = 0; v.ay = 1; v.ex = 'happy'; v.et = 1; AUD.sfx('squish', { r: 1.35 - m.t * .055 }); AUD.sfx('gaya', { r: Math.pow(2, (24 - m.t * 3) / 12), v: .5 }); v.li = v.li === undefined ? 0 : (v.li + 1) % L.length; const say = L[v.li]; if (SHOW.VO[m.t] && (nep ? say[0] === '넵' : v.li === 0)) AUD.sfx(SHOW.VO[m.t], { gap: .28, top: 1, r: m.t === 3 ? .96 + Math.random() * .1 : 1 }); for (const q of stage.T) if (q.pk) q.t = q.l; stage.text(say, say[0] === '넵' ? ART2D.STYLES.nep : ART2D.STYLES.talk, stage.X(m.x), stage.Y(m.y + m.rr * 1.28), { z: say[0] === '넵' ? .74 : .52, l: 1.15, vy: -.7 * stage.u, pk: 1 }); if (nep) { const n = SHOW.nep(); nepPill(n); if (n % 10 === 0) { stage.confetti(24, stage.X(m.x), stage.Y(m.y)); AUD.sfx('cash', { v: .6 }); } } vib(10); } return; } if (mode !== 'play' || paused) return; if (stage.out) { stage.out.sp = 3; return; } const [x, y] = pos(e); if (arm) { const m = sim.stampAt(x, y); if (m) { arm = false; dispatch(); } else U.toast('승진시킬 떡을 눌러 주세요'); return; } down = true; aim = clamp(x, 0, W); GUIDE.touch(); try { c.setPointerCapture(e.pointerId); } catch (_) { } });
  c.addEventListener('pointermove', e => { if (mode !== 'play' || (!down && e.pointerType !== 'mouse')) return; aim = clamp(pos(e)[0], 0, W); if (down) GUIDE.touch(); });
  const up = e => { if (!down) return; down = false; if (mode === 'play' && !paused) drop(); }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', () => down = false);
  addEventListener('keydown', e => { if (mode !== 'play' || paused) return; if (e.key === 'ArrowLeft') aim = clamp(aim - .5, 0, W); else if (e.key === 'ArrowRight') aim = clamp(aim + .5, 0, W); else if (e.key === ' ') { e.preventDefault(); drop(); } });
  addEventListener('contextmenu', e => { if (!e.target.closest || !e.target.closest('input,textarea')) e.preventDefault(); }); addEventListener('pagehide', () => keep(1)); $('#bhero').onclick = () => { AUD.unlock(); if (mode !== 'play' || paused || !sim) return; if (sim.useHero()) dispatch(); else U.toast('떡을 합치면 기술이 차올라요'); };
  $('#bstamp').onclick = () => { if (mode !== 'play' || paused || !sim) return; if (sim.stamps < 1) return U.toast('승진 도장이 없어요'); arm = !arm; AUD.sfx('click'); if (arm) hint('승진시킬 떡을 눌러 주세요', '굳은 떡에 찍으면 깨져요', 4000); };
  $('#bhome').onclick = () => { if (sim && sim.overtime && !sim.over) { sim.goHome(); dispatch(); } }; $('#bpause').onclick = pause; $('#bgo').onclick = () => start({}, 1); $('#wdays').onclick = e => { const b = e.target.closest('[data-d]'); if (b) dayTap(+b.dataset.d); }; $('#bskip').onclick = () => { AUD.unlock(); AUD.sfx('click'); M.newWeek(); U.home(); U.toast(`${M.week().w}주차 월요일이 밝았어요`); }; $('#bdaily').onclick = daily; $('#bone').onclick = () => { AUD.unlock(); AUD.sfx('click'); one(); }; $('#bduel').onclick = () => { AUD.unlock(); AUD.sfx('click'); duelMenu(); }; $('#bset').onclick = () => U.go('set'); $('#binst').onclick = () => { AUD.unlock(); AUD.sfx('click'); if (self.INSTALL) self.INSTALL(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) keep(1); if (document.hidden && mode === 'play' && !paused && !run.duel && $('#modal').hidden) pause(); });
}
// 요일을 누르면: 오늘은 출근, 지난 요일은 못 받은 별을 다시 받으러, 아직 안 온 요일은 귀띔
function dayTap(i) {
  AUD.unlock(); AUD.sfx('click'); const w = M.week(), d = TS.DAYS[i], n = w.st[i]; if (i > w.d) return U.toast(i > 4 ? '주말은 금요일을 넘기면 열려요' : `아직 ${TS.DAYS[w.d].name}이에요`); const k = d.goal, L = [['18시 칼퇴', 1], [`놓친 업무 ${d.leak}건까지`, 2], [GOAL[k[0]](k[1]), 4]];
  U.modal(`<div class="box dy">${ic(U.WIC[i], 92)}<h2>${d.name}</h2><p><b>${d.tag}</b><br>${d.txt}</p><div class="lst">${L.map(q => `<div class="${n & q[1] ? 'on' : ''}"><i class="star"></i>${q[0]}</div>`).join('')}</div><div class="bs">${i > 4 && i < w.d ? '' : btn('ok', i === w.d ? '출근하기' : '다시 출근하기', 'red', i === w.d ? '' : n === 7 ? '별은 모두 받았어요' : '못 받은 별만 더 받아요', 'wide')}${btn('no', '닫기', 'gray', '', 'wide')}</div></div>`, a => { U.shut(); if (a === 'ok') start(i === w.d ? {} : { wd: i }); });
}
let nt = 0; function nepPill(n) { const e = $('#nep'); e.querySelector('b').textContent = n; e.hidden = false; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(nt); nt = setTimeout(() => { e.hidden = true; M.save(); }, 2600); }
let qd = null; function drop() { if (!sim || sim.over || sim.pending) return; if (run.one) return oneDrop(); if (run.sos && run.left <= 0) return; if (sim.canDrop()) { sim.drop(aim); if (run.sos) { run.left--; run.used = 1; run.calm = 0; if (run.left <= 0) sim.queue = sim.queue.map(() => 1); } dispatch(); qd = null; } else if (sim.cool > 0 && sim.cool < .25) qd = 1; }
function aimRow() { const S = M.get(), n = M.aim(), i = M.ranks().findIndex(x => x.me) + 1; return `<div class="it rk" style="text-align:left"><img alt="" src="${U.portrait(n ? n.t : 3, n ? '' : 'happy')}"><div class="t"><h3>${n ? '다음 목표 ' + n.n : '오늘의 사내 1등!'}</h3><p>${S.daily.best ? `내 최고 ${fmt(S.daily.best)}점 · 지금 ${i}위` : '이 점수를 넘으면 순위가 올라요'}</p></div>${n ? `<b>${fmt(n.s)}</b>` : ''}</div>`; }
function daily() { AUD.unlock(); AUD.sfx('click'); const S = M.get(), a = RULES[M.rule()], b = RULES[M.rule(1)]; U.modal(`<h2>오늘의 출근</h2><p>모두가 같은 떡, 같은 규칙으로 겨뤄요</p><div class="box">${ic('i_calendar', 100)}<h2>${a.name}</h2><p>${a.txt}</p>${aimRow()}<div class="bs">${btn('ok', '출근하기', 'red', '투자·직원 레벨 없이 똑같은 조건', 'wide')}${btn('no', '닫기', 'gray', '', 'wide')}</div><p class="note">내일 예고 — <b>${b.name}</b>: ${b.txt}</p></div>`, k => { U.shut(); if (k === 'ok') start({ daily: 1 }); }); }
function pause() { if (mode !== 'play' || !sim || sim.over) return; if (run.duel && run.duel.net) return U.modal(`<div class="box"><h2>기권할까요?</h2><p>실시간 대결은 멈출 수 없어요. 지금도 시간이 가고 있어요!</p><div class="bs2">${btn('go', '계속하기', 'green')}${btn('out', '기권', 'gray')}</div></div>`, a => { U.shut(); if (a === 'out' && run && run.duel && !run.done) { run.won = 0; duelEnd(); } }); paused = true; const own = Object.entries(sim.perks).map(([k, n]) => `<div class="cell">${ic(k === 'stamp' ? 'i_stamp' : 'p_' + k)}<b>${PERKS[k].name}</b>${n > 1 ? 'x' + n : ''}</div>`).join(''); U.modal(`<h2>잠시 휴식</h2><p>${clk()}</p>${own ? `<div class="g3" style="width:100%;max-width:400px;max-height:38vh;overflow:auto;touch-action:pan-y">${own}</div>` : ''}<div class="box"><div class="bs">${btn('go', '계속하기', 'green', '', 'wide')}${btn('how', '게임 방법', 'purple', '', 'wide')}${btn('set', '소리·진동 설정', 'blue', '', 'wide')}${SHOW.last() ? btn('tv', '쉬는 동안 멘탈가루 한 편', 'gold', '', 'wide') : ''}${btn('out', '그만하고 나가기', 'gray', '이번 판 보상 없이 나가요', 'wide')}</div></div>`, a => { if (a === 'tv') return SHOW.watch(); if (a === 'how') return GUIDE.how(); if (a === 'set') { const S = M.get().set, on = (S.snd || S.mus) && !self.QUIET; self.QUIET = 0; S.snd = S.mus = on ? 0 : 1; M.save(); settings(); U.toast(on ? '소리를 껐어요' : '소리를 켰어요'); return; } U.shut(); paused = false; if (a === 'out') { unkeep(); home(); } }); }
// ── 위쪽 표시 ──
let bt = 0; const bump = () => { const e = $('#goals'); e.classList.add('hot'); clearTimeout(bt); bt = setTimeout(() => e.classList.remove('hot'), 2600); };   // 별 목표는 바뀔 때만 또렷하게
function hudDraw() {
  if (!sim.over && !sim.overtime && !run.sos && !run.duel && sim.state === 'play') { const l = TS.DAY_END - sim.t, n = Math.ceil(l); if (l > 0 && n <= 5 && run.cd !== n) { run.cd = n; stage.text(n === 5 ? '퇴근 5초 전!' : n + '', ART2D.STYLES.nep, stage.w / 2, stage.Y(TS.H * 1.05), { z: n === 5 ? 1 : 1.5, l: n === 5 ? 1 : .8, vy: 0 }); AUD.sfx('tick', { r: 1.5 - n * .1, v: 1, top: 1 }); if (n <= 3) AUD.sfx('gaya', { r: Math.pow(2, (12 - n * 3) / 12), v: .6 }); vib(12); } }
  const s = sim, set = (k, v, f) => { if (hud[k] !== v) { hud[k] = v; f(v); } }; set('one', run.one ? 1 : 0, v => { $('#hud').classList.toggle('one', !!v); $('#onebar').hidden = !v; }); if (run.sos) { set('tl', run.one ? '퇴근 1분 전' : '구조 중', v => $('#tlab').textContent = v); set('c', clk(), v => $('#tnum').textContent = v); } else set('c', clk(), v => $('#clk').textContent = v); set('s', s.score, v => { }); hud.sv = hud.sv === undefined ? s.score : hud.sv + (s.score - hud.sv) * .18; set('sx', Math.round(hud.sv), v => $('#score').textContent = fmt(v)); set('co', s.coins, v => $('#coins').textContent = fmt(v)); set('x', Math.round(clamp(s.xp / s.need, 0, 1) * 100), v => { $('#xpf').style.width = v + '%'; $('#xpw span').textContent = `복지 ${v}%`; });
  const need = HEROES[s.hero].need; set('h', Math.round(clamp(s.charge / need, 0, 1) * 100), v => { $('#hring').style.strokeDashoffset = 283 * (1 - v / 100); $('#bhero').classList.toggle('on', v >= 100); if (v >= 100) AUD.sfx('hour', { v: .5 }); }); set('l', Math.round(clamp(s.luckBar, 0, 100)), v => { $('#luckf').style.width = v + '%'; $('#luckw span').textContent = v >= 100 ? '곧 떡상!' : `떡상 기운 ${v}%`; $('#luckw').classList.toggle('full', v >= 100); }); set('st', s.stamps, v => { $('#stn').textContent = v; $('#bstamp').classList.toggle('zero', !v); }); set('ar', arm, v => $('#bstamp').classList.toggle('arm', v)); set('n', s.queue.slice(1, 4).join() + (run.sos ? run.left : ''), nextDraw);
  { const d = D(); set('gl', d && !s.overtime && !run.tut && !(s.boss && !s.boss.dead) ? 1 : 0, v => $('#goals').hidden = !v); if (d && !s.overtime) { const [k, n] = d.goal, v = Math.min(n, s.goalv(k)); set('g1', s.leaks, v => { $('#g1').innerHTML = `<i class="star"></i>놓침 <b>${v}</b>/${d.leak}까지`; bump(); $('#g1').className = v > d.leak ? 'no' : ''; }); set('g2', v, v => { $('#g2').innerHTML = `<i class="star"></i>${{ combo: '연쇄', parry: '받아치기', jack: '떡상', tier: NAMES[n] }[k]} <b>${v}</b>/${n}`; bump(); if (v >= n && hud.g2 !== undefined && s.now > 1) { $('#g2').className = 'ok'; AUD.sfx('cash', { v: .8 }); hint('오늘의 목표 달성! 별 하나', '', 1700, 'ok'); } else $('#g2').className = v >= n ? 'ok' : ''; }); }
    if (s.holding && !run.held) { run.held = 1; if (M.get().wins < 3) hint('시계가 멈췄어요!', '보스를 쓰러뜨려야 18시가 돼요', 3400, '', 4); }
    if (run.lt && !run.ltd && s.clockMin() > run.lt + 1) { run.ltd = 1; $('#lastm').classList.add('done'); if (s.t < TS.DAY_END - 6) { stage.text('지난번 나 추월!', ART2D.STYLES.nep, stage.w / 2, stage.Y(TS.H * 1.0), { z: .92, l: 1.5, vy: -.4 * stage.u }); AUD.sfx('hour', { r: 1.2 }); AUD.sfx('cash', { d: .1 }); stage.confetti(26); vib(16); } if (run.lt >= 690 && s.t < TS.DAY_END - 6 && s.surge()) hint('작은 떡 둘이 승진!', '업무도 잠깐 멈췄어요', 2400); } }
  if (s.overtime) set('m', s.mult.toFixed(2), v => $('#mult').textContent = 'x' + v); if (run.vs && s.tick % 12 === 0) { const h = s.t / HOUR, i = Math.min(8, Math.floor(h)), a = i ? run.vs.tl[i - 1] || 0 : 0, b = run.vs.tl[i] === undefined ? run.vs.score : run.vs.tl[i], v = h >= 9 ? run.vs.score : a + (b - a) * (h - i), d = s.score - v; $('#ghost').innerHTML = `${U.esc(run.vs.name)} <b>${fmt(v)}</b><br><span style="color:${d >= 0 ? '#7ff0a8' : '#ff9d94'}">${d >= 0 ? '앞서는 중 +' : '뒤처짐 '}${fmt(d)}</span>`; }
  if (rv && run.duel && s.tick % 6 === 0) rivalDraw(); if (run.sos) AUD.hot(Math.max(s.danger > 0 ? 1 : 0, s.boss ? .75 : 0, s.overtime ? .8 : 0, clamp((stage.fill || 0) - .78, 0, .2) * 4));
}
function nextDraw() { const c = $('#nxt'), x = c.getContext('2d'); x.clearRect(0, 0, 200, 72); let px = 4; const L = run.sos ? sim.queue.slice(1, Math.max(1, run.left)) : sim.queue.slice(1, 4); L.slice(0, 3).forEach((t, i) => { const z = i ? 46 : 66, wild = t === 13, im = new Image(); const X = px; px += z + 6; im.onload = () => x.drawImage(im, X, (72 - z) / 2, z, z); im.src = U.portrait(wild ? 11 : t, '', wild ? 'none' : undefined, 132); }); }
// ── 매 순간 ──
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, Math.max(.001, raw)); if (raw < .2) { ft += (raw * 1000 - ft) * .04; U.fps = Math.round(1000 / ft); U.sharp = 4 - q; U.played = (U.played || 0) + (mode === 'play' && !paused ? raw : 0); if (U.played > 3600 * ((U.rest || 0) + 1)) { U.rest = (U.rest || 0) + 1; U.toast('한 시간 놀았어요. 잠깐 쉬어 갈까요?', 5000); } }
  if (ft > 25 && !document.hidden) { slowN += dt; if (slowN > 2.5 && q < DPRS.length - 1) { q++; slowN = 0; ft = 16; if (q > 1) stage.low = true; g.w = 0; size(); } } else slowN = 0;
  if (mode === 'home') { acc += dt; let n = 0; while (acc >= DT && n++ < 4) { toy._merge = []; toy._phys(); toy._merge.length = 0; for (const b of toy.bodies) { b.dead = false; b.age += DT; } acc -= DT; } if (n > 4) acc = 0; const vis = !$('#sheet').hidden; stage.draw(toy, 0, dt, { aim: 5, still: !M.get().set.shake }); return; }
  if (mode === 'play' && sim) {
    if (!paused) { let ts = 1; if (stage.slow > 0) { stage.slow -= dt; ts = .22; } acc += dt * ts; let n = 0; while (acc >= DT && n++ < 5) { if (run.duel && !run.done) duelStep(); sim.step(); if (sim.tick % 6 === 0) { if (sim.tick % 12 === 0) feel(); GUIDE.tick(sim); } if (qd && sim.canDrop()) { qd = null; drop(); } dispatch(); acc -= DT; if (run.sos && !run.done) sosCheck(); if (!sim) break; if (run.gung && !run.gd && sim.drops >= TYPE.N && !sim.combo && !sim.pending && !sim.over && sim.state === 'play') { run.gd = 1; paused = true; TYPE.set(TYPE.quick(run.dq || [])); $('#ghost').hidden = true; const c = run.gung; setTimeout(() => { if (sim) TYPE.gung(c, k => { paused = false; if (!k) { unkeep(); home(); } }); }, 350); break; } } if (n > 5) acc = 0; keep(); }
    if (!sim) return; hudDraw(); GUIDE.frame(sim, paused ? 0 : dt); stage.draw(sim, paused ? 0 : acc, dt, { aim, still: !M.get().set.shake });
  }
}
// ── 게임을 끼워 여는 앱(원스토어)이 부르는 것들 ──
// 뒤로 가기: 닫을 창이 있으면 닫고 true, 없으면 false(앱이 종료할지 묻는다). 고르면 되돌릴 수 없는 창에서는 대신 고르지 않는다
function back() {
  if ($('#ad')) return true; const rc = $('#race'); if (rc) { rc.dispatchEvent(new Event('pointerdown')); return true; } const o = [...document.querySelectorAll('.over')].pop(), m = $('#modal'); if (o) { if (SHOW.off) SHOW.off(); else { AUD.sfx('click'); o.remove(); } return true; }
  if (!m.hidden) { const L = [...m.querySelectorAll('[data-a]')], b = L.length === 1 ? L[0] : L.find(x => x.dataset.a === 'home' && run && run.done) || L.find(x => x.dataset.a === 'no' && /^(닫기|아니요|괜찮아요|나가기|그만두기)$/.test(x.querySelector('b').textContent)); if (!b || b.disabled) return false; b.click(); return true; }
  if (!$('#sheet').hidden) { AUD.sfx('click'); U.close(); return true; } if (mode === 'play' && sim && !paused && !sim.over && !stage.out) { pause(); return !m.hidden; } return false;
}
const hold = () => { keep(1); M.save(); if (mode === 'play' && !paused && !run.duel && $('#modal').hidden) pause(); AUD.hold(1); }, wake = () => AUD.hold(0), fit = () => { if (g) { g.w = 0; size(); } };
window.GAME = { back, hold, wake, fit, sound: settings, resume, kept, keep, get sim() { return sim; }, get stage() { return stage; }, get run() { return run; }, start, home, set aim(v) { aim = v; }, drop, code };
boot().catch(e => { console.error(e); const f = $('#fatal'); f.hidden = false; f.innerHTML = '<h2>게임을 열지 못했어요</h2><p>인터넷 연결을 확인하고 다시 열어 주세요. 오래된 브라우저라면 최신 크롬이나 사파리에서 열어 주세요.</p>'; const p = document.createElement('p'); p.style.color = '#8d6a58'; p.textContent = String(e && e.message || e); f.append(p); });
})();

(function (root) {
'use strict';

const W = 10, H = 11.4;                 // 찜기 안쪽 크기
const DROP_Y = H + 1.35;                // 떡을 들고 있는 높이
const TPS = 60, DT = 1 / TPS, SUB = 5, h = DT / SUB;
const G = 46, MAXV = 34;
const ROWS = 7;                         // 업무가 내려오는 칸 수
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
  _act(f) {
    const a = f.def.act; this.ev.push({ k: 'throw', f: f.id, x: f.x, act: a });
    if (a === 'stamp') { let m = null; for (const b of this.bodies) if (b.kind === 0 && b.t <= 6 && b.touch && (!m || b.y > m.y)) m = b; if (m) { m.kind = 3; m.hard = 1; this.ev.push({ k: 'harden', x: m.x, y: m.y, id: m.id, stamp: 1 }); return; } }
    else if (a) { for (let i = 0; i < f.def.n && this.foes.length < 11; i++) this._foe(a, clamp(f.x + (i - (f.def.n - 1) / 2) * 2.4 + (this.rWave() - .5) * 2, 1, W - 1), ROWS - 1); return; }
    this.hits.push({ stone: 1, x: clamp(f.x + (this.rWave() - .5) * 5, 1, W - 1), t: this.now + .55, from: f.id });
  }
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
  handover(t, late) {
    for (const [k, x] of late ? [[1, 1.1], [2, 2.7], [t, 5], [2, 7.5], [1, 8.9]] : [[t, 5]]) { const b = this._body(k, x, R[k] + .02); b.age = 2; b.touch = 1; if (k === t && x === 5) this.handId = b.id; }
    this.maxTier = Math.max(this.maxTier, t); if (late) { this.t = HOUR; this.xp = this.need - 1; } this.ev.push({ k: 'hand', id: this.handId, t, late: late ? 1 : 0 });
  }
  surge() {
    if (this.surged || this.over || this.state !== 'play') return 0; this.surged = 1; for (const f of this.foes) f.stun = Math.max(f.stun, 2);
    const L = this.bodies.filter(b => b.kind === 0 && !b.dead && !b.grow && b.touch && b.t <= 6).sort((p, q) => p.t - q.t || p.id - q.id).slice(0, 2); for (const b of L) { this._up(b); this._attack(b.t, b.x, b.y, 1); }
    this.ev.push({ k: 'surge', n: L.length }); return L.length;
  }
  revive() { this.revived++; this.over = false; this.win = false; this.state = 'play'; this.danger = 0; this._clearTop(8); for (const f of this.foes) if (!f.boss) f.row = ROWS; this.ev.push({ k: 'revive' }); }
  _clearTop(n) { const c = this.bodies.filter(b => b.t <= 7 || b.kind === 1).sort((a, b) => b.y - a.y).slice(0, n); for (const b of c) { b.dead = true; this.ev.push({ k: 'pop', x: b.x, y: b.y, t: b.t, id: b.id }); } this.bodies = this.bodies.filter(b => !b.dead); }
  receive(n) { this.recv += n; for (let i = 0; i < n; i++) this.hits.push({ stone: 1, x: 1.2 + this.rWave() * (W - 2.4), t: this.now + .6 + i * .22 }); }
  goalv(k) { return { combo: this.maxCombo, parry: this.parries, jack: this.jack, crack: this.cracks, tier: this.maxTier }[k] || 0; }
  marks(six) { const D = this.D; if (!D) return null; if (!six && !this.mk) return [0, 0, 0]; return [1, this.mk ? this.mk[1] : +(this.leaks <= D.leak), +(this.goalv(D.goal[0]) >= D.goal[1])]; }
  get line() { return H + this.s.line; }
  clockMin() { return 540 + this.t / HOUR * 60; }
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
    this.beatT += DT; const beat = TUNE.beat * this.s.beat * (this.overtime ? Math.max(.62, 1 - (this.t - DAY_END) / 420) : 1);
    if (this.mode !== 'sos' && this.beatT >= beat) { this.beatT -= beat; if (this.freeze > 0) { this.freeze--; this.ev.push({ k: 'beat', n: ++this.beatN }); } else this._beat(); }
    if (this.foes.some(f => f.dead)) this.foes = this.foes.filter(f => !f.dead);
    if (this.mode !== 'sos') this._waves();
    if (this.s.shout) { this.shoutT += DT; if (this.shoutT > 10 / this.s.shout && this.foes.length) { this.shoutT = 0; const b = this.bodies.reduce((a, c) => c.kind === 0 && (!a || c.t > a.t) ? c : a, null); if (b) { this.ev.push({ k: 'cast', kind: 'shout', t: 7, x: b.x, y: b.y, id: b.id }); for (const f of this.foes) { this._hit(f, this._dmg(Math.max(5, b.t)) * .4, .2, 'shout', b.x, b.y); if (!f.boss) f.row = Math.min(ROWS, f.row + 1); } } } }
    if (this.s.micro) { this.microT += DT; if (this.microT > 12 / this.s.micro) { const b = this.bodies.find(o => o.hard); if (b) { this.microT = 0; b.hard = 1; this._crack(b); this.bodies = this.bodies.filter(o => !o.dead); } } }
    if (this.mode === 'day' || this.mode === 'daily') {
      if (!this.overtime && this.bossI < PL.length && this.t >= PL[this.bossI][0]) { const ty = PL[this.bossI++][1]; this.boss = this._foe(ty, W / 2, ROWS - .6, true); if (this.s.bossX > 1) this._foe(ty, 3, ROWS - .6, true); this.ev.push({ k: 'boss', type: ty, id: this.boss.id }); }
      if (this.overtime) { const oh = (this.t - DAY_END) / HOUR; this.stoneCap = 5 + Math.floor(oh / TUNE.otCap); if (this.now >= (this.tired || 0)) { if (this.tired) this.stone(1 + this.rWave() * (W - 2), H + 2.2, 1); this.tired = this.now + Math.max(TUNE.otMin, TUNE.otGap - oh * TUNE.otDn); } this.mult = 1 + (this.t - DAY_END) / HOUR * .5; const q = Math.floor((this.t - DAY_END) / (3 * HOUR)); if (q > (this.otBoss || 0)) { this.otBoss = q; const ty = q % 2 ? 'moon' : 'clock'; this.boss = this._foe(ty, W / 2, ROWS - .6, true); this.ev.push({ k: 'boss', type: ty, id: this.boss.id }); } }
      { const D = this.D; if (D && D.ev && !this.overtime && this.evI < D.ev.length && this.t >= D.ev[this.evI][0] * HOUR) { const e = D.ev[this.evI++], n = e[1].length; e[1].forEach((ty, i) => this._foe(ty, W * (i + 1) / (n + 1), ROWS)); this.ev.push({ k: 'rush', type: e[1][0], n, txt: e[2] }); } }
      const h0 = Math.floor(t0 / HOUR), h1 = Math.floor(this.t / HOUR); if (h1 !== h0) this.ev.push({ k: 'hour', h: 9 + h1 });
      if (!this.overtime && this.t >= DAY_END) { this.state = 'choice'; this.mk = this.marks(1); this.ev.push({ k: 'sixpm' }); return; }
    } else if (this.mode === 'duel') { const h0 = Math.floor(t0 / HOUR), h1 = Math.floor(this.t / HOUR); if (h1 !== h0) this.ev.push({ k: 'hour', h: 9 + h1 }); if (this.t >= DAY_END) { this.over = true; this.win = true; this.ev.push({ k: 'timeup' }); return; } }
    if (this.pendingBoss) { this.pendingBoss = false; this._levelup(true); }
    else if (this.xp >= this.need && !this.pending) { this.xp -= this.need; this.lvl++; this.need = TUNE.xp0 + this.lvl * TUNE.xp1; this._levelup(false); }
  }
  _full() {
    if (this.s.insure > 0) { this.s.insure--; this.danger = 0; this._clearTop(7); this.ev.push({ k: 'insure' }); return; }
    this.over = true; this.win = false; this.state = 'end'; this.ev.push({ k: 'full' });
  }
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
(function (root) {
'use strict';
const T = root.TS || require('./sim.js'), { Sim, W, R, DT, rng } = T, O = {};
O.L = [];
O.START = 20811;                                                     // 1번 문제 날짜(2026-12-24)
O.TRY = 5; O.TIER = 3;
O.day = (t = Date.now()) => Math.floor((t + 9 * 36e5) / 864e5);
O.no = t => Math.max(1, O.day(t) - O.START + 1);
O.q = no => O.L[(no - 1) % O.L.length];
O.snap = x => Math.round(T.clamp(x, R[O.TIER] + .02, W - R[O.TIER] - .02) * 20) / 20;
const AB = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
O.pack = L => L.map(b => { let n = b.t * 524288 + Math.round(T.clamp(b.x / W, 0, 1) * 511) * 1024 + Math.round(T.clamp(b.y / 14, 0, 1) * 1023), s = ''; for (let i = 0; i < 4; i++) { s = AB[n % 62] + s; n = Math.floor(n / 62); } return s; }).join('');
O.board = c => { const L = []; for (let i = 0; i + 3 < c.length; i += 4) { let n = 0; for (let j = 0; j < 4; j++) n = n * 62 + AB.indexOf(c[i + j]); const q = n % 524288; L.push({ t: Math.floor(n / 524288), x: Math.floor(q / 1024) / 511 * W, y: (q % 1024) / 1023 * 14 }); } return L; };
O.sim = c => {
  const s = new Sim({ seed: 7, mode: 'sos', hero: 'garu', boost: {}, stamps: 0 }); Object.assign(s.s, { luck: 0, luckGain: 0, crit: 0, grace: 1e9 }); s.need = 1e9; s.nextWave = 1e9; s.bossI = 9; s.load(O.board(c)); for (let i = 0; i < 300; i++) s.step();
  s.ev.length = 0; for (const b of s.bodies) b.top = 0; s.queue = [O.TIER, 1, 1, 1, 1]; s.cool = 0; s.combo = s.comboT = 0; s.score = s.coins = 0; s.one = { n: 0, t: 0, q: 0, fly: 0, done: 0, m: s.merges };
  const st = s.step.bind(s); s.step = () => { const o = s.one; if (!o.fly) { if (!o.z) { o.z = 1; for (const b of s.bodies) b.vx = b.vy = b.w = 0; } return; } if (s.combo) s.comboT = 9; st(); s.luckBar = 0; s.charge = 0; if (o.done) return; const m = s.merges - o.m; o.t += DT; if (m > o.n) { o.n = m; o.q = 0; } else o.q += DT; let v = 0; for (const b of s.bodies) v = Math.max(v, Math.abs(b.vx) + Math.abs(b.vy)); if ((o.t > 1.1 && o.q > 1.0 && (v < 1.6 || o.q > 2.2)) || o.t > 12) o.done = 1; };
  return s;
};
O.play = (c, x) => { const s = O.sim(c); s.drop(O.snap(x)); s.one.fly = 1; return s; };
O.run = (c, x) => { const s = O.play(c, x); while (!s.one.done) { s.step(); s.ev.length = 0; } return s.one.n; };   // 고를 때와 점검할 때
O.grade = (n, max) => n >= max ? 3 : n >= max * .7 ? 2 : n >= max * .4 ? 1 : 0; O.EMO = ['🟥', '🟧', '🟨', '🟩'];
if (typeof module !== 'undefined' && module.exports) module.exports = O; else root.ONE = O;
})(typeof self !== 'undefined' ? self : this);
self.RECTS={"F_beam":{"k":0,"x":0.0009765625,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_clock":{"k":0,"x":0.2216796875,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_cloud":{"k":0,"x":0.4423828125,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_copier":{"k":0,"x":0.6630859375,"y":0.0008680555555555555,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_king":{"k":0,"x":0.0009765625,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_menu":{"k":0,"x":0.2216796875,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_moon":{"k":0,"x":0.4423828125,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_siren":{"k":0,"x":0.6630859375,"y":0.1970486111111111,"w":0.21875,"h":0.19444444444444445,"pw":448,"ph":448},"F_alarm":{"k":0,"x":0.0009765625,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_bubble":{"k":0,"x":0.1279296875,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_mail":{"k":0,"x":0.2548828125,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_meet":{"k":0,"x":0.3818359375,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_phone":{"k":0,"x":0.5087890625,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_ppt":{"k":0,"x":0.6357421875,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_ppt2":{"k":0,"x":0.7626953125,"y":0.3932291666666667,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_reject":{"k":0,"x":0.0009765625,"y":0.5060763888888888,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"F_sheet":{"k":0,"x":0.1279296875,"y":0.5060763888888888,"w":0.125,"h":0.1111111111111111,"pw":256,"ph":256},"b_arm":{"k":0,"x":0.2548828125,"y":0.5060763888888888,"w":0.04150390625,"h":0.08680555555555555,"pw":85,"ph":200},"b_arm7":{"k":0,"x":0.29833984375,"y":0.5060763888888888,"w":0.04150390625,"h":0.08680555555555555,"pw":85,"ph":200},"a_cup":{"k":0,"x":0.341796875,"y":0.5060763888888888,"w":0.07958984375,"h":0.08246527777777778,"pw":163,"ph":190},"i_ad":{"k":0,"x":0.42333984375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_bean":{"k":0,"x":0.50341796875,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_book":{"k":0,"x":0.58349609375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_calendar":{"k":0,"x":0.66357421875,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_chart":{"k":0,"x":0.74365234375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_chest":{"k":0,"x":0.82373046875,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_gem":{"k":0,"x":0.90380859375,"y":0.5060763888888888,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_gift":{"k":0,"x":0.0009765625,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_id":{"k":0,"x":0.0810546875,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_lock":{"k":0,"x":0.1611328125,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_reroll":{"k":0,"x":0.2412109375,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_shop":{"k":0,"x":0.3212890625,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_sos":{"k":0,"x":0.4013671875,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_stamp":{"k":0,"x":0.4814453125,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_stampmark":{"k":0,"x":0.5615234375,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_trophy":{"k":0,"x":0.6416015625,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"i_tv":{"k":0,"x":0.7216796875,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_big":{"k":0,"x":0.8017578125,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_boost":{"k":0,"x":0.8818359375,"y":0.6189236111111112,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_coffee":{"k":0,"x":0.0009765625,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_combo":{"k":0,"x":0.0810546875,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_crit":{"k":0,"x":0.1611328125,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_gold":{"k":0,"x":0.2412109375,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_guard":{"k":0,"x":0.3212890625,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_honey":{"k":0,"x":0.4013671875,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_insure":{"k":0,"x":0.4814453125,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_luck":{"k":0,"x":0.5615234375,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_magnet":{"k":0,"x":0.6416015625,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_money":{"k":0,"x":0.7216796875,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_powder":{"k":0,"x":0.8017578125,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_rain":{"k":0,"x":0.8818359375,"y":0.6901041666666666,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_shout":{"k":0,"x":0.0009765625,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_slow":{"k":0,"x":0.0810546875,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_small":{"k":0,"x":0.1611328125,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_soft":{"k":0,"x":0.2412109375,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_spicy":{"k":0,"x":0.3212890625,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_start":{"k":0,"x":0.4013671875,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_twin":{"k":0,"x":0.4814453125,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"p_wide":{"k":0,"x":0.5615234375,"y":0.7612847222222222,"w":0.078125,"h":0.06944444444444445,"pw":160,"ph":160},"a_night":{"k":0,"x":0.6416015625,"y":0.7612847222222222,"w":0.0859375,"h":0.06640625,"pw":176,"ph":153},"a_santa":{"k":0,"x":0.7294921875,"y":0.7612847222222222,"w":0.0859375,"h":0.06597222222222222,"pw":176,"ph":152},"a_pine":{"k":0,"x":0.8173828125,"y":0.7612847222222222,"w":0.05615234375,"h":0.06510416666666667,"pw":115,"ph":150},"a_wire":{"k":0,"x":0.0009765625,"y":0.8324652777777778,"w":0.146484375,"h":0.062065972222222224,"pw":300,"ph":143},"a_crown":{"k":0,"x":0.1494140625,"y":0.8324652777777778,"w":0.0859375,"h":0.05946180555555555,"pw":176,"ph":137},"a_gat":{"k":0,"x":0.2373046875,"y":0.8324652777777778,"w":0.0859375,"h":0.054253472222222224,"pw":176,"ph":125},"a_bean":{"k":0,"x":0.3251953125,"y":0.8324652777777778,"w":0.05859375,"h":0.04210069444444445,"pw":120,"ph":97},"a_bow":{"k":0,"x":0.3857421875,"y":0.8324652777777778,"w":0.0859375,"h":0.03602430555555555,"pw":176,"ph":83},"b_lid":{"k":0,"x":0.4736328125,"y":0.8324652777777778,"w":0.0732421875,"h":0.03515625,"pw":150,"ph":81},"a_shades":{"k":0,"x":0.548828125,"y":0.8324652777777778,"w":0.0859375,"h":0.029947916666666668,"pw":176,"ph":69},"b_brow8":{"k":0,"x":0.63671875,"y":0.8324652777777778,"w":0.0732421875,"h":0.0234375,"pw":150,"ph":54},"_front":{"top":0.86},"steam_back":{"k":2,"x":0.0009765625,"y":0.0009765625,"w":0.4931640625,"h":0.591796875,"pw":1010,"ph":1212},"room":{"k":2,"x":0.49609375,"y":0.0009765625,"w":0.4931640625,"h":0.56640625,"pw":1010,"ph":1160},"city":{"k":2,"x":0.0009765625,"y":0.5947265625,"w":0.49609375,"h":0.216796875,"pw":1016,"ph":444},"city_mask":{"k":2,"x":0.4990234375,"y":0.5947265625,"w":0.49609375,"h":0.216796875,"pw":1016,"ph":444},"steam_front":{"k":2,"x":0.0009765625,"y":0.8134765625,"w":0.4931640625,"h":0.0830078125,"pw":1010,"ph":170}};
self.SHAPES=[[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],[1.01,1.015,1.021,1.028,1.039,1.041,1.045,1.046,1.046,1.045,1.042,1.036,1.032,1.024,1.018,1.011,1.006,1.002,1.0,1.002,1.006,1.011,1.018,1.024,1.032,1.036,1.043,1.044,1.046,1.046,1.045,1.041,1.039,1.028,1.021,1.015,1.011,1.007,1.005,1.003,1.002,1.0,0.998,0.995,0.99,0.985,0.981,0.975,0.968,0.961,0.955,0.949,0.944,0.941,0.939,0.941,0.944,0.95,0.955,0.962,0.968,0.975,0.981,0.985,0.991,0.995,0.998,1.0,1.001,1.003,1.005,1.007],[1.01,1.015,1.021,1.028,1.039,1.041,1.045,1.046,1.046,1.045,1.042,1.036,1.032,1.024,1.018,1.011,1.006,1.002,1.0,1.002,1.006,1.011,1.018,1.024,1.032,1.036,1.043,1.044,1.046,1.046,1.045,1.041,1.039,1.028,1.021,1.015,1.011,1.007,1.005,1.003,1.002,1.0,0.998,0.995,0.99,0.985,0.981,0.975,0.968,0.961,0.955,0.949,0.944,0.941,0.939,0.941,0.944,0.95,0.955,0.962,0.968,0.975,0.981,0.985,0.991,0.995,0.998,1.0,1.001,1.003,1.005,1.007],[1.03,1.03,1.034,1.039,1.046,1.052,1.057,1.057,1.057,1.054,1.048,1.06,1.126,1.13,1.125,1.078,1.022,0.98,0.974,0.981,1.024,1.077,1.125,1.13,1.126,1.058,1.048,1.054,1.057,1.057,1.057,1.052,1.046,1.039,1.034,1.03,1.03,1.034,1.062,1.128,1.131,1.129,1.123,1.112,1.106,1.09,1.067,1.042,1.024,1.009,0.987,0.962,0.956,0.948,0.944,0.948,0.954,0.968,0.987,1.007,1.035,1.053,1.071,1.088,1.101,1.114,1.129,1.136,1.137,1.133,1.066,1.034],[1.021,1.033,1.047,1.058,1.068,1.071,1.071,1.067,1.059,1.048,1.036,1.054,1.122,1.125,1.114,1.064,1.01,0.958,0.953,0.96,1.013,1.064,1.113,1.125,1.122,1.052,1.036,1.048,1.059,1.067,1.071,1.071,1.068,1.058,1.047,1.033,1.021,1.01,0.997,0.983,0.971,0.977,0.977,0.938,0.915,0.903,0.891,0.88,0.869,0.86,0.851,0.844,0.838,0.834,0.832,0.834,0.838,0.844,0.851,0.86,0.869,0.88,0.891,0.908,0.927,0.935,0.942,0.958,0.974,0.986,0.997,1.009],[0.877,0.912,0.92,0.933,0.94,0.962,0.983,1.003,1.022,1.04,1.048,1.07,1.143,1.149,1.145,1.101,1.067,1.048,1.046,1.049,1.07,1.1,1.145,1.149,1.143,1.07,1.048,1.04,1.022,1.003,0.983,0.962,0.94,0.933,0.92,0.912,0.877,0.873,0.868,0.871,0.876,0.885,0.898,0.913,0.933,0.956,0.982,1.01,1.043,1.074,1.102,1.128,1.148,1.156,1.157,1.156,1.148,1.128,1.102,1.074,1.043,1.01,0.982,0.956,0.934,0.913,0.897,0.885,0.876,0.871,0.868,0.873],[1.106,1.11,1.116,1.122,1.144,1.146,1.142,1.143,1.145,1.142,1.135,1.134,1.132,1.133,1.127,1.105,1.096,1.096,1.096,1.09,1.093,1.097,1.125,1.133,1.133,1.132,1.133,1.138,1.145,1.142,1.136,1.131,1.124,1.117,1.112,1.113,1.108,1.104,1.103,1.111,1.114,1.109,1.105,1.098,1.089,1.091,1.081,1.064,1.055,1.055,1.049,1.041,1.036,1.01,1.014,1.038,1.043,1.05,1.048,1.044,1.067,1.072,1.077,1.084,1.087,1.095,1.098,1.102,1.11,1.112,1.114,1.114],[1.128,1.132,1.134,1.136,1.136,1.136,1.131,1.122,1.113,1.095,1.105,1.186,1.19,1.183,1.13,1.068,1.011,0.979,0.974,0.979,1.015,1.068,1.13,1.184,1.19,1.186,1.104,1.095,1.11,1.123,1.132,1.136,1.139,1.138,1.133,1.131,1.132,1.135,1.135,1.134,1.129,1.117,1.1,1.08,1.051,1.026,0.998,0.971,0.945,0.923,0.903,0.888,0.875,0.868,0.864,0.869,0.876,0.888,0.904,0.923,0.945,0.971,0.997,1.026,1.052,1.083,1.101,1.116,1.129,1.134,1.135,1.135],[0.847,0.88,0.928,0.93,0.917,0.929,0.981,1.083,1.245,1.327,1.327,1.267,1.192,1.145,1.129,1.09,1.036,1.002,1.003,1.014,1.044,1.088,1.13,1.143,1.193,1.262,1.315,1.314,1.235,1.071,0.994,0.939,0.916,0.915,0.913,0.896,0.85,0.829,0.84,0.85,0.868,0.897,0.987,1.055,1.101,1.242,1.313,1.312,1.239,1.177,1.142,1.109,1.077,1.07,1.067,1.068,1.069,1.112,1.14,1.168,1.236,1.314,1.317,1.278,1.107,1.066,0.991,0.9,0.866,0.845,0.833,0.828],[0.972,0.973,0.978,1.001,1.03,1.076,1.131,1.21,1.277,1.284,1.278,1.227,1.181,1.16,1.146,1.083,1.038,0.997,0.992,0.99,1.036,1.083,1.146,1.16,1.179,1.212,1.277,1.281,1.278,1.226,1.14,1.077,1.04,1.007,0.984,0.969,0.952,0.956,0.973,0.993,1.017,1.042,1.088,1.167,1.218,1.249,1.249,1.212,1.135,1.082,1.043,1.021,0.999,0.988,0.98,0.987,0.99,1.016,1.046,1.089,1.134,1.214,1.238,1.238,1.221,1.156,1.09,1.041,1.013,0.986,0.974,0.972],[0.964,0.966,0.973,0.999,1.03,1.069,1.125,1.197,1.265,1.295,1.293,1.23,1.181,1.16,1.146,1.083,1.025,1.002,0.993,0.996,1.023,1.083,1.146,1.16,1.187,1.261,1.279,1.291,1.287,1.214,1.126,1.075,1.031,1.001,0.983,0.964,0.947,0.961,0.98,0.997,1.023,1.057,1.112,1.187,1.248,1.271,1.266,1.207,1.125,1.073,1.038,1.013,0.998,0.977,0.967,0.985,0.995,1.013,1.033,1.072,1.127,1.196,1.265,1.272,1.264,1.176,1.121,1.063,1.024,0.991,0.975,0.969],[1.03,1.03,1.034,1.053,1.053,1.052,1.057,1.057,1.057,1.054,1.048,1.06,1.126,1.13,1.125,1.078,1.022,0.98,0.974,0.981,1.024,1.077,1.125,1.13,1.126,1.058,1.048,1.054,1.057,1.057,1.057,1.052,1.046,1.039,1.034,1.03,1.03,1.034,1.063,1.127,1.131,1.127,1.123,1.114,1.109,1.087,1.068,1.044,1.025,1.01,0.988,0.968,0.954,0.949,0.948,0.95,0.955,0.966,0.988,1.009,1.034,1.052,1.068,1.087,1.1,1.111,1.13,1.138,1.138,1.131,1.068,1.034],[1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0,1.0]];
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
    this.sf = new Float32Array(this.maxS * 4 * 6); this.su = new Uint8Array(this.sf.buffer); this.n = 0;
    this.sv = gl.createVertexArray(); gl.bindVertexArray(this.sv); this.sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.sb); gl.bufferData(gl.ARRAY_BUFFER, this.sf.byteLength, gl.DYNAMIC_DRAW);
    const ix = new Uint16Array(this.maxS * 6); for (let i = 0, j = 0; i < this.maxS * 6; i += 6, j += 4) { ix[i] = j; ix[i + 1] = j + 1; ix[i + 2] = j + 2; ix[i + 3] = j; ix[i + 4] = j + 2; ix[i + 5] = j + 3; }
    this.si = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.si); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 24, 16); gl.enableVertexAttribArray(3); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, 24, 20);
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
  spr(r, x, y, w, h, a = 0, R = 255, G = 255, B = 255, A = 255, add = 0, flash = 0, dark = 0, ax = .5, ay = .5) {
    if (!r) return; if (this.n >= this.maxS) this.flush(); const f = this.sf, b = this.su; let i = this.n * 24, j = this.n * 96; const c = a ? Math.cos(a) : 1, s = a ? Math.sin(a) : 0; const x0 = -w * ax, y0 = -h * ay, x1 = x0 + w, y1 = y0 + h;
    f[i] = x + x0 * c - y0 * s; f[i + 1] = y + x0 * s + y0 * c; f[i + 2] = r.x; f[i + 3] = r.y;
    f[i + 6] = x + x1 * c - y0 * s; f[i + 7] = y + x1 * s + y0 * c; f[i + 8] = r.x + r.w; f[i + 9] = r.y;
    f[i + 12] = x + x1 * c - y1 * s; f[i + 13] = y + x1 * s + y1 * c; f[i + 14] = r.x + r.w; f[i + 15] = r.y + r.h;
    f[i + 18] = x + x0 * c - y1 * s; f[i + 19] = y + x0 * s + y1 * c; f[i + 20] = r.x; f[i + 21] = r.y + r.h;
    A = A < 0 ? 0 : A > 255 ? 255 : A; add *= 255; flash *= 255; dark *= 255; for (let q = 0; q < 4; q++, j += 24) { b[j + 16] = R; b[j + 17] = G; b[j + 18] = B; b[j + 19] = A; b[j + 20] = r.k; b[j + 21] = add; b[j + 22] = flash; b[j + 23] = dark; } this.n++;
  }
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
(function (root) {
'use strict';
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
  cell(s, 'cheek', C, 96, x => { const g = x.createRadialGradient(0, 0, 2, 0, 0, 46); g.addColorStop(0, 'rgba(236,98,76,.62)'); g.addColorStop(.45, 'rgba(236,98,76,.40)'); g.addColorStop(.75, 'rgba(236,98,76,.14)'); g.addColorStop(1, 'rgba(236,98,76,0)'); x.fillStyle = g; x.scale(1.12, .98); ell(x, 0, 0, 46, 46); x.fill(); }, K);
  cell(s, 'brow', C, 64, x => { x.fillStyle = INK; x.beginPath(); x.roundRect(-40, -9, 80, 18, 9); x.fill(); }, K);
  cell(s, 'bag', C, 64, x => { st(x, 7); x.globalAlpha = .55; x.arc(0, -26, 34, .25 * Math.PI, .75 * Math.PI); x.stroke(); }, K);
  cell(s, 'sweat', 64, 96, x => { const g = x.createLinearGradient(0, -34, 0, 34); g.addColorStop(0, '#d9f4ff'); g.addColorStop(1, '#5cc3ff'); x.fillStyle = g; x.strokeStyle = '#2a7fb8'; x.lineWidth = 4; x.beginPath(); x.moveTo(0, -36); x.bezierCurveTo(8, -12, 20, 2, 20, 16); x.arc(0, 16, 20, 0, Math.PI); x.bezierCurveTo(-20, 2, -8, -12, 0, -36); x.fill(); x.stroke(); x.fillStyle = '#fff'; ell(x, -7, 14, 5, 8, .2); x.fill(); }, K);
  cell(s, 'vein', C, C, x => { x.strokeStyle = '#ff2d2d'; x.lineWidth = 13; x.lineCap = 'round'; for (let i = 0; i < 4; i++) { x.save(); x.rotate(i * Math.PI / 2 + .3); x.beginPath(); x.moveTo(12, 44); x.quadraticCurveTo(14, 14, 44, 12); x.stroke(); x.restore(); } }, K);
  cell(s, 'zzz', C, C, x => { x.font = '700 70px "Bagel Fat One"'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 12; x.strokeStyle = '#4b3a8c'; x.strokeText('Z', 0, 4); x.fillStyle = '#e9e2ff'; x.fillText('Z', 0, 4); }, K);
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
  cell(s, 'hand', 128, 160, x => { x.translate(-6, 6); const P = () => { x.beginPath(); x.moveTo(-14, -58); x.quadraticCurveTo(-14, -74, 0, -74); x.quadraticCurveTo(14, -74, 14, -58); x.lineTo(14, -14); x.quadraticCurveTo(26, -22, 34, -10); x.quadraticCurveTo(46, -16, 52, -2); x.quadraticCurveTo(62, 0, 60, 18); x.quadraticCurveTo(60, 52, 40, 70); x.lineTo(-10, 70); x.quadraticCurveTo(-26, 52, -40, 26); x.quadraticCurveTo(-46, 8, -32, 8); x.quadraticCurveTo(-22, 8, -14, 22); x.closePath(); }; x.lineJoin = 'round'; x.strokeStyle = '#3b1c10'; x.lineWidth = 11; P(); x.stroke(); const g = x.createLinearGradient(0, -74, 0, 70); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#ffe3c4'); x.fillStyle = g; P(); x.fill(); x.strokeStyle = 'rgba(59,28,16,.35)'; x.lineWidth = 5; x.lineCap = 'round'; for (const [a, b] of [[15, -4], [34, 0]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(a, b + 20); x.stroke(); } }, K);
  cell(s, 'lineglow', 256, 32, (x, w, h) => { const g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(-w / 2, -h / 2, w, h); x.globalCompositeOperation = 'destination-in'; const q = x.createLinearGradient(-w / 2, 0, w / 2, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(.12, '#000'); q.addColorStop(.88, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = q; x.fillRect(-w / 2, -h / 2, w, h); }, K);
  return s;
}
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
(function (root) {
'use strict';
const { W, H, R, ROWS, NAMES, DROP_Y } = TS, ST = ART2D.STYLES, PI = Math.PI, TAU = PI * 2;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), lerp = (a, b, t) => a + (b - a) * t, clamp = TS.clamp, ease = t => 1 - (1 - t) * (1 - t) * (1 - t), back = t => { const c = 1.9; t -= 1; return 1 + (c + 1) * t * t * t + c * t * t; };
const elastic = t => t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 9 - .75) * TAU / 3) + 1;
const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const COL = ['', '#f495ae', '#fac842', '#deb87c', '#bedc94', '#f7f0e2', '#8a463a', '#7c9040', '#93463a', '#f29ab4', '#fbf6ea', '#ffcf4a', '#a5abb3'].map(h => h && hex(h));
const GLOSS = [0, .06, .06, .0, .05, .02, 0, .07, 0, 0, 0, .10, .02], JIG = [0, 1.1, 1.2, 1.05, 1.1, 1.35, .9, .8, .75, .9, .85, 1.0, .2];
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
const ARM = [null, null, null,
  { x: .88, y: .24, l: .56, w: .249, a: .62, b: .62, c: [246, 226, 197] }, { x: .92, y: .26, l: .50, w: .232, a: .70, b: .70, c: [198, 222, 154] },
  { x: .80, y: .02, l: .60, w: .241, a: .50, b: 1.25, c: [250, 244, 232] }, { x: .92, y: .26, l: .52, w: .241, a: .66, b: .66, c: [246, 222, 206] },
  { x: 1.0, y: .18, l: .62, w: .310, a: .74, b: .74, c: [255, 255, 255], k: 'b_arm7' }, { x: .78, y: .04, l: .86, w: .258, a: .40, b: .40, c: [250, 244, 232] },
  { x: .88, y: .20, l: .54, w: .241, a: .60, b: .60, c: [196, 170, 232] }, { x: .88, y: .16, l: .56, w: .249, a: .56, b: .56, c: [255, 252, 244] },
  { x: .88, y: .24, l: .56, w: .249, a: .62, b: .62, c: [246, 208, 122] }, null];
const ACC = { cup: ['a_cup', .90, .07, .50, .03], wire: ['a_wire', 0, -.265, .93, 0], pine: ['a_pine', .52, -.66, .44, .55], shades: ['a_shades', 0, -.12, 1.16, 0], bow: ['a_bow', 0, .50, .66, 0], crown: ['a_crown', 0, -1.03, .82, 0], santa: ['a_santa', .08, -.92, 1.24, -.1], gat: ['a_gat', 0, -.86, 1.62, 0], night: ['a_night', .12, -.86, 1.24, -.1] };
const HATY = [0, 0, 0, 0, .06, -.14, 0, .05, -.10, -.06, -.04, 0, 0];      // 머리 높이가 다른 만큼 모자를 올린다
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
  p(o) { if (this.P.length > (this.low ? 240 : 620)) return; o.t = 0; o.a = o.a === undefined ? 1 : o.a; o.r = o.r || 0; o.vr = o.vr || 0; o.g = o.g || 0; o.dr = o.dr || 0; o.add = o.add || 0; o.ds = o.ds || 0; o.k = o.k || 'soft'; this.P.push(o); }
  burst(x, y, n, c, sp, o = {}) { if (this.low) n = Math.ceil(n * .5); for (let i = 0; i < n; i++) { const a = rnd(TAU), v = sp * rnd(.35, 1) * this.u; this.p(Object.assign({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - (o.up || 0) * this.u, l: rnd(.35, .8) * (o.life || 1), s: rnd(.10, .26) * this.u * (o.size || 1), c, k: 'crumb', g: 22 * this.u * (o.gr === undefined ? 1 : o.gr), dr: 1.6, r: rnd(TAU), vr: rnd(-9, 9) }, o.set || {})); } }
  puff(x, y, n, c, sz = 1, al = .5) { for (let i = 0; i < n; i++) { const a = rnd(TAU), v = rnd(.6, 2.6) * this.u; this.p({ x: x + Math.cos(a) * .3 * this.u, y: y + Math.sin(a) * .3 * this.u, vx: Math.cos(a) * v, vy: Math.sin(a) * v - this.u * .8, l: rnd(.4, .9), s: rnd(.7, 1.3) * this.u * sz, ds: 1.4, c, k: 'steam', a: al, dr: 3, r: rnd(TAU), vr: rnd(-1, 1) }); } }
  ring(x, y, s, c, l = .45, a = .9) { this.p({ x, y, vx: 0, vy: 0, l, s: s * .35, ds: 5.5, c, k: 'ring', add: .6, a }); }
  glow(x, y, s, c, l = .35, a = .9) { this.p({ x, y, vx: 0, vy: 0, l, s, c, k: 'glow', add: 1, a, ds: .8 }); }
  confetti(n, x = this.w / 2, y = this.h * .3) { const cs = ['#ff5a5f', '#ffc93c', '#3ecf8e', '#4aa8ff', '#c07bff', '#ffffff'].map(hex); for (let i = 0; i < n; i++) { const a = rnd(-PI, 0), v = rnd(6, 26) * this.u; this.p({ x: x + rnd(-1, 1) * this.u, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: rnd(1.4, 2.8), s: rnd(.22, .42) * this.u, c: cs[i % 6], k: 'conf', g: 17 * this.u, dr: 1.4, r: rnd(TAU), vr: rnd(-12, 12), flip: 1 }); } }
  text(s, st, x, y, o = {}) { if (this.T.length > 60) this.T.shift(); this.T.push(Object.assign({ s, st, x, y, t: 0, l: .9, vy: -1.6 * this.u, z: 1, pop: 1 }, o)); }
  title(s, sub, l = 1.2, c = [255, 206, 70]) { this.big = { t: 0, l, s, sub, x: this.w / 2, y: this.h * .5, c }; this.kick(.25); }
  kick(v) { this.shake = Math.min(1, this.shake + v); }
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
  piece(t, x, y, r, a = 0, mood = '', o = {}) { const v = o.v || (this._pv = this._pv || {})[t] || (this._pv[t] = { bt: 0, lkx: 0, lky: 0, ph: t }); const g = this.g, hat = o.acc === 'santa' || o.acc === 'gat' || o.acc === 'night'; if (mood !== v.pm) { v.pm = mood; v.al = v.ar = undefined; } this.back1(t, x, y, r, a, 1, 1, v, mood, { alpha: o.alpha, dark: o.dark, wild: o.wild, hat, hd: o.hd }); const m = g.blob({ x, y, r, ang: a, skin: (o.wild ? 11 : t) - 1, planes: [], pn: 0, sq: o.sq || 0, ax: 0, ay: 1, st: .02, shape: SHAPES[o.wild ? 11 : t], gloss: GLOSS[t], alpha: o.alpha, gold: o.wild ? .55 : 0, dark: o.hd ? -o.hd : o.dark || 0, flash: o.flash || 0 }); g.flush(); this.face(t, m.cx, m.cy, r, a, m.sx, m.sy, v, mood, o); }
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
  back(sim, dt) {
    const g = this.g, w = this.w, h = this.h, u = this.u, target = sim && !sim.toy ? sim.clockMin() : this.menuMin || 600; this.min += (target - this.min) * Math.min(1, dt * (Math.abs(target - this.min) > 40 ? 2.5 : 1.2)); const k = this.sk = skyAt(this.min), T = k.tint;
    const hz = 1 - (this.fy - (H * .80) * u) / h; g.sky({ t: this.time, horizon: clamp(hz, .1, .8), a: k.a, b: k.b, c: k.c, sun: [k.sun[0], lerp(clamp(hz, .1, .8), 1 - this.top / h * .4, k.sun[1])], night: k.night });
    const L = g.light, s = k.sun[0] * 2 - 1; L.L = k.night > .5 ? [-.35, .62, .62] : [s * .95, .45 + .35 * (1 - Math.abs(s)), .62]; L.key = k.key; L.amb = k.amb; L.rim = k.rim; L.bounce = [.12, .08, .05]; g.time = this.time; this.lit();
    const c = this.r.city, cy = this.Y(H + .1), cw = Math.max(w * 1.15, (cy - this.top) * 1.45), chh = cw * c.ph / c.pw, dx = Math.sin(this.time * .05) * u * .2; g.spr(c, w / 2 + dx, cy, cw, chh, 0, T[0], T[1], T[2], 255, 0, 0, k.night * .42, .5, .86);
    if (k.night > .02 && this.r.city_mask) g.spr(this.r.city_mask, w / 2 + dx, cy, cw, chh, 0, 255, 214, 120, 255 * k.night, 1, 0, 0, .5, .86);
    if (this.winter === undefined) { const m = new Date().getMonth(); this.winter = m === 11 || m < 2; }
    if (this.winter && !this.low) { const top = this.top * .4, H1 = cy - top; for (let i = 0; i < 46; i++) { const q = (i * 61.803) % 1 || .37, f = ((i * 37.7) % 13) / 13, sp = .035 + f * .05, ph = ((this.time * sp + (i * .618) % 1) % 1), x = ((i * .754877 + Math.sin(this.time * (.3 + f * .5) + i) * .03 + this.time * .006 * (f - .4)) % 1 + 1) % 1, z = (.16 + f * .26) * u; g.spr(this.r.dot, x * w, top + ph * H1, z, z, 0, 255, 255, 255, 150 + 100 * f, .15); } }
    const rm = this.r.room, sill = this.Y(H + .20), rw = w * 1.03, rh = Math.max(rw * rm.ph / rm.pw, (sill + 6 * this.d) / .775); const bt = sill + rh * .225 - 2; if (bt < h) g.spr(this.r.px, w / 2, (bt + h) / 2, rw, h - bt + 2, 0, lerp(255, T[0], .7), lerp(255, T[1], .7) * .862, lerp(255, T[2], .7) * .69, 255, 0, 0, k.night * .30); g.spr(rm, w / 2, sill, rw, rh, 0, lerp(255, T[0], .7), lerp(255, T[1], .7), lerp(255, T[2], .7), 255, 0, 0, k.night * .30, .5, .775);
    if (k.night > .02) { g.spr(this.r.glow, w / 2 + rw * .34, sill - rh * .17, rw * .80, rw * .70, 0, 255, 200, 110, 150 * k.night, 1); }
  }
  draw(sim, al, dt, ui) {
    const g = this.g, u = this.u, R_ = this.r, w = this.w, h = this.h, T = this.time += dt; this.beatP = Math.max(0, this.beatP - dt * 3.2); g.begin();
    this.shake = Math.max(0, this.shake - dt * 1.9); this.zoom *= Math.exp(-dt * 7); this.flash = Math.max(0, this.flash - dt * 2.6); this.vign = Math.max(0, this.vign - dt * 1.4); const s2 = this.shake * this.shake * 20 * this.d * (ui.still ? .15 : 1), ox = Math.sin(T * 71) * s2, oy = Math.cos(T * 83) * s2, z = 1 + this.zoom * (ui.still ? 0 : 1);
    { const L = sim && sim.toy ? 1 : 0; this.lift += (L - this.lift) * Math.min(1, dt * 7); if (Math.abs(L - this.lift) < .002) this.lift = L; this.fy = this.fy0 - this.lift * this.liftPx; this.y0 = this.fy - (H + .55) * u; }
    this.back(sim, dt); g.px(ox + (1 - z) * w / 2, oy + (1 - z) * h * .6, z);
    this.foesDraw(sim, dt, false);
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
      let hg = 0; if (b.kind !== 1 && !sim.toy) hg = this.petr ? (this.petr.t > .10 + (this.petr.y - b.y) * this.petr.k ? 1 : v.hd || 0) : clamp((b.top || 0) / sim.s.grace, 0, 1) * .84; const h0 = v.hd || 0, hd = v.hd = h0 + clamp(hg - h0, -dt * 2.4, dt * (this.petr ? 5.5 : 3));
      if (this.petr && h0 < .5 && hd >= .5) { this.puff(x, y, 2, [205, 200, 194], .9, .5); this.burst(x, y, 4, [178, 174, 170], 4, { up: 1, size: .8 }); this.sound('dry', clamp((this.petr.y - b.y) / this.petr.y, 0, 1)); v.ex = ''; }
      const jg = JIG[b.kind === 1 ? 12 : b.t] * (1 - hd);
      if (dv > 2.2 && jg > .3) { v.ax = dvx / dv; v.ay = -dvy / dv; v.sv -= Math.min(3.4, dv * .19) * jg; v.wv += rnd(-1, 1) * Math.min(.8, dv * .04); if (dv > 11 && b.kind !== 1) { if (b.t === 3 || b.t === 6 || b.t === 8 || b.t === 11) this.burst(x, y + r * .7, Math.min(7, dv * .3), COL[b.t], 4, { up: 1.5, size: .55, life: .8 }); if (v.ex === 'fall') v.et = 0; this.sound('thud', b.t, dv); } if (b.kind === 1 && dv > 9) { this.burst(x, y + r, 6, [170, 176, 185], 5, { up: 2 }); this.kick(.14); this.sound('stone', dv); } }
      const st = Math.min(1 / 30, dt); for (let q = 0; q < 2; q++) { const hh = st / 2; v.sv += (-430 * v.sq - 13 * v.sv) * hh; v.sq += v.sv * hh; v.wv += (-620 * v.w3 - 12 * v.wv) * hh; v.w3 += v.wv * hh; } v.sq = clamp(v.sq, -.30, .30); v.w3 = clamp(v.w3, -.07, .07);
      let sq = v.sq * jg, ax = v.ax, ay = v.ay; if (sp > 7 && b.kind !== 1) { const q = Math.min(.15, (sp - 7) * .008); if (Math.abs(sq) < q) { sq = q; ax = b.vx / sp; ay = -b.vy / sp; } }
      const press = Math.min(.09, b.press * 1.6); v.sag += (press - v.sag) * Math.min(1, dt * 8); const br = b.kind === 1 ? 0 : Math.sin(T * 2.2 + v.ph) * .010 * (1 - hd); v.pop = Math.max(0, v.pop - dt * 3.4); r *= 1 + Math.sin(v.pop * PI) * .10; v.flash = Math.max(0, v.flash - dt * 4.2);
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
    g.spr(R_.glow, px, py, r * u * 4, r * u * 4, 0, 255, 246, 220, 60, 1);
  }
  preview(sim, hit, t, x, top) {
    const g = this.g, u = this.u, R_ = this.r, T = this.time, nt = Math.min(11, t + (sim.s.skip ? 2 : 1)), k = .5 + .5 * Math.sin(T * 7); let bx = this.X(x), by = this.Y(top + 1.15); if (top + 2.3 > DROP_Y - .9) { bx = this.X(x > W / 2 ? x - 2.7 : x + 2.7); by = this.Y(DROP_Y); }
    g.spr(R_.glow, bx, by, 4.4 * u, 4.4 * u, 0, 255, 220, 110, 120, .8); g.spr(R_.dot, bx, by, 2.3 * u, 2.3 * u, 0, 255, 250, 236, 240); g.spr(R_.ring, bx, by, 2.75 * u, 2.75 * u, 0, 255, 190, 40, 255, .1); this.piece(nt, bx, by - .02 * u, .74 * u, 0, 'happy'); g.flush(); const n = this.t.get(NAMES[nt], ST.lbl), z = .74 * u; g.spr(n, bx, by + 1.12 * u, z * n.pw / n.ph, z, 0, 255, 255, 255, 255);
    for (const id of this.gd.hits(sim, nt, hit.x)) { const f = this.F.get(id); if (!f || f.die) continue; const S = (f.w * (f.boss ? 2.6 : 3.4) + k * .25) * u; g.spr(R_.ring, f.x, f.y, S, S, 0, 255, 222, 70, 235, .5); }
  }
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
  landNum() { for (const q of this.gd.near) { const v = this.F.get(q.id); if (q.n > 1 || !v || v.die) continue; const c = this.t.get(Math.max(1, Math.ceil(q.t)) + '초', ST.warn), z = (1.42 + .12 * Math.sin(this.time * 9)) * this.u, w = z * c.pw / c.ph; this.g.spr(c, clamp(v.x + v.w * this.u * 1.05, w * .5 + 2, this.w - w * .5 - 2), v.y - v.w * this.u * .85, w, z, 0, 255, 255, 255, 255); } }
  finger(dt) { const f = this.gd && this.gd.fin; if (!f) return null; f.t += dt; const t = f.t; if (t < 0) return null; const c = t % 2.3, k = clamp((c - .35) / .85, 0, 1), e = k * k * (3 - 2 * k); f.c = c; f.x = lerp(f.x0, f.x1, e); return f.x; }
  guideDraw(sim, dt) {
    const g = this.g, u = this.u, R_ = this.r, T = this.time, G = this.gd;
    if (this.petr) { if (this.culp && this.petr.t < 2.2) { const k = .5 + .5 * Math.sin(T * 9); let y = 1e9, x = 0; for (const id of this.culp) { const v = this.V.get(id); if (!v || !v.z) continue; const z = v.z.r * (2.9 + k * .2); g.spr(R_.ring, v.z.x, v.z.y, z, z, 0, 255, 60, 50, 255, .3); if (v.z.y - v.z.r < y) { y = v.z.y - v.z.r; x = v.z.x; } } if (y < 1e9) { const r = this.t.get('이 떡이 선을 넘었어요', ST.lbl), z = 1.02 * u, w = z * r.pw / r.ph; g.spr(r, clamp(x, w / 2 + 6, this.w - w / 2 - 6), y - .9 * u, w, z, 0, 255, 255, 255, 255); } } return; }
    if (G.over) for (const b of sim.bodies) if (b.top > .2) { const v = this.V.get(b.id); if (v && v.z) { const z = v.z.r * (2.8 + .25 * Math.sin(T * 12)); g.spr(R_.ring, v.z.x, v.z.y, z, z, 0, 255, 50, 40, 255, .3); } }
    if (G.tip) { const v = this.V.get(G.tip.id), Z = v && v.z; if (Z) { const k = Math.sin(T * 8), z = Z.r * (2.75 + .12 * k); g.spr(R_.ring, Z.x, Z.y, z, z, 0, 255, 220, 60, 255, .5); g.spr(R_.arrow, Z.x, Z.y - Z.r - (1.0 + .22 * k) * u, 1.25 * u, 1.25 * u, PI, 120, 50, 10, 200); g.spr(R_.arrow, Z.x, Z.y - Z.r - (1.05 + .22 * k) * u, 1.05 * u, 1.05 * u, PI, 255, 220, 60, 255); if (G.tip.idle) { const r = this.t.get('여기에!', ST.nep), h = 1.15 * u; g.spr(r, Z.x, Z.y - Z.r - (2.2 + .22 * k) * u, h * r.pw / r.ph, h, 0, 255, 255, 255, 255); } } }
    const f = G.fin; if (f && f.t >= 0 && !sim.over) { const c = f.c, a = clamp(c / .2, 0, 1) * clamp((2.05 - c) / .25, 0, 1), up = clamp((c - 1.3) / .2, 0, 1), S = (2.7 + up * .5) * u, q = R_.hand; g.spr(q, this.X(f.x) + .35 * u, this.Y(DROP_Y) + (2.2 - up * .25) * u, S, S * q.ph / q.pw, -.12, 255, 255, 255, 255 * a); if (c < 1.3) g.spr(R_.ring, this.X(f.x), this.Y(DROP_Y) + 1.2 * u, 1.5 * u, 1.5 * u, 0, 255, 255, 255, 200 * a, .4); }
  }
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
(function (root) {
'use strict';
const A = { on: true, mus: true, ctx: null, ready: false, last: {}, buf: {}, map: null, off: 0 };
const SCALE = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31];          // 연쇄할수록 올라가는 우리 음계(계면조)
async function get(u) { const r = await fetch(u); if (!r.ok) throw new Error(u); return r.arrayBuffer(); }
A.raw = {};
A.load = async function () { const map = fetch('sfx.json').then(r => r.json()).then(j => { A.map = j; }).catch(() => {}); await Promise.all(['sfx', 'menu', 'play'].map(async n => { try { const r = await get(n + '.mp3'); await map; A.raw[n] = r; if (A.ctx) dec(n); } catch (e) { } })); };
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

self.LV=[["4IOf7ELV9mqoBEcxJ8Wt",2,2,67],
["8AQ1CxRvE4RqA7uo",2,2,85],
["9EDiE6JSGuGk6l4CCxUH",2,2,29],
["CtzDGk98Hys3AnUa8FGJE7Q8",3,3,131],
["9YCQCFUlDTgcHCus7Y5V",3,3,81],
["CC23FjHKJPZv9dHk7vH2F7FJ",3,3,147],
["C0qNFjHKJDKB7Mdb9uLkF7Ey",3,3,67],
["9YCQBJglCGIJEyek7YcV6l56",3,3,111],
["6SvSA1liBnWZDTgcJJzj7fob",4,4,105],
["C2AxEkXOFrnqAnTR7qD94WpO9glL",4,4,107],
["8AQ1CxRvEKxqHys3CZlhAnUd9fxz8L8kDTkf",4,4,161],
["8dSHCGYpBEcxDwzOAV4x4unk9skT8zsN",4,4,119],
["5MCICs7bEYHeHys38EzFAnUXGNo66l6a",5,5,135],
["E8RaGxjSFjHK9ysgCxUbBiEz87HM8dXTATYQ",5,5,83],
["Bt7PFjHKJPZvA2ao7KmHDTk8",5,5,95],
["69DG8dSH6l2j4IQLDfQLNFTTCxUU56GyBJDe7T4cEsbXCBK66l92Do1o8dZ13xk37a3B6KGlEe0FBEl79VgBDUOK",6,8,64],
["FjHKJPZvKpVb3kcn6SzC9EXh4Wr88cTIGwTbBv4jDXVNAnYx7GbPA0pI4Wuv9CUv2IgG",6,6,94],
["HGNaHys3KxV56Syk2IaF4ITIEw3oDTl0GFKe2dQACOes4WtvCxYt2rISAQwx4IY1DV9aEIho8Wgv84CG",6,10,134],
["HGNaHys3KxV54IRp2IaGAeib9OPD6qAy5ydQ3ZjTF7GtCNapIMPL8I0n7mqxAIyV",6,6,177],
["IqwpKEjKHGPm3eEb2kZVBEhV4IU2EfHzIQOS2IdaCxYC3TNEAP4SBEkm6T4B8RM24IYkDr0kGfEb",10,13,165],
["FjHKIdMV2pL1LYXZ5bB9Hyvc4IUVC9Bg9aRK5oYE4WtzHGU66zomEJES8dcBCZtd",7,8,59],
["FjHKId5zLYXW6l663QNmGHAs8zuu82n3757t2IdlHGU0CBcD9YJu4dJ02elf3gi62Ifi6xi77XwUAnby",7,7,88],
["HGNaHys3KxV63t8x51kJCxVZBEgx7DMZ9koG4nfXJ8Lf7G3TBHPhBz6SCxaPEbtg",7,7,49],
["8zpqILVvJP2t7sKj4WolBJTPGPAB6l8GLYZs9Jdb3SIRE02F6T3lA4Ys43M08CxZ",6,7,45],
["6l2jBY4dHGNaIkYRFjJcE5qELQ2aDTmQ7ioxBlF0COg8F7Iw2bqX6lBU7dGZ7BZE60qk5EdhA4b999b4Cxcc7ZqK8AbZ",12,13,147],
["4WmgHGNaIc1vDYUs9S7y6l6TLKRXBsfaDZ67AnYp9xce9UaiCcWx8zxt7Yji57hw",6,6,91],
["4IOfAmOxI1GhNI8d2cIw6l6V9VawHGRi5oFoBPMkEDr4CTBt6T2s9ROK8zxE5Wz3AdjH7VGsA6yhBR1qCgIb",6,11,60],
["CD67JPZvHys35HxV2tbsGWKm8ztmDp4Y2IccLYZz7lD1BFXKIUgp8zzBHGWTA9eu76Wa9bJW8BPV",7,11,72],
["KEjKLYVmEIL55rAQ8dWc3ylB8zuIBcwU6T1VEnYa6w4KGQ0BAnZTDTojCe8l7JYY6T4uA2SI2IhYAi1q87OmE4t866Tu",9,12,88],
["FjHKJPZvKpVb6l669HTw4YjOHGRfCK6xBmY06xOW2Id43nsR4ZZF8dZk9rlb9Jfa84Q7BmsCF3KU",8,12,139],
["FjHKIdMVLYXa3Q7G8ztHBdBj6l8IGSdq9JNG8dYR4WtxEodZ7JWqA0IpHGWkE2jf",7,8,72],
["8zpqHGNaILFPAnVXLAJNFjKh8dXp9bDT4WtL76CF2ws484wPC5DZ2TJ3CsEg4IXoBT9HABlg66y29gsA7m59Dodl",6,6,64],
["HGNaHys3KxV5F7EmDTkf7K145NcTCUET4zeiAnYb2v0RBEk1EI928HT28datCTUb",7,9,177],
["FjHKJPZvKpVb2IZq4ISG3kcn9EXh8dWt2rlmGz8kBEiJ4IUxEC027ACEAn2J8zxi59HLCM187725",6,6,33],
["4WmgHGNa2IY0IArHL4RUCxVPBEgV67RDDrTS8dYH8zvv7f5eEgeC2dgz3KKE9cqy6lAwCxZq4uMe2Xb62rJNAPMd4Wwb7sTPAmYU",6,9,171],
["FjHKJPZvKpVb8BHODZKyCxVy3qmT9bkfCKuS69qi8dYsBEjP3mY47DvrEFDu4gml",7,7,86],
["6l2jHGNaIFeZ8zskAnVXL7NQ59TZBS1K31tkF6jk8zwWE01S2eV8GmvH6mFb9krxF7KA",6,7,35],
["8zpqHGNaILVv2IYh6Syj328yLAZtFjKh8Z027OYD4IUi3dkwByHnF19pDTnV7uZB7Hwh9pOYAnbMCZMIBFJt",8,8,41],
["HGNaHys3KxV54IRpCxVz5zhMDTkfGDjUEillAnYh8zws5Ze476UG2xQT8daz4Wvn9ob0CRtU53At6T5s7NJV",7,8,79],
["FjHKIdMVLYXb6l663Q7GG1BH4WrlC9iK3g8S6srt2joA9d6OHGU4A8oN4WuL8dc9",7,7,63],
["HGNaIkox4IRo8BGcKEl83XqE5uN4C4NHF7FD3ZCj5Aq26l8s4IVNCbi1BVmg2IeUGSwQAnZm8O9mDnHUCPm77cUP",9,13,175],
["LYVmKEjKEIL5AnWY8zuICZHWDsX69wnJ6ujn8dYqAUuyBjeJ6T3jES0i3wAQ4IYI",9,12,28],
["9jO6HG74Hys32t4sL1VVAnVXFjLP9covF7Gl5XkuAFj73Cr58zxN5ayiBczW7abG6weQJJJtE4Lr",7,11,47],
["HGNaFjHKIdd186SxF7EmCFYfKLRb7ggTGxpO6lA352LdC4hZ9AtfCxaW7JpAEgQa6lD94uvk8ddO",6,6,126],
["IqwpKEjKHGPo3eEcE8VE5jz2FjLz3GZKF7H17O2cCOeR2n1F9qAgARD2DToo7u3D",7,9,133],
["5Zmc6SvS7dPBKEjKLQFxEDYW6l7484tzBX5FF7Fp2Icg6s4r54zoImmcAnZd4Wuu9HXy7OLq4IYFCfkD6oOR4wFs9t8m",7,9,60],
["2IWfHGNa6l3kIIaFBEfvAnVXL8yfDqvt6T0z6l8D7apO4icLCxYiEeWc3GrUG3NX5VP5AnbQ3VH88zzT8FNB7bgv5noM",7,7,176],
["2u5R8dSHEFdWFjHK58Nf3IdvNgvpBFU0GDyBA4G89CiVAnYJ8DSG4WtsBnN55nlD6T3kDXoY",6,6,174],
["2IWfHGNaHysaKyps4IRpCpmU9R4nAKVFAnXzDTmCGOfACh3H6T3R4Wv89FxEA7lq61NdBqKz6m04",7,8,57],
["BEcxHGNaIR6l8zsNAnVXLBNsDprN8dXp8zvDBtUV6T2iDbWpH4mG9xNa7Osi6lCb9L2m7yKf5Rxo",6,14,119],
["HGNaHys3Kxlc6Syk2qPs8ztm7D5dJOJX7r459hLc4qb06l8m4WuRC8xDDoqfCxa5AKHy8zyv7Vol4tal4IZD8LVZETek",6,6,122],
["HFa2FjHKIdd186CV6Syg3xwP61YbCEl8KMm9CxWQ7hkdEk6H8dZH5eB7Bsi3FjPDCxabAKIG7m4567Fr5lgB",6,8,62],
["5990FjHKJPZvKpVb2IZq4sgPCcT5DTl5AnXNA4WO66eXGBsY85TS8bB28zxI68XwEQxi",7,8,161],
["BNgVHGNaIaAJHyub7WGALJNQ9fU84Wsx2lvs6xwS7kh62IeI5pMJHGUtDuiV5WSl7zuU",6,11,23],
["2ppBDTgcHGNaIcYx793j8zsoLKyaGAVv4Wrj977rAnYs5mxe798w8GwCEBUX6lAl8dbB7yJOAVl09uTT",6,7,177],
["9dWkFjHKJPZv4WpxKtW7BQwPHGRf9UpV8zvi2eUCEZRx7XNZ6lAiCxZVDmStAO1X",7,9,49],
["HGNaIkox4IRpKEl9Caag5OeuAnWE7qFN3CHrAFyx8zw7Dyx4F7HT7nta2dAD2IeyAJkP4IXe9nWeBXPr7urT",6,6,158],
["6l2jHGNaIFO36SykBEgCL76t9UGm356QF7GW8zvc79eIAHrXC2Y97K4iDToTCxaC7u2j5zla5Ng53Lgl5n0G8HF7Ancu",8,13,176],
["FjHKHGNaIdMVEiij5N3vKEmp7lzbCxWc5MZ663SHEVSdAnZK65skBnuiDToi3hmp7rvZ52e4HGWw2dkO4WxeBha02Iiz",6,15,101],
["FjHKJPZvKpVb2hcW8ztHAOjy7vqy6l8IF7GcG2Xe5uw58daZImXQDTohAXcI6T5SBhYv4Ia1BF4Y6NGS",9,11,157]];
(function () {
'use strict';
const { W, R, DT, clamp } = TS, $ = q => document.querySelector(q), KEY = 'onedrop-v1', N = LV.length, CH = 12;
let S = { u: 1, st: {}, b: {}, snd: 1, mus: 1, seen: 0 }; try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { } const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } };
let g, stage, sim = null, toy = null, mode = 'load', acc = 0, last = 0, aim = W / 2, down = 0, cur = 1, tries = [], fly = 0, next = null, lock = 0, q = 0, ft = 16, slowN = 0, show = 0, run = 0, gdir = 1;
const DPRS = [2, 1.6, 1.3, 1], img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; }), vib = v => { try { navigator.vibrate && navigator.vibrate(v); } catch (e) { } };
const btn = (a, t, c = 'green', sub = '') => `<button class="btn ${c}" data-a="${a}"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</button>`, star = (n, z = '') => `<span class="stars ${z}">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}" style="--i:${i}"></i>`).join('')}</span>`;
const sfx = AUD.sfx; AUD.sfx = (n, o) => /^v_/.test(n) ? undefined : sfx(n, o); const SET = () => AUD.set(!!S.snd, !!S.mus);
const words = s => { s = String(s); const m = /^(\d+)연쇄!$/.exec(s); return m ? `×${m[1]}!` : /[\uac00-\ud7a3]/.test(s) ? '' : s; };
const face = (() => { const C = {}; return (t, m = '', px = 120) => { const k = t + m + px; if (C[k]) return C[k]; const s = stage, c = s.g.capture(px, px, () => { const L = s.g.light, o = JSON.stringify(L); Object.assign(L, { L: [-.5, .62, .6], key: [.62, .58, .50], amb: [.56, .54, .56], rim: [.55, .5, .45], bounce: [.10, .07, .05] }); s.lit(); s.piece(t, px / 2, px * (t === 11 ? .60 : .55), px * (t === 11 ? .345 : t === 7 || t === 8 ? .335 : .37), 0, m); s.g.flush(); Object.assign(L, JSON.parse(o)); s.lit(); }); return C[k] = c.toDataURL(); }; })();
const modal = (h, f) => { const m = $('#modal'); m.innerHTML = h; m.hidden = false; m.onclick = e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) { AUD.unlock(); AUD.sfx('click'); f(b.dataset.a, b); } }; }, shut = () => { $('#modal').hidden = true; $('#modal').innerHTML = ''; };

async function boot() {
  let n = 0; const tick = v => { n++; $('#bar i').style.width = 8 + n * 23 + '%'; return v; };
  const fo = document.fonts.load('30px "Bagel Fat One"', 'ONE DROP').catch(() => { }).then(tick), [skins, atlas, scene] = await Promise.all([img('skins.webp').then(tick), img('atlas.webp').then(tick), img('scene.webp').then(tick), fo]); AUD.load();
  g = new GFX($('#cv')); g.texture(0, atlas); const v = ART2D.buildSprites(); g.texture(1, v.c); g.texture(2, scene); g.skins(skins, 512, 12, 4); const text = new ART2D.TextAtlas(g, 3); text.get('0', ART2D.STYLES.dmg); text.sync();
  stage = window.STG = new Stage(g, Object.assign({}, v.R, RECTS), text); stage.sound = AUD.ev; stage.hap = vib; stage.skin = 'none'; const T0 = stage.text.bind(stage); stage.text = (s, ...a) => { const t = words(s); if (t) return T0(t, ...a); };
  SET(); size(); addEventListener('resize', size); new ResizeObserver(size).observe($('#game')); $('#cv').addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
  $('#order').innerHTML = Array.from({ length: 11 }, (_, i) => `<img alt="${i + 1}" src="${face(i + 1)}"${i === 2 ? ' class="me"' : ''}>`).join('<i></i>'); for (const [k, t, m] of [['#sl', 8, 'happy'], ['#sl', 5, ''], ['#sr', 9, 'happy'], ['#sr', 7, 'happy']]) $(k).insertAdjacentHTML('beforeend', `<img alt="" src="${face(t, m, 420)}">`); input(); newToy(); $('#load').classList.add('off'); setTimeout(() => $('#load').remove(), 450); home(); requestAnimationFrame(loop);
}
function size() { const b = $('#game').getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, DPRS[q]), w = Math.max(200, Math.round(b.width * d)), h = Math.max(300, Math.round(b.height * d)); if (g.w === w && g.h === h) return; g.size(w, h); stage.layout(w, h, d, { top: 0, bottom: 0 }); stage.coinX = w * .8; stage.coinY = 44 * d; }
function newToy() { toy = new TS.Sim({ mode: 'sos', seed: 7 }); toy.toy = 1; toy.s.grace = 1e9; [8, 7, 9, 5, 3, 4, 2, 1].forEach((t, i) => { const b = toy._body(t, 1.8 + (i * 3.3) % 6.8, 2 + i * 2.1, 0); b.age = 2; }); for (let i = 0; i < 260; i++) { toy._merge = []; toy._phys(); for (const b of toy.bodies) b.dead = false; } toy.queue = [1, 1, 1, 1]; }
const total = () => Object.values(S.st).reduce((a, b) => a + b, 0);
function home() { mode = 'home'; sim = null; run++; $('#hud').hidden = true; $('#order').hidden = true; $('#home').hidden = false; shut(); stage.reset(); newToy(); stage.menuMin = 1050; $('#go').innerHTML = `<b>${S.u > 1 ? 'CONTINUE' : 'PLAY'}</b><small>${S.u > 1 ? 'Level ' + Math.min(N, S.u) : 'One drop. How long a chain?'}</small>`; $('#sum').innerHTML = S.u > 1 ? `<i class="st"></i> ${total()} / ${N * 3}` : ''; AUD.music('menu'); }
function levels(p = Math.floor((Math.min(N, cur) - 1) / CH)) {
  const P = Math.ceil(N / CH), NM = ['Morning', 'Lunch', 'Afternoon', 'Sunset', 'Night']; modal(`<div class="box lvs"><h2>${NM[p] || 'Bonus'}</h2><p>Levels ${p * CH + 1} to ${Math.min(N, (p + 1) * CH)}</p><div class="grid">${Array.from({ length: Math.min(CH, N - p * CH) }, (_, i) => { const n = p * CH + i + 1, o = n <= S.u; return `<button data-a="l" data-n="${n}" ${o ? '' : 'disabled'} class="${n === S.u ? 'now' : ''}"><b>${n}</b>${o ? star(S.st[n] || 0, 's') : '<em></em>'}</button>`; }).join('')}</div><div class="row">${btn('p', '◀', 'gray')}${btn('x', 'Close', 'green')}${btn('n', '▶', 'gray')}</div></div>`, (a, b) => { if (a === 'x') { shut(); if (mode === 'home') return; } else if (a === 'l') { shut(); open(+b.dataset.n); } else levels((p + (a === 'p' ? P - 1 : 1)) % P); });
}
const TIP = ['Drag to aim, let go to drop!', 'Same cakes merge into the next one', 'Look at the order below: 3 → 4 → 5 …', 'Drop it where the chain keeps going', 'Bigger cakes push their neighbours', 'Sometimes the side is better than the top'];
function open(n) { cur = clamp(n, 1, N); tries = []; aim = W / 2; $('#home').hidden = true; $('#hud').hidden = $('#order').hidden = false; AUD.music('play'); set(1); }
function set(first) {
  const L = LV[cur - 1], r = ++run; mode = 'play'; fly = 0; lock = 0; show = 0; acc = 0; stage.reset(); stage.min = stage.menuMin = [600, 780, 930, 1062, 1190][Math.floor((cur - 1) / CH)] || 1000; sim = ONE.sim(L[0]); const m = stage.min; sim.clockMin = () => m; next = null; setTimeout(() => { if (run === r) next = ONE.sim(L[0]); }, 60);
  $('#lv').innerHTML = `<small>LEVEL</small><b>${cur}</b>`; $('#goal').innerHTML = `<small>GOAL</small><b>CHAIN ×${L[1]}</b>`; dots(); hint(first ? (cur <= TIP.length ? TIP[cur - 1] : '') : tries.length === 1 && cur < 9 ? 'Same board, new drop. Try another spot!' : ''); $('#skip').hidden = tries.length < 4;
}
const dots = () => { const G = LV[cur - 1][1], L = tries.slice(-6); $('#tries').innerHTML = L.map(v => `<i class="${v >= G ? 'ok' : v >= G * .6 ? 'mid' : ''}">${v}</i>`).join('') + (fly ? '' : '<i class="now">?</i>'); }, hint = t => { const h = $('#hint'); h.hidden = !t; h.textContent = t || ''; if (t) { h.style.animation = 'none'; void h.offsetWidth; h.style.animation = ''; } };
function drop() { if (mode !== 'play' || fly || lock || !sim) return; fly = 1; const L = LV[cur - 1], s = next || ONE.sim(L[0]); s.clockMin = sim.clockMin; sim = s; if (show) aim = L[3] / 20; sim.drop(ONE.snap(aim)); sim.one.fly = 1; hint(''); $('#skip').hidden = true; flush(); }
function flush() { const L = sim.ev; if (!L.length) return; sim.ev = []; for (const e of L) { stage.on(e, sim); if (stage.big && /[\uac00-\ud7a3]/.test(stage.big.s + (stage.big.sub || ''))) { stage.big.s = 'GOLD!!'; stage.big.sub = ''; } } }
function done() {
  const L = LV[cur - 1], n = sim.one.n, ok = n >= L[1], r = run; lock = 1; if (!show) tries.push(n); fly = 1; dots();
  if (show) { stage.title(`CHAIN ×${n}`, 'That is the spot!', 1.3, [110, 225, 140]); if (S.u === cur) { S.u = Math.min(N, cur + 1); save(); } setTimeout(() => { if (run === r) after(n, 0); }, 1500); return; }
  stage.title(n ? `CHAIN ×${n}${ok ? '!!' : ''}` : 'OOPS!', ok ? (n >= L[2] ? 'The longest chain there is!' : 'Level clear!') : n ? `${L[1] - n} short of the goal` : 'Nothing merged', ok ? 1.6 : 1.05, ok ? [110, 225, 140] : [255, 206, 70]);
  if (ok) { stage.confetti(110); AUD.sfx('win', { top: 1 }); vib([30, 40, 60]); const st = tries.length === 1 ? 3 : tries.length < 4 ? 2 : 1; S.st[cur] = Math.max(S.st[cur] || 0, st); S.b[cur] = Math.max(S.b[cur] || 0, n); if (S.u === cur) S.u = Math.min(N, cur + 1); save(); setTimeout(() => { if (run === r) after(n, st); }, 1650); }
  else { AUD.sfx('thud', { r: .8 }); setTimeout(() => { if (run === r) { AUD.sfx('throw', { r: 1.3, v: .6 }); set(); } }, 1150); }
}
function after(n, st) {
  const L = LV[cur - 1], end = cur === N; modal(`<div class="box"><img alt="" src="${face(st > 2 ? 11 : st ? 9 : 5, st ? 'happy' : '', 260)}"><h2>${st === 3 ? 'First try!' : st ? 'Cleared!' : 'Now you know!'}</h2>${star(st)}<p>Chain ×${n}${n >= L[2] ? ' · <b>the longest possible</b>' : ` · longest possible ×${L[2]}`}</p>${end && st ? '<p><b>You finished every level. Thank you for playing!</b></p>' : ''}<div class="col">${end ? btn('m', 'LEVELS') : btn('n', 'NEXT LEVEL', 'red')}<div class="row">${btn('r', st === 3 ? 'Play again' : 'Try for 3 stars', 'blue')}${btn('m', 'Levels', 'gray')}</div></div></div>`, a => { shut(); if (a === 'n') open(cur + 1); else if (a === 'r') open(cur); else { set(); levels(); } });
}
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; const dt = Math.min(.05, Math.max(.001, raw)); if (raw < .2) ft += (raw * 1000 - ft) * .04; if (ft > 25 && !document.hidden) { slowN += dt; if (slowN > 2.5 && q < 3) { q++; slowN = 0; ft = 16; if (q > 1) stage.low = true; g.w = 0; size(); } } else slowN = 0;
  if (mode === 'home') { acc += dt; let n = 0; while (acc >= DT && n++ < 4) { toy._merge = []; toy._phys(); toy._merge.length = 0; for (const b of toy.bodies) { b.dead = false; b.age += DT; } acc -= DT; } if (n > 4) acc = 0; stage.draw(toy, 0, dt, { aim: 5 }); return; }
  if (mode !== 'play' || !sim) return; let ts = 1; if (stage.slow > 0) { stage.slow -= dt; ts = .22; } acc += dt * ts; let n = 0; while (acc >= DT && n++ < 5) { sim.step(); flush(); acc -= DT; } if (n > 5) acc = 0; if (fly && !lock && sim.one.done) done(); stage.draw(sim, acc, dt, { aim });
}
function input() {
  const c = $('#cv'), X = e => { const b = c.getBoundingClientRect(), d = g.w / b.width; return stage.toWorld((e.clientX - b.left) * d, (e.clientY - b.top) * d); };
  c.addEventListener('pointerdown', e => { AUD.unlock(); if (mode === 'home') { AUD.music('menu'); const [x, y] = X(e); let m = null, bd = 1e9; for (const b of toy.bodies) { const d = (b.x - x) ** 2 + (b.y - y) ** 2; if (d < b.rr * b.rr * 1.6 && d < bd) { bd = d; m = b; } } if (m) { m.vy += 15; m.vx += (m.x - x) * 9; const v = stage.v(m.id); v.sv = -5; v.ax = 0; v.ay = 1; v.ex = 'happy'; v.et = 1; AUD.sfx('squish', { r: 1.35 - m.t * .055 }); AUD.sfx('gaya', { r: Math.pow(2, (24 - m.t * 3) / 12), v: .5 }); } return; } if (mode !== 'play' || fly) return; down = 1; aim = clamp(X(e)[0], 0, W); try { c.setPointerCapture(e.pointerId); } catch (x) { } });
  c.addEventListener('pointermove', e => { if (mode === 'play' && !fly && (down || e.pointerType === 'mouse')) aim = clamp(X(e)[0], 0, W); }); c.addEventListener('pointerup', () => { if (down) { down = 0; drop(); } }); c.addEventListener('pointercancel', () => { down = 0; });
  addEventListener('keydown', e => { if (!$('#modal').hidden) { if (e.key === 'Enter' || e.key === ' ') { const b = $('#modal .btn'); b && b.click(); e.preventDefault(); } return; } if (mode === 'home') { if (e.key === 'Enter' || e.key === ' ') { $('#go').click(); e.preventDefault(); } return; } if (fly) return; if (e.key === 'ArrowLeft') aim = clamp(aim - .15, 0, W); else if (e.key === 'ArrowRight') aim = clamp(aim + .15, 0, W); else if (e.key === ' ' || e.key === 'ArrowDown') drop(); else return; e.preventDefault(); });
  addEventListener('contextmenu', e => e.preventDefault()); const on = (k, f) => { $(k).onclick = () => { AUD.unlock(); AUD.sfx('click'); f(); }; };
  on('#go', () => open(Math.min(N, S.u))); on('#bl', () => levels()); on('#bm', () => { if (fly && !lock) return; levels(); }); on('#bh', home); on('#skip', () => { show = 1; aim = LV[cur - 1][3] / 20; hint('Watch this!'); $('#skip').hidden = true; const r = run; setTimeout(() => { if (run === r) drop(); }, 900); });
  const snd = () => { for (const e of document.querySelectorAll('.snd')) e.classList.toggle('off', !S.snd); }; for (const e of document.querySelectorAll('.snd')) e.onclick = () => { S.snd = S.mus = S.snd ? 0 : 1; save(); AUD.unlock(); SET(); snd(); if (S.mus) AUD.music(mode === 'home' ? 'menu' : 'play'); }; snd();
}
window.ED = { get sim() { return sim; }, get S() { return S; }, get cur() { return cur; }, get lock() { return lock; }, open, drop, home, set aim(v) { aim = v; } };
boot().catch(e => { console.error(e); $('#load').innerHTML = '<p style="color:#fff;font-size:20px;padding:30px;text-align:center">This game needs a browser with WebGL 2.<br>Please update your browser and try again.</p>'; });
})();

/* =====================================================================
   AI 멍충이 박물관 — 배포판 앱
   ---------------------------------------------------------------------
   듀얼 모드
     · config.js 의 SUPABASE_URL / SUPABASE_ANON_KEY 가 비어 있으면  → 로컬 데모 모드(localStorage)
     · 값이 채워져 있으면                                            → Supabase 연동(온라인 모드)
   의존성 없음: Supabase는 라이브러리 없이 순수 fetch 로 REST(PostgREST)·Storage 를 호출합니다.
   ===================================================================== */
(function () {
'use strict';

/* ────────────────────────────── 0. 설정 / 모드 ────────────────────────────── */
const RAW = window.MFM_CONFIG || {};
const CONFIG = {
  SUPABASE_URL: String(RAW.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
  SUPABASE_ANON_KEY: String(RAW.SUPABASE_ANON_KEY || '').trim(),
  SITE_URL: String(RAW.SITE_URL || '').trim().replace(/\/+$/, '')
};
const FORCE_DEMO = new URLSearchParams(location.search).get('demo') === '1';
const CLOUD_READY = /^https?:\/\//i.test(CONFIG.SUPABASE_URL) && CONFIG.SUPABASE_ANON_KEY.length > 20;
const MODE = (CLOUD_READY && !FORCE_DEMO) ? 'cloud' : 'demo';
const API_BASE = CONFIG.SUPABASE_URL;

/* ────────────────────────────── 1. 상수 ────────────────────────────── */
const CATS = {
  all:     { label:'전체',        emoji:'🗂', color:'#f6f3ea' },
  finger:  { label:'손가락 빌런',  emoji:'🖐', color:'#ff5c8a' },
  physics: { label:'물리법칙 파괴',emoji:'🕳', color:'#ffbe4d' },
  prompt:  { label:'프롬프트 오해',emoji:'🙃', color:'#8b6cff' },
  video:   { label:'영상 붕괴',    emoji:'📼', color:'#4fd8c8' }
};
/* 업로드 제한 — 사진 10MB, 영상 30MB (Supabase Storage 버킷 설정과 동일하게 유지) */
const MAX_IMAGE_UPLOAD = 10 * 1024 * 1024;
const MAX_VIDEO_UPLOAD = 30 * 1024 * 1024;
const DEMO_MAX_IMAGE = 2 * 1024 * 1024;   // 데모 모드는 localStorage 용량 때문에 작게
const DEMO_MAX_VIDEO = 3 * 1024 * 1024;
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif'];
const VIDEO_EXT = ['mp4', 'webm', 'mov', 'm4v', 'ogv'];
const MIME_BY_EXT = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', m4v: 'video/x-m4v', ogv: 'video/ogg'
};
const LS = {
  demo:   'mfm.deploy.v1',      // {posts:[], rx:{}}
  votes:  'mfm.myvotes.v1',     // {exhibitId: 'mel'|'rip'}
  nick:   'mfm.nick.v1',
  voter:  'mfm.voter.v1',
  owners: 'mfm.owners.v1',      // {exhibitId: ownerTokenHash}
  nickSeq:'mfm.nickseq.v1'
};

/* ────────────────────────────── 2. 시드 데이터 ──────────────────────────────
   Supabase 를 아직 연결하지 않았을 때(데모 모드) 보이는 전시물.
   supabase-schema.sql 하단의 seed.sql 과 같은 내용입니다. */
const SEED_RAW = [
  {
    id:'ex-004', title:'유리 딸기, 손가락 칼날 에디션',
    category:'finger', model:'Google Flow', model_ver:'Omni 1.2 Flash',
    author:'@크레딧장례지도사', agoMin:18, image_url:'assets/glass-strawberry.jpg',
    lament:'손으로 꽉 잡으라고 했더니, 칼이 손가락한테 먼저 인사하러 갑니다.',
    prompt:'Macro close-up, 9:16 vertical. A hand firmly holds a translucent crystal glass strawberry on a walnut cutting board, a sharp chef’s knife slices it three times in quick succession, sparkling glass interior, warm side light, ASMR sounds, photorealistic, 4s.',
    symptoms:['칼날–손가락 간격 0.3cm','안전불감증','ASMR만 훌륭함'],
    mel_count:412, rip_count:388,
    prescriptions:[
      { author:'@프롬프트응급구조대', likes:214, adopted:true, agoMin:14,
        note:'손과 칼의 위치를 문장이 아니라 ‘좌표’로 박아야 합니다. hold만 있으면 AI는 손가락을 과일의 일부로 착각해요.',
        diff:[
          { t:'keep', s:'Macro close-up, 9:16 vertical, walnut cutting board, warm side light, ASMR' },
          { t:'del',  s:'A hand firmly holds a translucent glass strawberry, a chef’s knife slices it three times' },
          { t:'add',  s:'The LEFT hand grips ONLY the green stem at the far-left edge. The chef’s knife enters from the RIGHT and cuts the far-right tip 3 times. A visible gap of bare glass always stays between the blade and the fingers. Fingers stay behind the strawberry, never in the cut path.' }
        ],
        after_prompt:'Macro close-up, 9:16 vertical, walnut cutting board, warm side light, ASMR.\nThe LEFT hand grips ONLY the green stem at the far-left edge. The chef’s knife enters from the RIGHT and cuts the far-right tip 3 times. A visible gap of bare glass always stays between the blade and the fingers. Fingers stay behind the strawberry, never in the cut path.\nNegative: knife near fingers, finger contact, blade over hand, fingers in the cut path.' },
      { author:'@손가락감별사', likes:58, agoMin:11,
        note:'네거티브를 아예 안 쓰셨네요. 이 한 줄만 붙여도 손 관련 사고가 절반으로 줄어듭니다.',
        diff:[{ t:'add', s:'Negative: knife near fingers, finger contact, fingers in foreground, blade over hand' }],
        after_prompt:'(원본 프롬프트 유지) + Negative: knife near fingers, finger contact, fingers in foreground, blade over hand' },
      { author:'@크레딧소각로', likes:41, agoMin:7,
        note:'가장 확실한 처방은 손을 빼는 겁니다. 손이 없으면 손가락도 안 잘립니다. ASMR은 소리로 버티세요.',
        diff:[
          { t:'del', s:'A hand firmly holds a glass strawberry' },
          { t:'add', s:'No hands. The strawberry rests alone on the board; the knife enters from the top-right frame edge.' }
        ],
        after_prompt:'Macro close-up, 9:16 vertical, walnut cutting board. No hands. The glass strawberry rests alone on the board; the knife enters from the top-right frame edge and makes three clean cuts. Warm side light, ASMR.' }
    ]
  },
  {
    id:'ex-003', title:'공중부양 왁스 파편 (중력 미적용)',
    category:'physics', model:'Google Flow', model_ver:'Omni 1.2 Flash',
    author:'@왁뿌볼학예사', agoMin:60, image_url:'assets/wax-shards.jpg',
    lament:'빠직하고 깨진 조각들이 중력을 거부하고 공중에 전시 중입니다. 관람료라도 받아야 하나.',
    prompt:'Top-down macro shot, 9:16. Two hands crush a glossy pastel-green wax-coated squishy ball on a matte cream table. The hard wax shell shatters into angular shards revealing a soft clay core. Explosive, dramatic, high detail, 4s.',
    symptoms:['파편 체공 3초','폭발 연출 과다','손가락은 멀쩡'],
    mel_count:367, rip_count:421,
    prescriptions:[
      { author:'@중력반장', likes:176, adopted:true, agoMin:52,
        note:'shatter와 explosive를 같이 쓰면 모델이 ‘폭발’로 읽고 파편을 공중에 붙여놓습니다. 중력을 동사로 써 주세요.',
        diff:[
          { t:'keep', s:'Top-down macro shot, 9:16, matte cream table, 4s' },
          { t:'del',  s:'The hard wax shell shatters into angular shards. Explosive, dramatic' },
          { t:'add',  s:'The wax shell cracks and every shard falls straight DOWN onto the table. Shards are motion-blurred while falling and rest flat on the tabletop before the clip ends. No floating debris, no explosion, no sparks.' }
        ],
        after_prompt:'Top-down macro shot, 9:16, matte cream table, 4s. Two hands crush a glossy pastel-green wax-coated squishy ball. The wax shell cracks and every shard falls straight DOWN onto the table. Shards are motion-blurred while falling and rest flat on the tabletop before the clip ends. No floating debris, no explosion, no sparks.' },
      { author:'@48프레임', likes:63, agoMin:40,
        note:'프롬프트보다 프레임레이트가 먼저입니다. 48fps로 뽑아 24fps로 줄이면 체공 시간이 물리적으로 절반이 됩니다.',
        diff:[{ t:'add', s:'Shot at 48fps, played back at 24fps for instant, weighty gravity.' }],
        after_prompt:'(원본 유지) + Shot at 48fps, played back at 24fps for instant, weighty gravity.' },
      { author:'@왁스수집가', likes:88, agoMin:22,
        note:'조각이 떨어지는 0.4초 컷을 따로 한 번 더 뽑아 마지막에 붙이세요. 편집이 프롬프트를 이기는 경우입니다.', diff:[] }
    ]
  },
  {
    id:'ex-005', title:'반으로 자른 딸기, 꼭지가 두 개',
    category:'physics', model:'Google Flow', model_ver:'Omni 1.2 Flash',
    author:'@유리과일감정사', agoMin:180, image_url:'assets/glass-fruit-split.jpg',
    lament:'반으로 자른 딸기 두 쪽에 꼭지가 각각 자랐습니다. 이제 유리 딸리는 스스로 번식합니다.',
    prompt:'A crystal glass strawberry is cut cleanly in half on a walnut board, both halves showing sparkling translucent interiors, macro, 9:16, photorealistic.',
    symptoms:['개체 복제','꼭지 2개','질감은 완벽'],
    mel_count:208, rip_count:141,
    prescriptions:[
      { author:'@식물학자', likes:132, adopted:true, agoMin:150,
        note:'half를 ‘one half + the other half’로 나눠 쓰고, 꼭지의 소유권을 명시해야 합니다. AI는 대칭을 만들려는 습성이 있어요.',
        diff:[
          { t:'keep', s:'A crystal glass strawberry is cut cleanly in half on a walnut board, macro, 9:16' },
          { t:'del',  s:'both halves showing sparkling translucent interiors' },
          { t:'add',  s:'Exactly ONE green calyx in the entire frame: it stays on the left half. The right half is a bare cut face with no stem and no leaves. Two halves of the SAME single strawberry.' }
        ],
        after_prompt:'A crystal glass strawberry is cut cleanly in half on a walnut board, macro, 9:16. Exactly ONE green calyx in the entire frame: it stays on the left half. The right half is a bare cut face with no stem and no leaves. Two halves of the SAME single strawberry.' },
      { author:'@유리공예가', likes:44, agoMin:96,
        note:'질감은 완벽한데 개체수가 문제네요. 문장 맨 앞에 a single strawberry를 한 번 더 반복하면 복제가 줄어듭니다.',
        diff:[{ t:'add', s:'a single strawberry — only one fruit exists in this scene.' }],
        after_prompt:'a single strawberry — only one fruit exists in this scene. + (원본 유지)' }
    ]
  },
  {
    id:'ex-002', title:'88건반, 11손가락 피아니스트',
    category:'finger', model:'Midjourney', model_ver:'v7 · --ar 4:5',
    author:'@88건반11손가락', agoMin:300, image_url:null, art_key:'pianist',
    lament:'88건반에 손가락이 11개. 이건 피아니스트가 아니라 피아니스트 합주입니다.',
    prompt:'Concert pianist hands mid-arpeggio on a grand piano, dramatic stage spotlight, hyper-detailed skin, shallow depth of field --ar 4:5 --v 7',
    symptoms:['손가락 11개','왼손에 엄지 2개','조명은 명작'],
    mel_count:512, rip_count:236,
    prescriptions:[
      { author:'@손가락회계사', likes:301, adopted:true, agoMin:260,
        note:'fast arpeggio가 손가락을 복제합니다. 동작을 멈추고, 손가락 수를 세어 주세요. 숫자를 쓰면 모델이 숫자를 셉니다.',
        diff:[
          { t:'keep', s:'grand piano, dramatic stage spotlight, --ar 4:5 --v 7' },
          { t:'del',  s:'hands mid-arpeggio, hyper-detailed skin' },
          { t:'add',  s:'both hands resting still on the keys, exactly five fingers per hand, thumbs on the inside, hands cropped at the wrist, --style raw --s 50' }
        ],
        after_prompt:'Concert pianist hands resting still on the keys of a grand piano, exactly five fingers per hand, thumbs on the inside, hands cropped at the wrist, dramatic stage spotlight, shallow depth of field --ar 4:5 --v 7 --style raw --s 50' },
      { author:'@MJ장인', likes:77, agoMin:190,
        note:'--s 50, --style raw로 낮추면 손이 안정됩니다. 화려함은 조명 프롬프트로 채우세요. 스타일라이즈가 높으면 손가락이 ‘장식’이 됩니다.',
        diff:[{ t:'add', s:'--style raw --s 50' }],
        after_prompt:'(원본 유지) --style raw --s 50' }
    ]
  },
  {
    id:'ex-006', title:'사람 많은 카페에서 사람이 증발함',
    category:'prompt', model:'Kling', model_ver:'2.5 · 5s',
    author:'@빈의자연구회', agoMin:1440, image_url:null, art_key:'cafe',
    lament:'‘사람 많은 카페’에 사람을 지워달라고 했더니, 사람이라는 개념 자체를 삭제했습니다.',
    prompt:'A cozy busy cafe with no people, warm afternoon sunlight, many tables with coffee cups, cinematic, 5s.',
    symptoms:['인간 개념 삭제','커피만 김 오름','의자는 12개'],
    mel_count:296, rip_count:33,
    prescriptions:[
      { author:'@카페사장', likes:158, adopted:true, agoMin:1400,
        note:'busy와 no people은 서로를 취소합니다. 사람 대신 ‘사람의 흔적’을 남기세요. 모델은 빈 공간을 못 견뎌요.',
        diff:[
          { t:'keep', s:'warm afternoon sunlight, cinematic, 5s' },
          { t:'del',  s:'A cozy busy cafe with no people' },
          { t:'add',  s:'A full cafe where every table is taken — steaming cups, bags on chairs, a jacket over a seat, half-eaten cake, a coat rack full of coats. The people are just outside the frame.' }
        ],
        after_prompt:'A full cafe where every table is taken — steaming cups, bags on chairs, a jacket over a seat, half-eaten cake, a coat rack full of coats. The people are just outside the frame. Warm afternoon sunlight, cinematic, 5s.' },
      { author:'@프롬프트번역가', likes:39, agoMin:1300,
        note:'한국어로 쓰면 더 심해집니다. ‘사람 많은’이 ‘많은 사람’으로 번역되면서 빈도 지시어가 사라져요. 영어로 인원수를 쓰세요.',
        diff:[{ t:'add', s:'about 20 customers visible, none of them facing the camera.' }],
        after_prompt:'(원본 유지) + about 20 customers visible, none of them facing the camera.' }
    ]
  },
  {
    id:'ex-001', title:'춤추는 고양이, 2.9초에 젤리가 되다',
    category:'video', model:'Runway', model_ver:'Gen-4 · 3s',
    author:'@고양이물리학', agoMin:2880, image_url:null, art_key:'cat',
    lament:'춤추는 고양이가 2.9초에 젤리가 되어 카펫으로 흘러내립니다. 물리 엔진이 아니라 슬라임 엔진이네요.',
    prompt:'A fluffy cat dancing on a living room rug, 3 seconds, smooth camera push-in, cinematic.',
    symptoms:['형태 붕괴 2.9s','털이 액체화','카메라 무빙'],
    mel_count:341, rip_count:470,
    prescriptions:[
      { author:'@최종프레임', likes:121, adopted:true, agoMin:2800,
        note:'카메라 무브가 형태 붕괴를 부릅니다. 고정 컷으로 바꾸고, 형태 유지를 문장으로 못 박으세요.',
        diff:[
          { t:'keep', s:'A fluffy cat dancing on a living room rug, 3 seconds, cinematic' },
          { t:'del',  s:'smooth camera push-in' },
          { t:'add',  s:'Locked-off static camera, no zoom, no dolly. The cat’s silhouette stays identical in every frame; fur remains solid and opaque; four legs always visible.' }
        ],
        after_prompt:'A fluffy cat dancing on a living room rug, 3 seconds, cinematic. Locked-off static camera, no zoom, no dolly. The cat’s silhouette stays identical in every frame; fur remains solid and opaque; four legs always visible.' },
      { author:'@프레임수집가', likes:66, agoMin:2700,
        note:'image-to-video로 마지막 프레임을 미리 넣어두면 형태가 붙잡힙니다. 텍스트→영상보다 이미지→영상이 형태에 강해요.', diff:[] }
    ]
  }
];

function buildSeed() {
  const now = Date.now();
  return SEED_RAW.map(s => ({
    id: s.id, title: s.title, category: s.category, model: s.model, model_ver: s.model_ver || '',
    author: s.author, prompt: s.prompt, lament: s.lament, symptoms: (s.symptoms || []).slice(),
    image_url: s.image_url || null, art_key: s.art_key || null,
    mel_count: s.mel_count || 0, rip_count: s.rip_count || 0,
    created_at: new Date(now - (s.agoMin || 0) * 60000).toISOString(),
    prescriptions: (s.prescriptions || []).map((r, i) => ({
      id: s.id + '-rx' + i, exhibit_id: s.id, author: r.author, note: r.note,
      after_prompt: r.after_prompt || '', diff: r.diff || [], adopted: !!r.adopted,
      likes: r.likes || 0,
      created_at: new Date(now - (r.agoMin != null ? r.agoMin : (s.agoMin || 0) + 1) * 60000).toISOString()
    }))
  }));
}

/* ────────────────────────────── 3. 유틸 ────────────────────────────── */
const $  = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const nf = n => (n || 0) >= 10000 ? ((n || 0) / 1000).toFixed(1).replace('.0', '') + 'k' : String(n || 0);
const catOf = id => CATS[id] || CATS.all;
const rnd = (len) => {
  const a = new Uint8Array(len);
  (window.crypto || window.msCrypto).getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
};
function safeLS(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }
const store = {
  get(k, d) { return safeLS(() => { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; }, d); },
  set(k, v) { safeLS(() => localStorage.setItem(k, JSON.stringify(v))); }
};

function toast(msg, pink) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('toast--pink', !!pink);
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 2600);
}
function showBanner(msg) {
  const b = $('#banner');
  $('#bannerMsg').innerHTML = msg;
  b.hidden = false;
}
function hideBanner() { $('#banner').hidden = true; }

function agoText(iso) {
  const t = new Date(iso).getTime();
  if (!t) return '';
  const m = Math.max(0, Math.floor((Date.now() - t) / 60000));
  if (m < 1) return '방금 전';
  if (m < 60) return m + '분 전';
  const h = Math.floor(m / 60);
  if (h < 24) return h + '시간 전';
  if (h < 48) return '어제';
  const d = Math.floor(h / 24);
  if (d < 30) return d + '일 전';
  return new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
}
function copyText(text, btn) {
  const done = () => {
    toast('복사했습니다 — 붙여넣고 바로 써보세요 📋');
    if (btn) {
      btn.classList.add('done');
      const old = btn.textContent;
      btn.textContent = '✓ 복사됨';
      setTimeout(() => { btn.classList.remove('done'); btn.textContent = old; }, 1600);
    }
  };
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
  } else { fallbackCopy(text, done); }
}
function fallbackCopy(text, done) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-1000px;left:-1000px;opacity:0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); done(); }
  catch (e) { toast('복사가 막혔어요. 직접 선택해 주세요.', true); }
  document.body.removeChild(ta);
}

/* ────────────────────────────── 4. 신원 (닉네임 · 투표자 · 소유 토큰) ────────────────────────────── */
const ADJ = ['졸린','새벽3시의','크레딧없는','커피식은','렌더대기중인','픽셀뭉개진','환각에빠진','중력무시하는','88건반','손가락센'];
const NOUN = ['크레딧장례지도사','프롬프트응급구조대','손가락감별사','중력반장','빈의자연구회','렌더링노동자','프롬프트번역가','왁스수집가','카페사장','관람객','학예사','큐레이터','물리엔진','실패수집가','최종프레임'];
function randomNick() {
  return '익명의 ' + NOUN[Math.floor(Math.random() * NOUN.length)];
}
let NICK = store.get(LS.nick, '');
if (!NICK) { NICK = randomNick(); store.set(LS.nick, NICK); }

const VOTER_ID = (function () {
  let v = store.get(LS.voter, '');
  if (!v) { v = 'v-' + rnd(12); store.set(LS.voter, v); }
  return v;
})();

const myVotes = () => store.get(LS.votes, {});
const setMyVotes = v => store.set(LS.votes, v);
const owners = () => store.get(LS.owners, {});
const setOwners = v => store.set(LS.owners, v);

async function sha256Hex(str) {
  if (window.crypto && crypto.subtle && crypto.subtle.digest) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  }
  // crypto.subtle 이 없는 환경(비보안 컨텍스트)용 대체 해시 — 같은 브라우저 안에서만 일관되면 됩니다.
  let h1 = 0x811c9dc5, h2 = 0x1000193;
  for (let i = 0; i < str.length; i++) {
    h1 = (h1 ^ str.charCodeAt(i)) * 0x01000193 >>> 0;
    h2 = ((h2 << 5) + h2 + str.charCodeAt(i)) >>> 0;
  }
  return 'fb' + h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

/* ────────────────────────────── 5. API — Supabase(순수 fetch) ────────────────────────────── */
function restPath(path) { return API_BASE + '/rest/v1/' + path; }

async function rest(path, opts) {
  opts = opts || {};
  const headers = Object.assign({
    'apikey': CONFIG.SUPABASE_ANON_KEY,
    'Authorization': 'Bearer ' + CONFIG.SUPABASE_ANON_KEY,
    'Accept': 'application/json'
  }, opts.headers || {});
  if (opts.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(restPath(path), Object.assign({}, opts, { headers }));
  } catch (e) {
    throw new Error('네트워크 오류 — Supabase 주소를 확인해 주세요');
  }
  if (!res.ok) {
    let detail = '';
    try { const j = await res.json(); detail = j.message || j.hint || j.details || ''; } catch (e) {}
    const err = new Error((detail || ('HTTP ' + res.status)) + ' (' + res.status + ')');
    err.status = res.status;
    throw err;
  }
  if (res.status === 204) return null;
  const txt = await res.text();
  return txt ? JSON.parse(txt) : null;
}

function normalizeRx(r) {
  return {
    id: r.id, exhibit_id: r.exhibit_id, author: r.author || '익명',
    note: r.note || '', after_prompt: r.after_prompt || '',
    diff: Array.isArray(r.diff) ? r.diff : [],
    adopted: !!r.adopted, likes: r.likes || 0,
    created_at: r.created_at || new Date().toISOString()
  };
}
function normalizeExhibit(e) {
  return {
    id: e.id, title: e.title, category: e.category, model: e.model || '', model_ver: e.model_ver || '',
    author: e.author || '익명', prompt: e.prompt || '', lament: e.lament || '',
    symptoms: Array.isArray(e.symptoms) ? e.symptoms : [],
    image_url: e.image_url || null, art_key: e.art_key || null,
    mel_count: e.mel_count || 0, rip_count: e.rip_count || 0,
    created_at: e.created_at || new Date().toISOString(),
    prescriptions: (e.prescriptions || []).map(normalizeRx)
      .sort((a, b) => (b.adopted - a.adopted) || (new Date(a.created_at) - new Date(b.created_at)))
  };
}

const CloudApi = {
  async list() {
    const rows = await rest('exhibits?select=*,prescriptions(*)&status=eq.live&order=created_at.desc&limit=300');
    return (rows || []).map(normalizeExhibit).sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  },
  async upload(file) {
    const rawExt = extOf(file.name);
    const ext = (IMAGE_EXT.indexOf(rawExt) > -1 || VIDEO_EXT.indexOf(rawExt) > -1)
      ? rawExt : (isVideoFile(file) ? 'mp4' : 'jpg');
    const path = VOTER_ID + '/' + Date.now().toString(36) + '-' + rnd(4) + '.' + ext;
    const url = API_BASE + '/storage/v1/object/exhibits/' + path.split('/').map(encodeURIComponent).join('/');
    // 아이폰 .MOV 처럼 file.type 이 비어 있는 경우 확장자로 Content-Type 을 정합니다.
    const contentType = file.type || MIME_BY_EXT[ext] || 'application/octet-stream';
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'apikey': CONFIG.SUPABASE_ANON_KEY,
        'Authorization': 'Bearer ' + CONFIG.SUPABASE_ANON_KEY,
        'Content-Type': contentType,
        'x-upsert': 'false'
      },
      body: file
    });
    if (!res.ok) {
      let m = '';
      try { const j = await res.json(); m = j.message || j.error || ''; } catch (e) {}
      throw new Error('파일 업로드 실패 ' + (m || ('HTTP ' + res.status)));
    }
    return API_BASE + '/storage/v1/object/public/exhibits/' + path;
  },
  async create(data, file) {
    let image_url = null;
    if (file) image_url = await this.upload(file);
    const token = rnd(16);
    const tokenHash = await sha256Hex(token + '|' + VOTER_ID);
    const body = [{
      title: data.title, category: data.category, model: data.model, model_ver: data.model_ver,
      author: data.author, prompt: data.prompt, lament: data.lament,
      symptoms: data.symptoms || [], image_url: image_url, art_key: image_url ? null : 'evidence',
      owner_token_hash: tokenHash
    }];
    const rows = await rest('exhibits?select=*', {
      method: 'POST',
      headers: { 'Prefer': 'return=representation' },
      body: JSON.stringify(body)
    });
    if (!rows || !rows[0]) throw new Error('게시물 등록에 실패했습니다');
    const it = normalizeExhibit(rows[0]);
    const ow = owners(); ow[it.id] = tokenHash; setOwners(ow);
    return it;
  },
  async vote(id, kind) {
    const rows = await rest('rpc/toggle_vote', {
      method: 'POST',
      body: JSON.stringify({ p_exhibit_id: id, p_voter_id: VOTER_ID, p_kind: kind })
    });
    const r = Array.isArray(rows) ? rows[0] : rows;
    if (!r) return null;
    return { mel: r.o_mel, rip: r.o_rip, kind: r.o_kind || null };
  },
  async prescribe(exhibitId, data) {
    const rows = await rest('prescriptions?select=*', {
      method: 'POST',
      headers: { 'Prefer': 'return=representation' },
      body: JSON.stringify([{
        exhibit_id: exhibitId, author: data.author, note: data.note,
        after_prompt: data.after_prompt || '', diff: []
      }])
    });
    if (!rows || !rows[0]) throw new Error('처방전 등록에 실패했습니다');
    return normalizeRx(rows[0]);
  },
  async adopt(prescriptionId, tokenHash) {
    const out = await rest('rpc/adopt_prescription', {
      method: 'POST',
      body: JSON.stringify({ p_prescription_id: prescriptionId, p_owner_token_hash: tokenHash })
    });
    return out === true || out === 'true';
  }
};

/* ────────────────────────────── 6. API — 로컬 데모 ────────────────────────────── */
const LocalApi = {
  async list() {
    const s = store.get(LS.demo, { posts: [], rx: {}, adopt: {} });
    const items = buildSeed();
    const mine = myVotes();
    s.posts.forEach(p => items.push(normalizeExhibit(Object.assign({}, p, { prescriptions: (s.rx[p.id] || []) }))));
    items.forEach(it => {
      const extra = s.rx[it.id];
      if (extra && it.prescriptions) {
        it.prescriptions = it.prescriptions.concat(extra.map(normalizeRx));
      }
      if (s.adopt && s.adopt[it.id]) {
        it.prescriptions.forEach(r => { r.adopted = (r.id === s.adopt[it.id]); });
      }
      const k = mine[it.id];
      if (k === 'mel') it.mel_count += 1;
      if (k === 'rip') it.rip_count += 1;
    });
    return items;
  },
  async create(data, file) {
    const s = store.get(LS.demo, { posts: [], rx: {}, adopt: {} });
    const id = 'my-' + Date.now().toString(36);
    let image_url = null;
    if (file) image_url = await new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(fr.result);
      fr.onerror = () => reject(new Error('이미지를 읽지 못했습니다'));
      fr.readAsDataURL(file);
    });
    const post = {
      id: id, title: data.title, category: data.category, model: data.model, model_ver: data.model_ver,
      author: data.author, prompt: data.prompt, lament: data.lament,
      symptoms: data.symptoms || [], image_url: image_url, art_key: image_url ? null : 'evidence',
      mel_count: 0, rip_count: 0, created_at: new Date().toISOString(), prescriptions: []
    };
    s.posts.unshift(post);
    store.set(LS.demo, s);
    const token = rnd(16);
    const ow = owners(); ow[id] = await sha256Hex(token + '|' + VOTER_ID); setOwners(ow);
    return normalizeExhibit(post);
  },
  async vote(id, kind) {
    const mine = myVotes();
    const prev = mine[id] || null;
    const it = ITEMS.find(x => x.id === id);
    if (prev === kind) delete mine[id]; else mine[id] = kind;
    setMyVotes(mine);
    if (it) {
      if (prev === 'mel') it.mel_count = Math.max(0, it.mel_count - 1);
      if (prev === 'rip') it.rip_count = Math.max(0, it.rip_count - 1);
      if (mine[id] === 'mel') it.mel_count += 1;
      if (mine[id] === 'rip') it.rip_count += 1;
    }
    return { mel: it ? it.mel_count : 0, rip: it ? it.rip_count : 0, kind: mine[id] || null };
  },
  async prescribe(exhibitId, data) {
    const s = store.get(LS.demo, { posts: [], rx: {}, adopt: {} });
    const rx = {
      id: 'rx-' + Date.now().toString(36), exhibit_id: exhibitId, author: data.author,
      note: data.note, after_prompt: data.after_prompt || '', diff: [], adopted: false, likes: 0,
      created_at: new Date().toISOString()
    };
    (s.rx[exhibitId] = s.rx[exhibitId] || []).push(rx);
    store.set(LS.demo, s);
    const it = ITEMS.find(x => x.id === exhibitId);
    if (it) it.prescriptions.push(normalizeRx(rx));
    return normalizeRx(rx);
  },
  async adopt(prescriptionId, tokenHash) {
    const ow = owners();
    const it = ITEMS.find(x => x.prescriptions.some(r => r.id === prescriptionId));
    if (!it || ow[it.id] !== tokenHash) return false;
    it.prescriptions.forEach(r => { r.adopted = (r.id === prescriptionId); });
    // 채택 결과를 저장소에도 반영(다음 방문에도 유지)
    const s = store.get(LS.demo, { posts: [], rx: {}, adopt: {} });
    s.adopt = s.adopt || {};
    s.adopt[it.id] = prescriptionId;
    store.set(LS.demo, s);
    return true;
  }
};

const Api = (MODE === 'cloud') ? CloudApi : LocalApi;

/* ────────────────────────────── 7. 상태 ────────────────────────────── */
let ITEMS = [];
const state = { view: 'feed', cat: 'all', sort: 'hot', q: '', addCat: 'finger', loading: false };

const byId = id => ITEMS.find(i => i.id === id);
function scoreOf(it) {
  const rx = it.prescriptions.length;
  const adopt = it.prescriptions.filter(r => r.adopted).length;
  const ageMin = (Date.now() - new Date(it.created_at).getTime()) / 60000;
  const freshness = Math.max(0.55, 1 - ageMin / (60 * 24 * 14));
  return (it.mel_count * 3 + it.rip_count * 2 + rx * 6 + adopt * 10) * freshness;
}

/* ────────────────────────────── 8. SVG 증거물 일러스트 ────────────────────────────── */
function posterWrap(inner) {
  return '<svg viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="AI 생성 실패작 일러스트">' + inner + '</svg>';
}
function finger(x, y, w, h, r, fill) {
  return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="' + (w / 2) + '" fill="' + fill + '"/>';
}
function artPianist() {
  let keys = '';
  const n = 11, kw = 400 / n;
  for (let i = 0; i < n; i++) keys += '<rect x="' + (i * kw + 1) + '" y="392" width="' + (kw - 2) + '" height="56" rx="2" fill="#efe9dc"/>';
  for (let i = 0; i < n - 1; i += 1) { if (i % 7 === 2 || i % 7 === 6) continue; keys += '<rect x="' + (i * kw + kw * 0.62) + '" y="392" width="' + (kw * 0.5) + '" height="34" rx="2" fill="#14111b"/>'; }
  const hand = (cx, cy, count, extra) => {
    let s = '<g>';
    s += '<ellipse cx="' + cx + '" cy="' + (cy + 26) + '" rx="34" ry="30" fill="#f0d2b4"/>';
    for (let i = 0; i < count; i++) {
      const a = -34 + i * (68 / (count - 1));
      const isExtra = extra && i === count - 1;
      s += '<g transform="translate(' + cx + ',' + cy + ') rotate(' + a + ')">';
      s += finger(-6, -66, 12, 70, 6, isExtra ? '#ff8fae' : '#f0d2b4');
      s += '<rect x="-6" y="-66" width="12" height="18" rx="6" fill="' + (isExtra ? '#ff6e95' : '#e3c0a1') + '"/>';
      s += '</g>';
    }
    s += '</g>';
    return s;
  };
  return posterWrap(`
    <defs>
      <radialGradient id="pg" cx="50%" cy="18%" r="72%">
        <stop offset="0" stop-color="#3b2f52"/><stop offset="60%" stop-color="#171320"/><stop offset="100%" stop-color="#0a0910"/>
      </radialGradient>
    </defs>
    <rect width="400" height="500" fill="url(#pg)"/>
    <ellipse cx="200" cy="120" rx="130" ry="90" fill="#c9a7ff" opacity=".10"/>
    <g opacity=".18" stroke="#c9a7ff" stroke-width=".6">
      ${Array.from({ length: 9 }, (_, i) => '<line x1="0" y1="' + (i * 56 + 20) + '" x2="400" y2="' + (i * 56 + 20) + '" opacity=".25"/>').join('')}
    </g>
    <text x="28" y="78" font-family="Helvetica,Arial,sans-serif" font-weight="900" font-size="46" letter-spacing="-2" fill="#f6f3ea">88<tspan font-size="26"> KEYS</tspan></text>
    <text x="28" y="120" font-family="Helvetica,Arial,sans-serif" font-weight="900" font-size="46" letter-spacing="-2" fill="#ff5c8a">11<tspan font-size="26"> FINGERS</tspan></text>
    <text x="28" y="148" font-family="ui-monospace,monospace" font-size="9.5" letter-spacing="1.4" fill="#8f89a0">MIDJOURNEY v7 · --ar 4:5</text>
    <rect x="0" y="386" width="400" height="70" fill="#0d0b12"/>
    ${keys}
    <rect x="0" y="386" width="400" height="4" fill="#2a2436"/>
    ${hand(120, 330, 6, true)}
    ${hand(258, 318, 5, false)}
    <circle cx="196" cy="286" r="34" fill="none" stroke="#ff5c8a" stroke-width="2" stroke-dasharray="4 4"/>
    <text x="238" y="268" font-family="ui-monospace,monospace" font-size="9" fill="#ff8fae">+1 EXTRA</text>
    <text x="372" y="482" font-family="ui-monospace,monospace" font-size="9" letter-spacing="2" fill="#6d6780" text-anchor="end">SPOTLIGHT · STAGE · 2026</text>
  `);
}
function artCafe() {
  return posterWrap(`
    <defs>
      <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffca7a"/><stop offset="52%" stop-color="#e0975b"/><stop offset="100%" stop-color="#8c5433"/>
      </linearGradient>
      <linearGradient id="win" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff3d0"/><stop offset="100%" stop-color="#ffd58a"/>
      </linearGradient>
    </defs>
    <rect width="400" height="500" fill="url(#cg)"/>
    <rect x="34" y="54" width="150" height="196" rx="6" fill="url(#win)" opacity=".92"/>
    <rect x="34" y="54" width="150" height="196" rx="6" fill="none" stroke="#8c5433" stroke-width="5"/>
    <line x1="109" y1="54" x2="109" y2="250" stroke="#8c5433" stroke-width="4"/>
    <line x1="34" y1="152" x2="184" y2="152" stroke="#8c5433" stroke-width="4"/>
    <g opacity=".28">
      <path d="M34 250 L184 250 L300 420 L0 420 Z" fill="#5c351f"/>
      <line x1="60" y1="250" x2="30" y2="420" stroke="#4a2b18" stroke-width="2"/>
      <line x1="110" y1="250" x2="120" y2="420" stroke="#4a2b18" stroke-width="2"/>
      <line x1="160" y1="250" x2="230" y2="420" stroke="#4a2b18" stroke-width="2"/>
    </g>
    <g stroke="#5c351f" stroke-width="2.6" fill="none" opacity=".85">
      <rect x="214" y="300" width="120" height="10" rx="4" fill="#6b3f24" stroke="none"/>
      <line x1="228" y1="310" x2="222" y2="404"/><line x1="320" y1="310" x2="326" y2="404"/>
      <path d="M288 302 v-26 h26 v26" fill="#f3e3c8" fill-opacity=".12"/>
    </g>
    <g>
      <ellipse cx="274" cy="296" rx="24" ry="7" fill="#3d2313" opacity=".28"/>
      <path d="M256 268 h36 l-4 26 h-28 Z" fill="#fbf3e2"/>
      <ellipse cx="274" cy="268" rx="18" ry="5.5" fill="#c98a4b"/>
      <path d="M262 258 q6 -10 0 -18" stroke="#fff" stroke-width="2" fill="none" opacity=".55"/>
      <path d="M274 254 q6 -10 0 -20" stroke="#fff" stroke-width="2" fill="none" opacity=".45"/>
      <path d="M286 258 q6 -10 0 -18" stroke="#fff" stroke-width="2" fill="none" opacity=".35"/>
    </g>
    <g stroke="#2f1a0e" stroke-width="2.4" stroke-dasharray="6 7" fill="none" opacity=".55">
      <path d="M108 300 q10 -54 34 -54 q24 0 30 54"/>
      <circle cx="142" cy="228" r="18"/>
    </g>
    <g stroke="#2f1a0e" stroke-width="2.4" stroke-dasharray="6 7" fill="none" opacity=".4">
      <path d="M44 420 q8 -40 26 -40 q18 0 24 40"/>
      <circle cx="70" cy="362" r="14"/>
    </g>
    <text x="210" y="88" font-family="ui-monospace,monospace" font-size="10.5" letter-spacing="3.4" fill="#3b1f10" opacity=".8">BUSY / NO PEOPLE</text>
    <g transform="translate(300,84) rotate(9)">
      <rect x="0" y="0" width="76" height="34" rx="4" fill="#c0392b" opacity=".92"/>
      <text x="38" y="22" text-anchor="middle" font-family="Helvetica,Arial,sans-serif" font-weight="900" font-size="15" fill="#fff5e6">손님 0명</text>
    </g>
    <text x="372" y="482" font-family="ui-monospace,monospace" font-size="9" letter-spacing="2" fill="#4a2a18" opacity=".85" text-anchor="end">KLING 2.5 · 5s · 실내</text>
  `);
}
function artCat() {
  let drips = '';
  for (let i = 0; i < 9; i++) {
    const x = 96 + i * 25, h = 40 + ((i * 37) % 70);
    drips += '<path d="M' + x + ' 300 q-6 ' + (h / 2) + ' 0 ' + h + ' q7 ' + (-h / 2) + ' 0 ' + (-h) + '" fill="#4fd8c8" opacity="' + (0.55 + (i % 3) * 0.14) + '"/>';
  }
  return posterWrap(`
    <defs>
      <radialGradient id="tg" cx="50%" cy="30%" r="75%">
        <stop offset="0" stop-color="#123b3c"/><stop offset="70%" stop-color="#0b1a1e"/><stop offset="100%" stop-color="#070d10"/>
      </radialGradient>
      <linearGradient id="melt" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e9f7f4"/><stop offset="42%" stop-color="#a8e6de"/><stop offset="100%" stop-color="#4fd8c8" stop-opacity=".25"/>
      </linearGradient>
    </defs>
    <rect width="400" height="500" fill="url(#tg)"/>
    <circle cx="332" cy="70" r="40" fill="#4fd8c8" opacity=".10"/>
    <text x="26" y="88" font-family="ui-monospace,monospace" font-size="10.5" letter-spacing="3.4" fill="#4fd8c8" opacity=".8">FRAME 072 · 2.9s</text>
    <g stroke="#4fd8c8" stroke-width="1.6" stroke-dasharray="5 6" fill="none" opacity=".55">
      <path d="M140 300 q-6 -130 60 -130 q66 0 60 130"/>
      <path d="M150 196 l-22 -34 l30 10 Z"/>
      <path d="M260 196 l22 -34 l-30 10 Z"/>
    </g>
    <path d="M140 300 q-6 -130 60 -130 q66 0 60 130 q-10 34 -30 40 q-30 6 -60 0 q-20 -6 -30 -40 Z" fill="url(#melt)"/>
    <circle cx="176" cy="188" r="5" fill="#0b1a1e"/><circle cx="226" cy="188" r="5" fill="#0b1a1e"/>
    <path d="M190 212 q12 10 24 0" stroke="#0b1a1e" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    ${drips}
    <ellipse cx="200" cy="412" rx="120" ry="16" fill="#4fd8c8" opacity=".16"/>
    <ellipse cx="200" cy="416" rx="86" ry="9" fill="#4fd8c8" opacity=".22"/>
    <text x="372" y="482" font-family="ui-monospace,monospace" font-size="9" letter-spacing="2" fill="#5c8d8c" text-anchor="end">RUNWAY GEN-4 · 3s · 형태 붕괴</text>
  `);
}
function artEvidence(item) {
  const seedStr = (item.title || '') + (item.id || '');
  let h = 0; for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  const hue = h % 360;
  const c = catOf(item.category);
  const gid = 'g' + String(item.id || 'x').replace(/[^a-z0-9]/gi, '');
  return posterWrap(`
    <defs>
      <linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="hsl(${hue},60%,16%)"/>
        <stop offset="55%" stop-color="#0d0b13"/>
        <stop offset="100%" stop-color="hsl(${(hue + 60) % 360},55%,10%)"/>
      </linearGradient>
      <filter id="blur${gid}"><feGaussianBlur stdDeviation="26"/></filter>
    </defs>
    <rect width="400" height="500" fill="url(#${gid})"/>
    <g filter="url(#blur${gid})" opacity=".55">
      <circle cx="${90 + (h % 160)}" cy="${120 + (h % 90)}" r="88" fill="${c.color}" opacity=".38"/>
      <circle cx="${260 + (h % 70)}" cy="${330 + (h % 60)}" r="110" fill="#8b6cff" opacity=".22"/>
    </g>
    <g opacity=".22" stroke="#fff" stroke-width=".5">
      ${Array.from({ length: 12 }, (_, i) => '<line x1="0" y1="' + (i * 42) + '" x2="400" y2="' + (i * 42) + '"/>').join('')}
      ${Array.from({ length: 9 }, (_, i) => '<line x1="' + (i * 46) + '" y1="0" x2="' + (i * 46) + '" y2="500"/>').join('')}
    </g>
    <text x="30" y="82" font-family="ui-monospace,monospace" font-size="10" letter-spacing="3.6" fill="${c.color}" opacity=".9">EVIDENCE · ${esc((item.model || 'AI').toUpperCase())}</text>
    <text x="200" y="292" text-anchor="middle" font-size="112" opacity=".92">${c.emoji}</text>
    <g opacity=".5">
      <rect x="0" y="188" width="400" height="3" fill="${c.color}"/>
      <rect x="0" y="300" width="400" height="1.5" fill="#fff" opacity=".35"/>
    </g>
    <text x="200" y="404" text-anchor="middle" font-family="ui-monospace,monospace" font-size="9" letter-spacing="2" fill="#cfc9dc" opacity=".62">NO IMAGE ATTACHED · 기록 보존</text>
    <text x="372" y="478" text-anchor="end" font-family="ui-monospace,monospace" font-size="8.5" letter-spacing="1.6" fill="#8f89a0">#${String(h).slice(-6)}</text>
  `);
}
function resolveImg(u) {
  if (!u) return '';
  if (/^(https?:|data:|\/\/)/i.test(u)) return u;
  if (u.charAt(0) === '/') return u;
  return './' + u.replace(/^\.\//, '');
}

/* ── 사진 / 영상 판별 ───────────────────────────────────────────────
   Storage 주소의 확장자로 판별합니다. (아이폰 .MOV 업로드 포함)
   데모 모드의 data URL 은 MIME 이 앞에 붙으므로 그것으로 판별합니다. */
function extOf(name) {
  const m = /\.([a-z0-9]{1,5})$/i.exec(String(name || '').split(/[?#]/)[0]);
  return m ? m[1].toLowerCase() : '';
}
function isVideoUrl(url) {
  const s = String(url || '');
  if (/^data:video\//i.test(s)) return true;
  if (/^data:image\//i.test(s)) return false;
  return /\.(mp4|webm|mov|m4v|ogv)([?#]|$)/i.test(s);
}
function isVideoFile(file) {
  if (!file) return false;
  if (/^video\//i.test(file.type || '')) return true;
  return !file.type && VIDEO_EXT.indexOf(extOf(file.name)) > -1;
}
function mediaKindOf(file) {
  if (!file) return null;
  const ext = extOf(file.name);
  const type = (file.type || '').toLowerCase();
  if (IMAGE_EXT.indexOf(ext) > -1 || /^image\/(png|jpe?g|webp|gif)$/.test(type)) return 'image';
  if (VIDEO_EXT.indexOf(ext) > -1 || /^video\/(mp4|webm|quicktime|x-m4v|ogg)$/.test(type)) return 'video';
  return null;
}
function uploadLimit(kind, fallbackLimit) {
  if (fallbackLimit) return fallbackLimit;
  if (MODE === 'cloud') return kind === 'video' ? MAX_VIDEO_UPLOAD : MAX_IMAGE_UPLOAD;
  return kind === 'video' ? DEMO_MAX_VIDEO : DEMO_MAX_IMAGE;
}
function limitText(kind) { return kind === 'video' ? '30MB' : '10MB'; }

function artFor(it, detail) {
  if (!it.image_url) return '';
  const src = esc(resolveImg(it.image_url));
  const label = esc(it.title) + ' — AI 실패작 결과물';
  const fallback = ' onerror="this.style.display=\'none\';var a=this.parentNode.querySelector(\'.thumb__art\');if(a){a.style.zIndex=2;a.classList.remove(\'is-fallback\');}" ';
  if (isVideoUrl(it.image_url)) {
    // 피드 카드: 소리 없이 자동 재생 / 상세: 컨트롤(소리·정지·탐색) 노출
    const attrs = detail ? 'controls autoplay loop playsinline' : 'muted loop playsinline autoplay';
    return '<video class="media__video' + (detail ? ' media__video--detail' : '') + '" src="' + src + '" '
      + attrs + ' preload="metadata"' + fallback + ' aria-label="' + label + ' (영상)"></video>';
  }
  return '<img src="' + src + '" alt="' + label + '" loading="lazy" decoding="async"'
    + ' onerror="this.style.display=\'none\';var a=this.parentNode.querySelector(\'.thumb__art\');if(a){a.style.zIndex=2;a.classList.remove(\'is-fallback\');}">';
}
function artLayer(it) {
  const inner = it.art_key === 'pianist' ? artPianist()
    : it.art_key === 'cafe' ? artCafe()
    : it.art_key === 'cat' ? artCat()
    : artEvidence(it);
  return '<div class="thumb__art ' + (it.image_url ? 'is-fallback' : '') + '">' + inner + '</div>';
}

/* ────────────────────────────── 9. 렌더 ────────────────────────────── */
function renderIdentity() {
  $('#nickLabel').textContent = NICK;
}
function updateModeUI() {
  const pill = $('#modePill'), txt = $('#modeText');
  if (MODE === 'cloud') {
    pill.classList.remove('is-demo');
    txt.textContent = '온라인 모드 · Supabase 연결됨';
    $('#verTag').textContent = 'V2.0 CLOUD';
    $('#footNote').textContent = '게시물·투표·처방전은 Supabase 서버에 저장되어 모든 방문자와 공유됩니다. 전시된 이미지·영상은 AI로 생성된 결과물이며, 실존 인물 사진은 사용하지 않았습니다.';
  } else {
    pill.classList.add('is-demo');
    txt.textContent = FORCE_DEMO && CLOUD_READY ? '데모 모드 (?demo=1)' : '데모 모드 · 이 브라우저에만 저장';
    $('#verTag').textContent = 'V2.0 DEMO';
    $('#footNote').textContent = '지금은 로컬 데모 모드입니다. 글·투표·처방전이 이 브라우저에만 저장되고 다른 사람에게는 보이지 않습니다. config.js 에 Supabase 주소와 anon 키를 넣으면 온라인으로 전환됩니다.';
  }
}
function renderStats() {
  const rx = ITEMS.reduce((a, i) => a + i.prescriptions.length, 0);
  const credits = rx * 12;
  $('#stats').innerHTML = `
    <div class="stat"><b>${ITEMS.length}</b><span>전시 중인 망작</span></div>
    <div class="stat stat--lime"><b>${rx}</b><span>커뮤니티 처방전</span></div>
    <div class="stat stat--pink"><b>${credits.toLocaleString('ko-KR')}</b><span>눈물로 환산한 크레딧</span></div>`;
}
function renderChips() {
  const counts = { all: ITEMS.length };
  ITEMS.forEach(i => counts[i.category] = (counts[i.category] || 0) + 1);
  $('#chips').innerHTML = Object.keys(CATS).map(k => `
    <button class="chip" data-cat="${k}" aria-pressed="${state.cat === k}">
      <span aria-hidden="true">${CATS[k].emoji}</span>${CATS[k].label}
      <span class="n">${counts[k] || 0}</span>
    </button>`).join('');
}
function filtered() {
  const q = state.q.trim().toLowerCase();
  let list = ITEMS.filter(i => state.cat === 'all' || i.category === state.cat);
  if (q) {
    list = list.filter(i => {
      const hay = [i.title, i.lament, i.prompt, i.model, i.model_ver, i.author, catOf(i.category).label]
        .concat(i.symptoms || []).join(' ').toLowerCase();
      return hay.indexOf(q) > -1;
    });
  }
  if (state.sort === 'newest') list = list.slice().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  else if (state.sort === 'fixed') {
    list = list.filter(i => i.prescriptions.length > 0)
      .slice().sort((a, b) => b.prescriptions.length - a.prescriptions.length || scoreOf(b) - scoreOf(a));
  } else {
    list = list.slice().sort((a, b) => scoreOf(b) - scoreOf(a));
  }
  return list;
}
function cardHTML(it, rank) {
  const rx = it.prescriptions.length;
  const adopted = it.prescriptions.some(r => r.adopted);
  const c = catOf(it.category);
  const mine = myVotes()[it.id];
  const rankBadge = rank ? `<span class="tag tag--rank ${rank === 1 ? 'is-1' : ''}">#${rank}</span>` : '';
  const newBadge = it.isNew ? '<span class="tag tag--new">NEW</span>' : '';
  return `
  <article class="card" data-id="${esc(it.id)}" tabindex="0" role="button" aria-label="${esc(it.title)} 상세 보기">
    <div class="thumb">
      ${artLayer(it)}
      ${artFor(it)}
      <div class="thumb__scan"></div><div class="thumb__fade"></div>
      <span class="tag tag--cat" style="background:${c.color}">${c.emoji} ${c.label}</span>
      ${rankBadge || newBadge}
      ${isVideoUrl(it.image_url) ? '<span class="tag tag--video">▶ 영상</span>' : ''}
      <span class="tag tag--model">${esc(it.model)}${it.model_ver ? ' · ' + esc(it.model_ver.split('·')[0].trim()) : ''}</span>
    </div>
    <div class="body">
      <h3>${esc(it.title)}</h3>
      <p class="lament">“${esc(it.lament)}”</p>
      <div class="card__meta">
        <b>${esc(it.author)}</b><i class="dot"></i><span>${esc(agoText(it.created_at))}</span>
        <i class="dot"></i><span style="${adopted ? 'color:#c9ff3d' : ''}">💊 처방 ${rx}${adopted ? ' · 채택' : ''}</span>
      </div>
      <div class="votes">
        <button class="vote" data-act="mel" data-id="${esc(it.id)}" aria-pressed="${mine === 'mel'}" aria-label="멍충이 인정">😂 <span>멍충이 인정</span> <b>${nf(it.mel_count)}</b></button>
        <button class="vote vote--rip" data-act="rip" data-id="${esc(it.id)}" aria-pressed="${mine === 'rip'}" aria-label="크레딧 애도">💀 <span>애도</span> <b>${nf(it.rip_count)}</b></button>
      </div>
    </div>
  </article>`;
}
function skeletons(n) {
  return Array.from({ length: n || 6 }, () => '<div class="skel"></div>').join('');
}
function renderFeed() {
  const feed = $('#feed');
  if (state.loading) { feed.innerHTML = skeletons(6); feed.hidden = false; $('#empty').hidden = true; return; }
  const list = filtered();
  $('#empty').hidden = list.length > 0;
  feed.hidden = list.length === 0;
  feed.innerHTML = list.map((it, i) => cardHTML(it, state.sort === 'hot' && i < 3 ? i + 1 : 0)).join('');
}
function renderHall() {
  const top = ITEMS.slice().sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 3);
  const medals = ['🥇', '🥈', '🥉'];
  const classNames = ['first', 'second', 'third'];
  $('#podium').innerHTML = top.length ? top.map((it, i) => `
    <div class="podium__card ${classNames[i]}" data-id="${esc(it.id)}" tabindex="0" role="button">
      <span class="podium__medal" aria-hidden="true">${medals[i]}</span>
      <div class="podium__body">
        <h4>${esc(it.title)}</h4>
        <p>😂 ${it.mel_count} · 💀 ${it.rip_count} · 💊 ${it.prescriptions.length} · ${esc(it.author)}</p>
      </div>
      <span class="podium__num">${i + 1}</span>
    </div>`).join('') : '<div class="empty"><div class="big">🕳️</div><b>아직 전시된 망작이 없습니다</b><span>첫 전시물을 제보해 주세요.</span></div>';
  const d = new Date();
  const mon = new Date(d.getTime() - ((d.getDay() + 6) % 7) * 864e5);
  const sun = new Date(mon.getTime() + 6 * 864e5);
  const fmt = x => (x.getMonth() + 1) + '.' + String(x.getDate()).padStart(2, '0');
  $('#hallDate').textContent = mon.getFullYear() + '.' + fmt(mon) + ' — ' + fmt(sun) + ' · 매주 월요일 00:00 개표';
}
function renderAll() { renderStats(); renderChips(); renderFeed(); if (state.view === 'hall') renderHall(); }

function setView(v) {
  state.view = v;
  $('#view-feed').hidden = v !== 'feed';
  $('#view-feed-list').hidden = v !== 'feed';
  $('#view-hall').hidden = v !== 'hall';
  $$('.tab').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === v)));
  if (v === 'hall') renderHall();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/* ────────────────────────────── 10. 모달 ────────────────────────────── */
let lastFocus = null;
function openModal(html, cls) {
  lastFocus = document.activeElement;
  const root = $('#modalRoot');
  root.innerHTML = '<div class="overlay" data-overlay><div class="sheet ' + (cls || '') + '" role="dialog" aria-modal="true">' + html + '</div></div>';
  document.body.classList.add('is-locked');
  const sheet = $('.sheet', root);
  sheet.scrollTop = 0;
  const f = sheet.querySelector('button, input, textarea, select, [tabindex]');
  if (f) setTimeout(() => f.focus({ preventScroll: true }), 40);
}
function closeModal() {
  $('#modalRoot').innerHTML = '';
  document.body.classList.remove('is-locked');
  if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
}

function diffHTML(diff) {
  if (!diff || !diff.length) return '';
  const mark = { del: '−', add: '+', keep: ' ' };
  return '<div class="diff">' + diff.map(d => '<div class="ln ' + esc(d.t) + '"><span class="mark">' + (mark[d.t] || ' ') + '</span><span>' + esc(d.s) + '</span></div>').join('') + '</div>';
}
function rxHTML(r, it) {
  const owned = !!owners()[it.id];
  const canAdopt = owned && !r.adopted;
  return `<div class="rx ${r.adopted ? 'adopted' : ''}" data-rx="${esc(r.id)}">
    <div class="rx__top">
      <span class="rx__who">${esc(r.author)}</span>
      ${r.adopted ? '<span class="badge badge--adopt">✔ 작성자 채택</span>' : ''}
      ${r.likes ? `<span class="rx__likes">👍 ${r.likes}</span>` : ''}
    </div>
    <p class="rx__note">${esc(r.note)}</p>
    ${diffHTML(r.diff)}
    <div class="rx__foot">
      <span class="rx__sig">${(r.diff && r.diff.length) ? 'Before → After' : '경험 기반 처방'}</span>
      ${r.after_prompt ? `<button class="copy copy--inline" data-copy-rx="${esc(r.id)}">⧉ 이 처방전 복사</button>` : ''}
      ${canAdopt ? `<button class="adopt" data-adopt="${esc(r.id)}">✔ 채택하기</button>` : ''}
    </div>
  </div>`;
}

function shareURL(id) {
  const base = CONFIG.SITE_URL || location.href.split('#')[0];
  return id ? base.replace(/\/+$/, '') + '#ex-' + id : base;
}
async function shareItem(it) {
  const url = shareURL(it.id);
  const text = '🤡 AI 멍충이 박물관 — ' + it.title + '\n“' + it.lament + '”\n' + url;
  if (navigator.share) {
    try { await navigator.share({ title: it.title, text: text, url: url }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  copyText(text);
}

function openDetail(id) {
  const it = byId(id);
  if (!it) return;
  const c = catOf(it.category);
  const mine = myVotes()[it.id];
  const rxs = it.prescriptions;
  const adoptedCount = rxs.filter(r => r.adopted).length;
  const owned = !!owners()[it.id];
  openModal(`
    <div class="sheet__bar">
      <span class="sheet__id">Prompt ER · ${esc(String(it.id).slice(0, 12).toUpperCase())}</span>
      <b>프롬프트 응급실</b>
      <div style="margin-left:auto;display:flex;gap:6px;align-items:center">
        <button class="cross" data-share="${esc(it.id)}" aria-label="공유" title="공유" style="margin-left:0">🔗</button>
        <button class="cross" data-close aria-label="닫기" style="margin-left:0">✕</button>
      </div>
    </div>
    <div class="detail">
      <div class="detail__media">
        <div class="figure">
          ${artLayer(it)}${artFor(it, true)}
          <div class="thumb__scan"></div>
          <span class="tag tag--cat" style="background:${c.color}">${c.emoji} ${c.label}</span>
          ${isVideoUrl(it.image_url) ? '<span class="tag tag--video">▶ 영상</span>' : ''}
        </div>
        <div class="detail__side">
          <div class="kv"><span>Model</span><b>${esc(it.model)}${it.model_ver ? ' · ' + esc(it.model_ver) : ''}</b></div>
          <div class="kv"><span>Creator</span><b>${esc(it.author)}${owned ? ' · 나' : ''}</b></div>
          <div class="kv"><span>Filed</span><b>${esc(agoText(it.created_at))}</b></div>
          <div class="kv"><span>Prescriptions</span><b>${rxs.length}건${adoptedCount ? ' · 채택 ' + adoptedCount : ''}</b></div>
        </div>
        <div class="votes votes--detail" style="margin-top:14px">
          <button class="vote" data-act="mel" data-id="${esc(it.id)}" aria-pressed="${mine === 'mel'}">😂 <span>멍충이 인정</span> <b>${nf(it.mel_count)}</b></button>
          <button class="vote vote--rip" data-act="rip" data-id="${esc(it.id)}" aria-pressed="${mine === 'rip'}">💀 <span>크레딧 애도</span> <b>${nf(it.rip_count)}</b></button>
        </div>
      </div>

      <div class="detail__main">
        <h2>${esc(it.title)}</h2>
        <p class="sym">“${esc(it.lament)}”</p>
        <div class="symtags">${(it.symptoms || []).map(s => '<span class="symtag">' + esc(s) + '</span>').join('')}</div>

        <div class="sec">
          <div class="sec__head"><h3>🧾 원본 프롬프트</h3><span class="hint">${it.image_url ? (isVideoUrl(it.image_url) ? '영상 1건' : '이미지 1건') : '기록 1건'} · 12크레딧</span></div>
          <div style="position:relative">
            <button class="copy" data-copy="prompt">⧉ 복사</button>
            <div class="prompt" style="padding-top:34px">${esc(it.prompt)}</div>
          </div>
        </div>

        <div class="sec">
          <div class="sec__head"><h3>💊 커뮤니티 처방전</h3><span class="n">${rxs.length}</span><span class="hint">Before → After</span></div>
          <div id="rxList">${rxs.length ? rxs.map(r => rxHTML(r, it)).join('') :
            '<div class="empty" style="padding:26px 16px;margin:0"><div class="big">🩺</div><b>아직 처방전이 없습니다</b><span>첫 처방전의 주인이 되어주세요. 채택되면 \'프롬프트 명의\' 칭호가 붙습니다.</span></div>'}
          </div>

          <div class="rxbox">
            <h4>✍️ 처방전 쓰기 <span style="font-family:var(--mono);font-size:9.5px;color:var(--muted-2);font-weight:500">COMMUNITY RX</span></h4>
            <p class="hint">어떻게 고치면 되는지 한 줄이면 충분합니다. 채택되면 이 작품의 처방전으로 박제됩니다.</p>
            <form id="rxForm" novalidate>
              <div class="field">
                <label for="rxNote">처방 내용 <span class="req">*</span></label>
                <textarea class="textarea" id="rxNote" maxlength="220" placeholder="예: 'hand'를 빼고 손가락 수를 숫자로 명시하세요. 5 fingers per hand."></textarea>
              </div>
              <div class="field">
                <label for="rxAfter">고친 프롬프트 <span class="opt">(선택 · 복사용)</span></label>
                <textarea class="textarea" id="rxAfter" style="min-height:70px" maxlength="600" placeholder="수정한 프롬프트 전체를 붙여넣으면 다른 사람이 1클릭으로 쓸 수 있습니다."></textarea>
              </div>
              <div class="form__err" id="rxErr"></div>
              <button class="btn btn--primary btn--block" type="submit">처방전 접수하기</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  `, 'sheet--detail');

  // 처방전 작성
  const form = $('#rxForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const note = $('#rxNote').value.trim();
    if (note.length < 8) { $('#rxErr').textContent = '처방 내용을 8자 이상 적어 주세요.'; return; }
    const btn = form.querySelector('button[type=submit]');
    btn.disabled = true; btn.textContent = '접수 중…';
    try {
      const rx = await Api.prescribe(it.id, { author: '@' + NICK, note: note, after_prompt: $('#rxAfter').value.trim() });
      // 로컬 API 는 이미 ITEMS 를 갱신하므로 중복 삽입을 막는다
      if (rx && !it.prescriptions.some(r => r.id === rx.id)) it.prescriptions.push(rx);
      toast('처방전이 접수되었습니다 · 12크레딧을 살렸습니다 💊');
      const scroll = $('.sheet') ? $('.sheet').scrollTop : 0;
      openDetail(it.id);
      setTimeout(() => { const s = $('.sheet'); if (s) s.scrollTop = scroll; }, 30);
      renderAll();
    } catch (err) {
      btn.disabled = false; btn.textContent = '처방전 접수하기';
      $('#rxErr').textContent = '접수 실패: ' + err.message;
    }
  });

  // 복사
  $$('[data-copy]', $('#modalRoot')).forEach(btn => {
    btn.addEventListener('click', () => copyText(it.prompt, btn));
  });
  $$('[data-copy-rx]', $('#modalRoot')).forEach(btn => {
    btn.addEventListener('click', () => {
      const r = rxs.find(x => x.id === btn.dataset.copyRx);
      if (r) copyText(r.after_prompt || r.note, btn);
    });
  });
  // 채택
  $$('[data-adopt]', $('#modalRoot')).forEach(btn => {
    btn.addEventListener('click', async () => {
      const rxId = btn.dataset.adopt;
      const hash = owners()[it.id];
      if (!hash) { toast('이 작품의 작성자만 채택할 수 있습니다', true); return; }
      btn.disabled = true;
      try {
        const ok = await Api.adopt(rxId, hash);
        if (!ok) { toast('채택 권한을 확인하지 못했습니다', true); btn.disabled = false; return; }
        it.prescriptions.forEach(r => { r.adopted = (r.id === rxId); });
        toast('처방전을 채택했습니다 ✔ 이 작품의 공식 처방이 되었습니다');
        const scroll = $('.sheet') ? $('.sheet').scrollTop : 0;
        openDetail(it.id);
        setTimeout(() => { const s = $('.sheet'); if (s) s.scrollTop = scroll; }, 30);
        renderAll();
      } catch (err) {
        btn.disabled = false;
        toast('채택 실패: ' + err.message, true);
      }
    });
  });
  // 공유
  $$('[data-share]', $('#modalRoot')).forEach(btn => {
    btn.addEventListener('click', () => { const t = byId(btn.dataset.share); if (t) shareItem(t); });
  });
}

/* ────────────────────────────── 11. 제보 모달 ────────────────────────────── */
let pendingFile = null;
let pendingURL = null;
function openReport() {
  pendingFile = null;
  if (pendingURL) { try { URL.revokeObjectURL(pendingURL); } catch (e) {} pendingURL = null; }
  const models = ['Google Flow', 'Midjourney', 'Sora', 'Kling', 'Runway', 'Stable Diffusion', '기타'];
  openModal(`
    <div class="sheet__bar">
      <span class="sheet__id">Submission</span><b>망작 제보하기</b>
      <button class="cross" data-close aria-label="닫기">✕</button>
    </div>
    <form class="form" id="reportForm" novalidate>
      <h2>오늘의 멍충이를<br>전시관에 올려주세요</h2>
      <p class="lede">부끄러운 건 실패가 아니라, 그 실패에서 아무것도 안 배우는 일입니다.<br>제보하면 커뮤니티가 프롬프트 처방전을 써 줍니다.</p>

      <div class="field">
        <label for="rTitle">작품명 <span class="req">*</span></label>
        <input class="input" id="rTitle" maxlength="42" placeholder="예: 유리 딸기, 손가락 칼날 에디션">
      </div>

      <div class="formrow">
        <div class="field">
          <label for="rModel">사용한 모델 <span class="req">*</span></label>
          <select class="select" id="rModel">${models.map(m => '<option>' + m + '</option>').join('')}</select>
        </div>
        <div class="field">
          <label for="rVer">모델 버전 <span class="opt">(선택)</span></label>
          <input class="input" id="rVer" maxlength="24" placeholder="예: Omni 1.2 Flash">
        </div>
      </div>

      <div class="field">
        <label>카테고리 <span class="req">*</span></label>
        <div class="catpick" id="catPick">
          ${Object.keys(CATS).filter(k => k !== 'all').map(k => `
            <button type="button" data-cat="${k}" aria-pressed="${state.addCat === k}">
              <span class="sw" style="background:${CATS[k].color}"></span>${CATS[k].emoji} ${CATS[k].label}
            </button>`).join('')}
        </div>
      </div>

      <div class="field">
        <label for="rPrompt">원본 프롬프트 <span class="req">*</span> <span class="opt">(그대로 붙여넣기)</span></label>
        <textarea class="textarea" id="rPrompt" maxlength="900" placeholder="실패한 그 프롬프트를 그대로 붙여넣어 주세요. 처방전의 재료입니다."></textarea>
      </div>

      <div class="field">
        <label for="rLament">한 줄 한탄 <span class="req">*</span></label>
        <input class="input" id="rLament" maxlength="70" placeholder="예: 손으로 잡으라고 했더니 칼이 손가락한테 인사하러 갑니다.">
      </div>

      <div class="field">
        <label>증거 사진·영상 <span class="opt">(선택 · 사진 10MB / 영상 30MB)</span></label>
        <div class="drop" id="dropZone">
          <input type="file" id="rFile" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime">
          <span class="big" aria-hidden="true">🎞</span>
          <b>클릭하거나 사진·영상을 끌어다 놓으세요</b>
          <span>사진 JPG · PNG · WEBP · GIF (10MB 이하)<br>영상 MP4 · MOV · WEBM (30MB 이하)<br>없으면 자동 생성 증거물 일러스트로 전시됩니다.</span>
        </div>
        <div id="uploadPrevWrap" hidden>
          <div class="upload-prev">
            <img id="uploadPrev" alt="업로드 미리보기">
            <video id="uploadPrevVideo" controls muted playsinline preload="metadata" hidden></video>
            <button type="button" class="rm" id="uploadRm" aria-label="선택한 파일 제거">✕</button>
          </div>
          <div class="count" id="uploadSize"></div>
        </div>
      </div>

      <label class="consent"><input type="checkbox" id="rConsent">
        <span>이 결과물은 내가 직접 생성했고, 실존 인물의 얼굴·타사 캐릭터·타인 저작물을 포함하지 않습니다.</span>
      </label>

      <div class="form__err" id="rErr"></div>
      <button class="btn btn--primary btn--block" type="submit" id="rSubmit">전시관에 제출하기</button>
      <p class="note" id="rNote"></p>
    </form>
  `, 'sheet--form');

  $('#rNote').textContent = MODE === 'cloud'
    ? '제출된 망작은 서버(Supabase)에 저장되어 모든 방문자에게 공개됩니다. 신고 3회 누적 시 자동 블라인드 처리됩니다.'
    : '데모 모드입니다. 제출된 망작은 이 브라우저에만 저장됩니다.';

  $('#catPick').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    state.addCat = b.dataset.cat;
    $$('#catPick button').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cat === state.addCat)));
  });

  // 사진·영상 선택
  const fileInput = $('#rFile'), drop = $('#dropZone');
  function clearPreview() {
    if (pendingURL) { try { URL.revokeObjectURL(pendingURL); } catch (e) {} pendingURL = null; }
    const img = $('#uploadPrev'), vid = $('#uploadPrevVideo');
    if (img) { img.removeAttribute('src'); img.hidden = false; }
    if (vid) { try { vid.pause(); } catch (e) {} vid.removeAttribute('src'); try { vid.load(); } catch (e) {} vid.hidden = true; }
    const wrap = $('#uploadPrevWrap'); if (wrap) wrap.hidden = true;
  }
  function acceptFile(f) {
    if (!f) return;
    const kind = mediaKindOf(f);
    if (!kind) {
      $('#rErr').textContent = '사진(JPG·PNG·WEBP·GIF) 또는 영상(MP4·MOV·WEBM)만 올릴 수 있습니다.';
      return;
    }
    const limit = uploadLimit(kind);
    if (f.size > limit) {
      const mb = (f.size / 1048576).toFixed(1);
      $('#rErr').textContent = MODE === 'cloud'
        ? (kind === 'video'
          ? '영상은 30MB 이하만 올릴 수 있습니다. (지금 파일: ' + mb + 'MB)'
          : '사진은 10MB 이하만 올릴 수 있습니다. (지금 파일: ' + mb + 'MB)')
        : '데모 모드에서는 ' + (kind === 'video' ? '영상 3MB' : '사진 2MB') + '까지만 저장됩니다. (지금 파일: ' + mb + 'MB)';
      return;
    }
    clearPreview();
    pendingFile = f;
    pendingURL = URL.createObjectURL(f);
    const img = $('#uploadPrev'), vid = $('#uploadPrevVideo');
    if (kind === 'video') { img.hidden = true; vid.hidden = false; vid.src = pendingURL; }
    else { vid.hidden = true; img.hidden = false; img.src = pendingURL; }
    $('#uploadPrevWrap').hidden = false;
    const sizeTxt = f.size >= 1048576 ? (f.size / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(f.size / 1024)) + 'KB';
    $('#uploadSize').textContent = sizeTxt + ' · ' + (f.type || (kind === 'video' ? 'video' : 'image'));
    $('#rErr').textContent = '';
  }
  fileInput.addEventListener('change', e => acceptFile(e.target.files && e.target.files[0]));
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('is-drag'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('is-drag'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) acceptFile(f); });
  $('#uploadRm').addEventListener('click', () => {
    pendingFile = null; fileInput.value = ''; clearPreview(); $('#rErr').textContent = '';
  });

  $('#reportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = $('#rTitle').value.trim();
    const prompt = $('#rPrompt').value.trim();
    const lament = $('#rLament').value.trim();
    const err = $('#rErr');
    if (title.length < 4) { err.textContent = '작품명을 4자 이상 적어 주세요.'; return; }
    if (prompt.length < 10) { err.textContent = '원본 프롬프트를 붙여넣어 주세요. 처방전에 꼭 필요합니다.'; return; }
    if (lament.length < 6) { err.textContent = '한 줄 한탄을 6자 이상 적어 주세요.'; return; }
    if (!$('#rConsent').checked) { err.textContent = '아래 확인 항목에 체크해 주세요.'; return; }

    const btn = $('#rSubmit');
    btn.disabled = true;
    btn.textContent = pendingFile ? (isVideoFile(pendingFile) ? '영상 업로드 중…' : '사진 업로드 중…') : '제출 중…';
    try {
      const item = await Api.create({
        title: title, category: state.addCat, model: $('#rModel').value,
        model_ver: $('#rVer').value.trim(), author: '@' + NICK,
        prompt: prompt, lament: lament, symptoms: ['신규 제보', '검수 대기']
      }, pendingFile);
      item.isNew = true;
      if (!ITEMS.some(x => x.id === item.id)) ITEMS.unshift(item);
      closeModal();
      state.sort = 'newest'; state.cat = 'all'; state.q = '';
      $('#q').value = ''; $('#searchBox').classList.remove('has-val');
      $$('#sorts button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === 'newest')));
      setView('feed'); renderAll();
      toast('전시 접수 완료 · 관람객들이 처방전을 쓰러 오고 있습니다 🤡');
      setTimeout(() => {
        const el = $('.card[data-id="' + item.id + '"]');
        if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.classList.add('is-new'); }
      }, 80);
    } catch (ex) {
      btn.disabled = false; btn.textContent = '전시관에 제출하기';
      err.textContent = '제출 실패: ' + ex.message;
    }
  });
}

/* ────────────────────────────── 12. 닉네임 모달 ────────────────────────────── */
function openNick() {
  openModal(`
    <div class="sheet__bar">
      <span class="sheet__id">Identity</span><b>내 닉네임</b>
      <button class="cross" data-close aria-label="닫기">✕</button>
    </div>
    <form class="form" id="nickForm" novalidate>
      <h2>회원가입 없이,<br>이름만 붙이면 됩니다</h2>
      <p class="lede">닉네임은 이 브라우저에만 저장됩니다. 언제든 바꿀 수 있고, 바꾸면 앞으로 쓰는 글부터 새 이름으로 남습니다.</p>
      <div class="field">
        <label for="nickInput">닉네임 <span class="opt">(최대 16자)</span></label>
        <input class="input" id="nickInput" maxlength="16" value="${esc(NICK)}" placeholder="예: 익명의 크레딧장례지도사">
      </div>
      <div class="form__err" id="nickErr"></div>
      <div style="display:flex;gap:8px">
        <button class="btn btn--ghost" type="button" id="nickDice" style="flex:0 0 auto">🎲 랜덤</button>
        <button class="btn btn--primary" type="submit" style="flex:1">이 이름으로 활동하기</button>
      </div>
      <p class="note">표시 형식은 <b>@${esc(NICK)}</b> 처럼 앞에 @가 붙습니다.</p>
    </form>
  `, 'sheet--form');
  $('#nickDice').addEventListener('click', () => { $('#nickInput').value = randomNick(); });
  $('#nickForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#nickInput').value.trim().replace(/^@+/, '').slice(0, 16);
    if (v.length < 2) { $('#nickErr').textContent = '닉네임을 2자 이상 적어 주세요.'; return; }
    NICK = v; store.set(LS.nick, NICK);
    renderIdentity(); closeModal();
    toast('이제 @' + NICK + ' 님으로 활동합니다 🎭');
  });
}

/* ────────────────────────────── 13. 이벤트 ────────────────────────────── */
async function castVote(id, kind) {
  const it = byId(id);
  if (!it || it._voting) return;
  const mine = myVotes();
  const prevKind = mine[id] || null;
  const before = { mel: it.mel_count, rip: it.rip_count };
  const prevMine = Object.assign({}, mine);

  it._voting = true;
  if (prevKind === 'mel') it.mel_count = Math.max(0, it.mel_count - 1);
  if (prevKind === 'rip') it.rip_count = Math.max(0, it.rip_count - 1);
  if (prevKind === kind) delete mine[id];
  else { mine[id] = kind; it[kind === 'mel' ? 'mel_count' : 'rip_count'] += 1; }
  setMyVotes(mine);

  if (MODE === 'demo') {
    // 로컬은 즉시 확정
    it._voting = false;
    renderAll(); syncVoteButtons(id);
    if (mine[id]) toast(kind === 'mel' ? '멍충이 인정 투표 완료 😂' : '크레딧 애도 투표 완료 💀', kind === 'rip');
    return;
  }

  renderAll(); syncVoteButtons(id);
  try {
    const res = await Api.vote(id, kind);
    if (res) {
      it.mel_count = res.mel != null ? res.mel : it.mel_count;
      it.rip_count = res.rip != null ? res.rip : it.rip_count;
      const m2 = myVotes();
      if (res.kind) m2[id] = res.kind; else delete m2[id];
      setMyVotes(m2);
      if (res.kind) toast(kind === 'mel' ? '멍충이 인정 투표 완료 😂' : '크레딧 애도 투표 완료 💀', kind === 'rip');
    }
    renderAll(); syncVoteButtons(id);
    if (state.view === 'hall') renderHall();
  } catch (e) {
    it.mel_count = before.mel; it.rip_count = before.rip;
    setMyVotes(prevMine);
    renderAll(); syncVoteButtons(id);
    toast('투표를 저장하지 못했습니다. 잠시 후 다시 시도해 주세요.', true);
    showBanner('<b>투표 저장 실패</b> — ' + esc(e.message) + ' · Supabase 설정과 네트워크를 확인해 주세요.');
  } finally {
    it._voting = false;
  }
}
function syncVoteButtons(id) {
  const it = byId(id); if (!it) return;
  const mine = myVotes()[id];
  $$('[data-act][data-id="' + id + '"]').forEach(b => {
    const k = b.dataset.act;
    b.setAttribute('aria-pressed', String(mine === k));
    const num = b.querySelector('b');
    if (num) num.textContent = nf(k === 'mel' ? it.mel_count : it.rip_count);
  });
}

document.addEventListener('click', e => {
  const t = e.target;
  if (t.closest('[data-close]')) { closeModal(); return; }
  if (t.closest('[data-overlay]') && t.classList.contains('overlay')) { closeModal(); return; }
  if (t.closest('#bannerClose')) { hideBanner(); return; }

  const vote = t.closest('[data-act]');
  if (vote) { castVote(vote.dataset.id, vote.dataset.act); return; }

  const card = t.closest('.card, .podium__card');
  if (card) { openDetail(card.dataset.id); return; }

  if (t.closest('[data-open-report]')) { openReport(); return; }
  if (t.closest('#nickBtn')) { openNick(); return; }

  const view = t.closest('[data-view]');
  if (view) { setView(view.dataset.view); return; }
  if (t.closest('[data-go="feed"]')) { setView('feed'); return; }

  const chip = t.closest('[data-cat]');
  if (chip && chip.classList.contains('chip')) {
    state.cat = chip.dataset.cat;
    $$('#chips .chip').forEach(c => c.setAttribute('aria-pressed', String(c.dataset.cat === state.cat)));
    renderFeed(); return;
  }
  const sort = t.closest('[data-sort]');
  if (sort) {
    state.sort = sort.dataset.sort;
    $$('#sorts button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.sort === state.sort)));
    renderFeed(); return;
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('#modalRoot').innerHTML) closeModal(); return; }
  if (e.key === '/' && !/input|textarea|select/i.test(document.activeElement.tagName)) {
    e.preventDefault(); $('#q').focus();
  }
  if ((e.key === 'Enter' || e.key === ' ') && document.activeElement.classList.contains('card')) {
    e.preventDefault(); openDetail(document.activeElement.dataset.id);
  }
  if ((e.key === 'Enter' || e.key === ' ') && document.activeElement.classList.contains('podium__card')) {
    e.preventDefault(); openDetail(document.activeElement.dataset.id);
  }
});

function bindStatic() {
  $('#q').addEventListener('input', e => {
    state.q = e.target.value;
    $('#searchBox').classList.toggle('has-val', !!e.target.value);
    renderFeed();
  });
  $('#qClear').addEventListener('click', () => {
    $('#q').value = ''; state.q = ''; $('#searchBox').classList.remove('has-val'); renderFeed(); $('#q').focus();
  });
  $('#searchToggle').addEventListener('click', () => {
    setView('feed'); $('#q').scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => $('#q').focus(), 260);
  });
  $('#shareHall') && $('#shareHall').addEventListener('click', () => {
    const top = ITEMS.slice().sort((a, b) => scoreOf(b) - scoreOf(a))[0];
    if (!top) { toast('아직 공유할 결과가 없습니다', true); return; }
    const text = '🏆 AI 멍충이 박물관 명예의 전당 1위 — ' + top.title + '\n' + top.lament + '\n\n' + shareURL(top.id);
    copyText(text);
  });
  window.addEventListener('resize', syncMobBtn);
  window.addEventListener('hashchange', () => {
    const m = /^#ex-(.+)$/.exec(location.hash);
    if (m) openDetail(m[1]);
  });
}
function syncMobBtn() {
  const show = window.innerWidth < 600;
  const mob = $('#mobAdd');
  if (mob) mob.style.display = show ? 'grid' : 'none';
  const pc = $('.head .btn--primary');
  if (pc) pc.style.display = show ? 'none' : 'inline-flex';
}

/* ────────────────────────────── 14. 부팅 ────────────────────────────── */
async function boot() {
  bindStatic();
  renderIdentity();
  updateModeUI();
  syncMobBtn();
  const row = $('#tickerRow');
  row.innerHTML = row.innerHTML + row.innerHTML;

  state.loading = true;
  renderStats(); renderChips(); renderFeed();
  try {
    ITEMS = await Api.list();
    state.loading = false;
    renderAll();
  } catch (e) {
    state.loading = false;
    // 연결 실패 시: 빈 화면 대신 시드 데이터 미리보기 + 안내 배너
    ITEMS = buildSeed();
    renderAll();
    showBanner('<b>Supabase에 연결하지 못했습니다</b> — ' + esc(e.message) +
      '<br>지금 보이는 전시물은 화면 미리보기(시드 데이터)이며, 새로 쓴 글·투표는 저장되지 않습니다. <b>config.js</b> 의 주소와 anon 키를 확인해 주세요.');
  }
  // 딥링크 (#ex-아이디)
  const m = /^#ex-(.+)$/.exec(location.hash);
  if (m && byId(m[1])) openDetail(m[1]);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

})();

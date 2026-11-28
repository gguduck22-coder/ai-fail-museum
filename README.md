# 🤡 AI 멍충이 박물관 — 배포판 (GitHub + Cloudflare Pages + Supabase)

로컬 시안(`projects/ai-fail-museum/index.html`)을 **여러 사람이 실제로 접속해서
글을 올리고, 투표하고, 처방전을 남기는 사이트**로 옮긴 버전입니다.
서버 코드가 필요 없는 **정적 웹 + Supabase** 구조라 무료 플랜으로 돌아갑니다.

---

## 1. 폴더 구조

```
ai-fail-museum-deploy/
├─ index.html              화면 구조(마크업) + 공유 미리보기(OG) 메타 태그
├─ styles.css              디자인(시안과 동일한 다크 뮤지엄 테마)
├─ app.js                  앱 로직 + Supabase 연동(순수 fetch, 라이브러리 없음)
├─ config.js               ★ 여기 세 줄만 채우면 온라인 모드로 전환
├─ supabase-schema.sql     ★ Supabase에 1회 실행: 표 3개 + 보안정책 + 함수 + 시드 6건
├─ assets/
│   ├─ glass-strawberry.jpg     시드 전시물 이미지
│   ├─ wax-shards.jpg
│   ├─ glass-fruit-split.jpg
│   └─ og-card.png              카카오톡·인스타 공유 미리보기 카드
└─ tools/                  (개발용, 배포해도 무해)
    ├─ qa.py               자동 검증 스크립트 — 데모/온라인 모드 48개 항목
    ├─ mock_supabase.py    QA용 Supabase 흉내 서버
    └─ qa-shots/           검증 스크린샷
```

### 듀얼 모드

| config.js | 동작 |
|---|---|
| 비어 있음 | **로컬 데모 모드** — 글·투표·처방전이 그 브라우저(localStorage)에만 저장. 시드 6건이 그대로 보임 |
| 주소 + anon 키 입력 | **온라인 모드** — Supabase에 저장, 모든 방문자와 공유 |

`?demo=1` 을 붙이면 키가 채워져 있어도 데모 모드로 열립니다(점검용).
화면 맨 아래 작은 점(●)이 지금 어느 모드인지 알려줍니다.

---

## 2. 배포 순서 (총 20~30분)

### ① Supabase 프로젝트 만들기
1. <https://supabase.com> 가입 → **New project**
2. 이름은 아무거나(예: `ai-fail-museum`), Region은 **Northeast Asia (Seoul)** 권장
3. Database Password는 따로 적어 두세요(이번 작업에는 쓰지 않지만 재설정이 번거롭습니다)
4. 프로젝트가 준비될 때까지 1~2분 기다립니다

### ② `supabase-schema.sql` 실행 — **적용 순서**

| 순서 | 하는 일 | 확인 방법 |
|---|---|---|
| 1 | 왼쪽 **SQL Editor** → **New query** | 빈 편집창이 열림 |
| 2 | 이 저장소의 `supabase-schema.sql` **전체**를 복사해 붙여넣기 | 스크롤이 아주 길다 = 정상 |
| 3 | **RUN** (또는 Ctrl/Cmd + Enter) | 아래쪽에 `Success. No rows returned` |
| 4 | **Table Editor** 에서 표 3개 확인 | `exhibits` 6행, `prescriptions` 14행, `exhibit_votes` 0행 |
| 5 | **Storage** 에서 버킷 확인 | `exhibits` 버킷, Public, 30MB 제한 · 사진 4종 + 영상 3종 |
| 6 | (선택) SQL Editor에서 확인 쿼리 실행 | 파일 맨 아래 주석 3줄의 `--` 를 지우고 RUN → 전시물 6건 출력 |

이 파일은 **여러 번 실행해도 안전**합니다(이미 있으면 건너뜀).
시드는 id가 고정되어 있어 중복 생성되지 않습니다.
시드를 지우고 처음부터 시작하려면:

```sql
delete from public.exhibits where id::text like '00000000-0000-4000-8000-%';
```

> ⚠️ SQL Editor는 `postgres` 권한으로 실행되므로 시드의 득표수(412 등)가 그대로 들어갑니다.
> 반면 사이트에서 오는 입력은 `anon` 권한이라 득표수를 조작할 수 없습니다(트리거가 0으로 강제).

### ③ 키 복사해서 `config.js` 채우기
1. Supabase 왼쪽 **Project Settings(⚙) → API**
2. 두 값을 복사:
   - **Project URL** → `SUPABASE_URL`
   - **anon public** 키 → `SUPABASE_ANON_KEY` (⚠️ `service_role` 키가 아닙니다!)
3. `config.js` 를 열어 채웁니다:

```js
window.MFM_CONFIG = {
  SUPABASE_URL: 'https://xxxxxxxxxxxx.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.....',
  SITE_URL: 'https://ai-fail-museum.pages.dev'   // 아직 모르면 비워두고 나중에 채우기
};
```

### ④ GitHub에 올리기
1. GitHub에서 **New repository** → 이름 예: `ai-fail-museum` → **Public** → Create
2. 이 폴더의 파일들을 그대로 업로드 (웹에서 **Add file → Upload files** 로 드래그해도 됩니다)
   - 올릴 것: `index.html`, `styles.css`, `app.js`, `config.js`, `supabase-schema.sql`, `assets/`
   - `tools/` 는 올리지 않아도 됩니다(올려도 사이트 동작에는 영향 없음)

### ⑤ Cloudflare Pages 연결
1. <https://dash.cloudflare.com> → **Workers & Pages → Create → Pages → Connect to Git**
2. 방금 만든 GitHub 저장소 선택
3. 빌드 설정:
   - Framework preset: **None**
   - Build command: **비워두기**
   - Build output directory: **`/`** (또는 비워두기)
4. **Save and Deploy** → 1분 뒤 `https://<프로젝트>.pages.dev` 주소가 나옵니다

### ⑥ 마무리 두 가지
1. `config.js` 의 `SITE_URL` 에 실제 주소를 넣고 다시 커밋 (공유 링크에 사용)
2. `index.html` 의 공유 미리보기 이미지를 **절대 주소**로 바꾸고 다시 커밋
   ```html
   <meta property="og:image" content="https://ai-fail-museum.pages.dev/assets/og-card.png">
   ```
   (카카오톡은 상대 경로 `./assets/...` 를 읽지 못합니다. 카카오 디버거 <https://developers.kakao.com/tool/debugger/sharing> 로 미리보기를 확인할 수 있습니다.)
3. 페이지 맨 아래 점이 **초록색(온라인 모드)** 인지 확인 → 망작 하나를 직접 제보해 보세요.

---

## 3. 로컬에서 확인하기

`file://` 로 열면 대부분 동작하지만, 브라우저 정책 때문에 **로컬 서버**로 여는 편이 정확합니다.

```bash
cd projects/ai-fail-museum-deploy
python3 -m http.server 8000
# 브라우저에서 http://localhost:8000
```

자동 검증(개발 환경):

```bash
python3 tools/qa.py        # 데모 모드 + 온라인 모드(흉내 서버) 54개 항목 + 스크린샷
python3 tools/qa_video.py  # 영상(MP4/MOV/WEBM) 업로드·재생 36개 항목
```

최근 결과: **qa.py 54/54 · qa_video.py 36/36 통과** — 시드 6건 표시, 카테고리/검색/정렬,
투표 토글, 제보(사진·영상 업로드 포함), 처방전 작성, 작성자 채택, 닉네임 변경,
새로고침 후 유지, 영상 카드 자동 재생·상세 컨트롤 재생, 콘솔 오류 없음.

---

## 4. 데이터 구조 (참고)

| 표 | 역할 | 쓰기 |
|---|---|---|
| `exhibits` | 전시물(망작) | 누구나 INSERT, 득표수는 트리거가 0으로 강제 |
| `prescriptions` | 처방전(댓글) | 누구나 INSERT, `adopted`·`likes`는 강제 false/0 |
| `exhibit_votes` | 투표 1인 1표 | **직접 쓰기 금지** — `toggle_vote()` 함수로만 |
| Storage `exhibits` | 증거 사진·영상 | 누구나 업로드(30MB 상한, 사진 10MB / 영상 30MB, png·jpg·webp·gif + mp4·webm·mov), 공개 읽기 |

함수 2개:
- `toggle_vote(p_exhibit_id, p_voter_id, p_kind)` → 같은 걸 다시 누르면 취소, 반대쪽을 누르면 갈아타기. `{o_mel, o_rip, o_kind}` 반환
- `adopt_prescription(p_prescription_id, p_owner_token_hash)` → 글을 쓴 브라우저만 채택 가능

닉네임은 회원가입 없이 브라우저에 저장되는 랜덤 이름(`익명의 크레딧장례지도사`)이고,
투표자 id도 브라우저마다 자동 생성됩니다.

---

## 5. 지금 구조의 한계 (알고 계셔야 할 것)

| 항목 | 현재 | 나중에 |
|---|---|---|
| 스팸 | 로그인이 없어 누구나 글·투표 가능. 신고/차단 기능 없음 | Supabase Auth(카카오 로그인) + `status='hidden'` 운영 |
| 어뷰징 | 투표자 id가 브라우저 로컬 값이라 시크릿 창으로 중복 투표 가능 | Auth + IP/디바이스 제한 |
| 채택 권한 | 작성자 토큰의 해시 비교(간단 장치). 해시가 API로 읽히므로 결심한 사람은 위조 가능 | Auth로 작성자 확인 |
| 이미지 용량 | 무료 플랜 Storage 1GB까지 | 오래된 이미지 정리 or 유료 플랜 |
| 삭제 | 사이트에서 글 삭제 불가 | Supabase 대시보드에서 직접 삭제 |

전부 "초기 MVP"를 전제로 한 선택입니다. 실제로 사람이 몰리면 **1순위는 카카오 로그인 + 신고 버튼**입니다.

### 대시보드에서 바로 할 수 있는 운영
- 부적절한 글 숨기기: `update public.exhibits set status='hidden' where id='...';`
- 처방전 지우기: Table Editor에서 해당 행 삭제
- 득표수 손보기: `update public.exhibits set mel_count=0, rip_count=0 where id='...';` (표 기록은 별도이므로 필요하면 `exhibit_votes` 도 함께 정리)

---

## 6. 문제가 생기면

| 증상 | 원인 / 해결 |
|---|---|
| 화면 아래가 **노란 점(데모 모드)** | `config.js` 값이 비었거나 형식이 틀림. `https://` 로 시작하는지, anon 키를 넣었는지 확인 후 새로고침 |
| 빨간 배너 "Supabase에 연결하지 못했습니다" | URL 오타 / 프로젝트 일시정지(무료 플랜은 1주 미사용 시 일시정지) / RLS 미적용 |
| 글이 안 올라감 (400) | `supabase-schema.sql` 을 실행하지 않았거나 중간에 실패. SQL Editor에서 다시 전체 실행 |
| 사진·영상 업로드 실패 (403/413) | Storage 버킷 `exhibits` 가 없거나 용량 초과(사진 10MB·영상 30MB). 버킷의 `allowed_mime_types` 에 video/quicktime 이 빠져도 400 이 납니다 — Storage 메뉴에서 버킷 설정 확인 |
| 투표가 안 됨 | `toggle_vote` 함수 권한 문제. SQL Editor에서 함수 부분만 다시 실행 |
| 카카오톡 미리보기가 안 나옴 | `og:image` 가 상대 경로거나 캐시. 절대 주소로 바꾸고 카카오 디버거에서 캐시 삭제 |
| 예전 시안과 똑같이 보임 | 정상입니다. 디자인은 시안 그대로이고 저장 위치만 서버로 바뀌었습니다 |

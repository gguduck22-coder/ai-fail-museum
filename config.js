/* =====================================================================
   AI 멍충이 박물관 — 배포 설정 파일
   ---------------------------------------------------------------------
   ★ 여기 세 줄만 채우면 Supabase 연동(온라인 모드)으로 바뀝니다.
     비워 두면 예전 시안과 똑같이 '로컬 데모 모드'로 동작합니다
     (글·투표·처방전이 그 브라우저에만 저장됨).

   SUPABASE_URL      : Supabase 프로젝트 URL
                       예) https://abcdefghijklmnop.supabase.co
   SUPABASE_ANON_KEY : Supabase > Project Settings > API Keys > anon public 키
                       (service_role 키는 절대 넣지 마세요. 그건 서버 전용 비밀키입니다.)
   SITE_URL          : 배포된 사이트 주소 (공유 링크·OG 미리보기에 사용)
                       예) https://ai-fail-museum.pages.dev

   ※ anon 키는 원래 브라우저에 노출되는 공개 키입니다. 실제 보안은
     supabase-schema.sql 의 RLS(행 수준 보안) 정책이 담당합니다.
   ※ 값을 바꾼 뒤에는 index.html 의 og:image 도 아래처럼 절대 주소로
     바꿔 주세요(카카오톡 미리보기는 상대 경로를 읽지 못합니다).
       <meta property="og:image" content="https://내주소/assets/og-card.png">
   ===================================================================== */
window.MFM_CONFIG = {
  SUPABASE_URL: 'https://jztwcalmgkvoanbcjixt.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imp6dHdjYWxtZ2t2b2FuYmNqaXh0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NDA5MTUsImV4cCI6MjExMTQxNjkxNX0.oY4x38Sn7IZxJFNXY8WKeEv45y2nLNO1cVkIf1Z4UJ0',
  SITE_URL: 'https://gguduck22-coder.github.io/ai-fail-museum'
};

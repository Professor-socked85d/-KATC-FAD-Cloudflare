# V1.1.8.1 긴급 수정 안내

이미 V1.1.8이 설치된 운영 DB에는 **KATC_V1.1.8.1_HOTFIX.sql**만 적용한 후 **KATC_V1.1.8.1_CHECK.sql**을 실행하세요. 아래 V1.1.8 최초 설치 절차는 다시 수행하지 마세요. GitHub 저장소 백업 후 V1.1.8.1 ZIP의 내용물을 배포하고 /api/health revision 1.1.8.1을 확인하세요. Discord 오류 코드가 나오면 그 코드만 공유하세요. 비밀번호, 시크릿, OAuth 코드, 쿠키, 토큰은 공유하지 마세요. 실제 운영 DB/Discord 테스트 및 브라우저 렌더링 검증은 미완료입니다.

# KATC V1.1.8 설치 안내 (배포 후보)

## 1. 설치 전에
- 마지막 제공 V1.1.7 전체 배포 ZIP 및 외부 보안 검토 ZIP을 기준으로 통합했습니다. 이후 별도로 변경한 저장소 파일은 이 빌드에 포함되지 않습니다. 현재 GitHub 저장소와 비교하고 백업하세요.
- 기존 Supabase V1.1.7 R2와 V1.1.6 서비스 마이그레이션이 적용된 DB가 대상입니다. DB 백업을 먼저 확보하세요. 기존 계정이나 인사 기록을 초기화하지 마세요.
- 이번 빌드는 실제 운영 DB/Discord/Cloudflare에서 아직 테스트하지 않았습니다. 원래의 14개 검증 항목과 새 기능 검증 결과를 확인한 뒤 배포하세요.

## 2. SQL (먼저 실행)
1. Supabase SQL Editor에서 `KATC_V1.1.8_MIGRATION.sql` 전체를 한 번 실행. 마지막 결과 `V1.1.8 migration applied` 확인.
2. `KATC_V1.1.8_VERIFICATION.sql` 전체 실행. 모든 passed=true인지 확인. 임시 시험 인원, 사건, 겸직, 승인 요청은 내부 서브트랜잭션으로 되돌립니다. 오류 발생 시 결과를 공유하고 배포를 중단하세요. 테스트용 빈 보직이 없으면 해당 항목은 검증할 수 없습니다.
3. 실제 현직자가 맞는지 인사 시트를 확인. 제1기갑여단의 제공 명단은 완전히 새로운 닉네임이고 보직이 비어 있는 경우만 추가하며 기존 기록을 덮어쓰지 않습니다.

## 3. GitHub / Cloudflare Pages
1. 저장소 폴더 백업. `.git` 및 사용자 로컬 설정 보존. 전체 ZIP을 풀어 기존 배포 파일을 교체합니다. ZIP 내부에는 public/, functions/, security-limiter/가 바로 들어 있습니다. 기존 Pages 빌드 출력 디렉터리 public 유지.
2. GitHub Desktop에서 변경 검토 → Commit → Push origin. Cloudflare Pages 배포 결과 확인.
3. 기존 환경변수 보존. 이미 설정한 Production Discord 변수 5개: DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET (Secret), DISCORD_GUILD_ID, DISCORD_VERIFIED_ROLE_ID, DISCORD_REDIRECT_URI. 콜백은 `https://katc-portal.pages.dev/api/auth/discord/callback`이며 Discord Developer Portal에도 동일하게 등록되어야 합니다. 다른 호스트에서 테스트하려면 해당 호스트용 URI 및 환경 설정을 별도로 구성하세요.
4. `/api/health`에서 버전 확인. 인트라넷 Admin 로그인, 기존 인사 시트·조직도·법령·일정·청원 등 먼저 확인.

## 4. Discord / RoDI 인증
- Discord OAuth 범위: identify, guilds.members.read, connections. KATC 서버의 인증 역할과 `[그룹랭크] Roblox Username` 닉네임 형식을 서버에서 검증합니다. Roblox 공개 사용자 조회는 사용자 ID와 이름 확인에만 사용하며 Roblox 자체 OAuth는 신규 가입에서 사용하지 않습니다.
- RoDI의 실제 설정에서 일반 회원 닉네임 변경 권한 제거, Roblox 그룹을 필수 조건으로 설정, 탈퇴/인증 해제 시 역할 회수를 확인하세요. 관리자도 인증 역할을 함부로 부여해서는 안 됩니다.
- Discord 연결 목록에서 동일한 검증된 Roblox ID를 확인하지 못하면 실제 계정을 생성하지 않고 승인 요청만 등록합니다. Admin은 Discord ID와 RoDI의 실제 인증 정보를 별도로 대조한 다음 승인하세요. 닉네임만 보고 승인하지 마세요. 승인 후 사용자가 다시 Discord 인증하여 가입합니다. 승인 유효기간 7일.
- 기존 회원은 기존 비밀번호로 로그인 후 Discord 연결 메뉴에서 재인증합니다. 기존 계정이나 Admin 권한을 닉네임으로 자동 인수하지 않습니다. Admin 복구 로그인은 유지됩니다.
- 연동 회원은 Discord 재인증으로 로그인하거나 기존 비밀번호 로그인 시 서버의 역할 확인을 받습니다. Discord 액세스 토큰은 서버에서 암호화 저장되며 최대 7일 후에는 다시 Discord 인증이 필요합니다. 세션 중 역할 확인은 최대 약 5분 간격입니다. 실제 RoDI 동기화 주기가 길면 회수에 추가 지연이 생길 수 있습니다.
- 실제 회원과 미인증 사용자로 가입/기존 계정 연결/역할 제거/재로그인/중복 가입을 확인하세요. Discord API 오류 시 연동 인증은 실패하도록 구성했습니다.
- 기본 신규 인증 모드는 Discord입니다. 신규 Discord 가입자를 만들기 전 문제가 발견되면 임시로 Production `KATC_AUTH_MODE=roblox` (Text) 설정으로 구 인증 경로를 활성화할 수 있습니다. 새 Discord 사용자 생성 이후에는 V1.1.7로 무조건 되돌리지 말고 호환성을 검토하세요. 기존 Roblox 환경변수는 아직 삭제하지 마세요.

## 5. 보안 요청 제한기 (별도 배포 필요)
- ZIP은 Worker 배포를 자동 수행하지 않습니다. 기존 제한 외에 신규 분산 제한 기능은 바인딩이 있어야 동작합니다. 먼저 Pages를 정상 동작 상태로 확인하세요.
- `security-limiter/`에서 Cloudflare 계정에 연결된 Wrangler로 `npx wrangler deploy` 실행. 배포 대상 계정과 Worker 이름 `intranet-security-limiter` 확인.
- Pages > Settings > Bindings에서 Durable Object 추가: 이름 `SECURITY_LIMITER`, Worker `intranet-security-limiter`, 클래스 `SecurityRateLimiter`. Preview/Production은 필요에 따라 각각 설정 후 재배포.
- 초기에는 `REQUIRE_SECURITY_LIMITER`를 설정하지 않거나 false 유지. 연결과 정상 요청, 제한 응답(429), 사용량을 확인한 후 필수화 여부 결정. true이면 제한기 장애 시 API가 503으로 거절할 수 있습니다. 요금제와 사용량은 직접 확인하세요.
- 서버 측 요청 크기, 타임아웃, 인증 및 권한 검사 보완을 포함합니다. Cloudflare 엣지 DDoS 정책·WAF·계정 보안·전체 기존 RLS를 완벽하게 검증한 것은 아닙니다. Service Role Key는 서버에만 유지하세요.

## 6. 새 기능 운영
- 전군/부대 소개/조직도: 주 소속 기반 중복 제거 총원, 직속/예하 포함/겸직 수, 군인·군무원 계급별 집계. 승인된 활동/휴가 인원만 포함하고 기밀 직책 제외. 예하 포함 수는 상급과 겹치므로 합산 금지. 기존 중복 레코드는 관리 화면에서 확인 후 정리; 임의 삭제 없음.
- 인트라넷: 인원 현황, 겸직 관리, 군사법원 사건 및 국선대리인 관리, Discord 승인 관리. 군무원 1~9급 직급 선택 가능. 군사법원 사건/대표 명단은 실제 자료가 없으므로 빈 상태로 시작합니다. 공개용 사건 제목·결정만 입력/공개하며 민감한 신원·증거는 공개 금지. 국선대리인 명단은 공개 동의된 커뮤니티 닉네임만 등록.
- 공개 군사법원 탭 및 일정에 공개 사건만 표시. 별도 실제 법률 기관이 아닌 커뮤니티 역할입니다.
- 한국어/영어 핵심 공개 UI를 추가했습니다. 전체 신규 관리 화면 및 기존 FAD 11개 언어의 신규 문자열 완전 번역 검수는 미완료입니다.

## 7. 검증 범위
- 로컬 JavaScript 구문 검사, 모의 API 인증/역할/승인/요청 제한 테스트, ZIP 무결성 검사.
- 실제 PostgreSQL 실행, 실사용 Discord OAuth, 실제 Cloudflare Durable Object 배포, 전 페이지 브라우저 E2E 및 공격 부하 테스트는 미실시. 실환경 검증 전에는 보안 완성판으로 간주하지 마세요.

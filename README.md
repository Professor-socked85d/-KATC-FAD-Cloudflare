# KATC 외무부 복구판 — Cloudflare Pages + Supabase

기존 Railway 배포용 파일과 섞지 말고, **새 GitHub 저장소에 이 ZIP의 내부 파일 전체를 올리세요.** 두 웹사이트는 각각 별도 저장소, Cloudflare Pages 프로젝트, Supabase 프로젝트를 사용합니다. Python이나 유료 상시 서버는 필요하지 않습니다. 무료 요금제 범위 내에서 사용하되, 실제 사용량과 서비스 정책에 따라 한도가 적용됩니다.

## 1. Supabase 초기 설정 (사이트별로 한 번)
1. https://supabase.com/dashboard 에서 별도의 새 프로젝트를 만듭니다. 외무부와 국정원 프로젝트를 혼합하지 않습니다.
2. SQL Editor → New query에서 `setup.sql` 파일의 내용 전체를 복사하여 Run 합니다. 이 파일은 브라우저에 공개되지 않습니다.
3. Authentication → Providers / Sign In 설정에서 Email 로그인은 켜고 신규 공개 회원가입(Allow new users to sign up)은 끕니다.
4. Authentication → Users → Add user → Create user에서 이메일 **`admin@accounts.example.com`** 및 새 강력한 비밀번호를 입력하고 Auto Confirm(이메일 확인 완료)으로 생성합니다. 실제 메일을 받는 주소가 아니라 내부 사용자명 매핑용입니다. 비밀번호는 이전 대화에 노출된 값 대신 새로운 고유한 값을 사용하세요.
5. SQL Editor에서 `admin-setup.sql`의 내용을 실행합니다. 결과에 `admin / owner / true`가 보여야 합니다. 생성되지 않았으면 4번을 확인합니다.
6. Project Settings → API Keys → Legacy API Keys에서 **anon / service_role** JWT 키를 확인합니다. Project URL도 확인합니다(예: `https://<project-ref>.supabase.co`). service_role은 절대 공개 저장소, 브라우저 JavaScript, 스크린샷에 넣지 않습니다. 이 구현은 legacy JWT 키용입니다. 프로젝트에서 legacy 키가 제공되지 않으면 현 버전을 그대로 배포할 수 없습니다.

## 2. GitHub
새 비공개 저장소에 ZIP을 푼 내부 전체를 업로드합니다. 폴더 구조가 반드시 다음과 같아야 합니다.
```
repository/
  public/
    index.html
    _headers
    _routes.json
    ...
  functions/
    api/
      [[path]].js
  setup.sql
  admin-setup.sql
  README.md
  .gitignore
```
`public`과 `functions` 폴더 자체를 드래그합니다. `[[path]].js` 파일명은 그대로 유지합니다. 두 사이트 ZIP을 한 저장소에 합치면 안 됩니다.

## 3. Cloudflare Pages 배포
1. https://dash.cloudflare.com/ → Workers & Pages → Create application → Pages → Connect to Git(또는 Import an existing Git repository). Workers 단독이 아니라 **Pages** 프로젝트를 선택합니다.
2. 저장소 선택, Production branch `main`, Framework preset `None`, Build command 공란, Build output directory **`public`**, Root directory 공란(저장소 루트).
3. 프로젝트 Settings → Variables and Secrets에 아래 3개를 Production 환경에 설정합니다(Preview를 운영한다면 별도로 테스트 프로젝트를 사용하세요).
   * `SUPABASE_URL`: 프로젝트 URL
   * `SUPABASE_ANON_KEY`: legacy anon JWT
   * `SUPABASE_SERVICE_ROLE_KEY`: legacy service_role JWT. 반드시 **Secret/Encrypt** 형식
4. 설정을 저장하고 다시 배포합니다. Pages가 `functions/api/[[path]].js`를 서버 함수로 빌드하고 `public/`만 정적 사이트로 배포합니다.
5. `https://프로젝트이름.pages.dev/api/health`가 `{"ok":true}`를 응답하는지 확인합니다. 이것은 환경변수/라우팅 확인용이며 DB까지 연결됐음을 뜻하지 않습니다. 사이트에서 로그인 및 저장도 직접 확인합니다.
6. 접속 주소는 Pages 프로젝트의 발급 주소를 사용합니다. 기존 Railway 도메인은 자동 이전되지 않습니다. 별도 소유 도메인은 Cloudflare Pages Custom domains에서 연결할 수 있습니다.

## 4. 로그인
웹사이트에서 아이디 `admin`(이메일 아님), 위에서 설정한 비밀번호로 로그인합니다. 공개 회원가입은 없습니다. 최고관리자는 사이트 내에서 사용자 계정 생성/삭제/비활성화/비밀번호 재설정을 할 수 있습니다. 각 사이트에 다른 비밀번호를 쓰세요. 사용자 비밀번호 12자 이상. 기존 Railway 관리자 암호/계정은 자동으로 이전되지 않습니다.

### 외무부 데이터 및 장애 복구
기존 외무부의 11개 언어, 세계지도, 조직도, 협정문, 채용, 관리자 기능, 10초 슬라이드 애니메이션을 유지했습니다. 서버 요청 실패 시 공개 자료의 배포 시점 스냅샷으로 표시하고 관리 기능만 중단합니다. 스냅샷은 최신 서버 데이터가 아닙니다. 서버 복구 후 새로고침하세요.

기존 Railway Volume의 실시간 데이터는 확보하지 못했습니다. 새 DB에는 이전 배포 소스의 공개 초기 데이터가 들어갑니다. 관리자가 변경한 기존 자료를 유지하려면 Railway Volume의 `fad.sqlite3` 또는 `content` 테이블의 JSON 백업이 필요합니다. 기존 프로젝트는 삭제하지 말고 백업을 확보한 후 이전하세요. 공개 스냅샷에는 공개용 자료만 두어야 합니다. 기존 DB 백업이나 비밀번호 해시를 GitHub에 올리지 마세요.

## 5. 보안 및 운영 제한
* 로그인은 Supabase Auth의 비밀번호 인증을 사용합니다. 세션은 서버 측에 토큰 해시로 저장되며 Secure/HttpOnly/SameSite 쿠키와 CSRF 검사, 서버 측 권한 검사, DB RLS/브라우저 직접 DB 권한 차단을 적용했습니다.
* Supabase service_role 키는 RLS를 우회하므로 Cloudflare의 서버 비밀 변수만 사용합니다. 실수로 노출하면 즉시 키를 회전하세요.
* 로그인 실패 횟수 제한(사용자+IP 기준 10회/10분)과 계정 비활성화/비밀번호 변경 시 세션 폐기를 구현했습니다. 2단계 인증은 이번 버전에 미포함입니다. 운영 전 별도 보안 검토를 권장합니다.
* 무료 사용량은 보장된 무제한이 아닙니다. Supabase 휴면 프로젝트 일시중지, Cloudflare 함수 요청량 및 기타 사용량 제한을 확인하세요.
* 실제 국가기밀, 실제 기관의 비공개 문서, 민감한 개인정보를 업로드하지 마세요. 다운로드 권한을 주면 파일 복사/재배포까지 기술적으로 완전히 방지할 수는 없습니다. 기록은 서버에서 처리한 다운로드 요청 기록이지 화면 열람/스크린샷 기록이 아닙니다.
* 이번 코드의 브라우저 UI 및 모의 Supabase API 검사를 수행했지만, 실제 사용자 프로젝트/네트워크에서 통합 배포 테스트는 아직 하지 않았습니다. 운영 전에 테스트용 비공개 문서로 다른 권한 계정의 접근 차단을 확인하세요.

공식 문서: https://developers.cloudflare.com/pages/functions/get-started/ · https://developers.cloudflare.com/pages/configuration/build-configuration/ · https://supabase.com/docs/guides/storage/security/access-control

## 복구 버전 r20261130b
이 ZIP의 파일을 모두 함께 업로드하세요. 이전 버전의 HTML/JS를 혼용하지 마세요. 기존 데이터베이스/Volume 및 환경변수는 그대로 둡니다. 공개 화면은 API 실패 시 배포 당시의 공개 데이터로 표시되며, 관리자 기능은 정상 API 연결이 필요합니다. 브라우저의 이전 파일 캐시를 피하기 위해 CSS/JS 실제 파일명을 변경했습니다.

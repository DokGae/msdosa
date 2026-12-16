# msdosa

미싱도사의 중고 미싱 상품과 수리 상담을 소개하는 웹사이트입니다. 고객은 브랜드와 판매 상태로 상품을 찾을 수 있고, 관리자는 상품 사진과 설명, 판매 상태, 인증 여부를 관리할 수 있습니다.

## Cloudflare Workers

D1·R2 연결과 운영 관리자 설정은 [Cloudflare 운영 안내](CLOUDFLARE.md)를 참고하세요.

## 로컬 Python 실행

Python 3.9 이상과 최신 브라우저가 필요합니다. Python 표준 라이브러리만 사용합니다.

1. 저장소 루트에서 최초 한 번 `python3 server.py setup`을 실행합니다. 관리자 아이디와 12자 이상의 비밀번호를 직접 지정합니다.
2. `python3 server.py`를 실행합니다. 서버가 동작하는 동안 터미널을 열어 둡니다.
3. [고객 화면](http://127.0.0.1:48731/) 또는 [관리자 로그인](http://127.0.0.1:48731/admin)을 엽니다.
4. 종료할 때 서버 터미널에서 Ctrl+C를 누릅니다.

Python 서버는 127.0.0.1에만 바인딩합니다. 외부에 공개하거나 프록시로 전달하지 마세요. 상품 구매 문의와 수리 상담은 같은 페이지에서 전화와 카카오톡으로 연결합니다.

## 데이터 관리

관리자 계정과 상품 데이터는 사용자 홈 아래 `Library/Application Support/MisingDosaPreview/shop.sqlite3`에 저장됩니다. 같은 사용자 계정에서 실행한 다른 체크아웃도 이 저장소를 공유합니다. 상품 등록과 설정 방법은 [관리자 안내](ADMIN.md)를 확인하세요.

## 자산

[제품 사진 출처](sources.txt) · [배너 출처와 규격](banners/README.md) · [Pretendard 라이선스](fonts/LICENSE)

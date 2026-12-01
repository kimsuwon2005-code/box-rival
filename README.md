# BOX RIVAL

같은 박스 사람들과 경쟁하며 성장하는 AI 크로스핏 훈련 프로그램

## 핵심 기능
- **박스 인증**: CrossFit 공식 지부 박스를 등록하고 가입해요. 관리자가 Firestore에서 `boxes/{박스ID}.verified`를 `true`로 바꾸면 ✓ 표시가 붙어요.
- **AI 데일리 와드**: Firebase AI Logic(Gemini)이 매일 와드를 짜고, 박스 멤버 모두 같은 와드를 수행해요.
- **기록 + 전략 공유**: For Time / AMRAP / 근력 기록, Rx·Scaled, 타이브레이크, 세트 분배 전략 메모, 전략 영상 링크.
- **박스 리더보드와 라이벌**: 박스 안 순위와 바로 위 멤버와의 차이를 보여 줘요.

## 사용 기술
| 구분 | 기술 |
| --- | --- |
| 화면 | HTML · CSS · JavaScript (빌드 과정 없음) |
| 로그인 | Firebase Authentication (이메일/비밀번호) |
| 데이터 | Cloud Firestore (`users`, `boxes`, `members`, `wods`, `scores`) |
| AI | Firebase AI Logic → Gemini Developer API |
| 배포 | GitHub Pages |

## 파일 구성
- `index.html` — 화면 뼈대
- `style.css` — 디자인
- `app.js` — 앱 동작 (로그인, 박스, 와드, 기록, 리더보드)
- `firebase-config.js` — Firebase 웹 앱 설정값, 사용할 Gemini 모델
- `firestore.rules` — Firestore 보안 규칙 (콘솔에 게시한 내용과 같음)

> Firebase 웹 설정값(apiKey 등)은 공개되어도 되는 앱 식별 정보예요. Gemini API 키 같은 비밀키는 코드에 들어 있지 않아요.

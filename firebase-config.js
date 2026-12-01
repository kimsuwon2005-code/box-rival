// Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹 앱)에서 복사한 설정값
// (이 값은 공개되어도 되는 웹 앱 식별 정보예요. 보안은 Firestore 규칙과 인증으로 지켜요.)
export const firebaseConfig = {
  apiKey: "AIzaSyAlNftk3ric25MLcpFfPmfkrP-f9W-b5PA",
  authDomain: "box-rival.firebaseapp.com",
  projectId: "box-rival",
  storageBucket: "box-rival.firebasestorage.app",
  messagingSenderId: "566431737790",
  appId: "1:566431737790:web:21e4c8b8ef84f4f7153bef"
};

// Firebase AI Logic으로 부를 Gemini 모델 (앞에서부터 시도, 안 되면 다음 모델)
export const GEMINI_MODELS = ["gemini-3.1-flash-lite", "gemini-3-flash-preview", "gemini-2.5-flash", "gemini-2.5-flash-lite"];

// App Check(Fraud Defense / reCAPTCHA) 사이트 키 — 공개 키라 코드에 넣어도 돼요
export const RECAPTCHA_SITE_KEY = "6LfPrTsuAAAAAIb5-eVbbWoI7C0ehL0LDq0N6-zX";

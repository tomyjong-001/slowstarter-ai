# Cloudflare Workers 무료 LLM 프록시 (방문자 무키 실시간 대화용)

1. [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Workers & Pages → Create Worker**
2. `worker.js` 붙여넣고 **Deploy**
3. **Settings → Variables and Secrets**에 `GEMINI_API_KEY` (Secret, [Google AI Studio](https://aistudio.google.com/apikey) 무료 발급) 추가
4. Worker 주소를 `ai-chat.js`의 `DEFAULT_PROXY_URL`에 넣고 푸시하면 모든 방문자가 키 없이 실시간 Gemini와 대화합니다.

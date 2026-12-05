/**
 * Cloudflare Workers 무료 LLM 프록시 (Google Gemini 2.5 Flash)
 * - 하루 100,000회 무료 티어로 GitHub Pages 방문자 모두가 API 키 없이 실시간 LLM 대화 가능!
 * - 설정: Cloudflare Dashboard -> Workers -> Settings -> Variables and Secrets -> GEMINI_API_KEY (Secret) 등록
 */
const ALLOWED_ORIGIN = "https://tomyjong-001.github.io";

export default {
  async fetch(request, env) {
    const cors = {
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: cors });

    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages.slice(-12) : [];
      const sysMsg = messages.find(m => m.role === "system")?.content || "친절한 한국어 AI 친구입니다.";
      const contents = messages
        .filter(m => m.role !== "system")
        .map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content || "").slice(0, 2500) }] }));

      const model = env.GEMINI_MODEL || "gemini-flash-latest";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysMsg }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1200 },
        }),
      });
      const data = await r.json();
      if (!r.ok) {
        return new Response(JSON.stringify({ error: data.error?.message || "LLM Error" }), {
          status: r.status,
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      const reply = data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
      return new Response(JSON.stringify({ reply }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    } catch (e) {
      return new Response(JSON.stringify({ error: String(e) }), {
        status: 500,
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }
  },
};

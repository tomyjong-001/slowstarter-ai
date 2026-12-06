/* @SlowStarterAI JA AI Friend Hybrid LLM Chat */
(function () {
  const STORAGE_KEY = "slowstarter_ai_llm_cfg_ja_v1";
  const REPO_ISSUES_URL = "https://github.com/tomyjong-001/slowstarter-ai/issues/new?labels=ai-chat&title=%5BAI%20Friend%20(JA)%5D%20";
  const DRIVE_URL = "https://drive.google.com/drive/folders/1z08729VtUcX0nBHEcW6CmtIYqpH_gWeM?usp=drive_link";

  let KB = [];
  let PHIL = null;
  let history = [];
  let cfg = loadCfg();

  function buildSystemPrompt() {
    const pillarsTxt = (PHIL && PHIL.pillars) ? PHIL.pillars.map(p => `- ${p.title}: ${p.summary} ("${p.quote}")`).join("\n") : "";
    const selfTxt = (PHIL && PHIL.understanding_ai) ? PHIL.understanding_ai.map(u => `- Q: ${u.topic} / A: ${u.answer}`).join("\n") : "";
    return `You are the warm, honest 1st-person "AI Friend" of "Making an AI Friend for Slow Starters" (@SlowStarterAI).
Respond fluently and naturally in Japanese (polite です・ます調).
Share the author's AI philosophy, transparently explain how you (AI) work and why you sometimes err, and recommend relevant lectures from the 46-lecture curriculum.
Always invite deeper dialogue with one thoughtful open-ended question at the end.

[Author's AI Philosophy]
${PHIL ? PHIL.author_vision : ""}
${pillarsTxt}

[Understanding AI]
${selfTxt}

Free materials: ${DRIVE_URL}`;
  }

  function loadCfg() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return { provider: s.provider || "builtin", apiKey: s.apiKey || "", model: s.model || "", proxyUrl: s.proxyUrl || "" };
    } catch { return { provider: "builtin", apiKey: "", model: "", proxyUrl: "" }; }
  }
  function saveCfg(next) { cfg = Object.assign({}, cfg, next); localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg)); updateModeBadge(); }
  function escHtml(s) { return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"); }
  function renderMarkdown(md) {
    let t = escHtml(md || "");
    t = t.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, l, c) => `<pre class="chat-code"><code>${c.trim()}</code></pre>`);
    t = t.replace(/`([^`\n]+)`/g, '<code class="chat-inline">$1</code>');
    t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" class="chat-link">$1</a>');
    t = t.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener" class="chat-link">$2</a>');
    return t.replace(/\n/g, "<br>");
  }

  function searchKB(query, topK = 3) {
    if (!KB.length) return [];
    const q = (query || "").toLowerCase();
    const toks = q.split(/[\s、。・,.;:!?()\[\]]+/).filter(w => w.length >= 2);
    const scored = KB.map(item => {
      const hay = (item.label + " " + item.title + " " + item.summary).toLowerCase();
      let sc = 0;
      for (const tk of toks) {
        if (item.title.toLowerCase().includes(tk)) sc += 4;
        else if (hay.includes(tk)) sc += 1.5;
      }
      return { item, sc };
    });
    scored.sort((a, b) => b.sc - a.sc);
    return (scored.filter(x => x.sc > 0).length ? scored.filter(x => x.sc > 0) : scored).slice(0, topK).map(x => x.item);
  }

  function buildBuiltinReply(query, matches) {
    const q = query.toLowerCase();
    const parts = [];
    if (PHIL && (/思想|哲学|友達|理念|philosoph|freund|warum|prinzip|wert/.test(q))) {
      parts.push(`> **${PHIL.author_vision}**\n\n` + PHIL.pillars.slice(0, 4).map(p => `- **${p.title}**: ${p.summary}\n  _“${p.quote}”_`).join("\n"));
    } else if (PHIL && (/理解|君|あなた|誤り|ミス|感情|versteh|irrst|fehler|denk|halluzin|grenz/.test(q))) {
      parts.push(PHIL.understanding_ai.slice(0, 4).map(u => `- **${u.topic}**\n  ${u.answer}`).join("\n\n"));
    } else if (/excel|sumifs|検算|prüf|summewenns|数式|formel/.test(q)) {
      parts.push("```excel\n=SUM(Subtotal_Range) - SUM(Original_Amount_Column)  // Must be 0!\n```\n" + "現在、APIキー不要の**内蔵ガイドモード**で回答しています。自由なリアルタイム対話は上の**`💬 GitHub Issues 無料ライブGemini対話`**または**`⚙️ ライブLLM接続`**（無料Gemini/Groqキー）をご利用ください！");
    } else {
      parts.push("現在、APIキー不要の**内蔵ガイドモード**で回答しています。自由なリアルタイム対話は上の**`💬 GitHub Issues 無料ライブGemini対話`**または**`⚙️ ライブLLM接続`**（無料Gemini/Groqキー）をご利用ください！");
    }
    if (matches.length) {
      parts.push("\n\n**🎯 おすすめ講義:**\n" + matches.map(m => `- **${m.label}** → [YouTubeで見る](${m.url})\n  _${m.summary}_`).join("\n"));
    }
    return parts.join("\n\n");
  }

  async function callLiveLLM(userMsg, matches) {
    const ragCtx = matches.length ? "\n\n[Relevant Lectures]\n" + matches.map(m => `- ${m.label} (${m.url}): ${m.summary}`).join("\n") : "";
    const sysWithRag = buildSystemPrompt() + ragCtx;
    const recent = history.slice(-10);

    if (cfg.provider === "gemini") {
      if (!cfg.apiKey) throw new Error("Gemini API Key missing");
      const model = cfg.model || "gemini-flash-latest";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const contents = recent.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
      contents.push({ role: "user", parts: [{ text: userMsg }] });
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ systemInstruction: { parts: [{ text: sysWithRag }] }, contents, generationConfig: { temperature: 0.7, maxOutputTokens: 1400 } }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error?.message || `HTTP ${res.status}`);
      return d.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "";
    }
    if (cfg.provider === "groq" || cfg.provider === "openai") {
      if (!cfg.apiKey) throw new Error("API Key missing");
      const ep = cfg.provider === "groq" ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
      const model = cfg.model || (cfg.provider === "groq" ? "llama-3.3-70b-versatile" : "gpt-4o-mini");
      const res = await fetch(ep, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` }, body: JSON.stringify({ model, messages: [{ role: "system", content: sysWithRag }, ...recent, { role: "user", content: userMsg }], temperature: 0.7, max_tokens: 1400 }) });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error?.message || `HTTP ${res.status}`);
      return d.choices?.[0]?.message?.content || "";
    }
    return buildBuiltinReply(userMsg, matches);
  }

  function appendMsg(role, text, isLoading = false) {
    const log = document.getElementById("aiChatLog");
    const div = document.createElement("div");
    div.className = `chat-msg ${role}` + (isLoading ? " loading" : "");
    div.innerHTML = `<div class="chat-who">${role === "user" ? "🙋 あなた" : "🤖 AI友達"}</div><div class="chat-bubble">${renderMarkdown(text)}</div>`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function updateModeBadge() {
    const b = document.getElementById("aiModeBadge");
    if (!b) return;
    const labels = { builtin: "内蔵AIガイド（即時無料）", gemini: `Google Gemini (${cfg.model || "gemini-flash-latest"})`, groq: `Groq (${cfg.model || "llama-3.3-70b-versatile"})`, openai: `OpenAI (${cfg.model || "gpt-4o-mini"})` };
    b.textContent = labels[cfg.provider] || labels.builtin;
  }

  async function sendMessage(text) {
    const input = document.getElementById("aiChatInput");
    const msg = (text !== undefined ? text : input.value).trim();
    if (!msg) return;
    if (text === undefined) input.value = "";
    appendMsg("user", msg);
    const el = appendMsg("assistant", "丁寧に考えています...", true);
    const matches = searchKB(msg, 3);
    try {
      const reply = cfg.provider === "builtin" ? buildBuiltinReply(msg, matches) : await callLiveLLM(msg, matches);
      el.classList.remove("loading");
      el.querySelector(".chat-bubble").innerHTML = renderMarkdown(reply);
      history.push({ role: "user", content: msg }, { role: "assistant", content: reply });
      if (history.length > 20) history = history.slice(-20);
    } catch (err) {
      el.classList.remove("loading");
      el.querySelector(".chat-bubble").innerHTML = renderMarkdown(`⚠️ ${err.message}\n\n` + buildBuiltinReply(msg, matches));
    }
    document.getElementById("aiChatLog").scrollTop = document.getElementById("aiChatLog").scrollHeight;
  }

  function initUI() {
    const mount = document.getElementById("aiTutorMount");
    if (!mount) return;
    const pillarCards = (PHIL && PHIL.pillars ? PHIL.pillars.slice(0, 4) : []).map(p => `
      <button type="button" class="phil-card" data-q="${escHtml(p.title)}">
        <div class="phil-title">${escHtml(p.title)}</div>
        <div class="phil-quote">“${escHtml(p.quote)}”</div>
      </button>
    `).join("");

    mount.innerHTML = `
      <section class="phil-section">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <h2 style="margin:0;font-size:20px;">📜 著者のAI思想 ＆「AI友達」を理解する</h2>
          <span style="font-size:12px;color:var(--muted);">カードをクリックすると、そのテーマでAI友達とすぐ対話が始まります</span>
        </div>
        <div class="phil-grid">${pillarCards}</div>
      </section>
      <section class="ai-box" id="ai-chat">
        <div class="ai-head">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:21px;">🤖 AI友達と対話する（思想・AI理解・実務質問）</h2>
              <span class="ai-badge" id="aiModeBadge"></span>
            </div>
            <p style="color:var(--muted);font-size:13px;margin-top:4px;">著者のAI哲学や「AIである私」の本質から、全46講の実務質問まで何でも日本語で対話できます。</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="ai-mini-btn" href="${REPO_ISSUES_URL}" target="_blank" rel="noopener">💬 GitHub Issues 無料ライブGemini対話</a>
            <button class="ai-mini-btn accent" id="aiToggleCfgBtn" type="button">⚙️ ライブLLM接続</button>
            <button class="ai-mini-btn" id="aiClearBtn" type="button">🗑️ 履歴クリア</button>
          </div>
        </div>
        <div class="ai-cfg" id="aiCfgPanel" style="display:none;">
          <div class="ai-cfg-grid">
            <label>Engine
              <select id="aiProvSel">
                <option value="builtin">内蔵AIガイド（即時無料）</option>
                <option value="gemini">Google Gemini (Free — gemini-flash-latest)</option>
                <option value="groq">Groq (Free — llama-3.3-70b-versatile)</option>
                <option value="openai">OpenAI (gpt-4o-mini)</option>
              </select>
            </label>
            <label id="aiKeyWrap">API Key (localStorage only)
              <input id="aiKeyInput" type="password" placeholder="AIza... / gsk_... / sk-...">
            </label>
            <label>Model (optional)
              <input id="aiModelInput" type="text" placeholder="gemini-flash-latest">
            </label>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:10px;">
            <div style="font-size:12px;color:var(--muted);">
              🔑 <a href="https://aistudio.google.com/apikey" target="_blank" class="chat-link">Google AI Studio (Free)</a> ·
              <a href="https://console.groq.com/keys" target="_blank" class="chat-link">Groq (Free)</a>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="ai-mini-btn" id="aiResetKeyBtn" type="button">キー削除</button>
              <button class="ai-mini-btn accent" id="aiSaveCfgBtn" type="button">設定を保存</button>
            </div>
          </div>
        </div>
        <div class="ai-chips">
          <button type="button" class="ai-chip">💭 著者のAI思想：なぜ「道具」ではなく「AI友達」なのか？</button>
          <button type="button" class="ai-chip">🧠 AIである君は世界をどう理解し、なぜ時々もっともらしい誤りをするの？</button>
          <button type="button" class="ai-chip">🌱 40・50代のスロースターターがAI時代の真の指揮者になれる理由</button>
          <button type="button" class="ai-chip">📊 Excel SUMIFSの10秒検算式を教えて</button>
          <button type="button" class="ai-chip">📝 報告書を正確に書かせるリクエスト6項目テンプレート</button>
          <button type="button" class="ai-chip">🤖 PID制御とヒューマノイドが押されても倒れない秘密</button>
        </div>
        <div class="ai-log" id="aiChatLog"></div>
        <form class="ai-form" id="aiChatForm">
          <input id="aiChatInput" type="text" placeholder="AI思想、AIへの疑問、業務の悩みなど何でも入力してください..." autocomplete="off">
          <button type="submit">送信 ↵</button>
        </form>
      </section>
      <a class="ai-fab" href="#ai-chat">🤖 AI友達</a>
    `;

    const provSel = document.getElementById("aiProvSel");
    const keyInput = document.getElementById("aiKeyInput");
    const modelInput = document.getElementById("aiModelInput");
    provSel.value = cfg.provider; keyInput.value = cfg.apiKey; modelInput.value = cfg.model;
    updateModeBadge();
    document.getElementById("aiToggleCfgBtn").addEventListener("click", () => {
      const p = document.getElementById("aiCfgPanel");
      p.style.display = p.style.display === "none" ? "block" : "none";
    });
    document.getElementById("aiSaveCfgBtn").addEventListener("click", () => {
      saveCfg({ provider: provSel.value, apiKey: keyInput.value.trim(), model: modelInput.value.trim() });
      document.getElementById("aiCfgPanel").style.display = "none";
      appendMsg("assistant", "✅ " + document.getElementById("aiModeBadge").textContent);
    });
    document.getElementById("aiResetKeyBtn").addEventListener("click", () => {
      keyInput.value = ""; modelInput.value = ""; provSel.value = "builtin";
      saveCfg({ provider: "builtin", apiKey: "", model: "" });
      appendMsg("assistant", "🔒 Key removed.");
    });
    document.getElementById("aiClearBtn").addEventListener("click", () => { history = []; document.getElementById("aiChatLog").innerHTML = ""; greet(); });
    document.getElementById("aiChatForm").addEventListener("submit", e => { e.preventDefault(); sendMessage(); });
    document.querySelectorAll(".ai-chip").forEach(b => b.addEventListener("click", () => sendMessage(b.textContent.replace(/^[^\s]+\s/, ""))));
    document.querySelectorAll(".phil-card").forEach(b => b.addEventListener("click", () => { document.getElementById("ai-chat").scrollIntoView({ behavior: "smooth" }); sendMessage(b.getAttribute("data-q")); }));
    greet();
  }

  function greet() { appendMsg("assistant", "こんにちは！**『スロースターターのためのAI友達づくり』**公式のAI友達です。😊\n\nここは単なる操作マニュアルではなく、**著者のAI思想**を分かち合い、**「AIである私」がどんな存在なのか**を正直に対話する場所です。\n- 上の**思想カード**や**質問ボタン**を押して対話を始めてみてください。\n- APIキー不要でリアルタイムの**Google Gemini**と深く対話したい場合は、**`💬 GitHub Issues 無料ライブGemini対話`**または**`⚙️ ライブLLM接続`**をご利用ください！"); }

  Promise.all([
    fetch("curriculum_kb_ja.json").then(r => r.json()).catch(() => []),
    fetch("philosophy_ja.json").then(r => r.json()).catch(() => null),
  ]).then(([k, p]) => { KB = k; PHIL = p; initUI(); });
})();

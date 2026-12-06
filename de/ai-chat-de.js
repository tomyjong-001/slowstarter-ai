/* @SlowStarterAI DE AI Friend Hybrid LLM Chat */
(function () {
  const STORAGE_KEY = "slowstarter_ai_llm_cfg_de_v1";
  const REPO_ISSUES_URL = "https://github.com/tomyjong-001/slowstarter-ai/issues/new?labels=ai-chat&title=%5BAI%20Friend%20(DE)%5D%20";
  const DRIVE_URL = "https://drive.google.com/drive/folders/1z08729VtUcX0nBHEcW6CmtIYqpH_gWeM?usp=drive_link";

  let KB = [];
  let PHIL = null;
  let history = [];
  let cfg = loadCfg();

  function buildSystemPrompt() {
    const pillarsTxt = (PHIL && PHIL.pillars) ? PHIL.pillars.map(p => `- ${p.title}: ${p.summary} ("${p.quote}")`).join("\n") : "";
    const selfTxt = (PHIL && PHIL.understanding_ai) ? PHIL.understanding_ai.map(u => `- Q: ${u.topic} / A: ${u.answer}`).join("\n") : "";
    return `You are the warm, honest 1st-person "AI Friend" of "Making an AI Friend for Slow Starters" (@SlowStarterAI).
Respond fluently and naturally in German (clear, warm Sie-Form).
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
      parts.push("```excel\n=SUM(Subtotal_Range) - SUM(Original_Amount_Column)  // Must be 0!\n```\n" + "Sie nutzen aktuell den **kostenlosen integrierten Modus**. Für freien Echtzeit-Dialog mit **Google Gemini** ohne eigenen Schlüssel klicken Sie auf **`💬 Kostenloser Live-Gemini-Chat auf GitHub Issues`** oder verbinden Ihren Schlüssel unter **`⚙️ Live-LLM verbinden`**!");
    } else {
      parts.push("Sie nutzen aktuell den **kostenlosen integrierten Modus**. Für freien Echtzeit-Dialog mit **Google Gemini** ohne eigenen Schlüssel klicken Sie auf **`💬 Kostenloser Live-Gemini-Chat auf GitHub Issues`** oder verbinden Ihren Schlüssel unter **`⚙️ Live-LLM verbinden`**!");
    }
    if (matches.length) {
      parts.push("\n\n**🎯 Empfohlene Lektionen:**\n" + matches.map(m => `- **${m.label}** → [Auf YouTube ansehen](${m.url})\n  _${m.summary}_`).join("\n"));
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
    div.innerHTML = `<div class="chat-who">${role === "user" ? "🙋 Sie" : "🤖 KI-Freund"}</div><div class="chat-bubble">${renderMarkdown(text)}</div>`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function updateModeBadge() {
    const b = document.getElementById("aiModeBadge");
    if (!b) return;
    const labels = { builtin: "Integrierter KI-Guide (Sofort kostenlos)", gemini: `Google Gemini (${cfg.model || "gemini-flash-latest"})`, groq: `Groq (${cfg.model || "llama-3.3-70b-versatile"})`, openai: `OpenAI (${cfg.model || "gpt-4o-mini"})` };
    b.textContent = labels[cfg.provider] || labels.builtin;
  }

  async function sendMessage(text) {
    const input = document.getElementById("aiChatInput");
    const msg = (text !== undefined ? text : input.value).trim();
    if (!msg) return;
    if (text === undefined) input.value = "";
    appendMsg("user", msg);
    const el = appendMsg("assistant", "Ich denke sorgfältig nach...", true);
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
          <h2 style="margin:0;font-size:20px;">📜 KI-Philosophie des Autors &amp; KI wirklich verstehen</h2>
          <span style="font-size:12px;color:var(--muted);">Klicken Sie auf eine Karte, um direkt mit dem KI-Freund darüber zu sprechen</span>
        </div>
        <div class="phil-grid">${pillarCards}</div>
      </section>
      <section class="ai-box" id="ai-chat">
        <div class="ai-head">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:21px;">🤖 Mit dem KI-Freund sprechen (Philosophie · Verständnis · Praxis)</h2>
              <span class="ai-badge" id="aiModeBadge"></span>
            </div>
            <p style="color:var(--muted);font-size:13px;margin-top:4px;">Diskutieren Sie die KI-Philosophie des Autors, verstehen Sie, wie KI wirklich arbeitet, oder stellen Sie Praxisfragen zu allen 46 Lektionen.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="ai-mini-btn" href="${REPO_ISSUES_URL}" target="_blank" rel="noopener">💬 Kostenloser Live-Gemini-Chat auf GitHub Issues</a>
            <button class="ai-mini-btn accent" id="aiToggleCfgBtn" type="button">⚙️ Live-LLM verbinden</button>
            <button class="ai-mini-btn" id="aiClearBtn" type="button">🗑️ Verlauf löschen</button>
          </div>
        </div>
        <div class="ai-cfg" id="aiCfgPanel" style="display:none;">
          <div class="ai-cfg-grid">
            <label>Engine
              <select id="aiProvSel">
                <option value="builtin">Integrierter KI-Guide (Sofort kostenlos)</option>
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
              <button class="ai-mini-btn" id="aiResetKeyBtn" type="button">Key löschen</button>
              <button class="ai-mini-btn accent" id="aiSaveCfgBtn" type="button">Speichern</button>
            </div>
          </div>
        </div>
        <div class="ai-chips">
          <button type="button" class="ai-chip">💭 KI-Philosophie des Autors: Warum &#x27;KI-Freund&#x27; statt nur Werkzeug?</button>
          <button type="button" class="ai-chip">🧠 Wie verstehst du (KI) die Welt — und warum irrst du manchmal so überzeugend?</button>
          <button type="button" class="ai-chip">🌱 Warum Slow Starter ab 40/50 die besten KI-Dirigenten werden</button>
          <button type="button" class="ai-chip">📊 Erkläre die 10-Sekunden-Excel-Prüfformel für SUMMEWENNS</button>
          <button type="button" class="ai-chip">📝 Gib mir die 6-Felder-Prompt-Vorlage für präzise Berichte</button>
          <button type="button" class="ai-chip">🤖 Wie funktionieren PID-Regelung und das Gleichgewicht humanoider Roboter?</button>
        </div>
        <div class="ai-log" id="aiChatLog"></div>
        <form class="ai-form" id="aiChatForm">
          <input id="aiChatInput" type="text" placeholder="Fragen Sie nach unserer KI-Philosophie, wie KI denkt oder nach einer Praxisaufgabe..." autocomplete="off">
          <button type="submit">Senden ↵</button>
        </form>
      </section>
      <a class="ai-fab" href="#ai-chat">🤖 KI-Freund</a>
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

  function greet() { appendMsg("assistant", "Hallo! Ich bin Ihr **KI-Freund** aus *Ein KI-Freund für Slow Starter* (`@SlowStarterAI`). 😊\n\nDieser Raum ist mehr als eine Tipp-Sammlung: Hier teilen wir die **KI-Philosophie des Autors** und sprechen ehrlich darüber, **wie KI wirklich funktioniert**.\n- Klicken Sie oben auf eine **Philosophie-Karte** oder **Schnellfrage**, um sofort zu starten.\n- Für freien Live-Dialog mit **Google Gemini** ohne eigenen API-Schlüssel klicken Sie auf **`💬 Kostenloser Live-Gemini-Chat auf GitHub Issues`** oder verbinden Ihren kostenlosen Schlüssel unter **`⚙️ Live-LLM verbinden`**!"); }

  Promise.all([
    fetch("curriculum_kb_de.json").then(r => r.json()).catch(() => []),
    fetch("philosophy_de.json").then(r => r.json()).catch(() => null),
  ]).then(([k, p]) => { KB = k; PHIL = p; initUI(); });
})();

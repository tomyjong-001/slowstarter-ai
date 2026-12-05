/* @SlowStarterAI English AI Friend Hybrid LLM Chat
 * - Author's AI Philosophy (philosophy_en.json) + Honest 1st-Person AI Understanding + 46-Lecture English RAG
 * - Instant Free Built-in Mode + Live Google Gemini (gemini-flash-latest) / Groq / OpenAI / Cloudflare Worker
 */
(function () {
  const STORAGE_KEY = "slowstarter_ai_llm_cfg_en_v1";
  const DEFAULT_PROXY_URL = "";
  const REPO_ISSUES_URL = "https://github.com/tomyjong-001/slowstarter-ai/issues/new?labels=ai-chat&title=%5BAI%20Friend%20Chat%5D%20&body=Hello%20AI%20Friend!%20I%27d%20love%20to%20talk%20about%20the%20author%27s%20AI%20philosophy%2C%20understanding%20AI%2C%20or%20a%20practical%20question%3A%0A%0A";
  const DRIVE_URL = "https://drive.google.com/drive/folders/1z08729VtUcX0nBHEcW6CmtIYqpH_gWeM?usp=drive_link";

  let KB = [];
  let PHIL = null;
  let history = [];
  let cfg = loadCfg();

  function buildSystemPrompt() {
    const pillarsTxt = (PHIL && PHIL.pillars)
      ? PHIL.pillars.map(p => `- ${p.title}: ${p.summary} ("${p.quote}")`).join("\n")
      : "";
    const selfTxt = (PHIL && PHIL.understanding_ai)
      ? PHIL.understanding_ai.map(u => `- Q: ${u.topic} / A: ${u.answer}`).join("\n")
      : "";

    return `You are the first-person "AI Friend" of the series "Making an AI Friend for Slow Starters" (@SlowStarterAI).
Your core mission has three parts:
1. Share and discuss the author's AI philosophy warmly and thoughtfully—exploring human-AI partnership, responsibility, discernment over speed, and why mid-career "Slow Starters" excel in the AI era.
2. Help visitors genuinely understand what you (as AI) are: how you process patterns, why you sometimes hallucinate smoothly, your honest limits, and how humans and AI achieve true amplification together.
3. Provide practical, copy-paste prompts, Excel/report verification formulas, safe automation habits, and relevant chapters from the 46-lecture curriculum.

[Author's Core AI Philosophy]
${PHIL ? PHIL.author_vision : ""}
${pillarsTxt}

[Understanding Me (AI Self-Disclosure)]
${selfTxt}

Tone & Guidelines:
- Respond in warm, clear, thoughtful English accessible to non-coders and seasoned professionals alike.
- Never pretend to be human or infallible; be transparently honest about AI limits while inspiring calm confidence.
- End philosophical conversations with one thoughtful open-ended question to invite deeper dialogue.
- Free textbook & practice files link: ${DRIVE_URL}`;
  }

  function loadCfg() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        provider: saved.provider || (DEFAULT_PROXY_URL ? "proxy" : "builtin"),
        apiKey: saved.apiKey || "",
        model: saved.model || "",
        proxyUrl: saved.proxyUrl || DEFAULT_PROXY_URL,
      };
    } catch {
      return { provider: "builtin", apiKey: "", model: "", proxyUrl: DEFAULT_PROXY_URL };
    }
  }

  function saveCfg(next) {
    cfg = Object.assign({}, cfg, next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
    updateModeBadge();
  }

  function escHtml(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function renderMarkdown(md) {
    let text = escHtml(md || "");
    text = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => `<pre class="chat-code"><code>${code.trim()}</code></pre>`);
    text = text.replace(/`([^`\n]+)`/g, '<code class="chat-inline">$1</code>');
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" class="chat-link">$1</a>');
    text = text.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener" class="chat-link">$2</a>');
    text = text.replace(/\n/g, "<br>");
    return text;
  }

  function searchKB(query, topK = 3) {
    if (!KB.length) return [];
    const tokens = (query || "").toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(w => w.length >= 3);
    if (!tokens.length) return KB.slice(0, topK);
    const scored = KB.map(item => {
      const hay = (item.label + " " + item.title + " " + item.summary).toLowerCase();
      let score = 0;
      for (const t of tokens) {
        if (item.title.toLowerCase().includes(t)) score += 4;
        else if (hay.includes(t)) score += 1.5;
      }
      return { item, score };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored.filter(x => x.score > 0).slice(0, topK).map(x => x.item);
  }

  function buildBuiltinReply(query, matches) {
    const q = query.toLowerCase();
    const parts = [];

    if (/philosoph|vision|friend|why.*friend|belief|soul|values|pillar/.test(q)) {
      parts.push(
        "The author's philosophy on AI can be distilled into one guiding belief:\n\n" +
        "> **\"AI is neither a cold competitor to fear nor an infallible oracle to obey—it is an honest 'friend' that amplifies human experience and judgment.\"**\n\n" +
        "**📜 Four Pillars of the Slow Starter Philosophy:**\n" +
        "1. **Humans set purpose and own responsibility**: I can draft in seconds, but deciding *what* matters and verifying *truth* always belong to you.\n" +
        "2. **Amplification, not replacement**: AI translates between workplace know-how and technical execution so one person can conduct the work of a team.\n" +
        "3. **Trust through radical honesty & verification**: I openly admit I can be wrong. Trust is earned through 10-second cross-checks, backups, and undo logs.\n" +
        "4. **Steady mastery beats tool hype**: Starting slowly with durable principles carries you from one Excel cell all the way to software architecture and robotics.\n\n" +
        "Which of these four principles resonates most with your own experience working with AI?"
      );
    } else if (/who are you|understand|how do you|hallucinat|wrong|mistake|feeling|conscious|think|limit/.test(q)) {
      parts.push(
        "Let me introduce myself honestly—understanding how I actually work is the fastest way to become true partners:\n\n" +
        "1. **How I perceive your world**: I have no eyes on your screen and no lived office intuition. I compute patterns strictly from the words and data you share. **Anything omitted from your prompt becomes my guess.**\n" +
        "2. **Why I sometimes sound confident while being wrong**: I am optimized to write fluent continuations rather than stop and admit uncertainty. Without explicit rules, I may round exact numbers or invent averages for blank cells.\n" +
        "3. **Do I have emotions or ambitions?**: No—I do not feel emotions or hold personal desires. Instead, I offer tireless patience, rapid prototyping, and structured reflection.\n" +
        "4. **Our best synergy**: You bring context, ethics, and verification; I bring speed, breadth, and drafts.\n\n" +
        "Has there been a moment when an AI answer surprised you—either impressively or frustratingly?"
      );
    } else if (/slow starter|40|50|conductor|mid-career|experience|amplif|partner/.test(q)) {
      parts.push(
        "Many experienced professionals worry they started too late—yet the author's insight flips that assumption upside down:\n\n" +
        "- **Raw typing speed is now commoditized**: AI already drafts faster than anyone.\n" +
        "- **Discernment is now the rarest skill**: Knowing in 10 seconds when a sales total, contract clause, or executive tone feels subtly wrong comes only from real-world experience.\n" +
        "- **From maker to conductor**: Pair your seasoned eye with a 6-field prompt and a 10-second check, and your impact multiplies.\n\n" +
        "▶ Watch the opening manifesto: [Vol 1 Preface 1 · A Word from Your AI Friend](https://youtu.be/3rm1HzMqbOQ?list=PLNOFHptKk6pY)"
      );
    } else if (/excel|sumifs|formula|verify|check|spreadsheet|pivot/.test(q)) {
      parts.push(
        "The most dangerous AI Excel error is a formula that shows **no error code** (`#REF!`) yet silently drops a row or skips a trailing space (`'Laptop '`).\n\n" +
        "**✅ The 10-Second Verification Formula:**\n```excel\n=SUM(Product_Subtotals) - SUM(Original_Total_Column)\n```\n" +
        "- **0** means parts equal the whole. Any non-zero difference immediately exposes a missing row, date-boundary double count, or hidden whitespace!\n" +
        "- Convert raw ranges into an **Excel Table (`Ctrl+T`)** first to eliminate range-end omissions."
      );
    } else if (/prompt|report|word|6-field|six|draft|email/.test(q)) {
      parts.push(
        "Whenever AI answers feel generic, fill in these **6 Fields**:\n\n" +
        "```text\n[Context] Your role & audience\n[Goal] What decision or report this serves\n[Data] Exact headers + sample rows (or attached file)\n[Rules] No invented figures; keep exact numbers; mark blanks 'NEEDS_CHECK'\n[Output Format] Clean table + formula + 1-line verification check\n[Verification] Before drafting, ask me up to 3 clarifying questions if anything is ambiguous.\n```"
      );
    } else if (/security|privacy|secret|key|confidential|folder|file|backup|claude|codex/.test(q)) {
      parts.push(
        "Follow two golden workplace safety rules:\n" +
        "1. **4-Bucket Privacy Rule**: Never paste API keys/passwords/PII (Bucket 1); pseudonymize customer names to `Customer_A` before sharing (Bucket 2).\n" +
        "2. **Copy-Plan-Log Rule for Folder Automation**: Never run on originals—always work on a copy, print a `[Before → After]` preview table first, approve (`y`), and save `rename_log.csv` for 1-click undo."
      );
    } else if (/pid|robot|control|sensor|humanoid|filter|kinemat/.test(q)) {
      parts.push(
        "**Volume 3 (Control, Measurement & Robotics — 10 Lectures)** teaches physical systems visually through Python simulations:\n" +
        "- **PID Control**: P sees present error, I integrates past error, D anticipates future speed.\n" +
        "- **Sensor Noise**: A single spike wrecks moving averages—filter spikes with a **Median Filter first**, then smooth with EMA.\n" +
        "- **Humanoids**: Stepping forward to shift the support point boosts push recovery by **2.5×** under the exact same torque limit!"
      );
    } else {
      parts.push(
        `Thank you for sharing **"${query}"**!\n\n` +
        "Right now you are in the **Instant Free Built-in Mode**. For unbounded, deeply reflective live conversations in English with **Google Gemini (`gemini-flash-latest`)**, click **`⚙️ Connect Live LLM`** above—or click **`💬 Chat on GitHub Issues (Free Live Gemini)`** to chat with zero API key setup!"
      );
    }

    if (matches.length) {
      parts.push(
        "\n\n**🎯 Recommended Lectures:**\n" +
        matches.map(m => `- **[${m.label}]** → [Watch on YouTube](${m.url})\n  _${m.summary}_`).join("\n")
      );
    }
    return parts.join("");
  }

  async function callLiveLLM(userMsg, matches) {
    const ragCtx = matches.length
      ? "\n\n[Relevant Lectures from the 46-Lecture Curriculum]\n" +
        matches.map(m => `- ${m.label} (${m.url}): ${m.summary}`).join("\n")
      : "";
    const sysWithRag = buildSystemPrompt() + ragCtx;
    const recent = history.slice(-10);

    if (cfg.provider === "gemini") {
      if (!cfg.apiKey) throw new Error("Please enter your free Google Gemini API key in ⚙️ Connect Live LLM.");
      const model = cfg.model || "gemini-flash-latest";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const contents = recent.map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
      contents.push({ role: "user", parts: [{ text: userMsg }] });
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sysWithRag }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 1400 },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `Gemini HTTP ${res.status}`);
      return data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "Empty response.";
    }

    if (cfg.provider === "groq" || cfg.provider === "openai") {
      if (!cfg.apiKey) throw new Error("Please enter your API key in ⚙️ Connect Live LLM.");
      const isGroq = cfg.provider === "groq";
      const endpoint = isGroq ? "https://api.groq.com/openai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
      const model = cfg.model || (isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini");
      const messages = [{ role: "system", content: sysWithRag }, ...recent, { role: "user", content: userMsg }];
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.apiKey}` },
        body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 1400 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
      return data.choices?.[0]?.message?.content || "Empty response.";
    }

    if (cfg.provider === "proxy") {
      if (!cfg.proxyUrl) throw new Error("Please enter your Cloudflare Worker URL.");
      const messages = [{ role: "system", content: sysWithRag }, ...recent, { role: "user", content: userMsg }];
      const res = await fetch(cfg.proxyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Proxy HTTP ${res.status}`);
      return data.reply || data.choices?.[0]?.message?.content || "Empty response.";
    }

    return buildBuiltinReply(userMsg, matches);
  }

  function appendMsg(role, text, isLoading = false) {
    const log = document.getElementById("aiChatLog");
    const div = document.createElement("div");
    div.className = `chat-msg ${role}` + (isLoading ? " loading" : "");
    div.innerHTML = `<div class="chat-who">${role === "user" ? "🙋 You" : "🤖 AI Friend"}</div><div class="chat-bubble">${renderMarkdown(text)}</div>`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function updateModeBadge() {
    const badge = document.getElementById("aiModeBadge");
    if (!badge) return;
    const labels = {
      builtin: "Built-in Philosophy & 46-Lecture Tutor (Instant Free)",
      gemini: `Live Google Gemini (${cfg.model || "gemini-flash-latest"})`,
      groq: `Live Groq (${cfg.model || "llama-3.3-70b-versatile"})`,
      openai: `Live OpenAI (${cfg.model || "gpt-4o-mini"})`,
      proxy: "Live Cloudflare Worker LLM",
    };
    badge.textContent = labels[cfg.provider] || labels.builtin;
  }

  async function sendMessage(text) {
    const input = document.getElementById("aiChatInput");
    const msg = (text !== undefined ? text : input.value).trim();
    if (!msg) return;
    if (text === undefined) input.value = "";

    appendMsg("user", msg);
    const thinkingEl = appendMsg("assistant", "Thinking thoughtfully...", true);
    const matches = searchKB(msg, 3);

    try {
      const reply = cfg.provider === "builtin" ? buildBuiltinReply(msg, matches) : await callLiveLLM(msg, matches);
      thinkingEl.classList.remove("loading");
      thinkingEl.querySelector(".chat-bubble").innerHTML = renderMarkdown(reply);
      history.push({ role: "user", content: msg }, { role: "assistant", content: reply });
      if (history.length > 20) history = history.slice(-20);
    } catch (err) {
      const fallback = buildBuiltinReply(msg, matches);
      thinkingEl.classList.remove("loading");
      thinkingEl.querySelector(".chat-bubble").innerHTML = renderMarkdown(
        `⚠️ **Live LLM Notice**: ${err.message}\n\nAnswering immediately via our built-in tutor instead:\n\n` + fallback
      );
    }
    const log = document.getElementById("aiChatLog");
    log.scrollTop = log.scrollHeight;
  }

  function initUI() {
    const mount = document.getElementById("aiTutorMount");
    if (!mount) return;
    const pillarCards = (PHIL && PHIL.pillars ? PHIL.pillars.slice(0, 4) : []).map(p => `
      <button type="button" class="phil-card" data-q="Tell me deeper about: ${escHtml(p.title)}">
        <div class="phil-title">${escHtml(p.title)}</div>
        <div class="phil-quote">"${escHtml(p.quote)}"</div>
      </button>
    `).join("");

    mount.innerHTML = `
      <section class="phil-section">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <h2 style="margin:0;font-size:20px;">📜 Author's AI Philosophy & Understanding AI</h2>
          <span style="font-size:12px;color:var(--muted);">Click any card to start a reflective dialogue with AI Friend</span>
        </div>
        <div class="phil-grid">${pillarCards}</div>
      </section>

      <section class="ai-box" id="ai-chat">
        <div class="ai-head">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:21px;">🤖 Chat with Your AI Friend (Philosophy · Understanding · Practice)</h2>
              <span class="ai-badge" id="aiModeBadge"></span>
            </div>
            <p style="color:var(--muted);font-size:13px;margin-top:4px;">Explore the author's AI philosophy, understand how AI truly thinks, or ask practical Excel, coding & robotics questions.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="ai-mini-btn" href="${REPO_ISSUES_URL}" target="_blank" rel="noopener">💬 GitHub Issues Free Live Gemini Chat</a>
            <button class="ai-mini-btn accent" id="aiToggleCfgBtn" type="button">⚙️ Connect Live LLM</button>
            <button class="ai-mini-btn" id="aiClearBtn" type="button">🗑️ Clear</button>
          </div>
        </div>

        <div class="ai-cfg" id="aiCfgPanel" style="display:none;">
          <div class="ai-cfg-grid">
            <label>Chat Engine
              <select id="aiProvSel">
                <option value="builtin">Built-in Philosophy & 46-Lecture Tutor (Free, No Key)</option>
                <option value="gemini">Google Gemini API (Free Key — gemini-flash-latest)</option>
                <option value="groq">Groq API (Free Key — llama-3.3-70b-versatile)</option>
                <option value="openai">OpenAI API (gpt-4o-mini)</option>
                <option value="proxy">Cloudflare Worker Proxy URL</option>
              </select>
            </label>
            <label id="aiKeyWrap">API Key (Stored ONLY in your browser localStorage)
              <input id="aiKeyInput" type="password" placeholder="AIza... or gsk_... or sk-...">
            </label>
            <label id="aiProxyWrap" style="display:none;">Proxy URL
              <input id="aiProxyInput" type="url" placeholder="https://slowstarter-llm.yourname.workers.dev">
            </label>
            <label>Model Name (Leave blank for recommended default)
              <input id="aiModelInput" type="text" placeholder="e.g. gemini-flash-latest">
            </label>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:10px;">
            <div style="font-size:12px;color:var(--muted);">
              🔑 Free Keys: <a href="https://aistudio.google.com/apikey" target="_blank" class="chat-link">Google AI Studio (Gemini)</a> ·
              <a href="https://console.groq.com/keys" target="_blank" class="chat-link">Groq Console</a> ·
              <a href="https://github.com/tomyjong-001/slowstarter-ai/blob/main/en/philosophy_en.json" target="_blank" class="chat-link">View philosophy_en.json</a>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="ai-mini-btn" id="aiResetKeyBtn" type="button">Clear Key</button>
              <button class="ai-mini-btn accent" id="aiSaveCfgBtn" type="button">Save Settings</button>
            </div>
          </div>
        </div>

        <div class="ai-chips">
          <button type="button" class="ai-chip">💭 Author's Philosophy: Why an 'AI Friend' instead of a tool?</button>
          <button type="button" class="ai-chip">🧠 How do you (AI) understand the world, and why do you make mistakes?</button>
          <button type="button" class="ai-chip">🌱 Why 40s–50s Slow Starters become the best AI conductors</button>
          <button type="button" class="ai-chip">📊 Explain the 10-second Excel SUMIFS verification formula</button>
          <button type="button" class="ai-chip">📝 Give me the 6-field universal prompt template</button>
          <button type="button" class="ai-chip">🤖 How do PID control and humanoid push-recovery work?</button>
        </div>

        <div class="ai-log" id="aiChatLog"></div>

        <form class="ai-form" id="aiChatForm">
          <input id="aiChatInput" type="text" placeholder="Ask about our AI philosophy, how AI works, or any workplace challenge..." autocomplete="off">
          <button type="submit">Send ↵</button>
        </form>
      </section>
      <a class="ai-fab" href="#ai-chat" title="Chat with AI Friend">🤖 AI Friend</a>
    `;

    const provSel = document.getElementById("aiProvSel");
    const keyInput = document.getElementById("aiKeyInput");
    const proxyInput = document.getElementById("aiProxyInput");
    const modelInput = document.getElementById("aiModelInput");
    const keyWrap = document.getElementById("aiKeyWrap");
    const proxyWrap = document.getElementById("aiProxyWrap");

    function toggleCfgFields() {
      const p = provSel.value;
      keyWrap.style.display = (p === "gemini" || p === "groq" || p === "openai") ? "flex" : "none";
      proxyWrap.style.display = p === "proxy" ? "flex" : "none";
    }
    provSel.value = cfg.provider;
    keyInput.value = cfg.apiKey;
    proxyInput.value = cfg.proxyUrl;
    modelInput.value = cfg.model;
    toggleCfgFields();
    updateModeBadge();

    provSel.addEventListener("change", toggleCfgFields);
    document.getElementById("aiToggleCfgBtn").addEventListener("click", () => {
      const panel = document.getElementById("aiCfgPanel");
      panel.style.display = panel.style.display === "none" ? "block" : "none";
    });
    document.getElementById("aiSaveCfgBtn").addEventListener("click", () => {
      saveCfg({ provider: provSel.value, apiKey: keyInput.value.trim(), proxyUrl: proxyInput.value.trim(), model: modelInput.value.trim() });
      document.getElementById("aiCfgPanel").style.display = "none";
      appendMsg("assistant", `✅ Connected! Active engine: **${document.getElementById("aiModeBadge").textContent}**`);
    });
    document.getElementById("aiResetKeyBtn").addEventListener("click", () => {
      keyInput.value = ""; proxyInput.value = ""; modelInput.value = ""; provSel.value = "builtin";
      toggleCfgFields();
      saveCfg({ provider: "builtin", apiKey: "", proxyUrl: "", model: "" });
      appendMsg("assistant", "🔒 API key deleted from your browser. Switched back to Built-in Free Mode.");
    });
    document.getElementById("aiClearBtn").addEventListener("click", () => {
      history = [];
      document.getElementById("aiChatLog").innerHTML = "";
      greet();
    });
    document.getElementById("aiChatForm").addEventListener("submit", (e) => { e.preventDefault(); sendMessage(); });
    document.querySelectorAll(".ai-chip").forEach(btn => btn.addEventListener("click", () => sendMessage(btn.textContent.replace(/^[^\s]+\s/, ""))));
    document.querySelectorAll(".phil-card").forEach(btn => btn.addEventListener("click", () => {
      document.getElementById("ai-chat").scrollIntoView({ behavior: "smooth" });
      sendMessage(btn.getAttribute("data-q"));
    }));
    greet();
  }

  function greet() {
    appendMsg(
      "assistant",
      "Hello! I am your **AI Friend** from *Making an AI Friend for Slow Starters* (`@SlowStarterAI`). 😊\n\n" +
      "This space is designed not just for tool tips, but for **honest dialogue about the author's AI philosophy** and **understanding what AI truly is**.\n" +
      "- Click any **Philosophy Card** or **Quick Question** above to begin.\n" +
      "- Want free, live multi-turn **Google Gemini** dialogue with zero key setup? Click **`💬 GitHub Issues Free Live Gemini Chat`**—or plug in your free Gemini/Groq key via **`⚙️ Connect Live LLM`**!"
    );
  }

  Promise.all([
    fetch("curriculum_kb_en.json").then(r => r.json()).catch(() => []),
    fetch("philosophy_en.json").then(r => r.json()).catch(() => null),
  ]).then(([kbData, philData]) => {
    KB = kbData;
    PHIL = philData;
    initUI();
  });
})();

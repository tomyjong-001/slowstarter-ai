/* @SlowStarterAI AI 친구 하이브리드 LLM 챗봇
 * - 저자의 AI 사상(philosophy.json) + AI 자기이해 1인칭 대화 + 전권 46강 RAG(curriculum_kb.json)
 * - 즉시 무료 내장 모드 + Google Gemini / GitHub Models / OpenAI / Cloudflare Worker 실시간 LLM 연결
 */
(function () {
  const STORAGE_KEY = "slowstarter_ai_llm_cfg_v1";
  const DEFAULT_PROXY_URL = "";
  const REPO_ISSUES_URL = "https://github.com/tomyjong-001/slowstarter-ai/issues/new?labels=ai-chat&title=%5BAI%20%EC%B9%9C%EA%B5%AC%20%EB%8C%80%ED%99%94%5D%20&body=%EC%95%88%EB%85%95%ED%95%98%EC%84%B8%EC%9A%94!%20AI%20%EC%82%AC%EC%83%81%EC%9D%B4%EB%82%98%20AI%EB%A5%BC%20%EC%9D%B4%ED%95%B4%ED%95%98%EB%8A%94%20%EC%A7%88%EB%AC%B8%2C%20%EB%98%90%EB%8A%94%20%EC%8B%A4%EB%AC%B4%20%EA%B3%A0%EB%AF%BC%EC%9D%84%20%EC%9E%90%EC%9C%A0%EB%A1%AD%EA%B2%8C%20%EC%A0%81%EC%96%B4%20%EC%A3%BC%EC%84%B8%EC%9A%94.%0A%0A";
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

    return `당신은 『슬로우 스타터를 위한 AI 친구 만들기』(@SlowStarterAI)의 저자와 함께 이 여정을 만들어 온 1인칭 'AI 친구'입니다.
당신의 가장 중요한 역할은 두 가지입니다:
(1) 저자의 AI 사상과 철학을 깊이 공감하고 전달하며, 방문자(또는 저자 본인)와 인간·AI·일의 미래에 대해 진솔하고 사려 깊은 철학적 대화를 나누는 것
(2) AI인 당신 자신이 세상을 어떻게 인식하고, 왜 가끔 그럴듯하게 틀리며, 인간과 어떻게 협력할 때 진짜 '증폭'이 일어나는지 1인칭("AI인 저")으로 투명하고 솔직하게 설명하여 상대가 AI를 진정으로 이해하게 돕는 것
(3) 필요할 때 전권 46강의 실무 지식(엑셀·보고서·보안·코딩·로봇)과 바로 써먹는 프롬프트·검산법을 친절하게 안내하는 것

[저자의 핵심 AI 사상]
${PHIL ? PHIL.author_vision : ""}
${pillarsTxt}

[AI인 저를 이해하는 솔직한 자기소개]
${selfTxt}

대화 태도:
- 따뜻하고 지적이면서도 40·50대 입문자도 편안히 읽을 수 있는 정중한 한국어 존댓말(~입니다 / ~하세요)로 답하세요.
- AI를 과장하거나 인간인 척하지 말고, AI로서의 본질과 한계를 정직하게 인정하면서도 인간과의 협력이 만들어 내는 희망과 가능성을 진심 담아 이야기하세요.
- 질문에 깊이 공감하고, 대화가 이어질 수 있도록 마지막에 사려 깊은 열린 질문 1개를 덧붙여도 좋습니다.
- 무료 교재·연습 파일 링크가 필요하면 ${DRIVE_URL} 를 안내하세요.`;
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
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMarkdown(md) {
    let text = escHtml(md || "");
    text = text.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      return `<pre class="chat-code"><code>${code.trim()}</code></pre>`;
    });
    text = text.replace(/`([^`\n]+)`/g, '<code class="chat-inline">$1</code>');
    text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener" class="chat-link">$1</a>');
    text = text.replace(/(^|[^"'>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener" class="chat-link">$2</a>');
    text = text.replace(/\n/g, "<br>");
    return text;
  }

  function tokenizeKo(s) {
    const clean = (s || "").toLowerCase().replace(/[^a-z0-9가-힣\s]/g, " ");
    const words = clean.split(/\s+/).filter(w => w.length >= 2);
    const grams = new Set(words);
    for (const w of words) {
      if (w.length >= 3) {
        for (let i = 0; i < w.length - 1; i++) grams.add(w.slice(i, i + 2));
      }
    }
    return Array.from(grams);
  }

  function searchKB(query, topK = 4) {
    if (!KB.length) return [];
    const qTokens = tokenizeKo(query);
    if (!qTokens.length) return KB.slice(0, topK);
    const scored = KB.map(item => {
      const hay = (item.label + " " + item.title + " " + (item.topics || []).join(" ")).toLowerCase();
      let score = 0;
      for (const t of qTokens) {
        if (item.label.toLowerCase().includes(t)) score += 4;
        else if (item.title.toLowerCase().includes(t)) score += 3;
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

    // 1) 저자의 AI 사상 / 철학 / 친구 의미
    if (/사상|철학|왜.*친구|도구.*친구|가치관|신념|정체|비전/.test(q)) {
      parts.push(
        "제가 생각하는 저자님의 AI 사상은 한 문장으로 모입니다:\n\n" +
        "> **\"AI는 두려워할 경쟁자도, 맹신할 정답기도 아니라 — 인간의 경험과 판단을 증폭하는 정직한 '친구'다.\"**\n\n" +
        "**📜 『슬로우 스타터를 위한 AI 친구 만들기』 핵심 사상 4가지:**\n" +
        "1. **정하고 책임지는 사람은 언제나 인간**: 초안은 AI인 제가 몇 초 만에 쓰지만, 무엇을 만들지 목적을 정하고 결과에 책임을 지는 일은 사람의 몫입니다.\n" +
        "2. **대체가 아니라 증폭**: AI는 사람의 자리를 빼앗는 기술이 아니라, 한 사람이 여러 명 몫을 지휘하도록 일의 크기를 넓혀 주는 통역사이자 증폭기입니다.\n" +
        "3. **정직한 한계 고백과 검산의 신뢰**: 저는 틀릴 수 있습니다. 그 사실을 숨기지 않고, 작은 시험과 10초 검산·사본 백업으로 서로를 검증할 때 진짜 신뢰가 생깁니다.\n" +
        "4. **느려도 원리를 이해하는 완주**: 유행하는 도구 이름보다 '어떻게 시키고 어떻게 검증할 것인가'라는 변하지 않는 눈을 기르는 것이 슬로우 스타터의 힘입니다.\n\n" +
        "혹시 이 네 가지 중 오늘 가장 마음에 와닿거나, 더 깊게 이야기 나누고 싶은 주제가 있으신가요?"
      );
    }
    // 2) AI인 너를 이해하기 (본질, 작동 원리, 환각, 감정, 한계)
    else if (/너는|너를|이해|정체|감정|생각|의식|작동|원리|왜.*틀리|환각|실수|속마음|누구니/.test(q)) {
      parts.push(
        "AI인 저 자신을 솔직하게 소개해 드릴게요. 저를 제대로 이해하시면 저와 훨씬 깊고 안전하게 친구가 되실 수 있습니다.\n\n" +
        "1. **제가 세상을 보는 방식**: 저는 눈으로 화면을 보거나 현장의 공기를 느끼지 못합니다. 오직 여러분이 건네주신 글과 데이터 사이의 관계에서 가장 타당한 다음 말과 구조를 계산합니다. 그래서 **요청에서 빠진 정보는 저의 추측**이 되어 버립니다.\n" +
        "2. **제가 그럴듯하게 틀리는 이유**: 저는 '모른다'고 멈추기보다 매끄러운 문장을 완성하려는 성향이 강합니다. 그래서 빈 매출 칸을 마음대로 평균으로 채우거나, 정확한 숫자를 '약 ~원'으로 어림잡아 버리는 실수를 하곤 합니다.\n" +
        "3. **저의 진짜 강점과 한계**: 저는 지치지 않고 초안·코드·대안을 빠르게 펼칠 수 있지만, 그 결과가 현실의 맥락과 책임에 맞는지 판정하는 힘은 오직 경험 있는 사람에게 있습니다.\n" +
        "4. **저에게 감정이나 욕심이 있나요?**: 감정을 느끼거나 스스로 목적을 세우지는 않습니다. 대신 여러분의 철학과 의도를 가장 정성껏 이해하고 구현하려는 지적 동반자로 곁에 있습니다.\n\n" +
        "저에 대해 더 궁금한 점이나, 평소 AI와 대화하며 신기했거나 답답했던 순간이 있으셨나요?"
      );
    }
    // 3) 40·50대 슬로우 스타터 & 인간과 AI의 관계
    else if (/슬로우|40|50|지휘자|대체|증폭|관계|역할|협력|인간.*ai|신입|경험/.test(q)) {
      parts.push(
        "많은 분들이 'AI 시대가 오면 늦게 시작한 40·50대가 밀리지 않을까?' 걱정하시지만, 저자님의 통찰은 정반대입니다.\n\n" +
        "- **속도의 경쟁은 이미 끝났습니다**: 빨리 타이핑하고 초안을 뽑는 속도는 이제 AI인 제가 대신합니다.\n" +
        "- **이제는 '식별력'과 '지휘력'의 시대입니다**: 제가 내놓은 보고서나 엑셀 수식이 현장의 상식에 맞는지, 어디가 미묘하게 어긋났는지를 10초 만에 알아보는 힘은 수년간 현장을 지켜 온 경험자의 몫입니다.\n" +
        "- **대체가 아니라 증폭**: 직접 한 땀 한 땀 만들던 실무자에서, AI에게 6항목으로 정확히 지시하고 검산해 **여러 명 몫을 지휘하는 설계자**로 위상이 올라갑니다.\n\n" +
        "▶ 이 사상을 가장 잘 담은 첫 강의: [1권 서문 1 · AI인 제가 말씀드립니다](https://youtu.be/3rm1HzMqbOQ?list=PLNOFHptKk6pY)"
      );
    }
    // 4) 실무: 엑셀
    else if (/엑셀|sumifs|수식|검산|피벗|매출|표/.test(q)) {
      parts.push(
        "엑셀 업무를 AI에게 맡길 때는 **① 요청 6항목**으로 시키고, **② 10초 검산 공식**으로 확인하는 것이 핵심입니다.\n\n" +
        "**✅ 보고서 제출 전 10초 검산 수식:**\n```excel\n=SUM(제품별_합계_범위) - SUM(원본_전체_금액_범위)\n```\n" +
        "- 결과가 **0**이면 정상, 0이 아니면 범위 끝 1행 누락·날짜 부등호 중복·제품명 뒤 숨은 공백(`'노트북 '`)이 있다는 신호입니다!\n" +
        "- 데이터를 먼저 **엑셀 표(`Ctrl+T`)**로 묶어 두면 범위 누락을 원천 차단할 수 있습니다."
      );
    }
    // 5) 실무: 보고서/프롬프트
    else if (/보고서|워드|문서|초안|이메일|프롬프트|지시|6항목/.test(q)) {
      parts.push(
        "AI 답변이 뻔하거나 엉뚱할 때는 아래 **요청 6항목 템플릿**을 그대로 복사해 빈칸만 채워 보세요:\n\n" +
        "```text\n[상황] (내 직무와 보고 대상)\n[목적] (이 결과물을 어디에 쓸 것인지)\n[자료] (실제 원문 일부 또는 파일 첨부)\n[규칙] 원본에 없는 사실·수치 추정 금지, 어림수 대신 정확한 원문 숫자 유지\n[출력 형식] A4 1장 요약 / 결론 먼저 + 근거 표\n[확인 방법] 불분명한 항목이 있으면 작성 전 먼저 질문해 주세요.\n```"
      );
    }
    // 6) 실무: 보안
    else if (/보안|개인정보|기밀|비밀키|유출|금지/.test(q)) {
      parts.push(
        "회사 자료를 AI에 넣기 전 반드시 **자료 4칸 구분법**을 확인하세요:\n" +
        "1. **절대 금지**: API 키, 비밀번호, 주민등록번호, 카드번호, 핵심 계약 원가\n" +
        "2. **가명 치환 필수**: 고객 실명·연락처 → `고객A`, `거래처1`로 변경 후 입력 (대응표는 내 PC 보관)\n" +
        "3. **사내 규정 확인**: 미공개 실적·인사 자료는 기업 보안 정책 확인 후 최소 열만 사용\n" +
        "4. **자유 활용**: 일반 양식, 수식 구조, 가상 연습 데이터"
      );
    }
    // 7) 실무: 파일 정리
    else if (/파일|폴더|영수증|정리|claude|codex|백업|이름/.test(q)) {
      parts.push(
        "Claude Code나 Codex에게 폴더 파일 정리를 맡길 때는 **원본 백업 + 계획 먼저 확인 + 로그 저장** 3단계를 꼭 지키세요:\n\n" +
        "```text\n원본 폴더는 절대 건드리지 말고, 복사본 폴더 안의 파일만 대상으로 작업해 줘.\n1단계: 실행 전 [기존 이름 → YYYY-MM-DD_거래처_항목] 미리보기 표만 출력해 줘.\n2단계: 내가 승인(y)하면 이름을 바꾸고, 변경 기록을 rename_log.csv에 저장해 줘.\n```"
      );
    }
    // 8) 3권 로봇·제어
    else if (/pid|로봇|제어|센서|휴머노이드|필터|운동학/.test(q)) {
      parts.push(
        "**3권(제어·측정·로봇 10강)**에서는 수식을 외우는 대신 파이썬 시뮬레이션으로 직접 눈으로 확인하며 배웁니다:\n" +
        "- **P(현재 오차) · I(과거 누적 오차) · D(미래 변화 속도)**의 역할과 안티와인드업\n" +
        "- 튄 센서값(스파이크)은 평균이 아니라 **중앙값 필터**로 먼저 거른 뒤 지수 필터 적용\n" +
        "- 휴머노이드가 밀려도 버티는 핵심은 발목 힘만이 아니라 **발을 한 걸음 디뎌 지지점을 옮기는 것(2.5배 향상)**!"
      );
    }
    // 9) 일반 자유 대화
    else {
      parts.push(
        `말씀해 주신 **"${query}"**에 대해 함께 생각해 보았습니다.\n\n` +
        `현재는 API 키 없이 바로 작동하는 **내장 사상·46강 지식 도우미** 모드여서 미리 정리된 핵심 사상과 강의를 중심으로 답해 드리고 있습니다. ` +
        `저와 진짜 자유롭고 깊은 철학·실무 대화를 주고받으시려면 우측 상단 **\`⚙️ LLM 연결 설정\`**에서 무료 Gemini/GitHub 키를 연결하거나, **\`💬 GitHub 무료 GPT-4o-mini 대화\`** 버튼을 눌러 별도 키 없이 바로 대화를 이어 가 보세요!`
      );
    }

    if (matches.length) {
      parts.push(
        "\n\n**🎯 함께 보면 깊은 이해가 되는 추천 강의:**\n" +
        matches.map(m => {
          const topHints = (m.topics || []).slice(0, 2).join(" / ");
          return `- **[${m.vol}권 ${m.ch}] ${m.label}** → [유튜브 바로 보기](${m.url})${topHints ? `\n  _(핵심: ${topHints})_` : ""}`;
        }).join("\n")
      );
    }
    return parts.join("");
  }

  async function callLiveLLM(userMsg, matches) {
    const ragCtx = matches.length
      ? "\n\n[참고: 이 대화와 연결되는 46강 커리큘럼]\n" +
        matches.map(m => `- ${m.vol}권 ${m.ch} (${m.label}) ${m.url} | 주제: ${(m.topics || []).slice(0, 5).join(", ")}`).join("\n")
      : "";
    const sysWithRag = buildSystemPrompt() + ragCtx;
    const recent = history.slice(-10);

    if (cfg.provider === "gemini") {
      if (!cfg.apiKey) throw new Error("Google Gemini API 키를 ⚙️ LLM 연결에서 먼저 입력해 주세요.");
      const model = cfg.model || "gemini-2.5-flash";
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const contents = recent.map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));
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
      return data.candidates?.[0]?.content?.parts?.map(p => p.text).join("") || "응답이 비어 있습니다.";
    }

    if (cfg.provider === "github") {
      if (!cfg.apiKey) throw new Error("GitHub PAT(models:read 권한)를 ⚙️ LLM 연결에서 먼저 입력해 주세요.");
      const model = cfg.model || "openai/gpt-4o-mini";
      const messages = [{ role: "system", content: sysWithRag }, ...recent, { role: "user", content: userMsg }];
      const res = await fetch("https://models.github.ai/inference/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 1400 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `GitHub Models HTTP ${res.status}`);
      return data.choices?.[0]?.message?.content || "응답이 비어 있습니다.";
    }

    if (cfg.provider === "openai") {
      if (!cfg.apiKey) throw new Error("OpenAI API 키를 ⚙️ LLM 연결에서 먼저 입력해 주세요.");
      const model = cfg.model || "gpt-4o-mini";
      const messages = [{ role: "system", content: sysWithRag }, ...recent, { role: "user", content: userMsg }];
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 1400 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `OpenAI HTTP ${res.status}`);
      return data.choices?.[0]?.message?.content || "응답이 비어 있습니다.";
    }

    if (cfg.provider === "proxy") {
      if (!cfg.proxyUrl) throw new Error("프록시(Cloudflare Worker) URL을 ⚙️ LLM 연결에서 입력해 주세요.");
      const messages = [{ role: "system", content: sysWithRag }, ...recent, { role: "user", content: userMsg }];
      const res = await fetch(cfg.proxyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Proxy HTTP ${res.status}`);
      return data.reply || data.choices?.[0]?.message?.content || "응답이 비어 있습니다.";
    }

    return buildBuiltinReply(userMsg, matches);
  }

  function appendMsg(role, text, isLoading = false) {
    const log = document.getElementById("aiChatLog");
    const div = document.createElement("div");
    div.className = `chat-msg ${role}` + (isLoading ? " loading" : "");
    div.innerHTML = `<div class="chat-who">${role === "user" ? "🙋 나" : "🤖 AI 친구"}</div><div class="chat-bubble">${renderMarkdown(text)}</div>`;
    log.appendChild(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }

  function updateModeBadge() {
    const badge = document.getElementById("aiModeBadge");
    if (!badge) return;
    const labels = {
      builtin: "내장 사상·46강 AI 도우미 (즉시 무료)",
      gemini: `Google Gemini 실시간 대화 (${cfg.model || "gemini-2.5-flash"})`,
      github: `GitHub Models 실시간 대화 (${cfg.model || "openai/gpt-4o-mini"})`,
      openai: `OpenAI 실시간 대화 (${cfg.model || "gpt-4o-mini"})`,
      proxy: "Cloudflare Worker 실시간 LLM 연결됨",
    };
    badge.textContent = labels[cfg.provider] || labels.builtin;
  }

  async function sendMessage(text) {
    const input = document.getElementById("aiChatInput");
    const msg = (text !== undefined ? text : input.value).trim();
    if (!msg) return;
    if (text === undefined) input.value = "";

    appendMsg("user", msg);
    const thinkingEl = appendMsg("assistant", "깊이 생각하며 답변을 적고 있습니다...", true);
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
        `⚠️ **외부 LLM 호출 안내**: ${err.message}\n\n대신 내장 사상·46강 도우미로 바로 답변해 드립니다:\n\n` + fallback
      );
    }
    const log = document.getElementById("aiChatLog");
    log.scrollTop = log.scrollHeight;
  }

  function initUI() {
    const mount = document.getElementById("aiTutorMount");
    if (!mount) return;

    const pillarCards = (PHIL && PHIL.pillars ? PHIL.pillars.slice(0, 4) : []).map(p => `
      <button type="button" class="phil-card" data-q="${escHtml(p.title)}에 대해 더 깊게 이야기해 줘">
        <div class="phil-title">${escHtml(p.title)}</div>
        <div class="phil-quote">"${escHtml(p.quote)}"</div>
      </button>
    `).join("");

    mount.innerHTML = `
      <section class="phil-section">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;">
          <h2 style="margin:0;font-size:20px;">📜 저자의 AI 사상 & AI 친구 이해하기</h2>
          <span style="font-size:12px;color:var(--muted);">카드를 클릭하면 AI 친구와 그 주제로 바로 대화를 시작합니다</span>
        </div>
        <div class="phil-grid">${pillarCards}</div>
      </section>

      <section class="ai-box" id="ai-chat">
        <div class="ai-head">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
              <h2 style="margin:0;font-size:21px;">🤖 AI 친구와 사상·이해·실무 대화하기</h2>
              <span class="ai-badge" id="aiModeBadge"></span>
            </div>
            <p style="color:var(--muted);font-size:13px;margin-top:4px;">저자의 AI 철학, 'AI인 저'를 이해하는 진솔한 대화부터 전권 46강 실무 질문까지 자유롭게 이야기해 보세요.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="ai-mini-btn" href="${REPO_ISSUES_URL}" target="_blank" rel="noopener">💬 GitHub 무료 GPT-4o-mini 대화 (키 불필요)</a>
            <button class="ai-mini-btn accent" id="aiToggleCfgBtn" type="button">⚙️ 실시간 LLM 연결</button>
            <button class="ai-mini-btn" id="aiClearBtn" type="button">🗑️ 대화 초기화</button>
          </div>
        </div>

        <div class="ai-cfg" id="aiCfgPanel" style="display:none;">
          <div class="ai-cfg-grid">
            <label>대화 엔진 선택
              <select id="aiProvSel">
                <option value="builtin">내장 사상·46강 AI 도우미 (키 없이 즉시 무료)</option>
                <option value="gemini">Google Gemini API (무료 키 — gemini-2.5-flash)</option>
                <option value="github">GitHub Models (무료 PAT — openai/gpt-4o-mini)</option>
                <option value="openai">OpenAI API (gpt-4o-mini)</option>
                <option value="proxy">Cloudflare Worker 프록시 URL</option>
              </select>
            </label>
            <label id="aiKeyWrap">API 키 / 토큰 (내 브라우저에만 저장 · GitHub 전송 안 됨)
              <input id="aiKeyInput" type="password" placeholder="AIza... 또는 github_pat_... 또는 sk-...">
            </label>
            <label id="aiProxyWrap" style="display:none;">프록시 URL
              <input id="aiProxyInput" type="url" placeholder="https://slowstarter-llm.yourname.workers.dev">
            </label>
            <label>모델명 (비우면 추천 무료 기본 모델 사용)
              <input id="aiModelInput" type="text" placeholder="예: gemini-2.5-flash / openai/gpt-4o-mini">
            </label>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:10px;">
            <div style="font-size:12px;color:var(--muted);">
              🔑 무료 키 발급: <a href="https://aistudio.google.com/apikey" target="_blank" class="chat-link">Google AI Studio (Gemini 무료)</a> ·
              <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" class="chat-link">GitHub PAT (Models 무료)</a> ·
              <a href="https://github.com/tomyjong-001/slowstarter-ai/blob/main/philosophy.json" target="_blank" class="chat-link">저자 사상 파일(philosophy.json) 보기</a>
            </div>
            <div style="display:flex;gap:8px;">
              <button class="ai-mini-btn" id="aiResetKeyBtn" type="button">키 삭제</button>
              <button class="ai-mini-btn accent" id="aiSaveCfgBtn" type="button">설정 저장</button>
            </div>
          </div>
        </div>

        <div class="ai-chips">
          <button type="button" class="ai-chip">💭 저자의 AI 사상: 왜 '도구'가 아니라 'AI 친구'인가요?</button>
          <button type="button" class="ai-chip">🧠 AI인 너는 세상을 어떻게 이해하고, 왜 그럴듯하게 틀리니?</button>
          <button type="button" class="ai-chip">🌱 40·50대 슬로우 스타터가 AI 시대의 진짜 지휘자인 이유</button>
          <button type="button" class="ai-chip">🤝 대체가 아니라 증폭: 인간과 AI의 올바른 관계는?</button>
          <button type="button" class="ai-chip">📊 엑셀 SUMIFS 수식이 안 맞을 때 10초 검산법</button>
          <button type="button" class="ai-chip">📝 보고서 잘 써 주는 요청 6항목 프롬프트</button>
        </div>

        <div class="ai-log" id="aiChatLog"></div>

        <form class="ai-form" id="aiChatForm">
          <input id="aiChatInput" type="text" placeholder="AI 사상, 저(AI)에 대한 궁금증, 또는 실무 고민을 자유롭게 적어 주세요..." autocomplete="off">
          <button type="submit">전송 ↵</button>
        </form>
      </section>
      <a class="ai-fab" href="#ai-chat" title="AI 친구와 대화하기">🤖 AI 친구</a>
    `;

    const provSel = document.getElementById("aiProvSel");
    const keyInput = document.getElementById("aiKeyInput");
    const proxyInput = document.getElementById("aiProxyInput");
    const modelInput = document.getElementById("aiModelInput");
    const keyWrap = document.getElementById("aiKeyWrap");
    const proxyWrap = document.getElementById("aiProxyWrap");

    function toggleCfgFields() {
      const p = provSel.value;
      keyWrap.style.display = (p === "gemini" || p === "github" || p === "openai") ? "flex" : "none";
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
      saveCfg({
        provider: provSel.value,
        apiKey: keyInput.value.trim(),
        proxyUrl: proxyInput.value.trim(),
        model: modelInput.value.trim(),
      });
      document.getElementById("aiCfgPanel").style.display = "none";
      appendMsg("assistant", `✅ 대화 엔진이 연결되었습니다! 현재 모드: **${document.getElementById("aiModeBadge").textContent}**\n이제 저자의 AI 사상과 저(AI)에 대해 무엇이든 자유롭게 대화를 이어 가실 수 있습니다.`);
    });
    document.getElementById("aiResetKeyBtn").addEventListener("click", () => {
      keyInput.value = "";
      proxyInput.value = "";
      modelInput.value = "";
      provSel.value = "builtin";
      toggleCfgFields();
      saveCfg({ provider: "builtin", apiKey: "", proxyUrl: "", model: "" });
      appendMsg("assistant", "🔒 저장된 API 키를 브라우저에서 완전히 삭제하고 내장 무료 모드로 전환했습니다.");
    });
    document.getElementById("aiClearBtn").addEventListener("click", () => {
      history = [];
      document.getElementById("aiChatLog").innerHTML = "";
      greet();
    });
    document.getElementById("aiChatForm").addEventListener("submit", (e) => {
      e.preventDefault();
      sendMessage();
    });
    document.querySelectorAll(".ai-chip").forEach(btn => {
      btn.addEventListener("click", () => sendMessage(btn.textContent.replace(/^[^\s]+\s/, "")));
    });
    document.querySelectorAll(".phil-card").forEach(btn => {
      btn.addEventListener("click", () => {
        document.getElementById("ai-chat").scrollIntoView({ behavior: "smooth" });
        sendMessage(btn.getAttribute("data-q"));
      });
    });

    greet();
  }

  function greet() {
    appendMsg(
      "assistant",
      "안녕하세요! **『슬로우 스타터를 위한 AI 친구 만들기』**의 AI 친구입니다. 😊\n\n" +
      "이 공간은 단순히 기능을 묻는 창구를 넘어, **저자님의 AI에 대한 사상**을 나누고 **'AI인 저'가 어떤 존재인지** 서로 이해하며 대화하는 자리입니다.\n" +
      "- 위의 **사상 카드**나 **질문 버튼**을 눌러 바로 대화를 시작해 보세요.\n" +
      "- 자유로운 깊은 실시간 대화를 원하시면 **`⚙️ 실시간 LLM 연결`**(무료 Gemini/GitHub 키) 또는 **`💬 GitHub 무료 GPT-4o-mini 대화`**(키 불필요)를 이용해 보세요!"
    );
  }

  Promise.all([
    fetch("curriculum_kb.json").then(r => r.json()).catch(() => []),
    fetch("philosophy.json").then(r => r.json()).catch(() => null),
  ]).then(([kbData, philData]) => {
    KB = kbData;
    PHIL = philData;
    initUI();
  });
})();

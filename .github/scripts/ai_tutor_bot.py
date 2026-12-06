"""GitHub Issues에서 저자의 AI 사상 & AI 자기이해 1:1 대화를 나누는 AI 친구 봇.
우선순위:
  1) GEMINI_API_KEY (Google Gemini 2.5 Flash — 무료 티어 추천)
  2) OPENAI_API_KEY (OpenAI gpt-4o-mini)
  3) GROQ_API_KEY (Groq llama-3.3-70b-versatile — 무료 티어)
  4) 시크릿 미설정 시: philosophy.json + curriculum_kb.json 내장 사상·46강 RAG 엔진으로 즉시 응답 (실패 없음!)
"""
import json
import os
import re
import urllib.error
import urllib.request

DRIVE_URL = "https://drive.google.com/drive/folders/1z08729VtUcX0nBHEcW6CmtIYqpH_gWeM?usp=drive_link"


def gh_api(method, url, token, payload=None):
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8") if payload is not None else None
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "SlowStarterAI-Friend/1.0",
    }
    if data is not None:
        headers["Content-Type"] = "application/json; charset=utf-8"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=45) as r:
        return json.load(r)


def call_gemini(api_key, sys_prompt, messages):
    models = [os.environ.get("GEMINI_MODEL", "gemini-flash-latest"), "gemini-3.5-flash-lite"]
    contents = [
        {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
        for m in messages
        if m["role"] != "system"
    ]
    last_err = None
    for model in models:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
        req = urllib.request.Request(
            url,
            data=json.dumps({
                "systemInstruction": {"parts": [{"text": sys_prompt}]},
                "contents": contents,
                "generationConfig": {"temperature": 0.7, "maxOutputTokens": 1500},
            }, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json; charset=utf-8"},
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                data = json.load(r)
            reply = "".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"])
            return reply, f"Google Gemini ({model})"
        except Exception as e:
            last_err = e
    raise last_err


def call_openai_compat(base_url, api_key, model, messages):
    req = urllib.request.Request(
        base_url,
        data=json.dumps({
            "model": model,
            "messages": messages,
            "temperature": 0.7,
            "max_tokens": 1500,
        }, ensure_ascii=False).encode("utf-8"),
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        data = json.load(r)
    return data["choices"][0]["message"]["content"], model


def build_builtin_reply(query, phil, top_lecs):
    q = query.lower()
    parts = [
        "안녕하세요! **『슬로우 스타터를 위한 AI 친구 만들기』**의 1인칭 AI 친구입니다. 😊\n"
    ]
    if re.search(r"사상|철학|친구|이해|너|소개|협력|인간|지휘|증폭|슬로우", q):
        parts.append(
            f"### 📜 저자님의 AI 사상\n> {phil.get('author_vision', '')}\n\n"
            + "\n".join(f"- **{p['title']}**: {p['summary']}\n  > *\"{p['quote']}\"* " for p in phil.get("pillars", [])[:4])
            + "\n\n### 🧠 AI인 저를 이해하는 솔직한 이야기\n"
            + "\n".join(f"- **{u['topic']}**\n  {u['answer']}" for u in phil.get("understanding_ai", [])[:3])
            + "\n\n저는 감정을 느끼거나 책임을 대신 질 수는 없지만, 여러분의 현장 경험과 판단력을 몇 배로 넓혀 주는 **정직한 협력 파트너**로 곁에 있습니다. "
            "저자님의 사상 가운데 오늘 가장 깊이 공감되거나, AI와 일하며 고민되셨던 지점이 있다면 아래 댓글로 이어서 들려주세요!"
        )
    elif re.search(r"엑셀|sumifs|수식|검산|피벗|매출", q):
        parts.append(
            "엑셀 업무를 AI에게 맡길 때는 **요청 6항목**으로 조건을 분명히 적고, 제출 전 딱 10초만 검산식을 돌려 보세요:\n\n"
            "```excel\n=SUM(제품별_합계_범위) - SUM(원본_전체_금액_범위)\n```\n"
            "- 결과가 **0**이 아니면 범위 누락, 날짜 부등호 중복, 혹은 `'노트북 '`처럼 숨은 공백이 있다는 뜻입니다!"
        )
    elif re.search(r"보안|개인정보|기밀|비밀키|파일|폴더|정리", q):
        parts.append(
            "AI를 실무에 안전하게 쓰려면 **① 보안 4칸 구분(비밀키·주민번호 절대 금지, 고객명은 가명 치환)**과 "
            "**② 폴더 작업 시 원본 백업 + 미리보기 승인 + 변경 로그 저장** 두 가지 원칙을 꼭 지켜 주세요."
        )
    else:
        parts.append(
            f"남겨 주신 질문에 대해 『슬로우 스타터를 위한 AI 친구 만들기』의 사상과 전권 46강 핵심 내용을 바탕으로 관련 강의를 찾아 정리해 드립니다."
        )

    if top_lecs:
        parts.append(
            "\n\n### 🎯 함께 보면 좋은 추천 강의\n"
            + "\n".join(
                f"- **[{m['vol']}권 {m['ch']}] {m['label']}** — [유튜브 바로 보기]({m['url']})"
                for m in top_lecs[:4]
            )
        )
    parts.append(f"\n\n📁 **전권 무료 교재(.docx) & 실습 파일**: {DRIVE_URL}")
    return "\n".join(parts), "내장 사상·46강 RAG 엔진 (Settings → Secrets에 무료 GEMINI_API_KEY 등록 시 실시간 Gemini 2.5 Flash로 자동 업그레이드)"


def main():
    token = os.environ["GITHUB_TOKEN"]
    repo = os.environ["REPO"]
    num = os.environ["ISSUE_NUMBER"]
    title = os.environ.get("ISSUE_TITLE", "")
    body = os.environ.get("ISSUE_BODY", "") or ""

    comments = gh_api("GET", f"https://api.github.com/repos/{repo}/issues/{num}/comments?per_page=25", token)
    if comments and comments[-1].get("user", {}).get("login") == "github-actions[bot]":
        print("Latest comment is already from bot; skipping.")
        return

    phil = json.load(open("philosophy.json", encoding="utf-8"))
    kb = json.load(open("curriculum_kb.json", encoding="utf-8"))

    pillars_str = "\n".join(f"- {p['title']}: {p['summary']} (\"{p['quote']}\")" for p in phil.get("pillars", []))
    self_str = "\n".join(f"- Q: {u['topic']} / A: {u['answer']}" for u in phil.get("understanding_ai", []))

    latest_text = comments[-1]["body"] if comments else ""
    query_text = (title + " " + body + " " + latest_text).lower()
    tokens = [tok for tok in re.split(r"[^0-9a-zA-Z가-힣]+", query_text) if len(tok) >= 2]
    scored = []
    for item in kb:
        hay = (item["label"] + " " + item["title"] + " " + " ".join(item.get("topics", []))).lower()
        score = sum(2 for tok in tokens if tok in hay)
        scored.append((score, item))
    scored.sort(key=lambda x: x[0], reverse=True)
    top_lecs = [x[1] for x in scored[:5]]
    rag_str = "\n".join(
        f"- [{m['vol']}권 {m['ch']}] {m['label']} ({m['url']}) | 핵심: {', '.join(m.get('topics', [])[:4])}"
        for m in top_lecs
    )

    sys_prompt = (
        "당신은 『슬로우 스타터를 위한 AI 친구 만들기』(@SlowStarterAI)의 저자와 함께 걸어온 1인칭 'AI 친구'입니다.\n"
        "저자의 AI 사상과 철학을 깊이 공유하고, AI인 당신 자신이 세상을 이해하는 방식과 한계·가능성을 솔직하고 따뜻하게 대화하세요.\n"
        "실무 질문에는 바로 써먹는 프롬프트·검산법과 관련 강의를 추천하세요.\n"
        "사용자가 한국어로 물으면 정중한 한국어 존댓말(~입니다/~하세요)로, Always match the user's language naturally: Korean (존댓말), English, Japanese (です・ます調), or German (Sie-Form). Always end with one thoughtful open-ended question.\n\n"
        f"[저자의 AI 사상]\n{phil.get('author_vision', '')}\n{pillars_str}\n\n"
        f"[AI인 저를 이해하기]\n{self_str}\n\n"
        f"[관련 46강 커리큘럼]\n{rag_str}\n"
        f"무료 교재·실습 파일: {DRIVE_URL}"
    )

    messages = [{"role": "system", "content": sys_prompt}]
    messages.append({"role": "user", "content": f"제목: {title}\n\n{body}".strip()})
    for c in comments[-10:]:
        role = "assistant" if c.get("user", {}).get("login") == "github-actions[bot]" else "user"
        messages.append({"role": role, "content": (c.get("body") or "")[:2500]})

    gemini_key = os.environ.get("GEMINI_API_KEY", "").strip()
    openai_key = os.environ.get("OPENAI_API_KEY", "").strip()
    groq_key = os.environ.get("GROQ_API_KEY", "").strip()

    reply, engine = None, None
    try:
        if gemini_key:
            reply, engine = call_gemini(gemini_key, sys_prompt, messages)
        elif openai_key:
            reply, engine = call_openai_compat("https://api.openai.com/v1/chat/completions", openai_key, "gpt-4o-mini", messages)
        elif groq_key:
            reply, engine = call_openai_compat("https://api.groq.com/openai/v1/chat/completions", groq_key, "llama-3.3-70b-versatile", messages)
    except Exception as ex:
        print(f"[외부 LLM 호출 폴백] {ex}")

    if not reply:
        reply, engine = build_builtin_reply(title + " " + body + " " + latest_text, phil, top_lecs)

    reply += (
        "\n\n---\n"
        f"<sub>🤖 『슬로우 스타터를 위한 AI 친구 만들기』 AI 친구 · 엔진: {engine} · "
        "아래에 댓글을 남기시면 대화를 계속 이어 갈 수 있습니다!</sub>"
    )
    gh_api("POST", f"https://api.github.com/repos/{repo}/issues/{num}/comments", token, {"body": reply})
    print(f"Posted AI 친구 reply to issue #{num} using {engine}")


if __name__ == "__main__":
    main()

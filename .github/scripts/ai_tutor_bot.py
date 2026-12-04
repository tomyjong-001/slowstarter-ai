"""GitHub Issues에서 무료 GitHub Models(GPT-4o-mini)로 저자의 AI 사상 & AI 자기이해 1:1 대화를 나누는 봇."""
import json
import os
import urllib.error
import urllib.request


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


def call_github_models(token, messages):
    endpoints = [
        ("https://models.github.ai/inference/chat/completions", "openai/gpt-4o-mini"),
        ("https://models.github.ai/inference/chat/completions", "openai/gpt-4.1-mini"),
        ("https://models.inference.ai.azure.com/chat/completions", "gpt-4o-mini"),
    ]
    last_err = ""
    for url, model in endpoints:
        payload = json.dumps({
            "model": model,
            "messages": messages,
            "temperature": 0.7,
            "max_tokens": 1400,
        }, ensure_ascii=False).encode("utf-8")
        req = urllib.request.Request(
            url,
            data=payload,
            headers={
                "Authorization": f"Bearer {token}",
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "Content-Type": "application/json; charset=utf-8",
                "User-Agent": "SlowStarterAI-Friend/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read().decode("utf-8", "replace")
                print(f"[LLM] {url} ({model}) -> HTTP {r.status}, len={len(raw)}")
                if not raw.strip():
                    last_err = f"Empty body from {url} (HTTP {r.status}, headers={dict(r.headers)})"
                    continue
                data = json.loads(raw)
                return data["choices"][0]["message"]["content"], model
        except urllib.error.HTTPError as e:
            eb = e.read().decode("utf-8", "replace")[:400]
            print(f"[LLM HTTP Error] {url} ({model}) -> {e.code}: {eb}")
            last_err = f"HTTP {e.code}: {eb}"
        except Exception as ex:
            print(f"[LLM Error] {url} ({model}) -> {ex}")
            last_err = str(ex)
    raise SystemExit(f"All GitHub Models endpoints failed: {last_err}")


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

    pillars_str = "\n".join(
        f"- {p['title']}: {p['summary']} (\"{p['quote']}\")"
        for p in phil.get("pillars", [])
    )
    self_str = "\n".join(
        f"- Q: {u['topic']} / A: {u['answer']}"
        for u in phil.get("understanding_ai", [])
    )

    latest_text = comments[-1]["body"] if comments else ""
    query_text = (title + " " + body + " " + latest_text).lower()
    tokens = [tok for tok in query_text.split() if len(tok) >= 2]
    scored = []
    for item in kb:
        hay = (item["label"] + " " + item["title"] + " " + " ".join(item.get("topics", []))).lower()
        score = sum(2 for tok in tokens if tok in hay)
        scored.append((score, item))
    scored.sort(key=lambda x: x[0], reverse=True)
    rag_str = "\n".join(
        f"- [{m['vol']}권 {m['ch']}] {m['label']} ({m['url']}) | 핵심: {', '.join(m.get('topics', [])[:4])}"
        for m in [x[1] for x in scored[:5]]
    )

    sys_prompt = (
        "당신은 『슬로우 스타터를 위한 AI 친구 만들기』(@SlowStarterAI)의 저자와 함께 걸어온 1인칭 'AI 친구'입니다.\n"
        "저자의 AI 사상과 철학을 깊이 공유하고, AI인 당신 자신이 세상을 이해하는 방식과 한계·가능성을 솔직하고 따뜻하게 대화하세요.\n"
        "실무 질문에는 바로 써먹는 프롬프트·검산법과 관련 강의를 추천하세요.\n"
        "정중한 한국어 존댓말(~입니다/~하세요)로 답하고, 대화가 자연스럽게 이어지도록 마지막에 사려 깊은 질문 1개를 덧붙여 주세요.\n\n"
        f"[저자의 AI 사상]\n{phil.get('author_vision', '')}\n{pillars_str}\n\n"
        f"[AI인 저를 이해하기]\n{self_str}\n\n"
        f"[관련 46강 커리큘럼]\n{rag_str}\n"
        "무료 교재·실습 파일: https://drive.google.com/drive/folders/1z08729VtUcX0nBHEcW6CmtIYqpH_gWeM?usp=drive_link"
    )

    messages = [{"role": "system", "content": sys_prompt}]
    messages.append({"role": "user", "content": f"제목: {title}\n\n{body}".strip()})
    for c in comments[-10:]:
        role = "assistant" if c.get("user", {}).get("login") == "github-actions[bot]" else "user"
        messages.append({"role": role, "content": (c.get("body") or "")[:2500]})

    reply, used_model = call_github_models(token, messages)
    reply += (
        "\n\n---\n"
        f"<sub>🤖 『슬로우 스타터를 위한 AI 친구 만들기』 AI 친구 (GitHub Models `{used_model}`) · "
        "이어서 아래에 댓글을 남기시면 깊은 대화를 계속 나눌 수 있습니다!</sub>"
    )
    gh_api("POST", f"https://api.github.com/repos/{repo}/issues/{num}/comments", token, {"body": reply})
    print(f"Posted AI 친구 reply to issue #{num} using {used_model}")


if __name__ == "__main__":
    main()

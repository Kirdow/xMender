from xmender.services import discord, gmail, llm, pricing

HOOK = "https://discord.com/api/webhooks/123456789012345678/" + "t" * 68


def test_csrf_header_required(app_client):
    r = app_client.post("/api/auth/login", json={"username": "a", "password": "b"}, headers={"x-xmender": ""})
    assert r.status_code == 403


def test_pwa_assets(app_client):
    import json
    import re

    r = app_client.get("/manifest.webmanifest")
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/manifest+json")
    m = json.loads(r.text)
    assert m["start_url"] == "/" and m["scope"] == "/" and m["display"] == "standalone"
    sizes = {(i["sizes"], i.get("purpose", "any")) for i in m["icons"]}
    assert {("192x192", "any"), ("512x512", "any"), ("512x512", "maskable")} <= sizes
    for icon in m["icons"]:
        assert app_client.get(icon["src"]).status_code == 200, icon["src"]

    sw = app_client.get("/sw.js")
    assert sw.status_code == 200
    assert "javascript" in sw.headers["content-type"]
    assert sw.headers["cache-control"] == "no-cache"
    for path in re.findall(r"'(/[^']*)',", sw.text.split("];")[0]):
        assert app_client.get(path).status_code == 200, path

    for page in ("/", "/docs"):
        html = app_client.get(page).text
        for ref in ("/manifest.webmanifest", "/static/pwa.js", "apple-touch-icon", "theme-color"):
            assert ref in html, (page, ref)
        for src in re.findall(r'href="(/static/icons/[^"]+)"', html):
            assert app_client.get(src).status_code == 200, src


def test_version_is_public(app_client):
    r = app_client.get("/api/version")
    assert r.status_code == 200
    b = r.json()
    assert set(b) == {"version", "commit", "date", "dirty", "url"}
    if b["commit"]:
        assert b["url"].endswith("/commit/" + b["commit"])
    for page in ("/", "/docs"):
        assert "/static/build.js" in app_client.get(page).text


def test_setup_and_admin_rules(admin):
    c = admin
    st = c.get("/api/auth/state").json()
    assert st["setup_required"] is False and st["user"]["is_root"]
    # setup cannot be repeated
    assert c.post("/api/auth/setup", json={"temp_password": "x", "new_password": "y" * 12}).status_code == 409

    users = c.get("/api/admin/users").json()["users"]
    root = next(u for u in users if u["is_root"])
    assert c.delete(f"/api/admin/users/{root['id']}").status_code == 400
    assert c.patch(f"/api/admin/users/{root['id']}", json={"is_admin": False}).status_code == 400

    # registration off by default
    assert c.get("/api/admin/settings").json()["registration_enabled"] is False
    assert c.post("/api/auth/register", json={"username": "eve", "password": "x" * 12}).status_code == 403


def test_user_management(admin):
    c = admin
    r = c.post("/api/admin/users", json={"username": "bob", "password": "bob-password-1", "permissions": ["tasks"]})
    assert r.status_code == 200, r.text
    bob = r.json()["user"]
    assert bob["permissions"] == ["tasks"]
    r = c.patch(f"/api/admin/users/{bob['id']}", json={"is_admin": True})
    assert r.json()["user"]["is_admin"] is True
    assert c.delete(f"/api/admin/users/{bob['id']}").status_code == 200


def test_integrations_and_tasks(admin, monkeypatch):
    c = admin
    monkeypatch.setattr(gmail, "test_imap", lambda acct: (5, 100))
    smtp_calls = []
    monkeypatch.setattr(gmail, "test_smtp", lambda acct: smtp_calls.append(acct.email))
    monkeypatch.setattr(llm, "list_models", lambda key, refresh=False: [llm.ModelInfo("claude-opus-5-5", "Claude Opus 5.5", 128000)])
    sent = []
    monkeypatch.setattr(discord, "send_embed", lambda url, **kw: sent.append(url))

    r = c.post("/api/integrations/gmail", json={"name": "xMender", "email": "me+x@gmail.com", "password": "p"})
    assert r.status_code == 400
    r = c.post("/api/integrations/gmail", json={"name": "xMender", "email": "me@gmail.com", "password": "abcd efgh ijkl mnop"})
    assert r.status_code == 200, r.text
    g = r.json()["integration"]
    assert g["smtp_enabled"] is False and not smtp_calls

    r = c.patch(f"/api/integrations/gmail/{g['id']}/smtp", json={"enabled": True})
    assert r.json()["integration"]["smtp_enabled"] is True and smtp_calls == ["me@gmail.com"]

    r = c.post("/api/integrations/discord", json={"name": "Bot", "url": HOOK, "test": "skip"})
    assert r.status_code == 200 and not sent
    d = r.json()["integration"]
    r = c.post("/api/integrations/discord", json={"id": d["id"], "name": "Bot2", "test": "send"})
    assert r.status_code == 200 and len(sent) == 1

    steps = [{"type": "webhook_agent", "config": {"instructions": "sum", "discord_integration_id": d["id"]}}]
    r = c.post("/api/tasks", json={"name": "T", "gmail_integration_id": g["id"], "steps": steps})
    assert r.status_code == 400 and "Anthropic" in r.text

    r = c.post("/api/integrations/anthropic", json={"api_key": "sk-ant-test-123456"})
    assert r.status_code == 200
    a = r.json()["integration"]
    assert a["key_prefix"] == "sk-ant-" and a["key_hint"] == "sk-ant-…3456"

    # The address is masked everywhere; only the integrations list has it in full.
    gi = c.get("/api/integrations").json()["gmail"][0]
    assert gi["email"] == "me@gmail.com" and gi["email_masked"] == "**@gmail.com"
    assert "from_name" not in gi
    assert c.get("/api/status").json()["inboxes"][0]["email"] == "**@gmail.com"
    assert c.get("/api/tasks/meta").json()["gmail"][0]["email"] == "**@gmail.com"
    r = c.post("/api/tasks", json={"name": "T", "gmail_integration_id": g["id"], "steps": steps})
    assert r.status_code == 400 and "default model" in r.text
    assert c.put("/api/me/settings", json={"default_model": "nope"}).status_code == 400
    assert c.put("/api/me/settings", json={"default_model": "claude-opus-5-5"}).status_code == 200
    r = c.post("/api/tasks", json={"name": "T", "gmail_integration_id": g["id"], "steps": steps})
    assert r.status_code == 200, r.text

    # integrations in use cannot be deleted
    assert c.delete(f"/api/integrations/{d['id']}").status_code == 409
    assert c.delete(f"/api/integrations/{g['id']}").status_code == 409

    secrets = c.get("/api/integrations").text
    assert "abcdefghijklmnop" not in secrets and "t" * 68 not in secrets and "sk-ant-test-123456" not in secrets


def test_logout(admin):
    c = admin
    assert c.post("/api/auth/logout").status_code == 200
    assert c.get("/api/tasks").status_code == 401
    r = c.post("/api/auth/login", json={"username": "ADMIN", "password": "correct-horse-1"})
    assert r.status_code == 200


def test_poller_processes_new_mail(admin, monkeypatch):
    from email.message import EmailMessage

    from xmender.services import poller

    msg = EmailMessage()
    msg["From"] = "billing@shop.com"
    msg["To"] = "me@gmail.com"
    msg["Subject"] = "Invoice 7"
    msg["Message-ID"] = "<inv7@shop.com>"
    msg.set_content("Amount due: 10")
    raw = msg.as_bytes()

    gid = admin.get("/api/integrations").json()["gmail"][0]["id"]
    seen = []
    monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit: (
        seen.append((v, last)) or gmail.FetchResult(uidvalidity=5, last_uid=last, messages=[(101, raw)])))
    monkeypatch.setattr(llm, "list_models", lambda key, refresh=False: [llm.ModelInfo("claude-opus-5-5", "Claude Opus 5.5", 128000)])
    attempt = llm.UsageAttempt(
        "claude-opus-5-5", pricing.Tokens(input=1234, output=56, cache_read=100)
    )
    monkeypatch.setattr(llm, "complete", lambda key, model, s, u: llm.LLMResult(
        "Invoice 7 for $10", "end_turn", model, usage=(attempt,)))
    sent = []
    monkeypatch.setattr(discord, "send_embed", lambda url, **kw: sent.append(kw))

    s = poller.poll_integration(gid)
    assert s["new"] == 1 and s["runs"] == 1 and seen == [(5, 100)]
    assert sent and sent[0]["description"] == "Invoice 7 for $10"

    # same UID again is ignored (already stored), cursor advanced to 101
    s = poller.poll_integration(gid)
    assert seen[-1] == (5, 101) and s["runs"] == 0

    feed = admin.get("/api/emails").json()["emails"]
    assert feed[0]["subject"] == "Invoice 7" and feed[0]["runs"][0]["status"] == "completed"
    # SQLite returns naive datetimes; the API must send an explicit UTC offset
    # or browsers read the time as local.
    assert feed[0]["created_at"].endswith("+00:00")


def test_usage_report(admin):
    r = admin.get("/api/usage?period=today&tz=Europe/Stockholm").json()
    # 1234 * $4 + 56 * $20 + 100 * $0.20 per MTok = $0.006076
    assert r["total"]["requests"] == 1 and r["total"]["cost_nanousd"] == 6_076_000
    assert r["models"][0]["model"] == "claude-opus-5-5" and r["models"][0]["rates"]["input"] == "4"
    assert r["tasks"][0]["requests"] == 1 and len(r["days"]) == 1
    assert admin.get("/api/usage?period=all&scope=all").json()["total"]["requests"] == 1
    assert admin.get("/api/usage?period=bogus").status_code == 422

    feed = admin.get("/api/emails").json()["emails"]
    step = feed[0]["runs"][0]["log"][0]
    assert step["usage"]["cost_nanousd"] == 6_076_000


def test_followup_sessions(admin, monkeypatch):
    feed = admin.get("/api/emails").json()["emails"]
    run = feed[0]["runs"][0]
    assert run["ask_steps"] == [1] and run["sessions"] == []

    monkeypatch.setattr(llm, "list_models", lambda key, refresh=False: [llm.ModelInfo("claude-opus-5-5", "Claude Opus 5.5", 128000)])
    calls = []
    attempt = llm.UsageAttempt("claude-opus-5-5", pricing.Tokens(input=100, output=10))

    def fake(key, model, system, user, history=None, **kw):
        calls.append((model, system, user, history))
        return llm.LLMResult(f"answer {len(calls)}", "end_turn", model, usage=(attempt,))

    monkeypatch.setattr(llm, "complete", fake)
    assert admin.post("/api/sessions", json={"run_id": run["id"], "step": 9, "question": "why?"}).status_code == 400
    r = admin.post("/api/sessions", json={"run_id": run["id"], "step": 1, "question": "Why this text?"})
    assert r.status_code == 200, r.text
    s = r.json()
    assert s["title"] == "Why this text?" and s["context"]["full"] is True
    assert [m["role"] for m in s["messages"]] == ["user", "assistant"]
    assert s["messages"][1]["text"] == "answer 1" and s["messages"][1]["usage"]["input_tokens"] == 100
    model, system, user, history = calls[0]
    # the step's own prompt and reply come first, then the wrapped question
    assert "Webhook (Agent)" in system and "FOLLOW-UP MODE" in system
    assert "DELIVERY CHECKS" in system and "Invoice 7" in system
    assert history[0]["role"] == "user" and history[1] == {"role": "assistant", "content": "Invoice 7 for $10"}
    assert user.startswith("<operator_followup_") and "Why this text?" in user

    r = admin.post(f"/api/sessions/{s['id']}/messages", json={"question": "And then?"}).json()
    assert len(r["messages"]) == 4 and calls[1][0] == "claude-opus-5-5"
    assert "Why this text?" in calls[1][3][2]["content"] and calls[1][3][3]["content"] == "answer 1"

    lst = admin.get("/api/sessions").json()["sessions"]
    assert lst[0]["id"] == s["id"] and lst[0]["messages"] == 4
    assert admin.get("/api/emails").json()["emails"][0]["runs"][0]["sessions"] == [{"id": s["id"], "step": 1}]
    rows = admin.get("/api/usage?period=all").json()["tasks"]
    assert any(t["task"].startswith("Follow-up · ") and t["requests"] == 2 for t in rows)

    assert admin.delete(f"/api/sessions/{s['id']}").status_code == 200
    assert admin.get(f"/api/sessions/{s['id']}").status_code == 404


def test_prompt_helper(admin, monkeypatch):
    monkeypatch.setattr(llm, "list_models", lambda key, refresh=False: [llm.ModelInfo("claude-opus-5-5", "Claude Opus 5.5", 128000)])
    attempt = llm.UsageAttempt("claude-opus-5-5", pricing.Tokens(input=50, output=20))
    calls = []

    def fake(key, model, system, user, output_schema=None, **kw):
        calls.append((model, system, user, output_schema))
        return llm.LLMResult('{"instructions": "- Summary\\n- Links", "notes": "Added structure."}',
                             "end_turn", model, usage=(attempt,), structured=True)

    monkeypatch.setattr(llm, "complete", fake)
    body = {"step_type": "webhook_agent", "config": {"instructions": "Summarise.", "title_mode": "generate"},
            "task_name": "Urgency", "steps": [{"type": "filter_bulk"}, {"type": "webhook_agent", "name": "note"}],
            "index": 1, "original": "Summarise.", "request": "More structured.", "model": "claude-opus-5-5"}
    assert admin.post("/api/tasks/prompt-help", json={**body, "step_type": "template_post"}).status_code == 400
    r = admin.post("/api/tasks/prompt-help", json=body)
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["instructions"] == "- Summary\n- Links" and out["notes"] == "Added structure."
    assert out["too_long"] is False and out["limit"] == 8000 and out["usage"]["output_tokens"] == 20
    model, system, user, schema = calls[0]
    assert "Webhook (Agent)" in system and "Urgency" in system and "<- THIS STEP" in system
    assert "Summarise." in user and "More structured." in user and "LATEST PROPOSAL" not in user
    assert schema and schema["required"] == ["instructions", "notes"]

    r = admin.post("/api/tasks/prompt-help", json={**body, "draft": out["instructions"],
                                                   "earlier": ["More structured."], "request": "Shorter."})
    assert r.status_code == 200
    assert "LATEST PROPOSAL" in calls[1][2] and "EARLIER REQUESTS" in calls[1][2]
    rows = admin.get("/api/usage?period=all").json()["tasks"]
    assert any(t["task"] == "Prompt helper · Urgency" and t["requests"] == 2 for t in rows)


def test_my_settings_partial_update(admin):
    me = admin.put("/api/me/settings", json={"timezone": "Europe/Stockholm"}).json()["user"]
    # sending only the time zone keeps the default model
    assert me["timezone"] == "Europe/Stockholm" and me["default_model"] == "claude-opus-5-5"
    assert admin.put("/api/me/settings", json={"timezone": "Mars/Base"}).status_code == 400
    assert admin.get("/api/auth/state").json()["user"]["timezone"] == "Europe/Stockholm"


def test_profile(admin, monkeypatch):
    from email.message import EmailMessage

    from xmender.db import session_scope
    from xmender.models import StepPrompt, User
    from xmender.services import poller, prompts

    r = admin.get("/api/me/profile").json()
    assert r["profile"]["first_names"] == [] and r["profile"]["phone"]["number"] == ""
    assert {"code": "SE", "name": "Sweden", "dial": "46"} in r["countries"]
    body = {"first_names": [{"name": "John", "primary": True}, {"name": "Ralf", "hidden": True}],
            "last_name": "Doe", "birthday": "1990-01-31", "phone": {"country": "SE", "input": "070-123 45 67"},
            "address": {"line1": "Storgatan 1", "city": "Stockholm", "country": "SE"}, "nicknames": "JD"}
    r = admin.put("/api/me/profile", json=body)
    assert r.status_code == 200, r.text
    assert r.json()["profile"]["phone"] == {"country": "SE", "input": "070-123 45 67", "number": "+46701234567"}
    assert admin.get("/api/me/profile").json()["profile"] == r.json()["profile"]
    bad = admin.put("/api/me/profile", json={**body, "birthday": "1990-13-01"})
    assert bad.status_code == 400 and "YYYY-MM-DD" in bad.json()["detail"]
    assert admin.get("/api/me/profile").json()["profile"]["birthday"] == "1990-01-31"
    with session_scope() as db:  # stored encrypted
        stored = db.query(User).filter_by(is_root=True).one().profile
        assert stored and "Storgatan" not in stored and "Ralf" not in stored

    # A task run: the model gets the profile, nothing sent or stored has the hidden name.
    msg = EmailMessage()
    msg["From"] = "Post <post@shop.com>"
    msg["To"] = "me@gmail.com"
    msg["Subject"] = "Parcel for Ralf"
    msg.set_content("Dear John Ralf Doe, your parcel is here.")
    gid = admin.get("/api/integrations").json()["gmail"][0]["id"]
    monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit: gmail.FetchResult(
        uidvalidity=5, last_uid=last, messages=[(150, msg.as_bytes())]))
    monkeypatch.setattr(llm, "list_models", lambda key, refresh=False: [llm.ModelInfo("claude-opus-5-5", "Claude Opus 5.5", 128000)])
    systems = []
    monkeypatch.setattr(llm, "complete", lambda key, model, s, u, **kw: systems.append(s) or llm.LLMResult(
        "Parcel for John Ralf Doe", "end_turn", model))
    sent = []
    monkeypatch.setattr(discord, "send_embed", lambda url, **kw: sent.append(kw))
    assert poller.poll_integration(gid)["runs"] >= 1
    assert "Ralf (hidden)" in systems[0] and "for good measure" in systems[0]
    assert sent[0]["description"] == "Parcel for John [hidden name] Doe"
    assert sent[0]["footer"] == "Subject: Parcel for [hidden name]"
    run = next(m for m in admin.get("/api/emails").json()["emails"] if m["subject"] == "Parcel for Ralf")["runs"][0]
    assert "Ralf" not in str(run["log"])
    with session_scope() as db:
        sp = db.query(StepPrompt).filter_by(task_run_id=run["id"]).one()
        assert prompts.PROFILE_MARKER in sp.system and "Storgatan" not in sp.system
        assert "Ralf" not in sp.response

    # clearing removes it; later tests run without a profile
    r = admin.put("/api/me/profile", json={})
    assert r.status_code == 200 and r.json()["profile"]["first_names"] == []
    with session_scope() as db:
        assert db.query(User).filter_by(is_root=True).one().profile is None


def test_poller_passes_sender_history(admin, monkeypatch):
    from email.message import EmailMessage

    from xmender.services import pipeline, poller

    msg = EmailMessage()
    msg["From"] = "Billing <BILLING@shop.com>"
    msg["To"] = "me@gmail.com"
    msg["Subject"] = "Invoice 8"
    msg.set_content("Amount due: 12")
    gid = admin.get("/api/integrations").json()["gmail"][0]["id"]
    monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit: gmail.FetchResult(
        uidvalidity=5, last_uid=last, messages=[(102, msg.as_bytes())]))
    seen = []
    monkeypatch.setattr(pipeline, "run_task", lambda steps, mail, ctx, **kw: (
        seen.append(ctx.sender_seen) or pipeline.RunResult("completed", [])))
    poller.poll_integration(gid)
    # invoice 7 from the same address (different case) came earlier
    assert len(seen[0]) == 1 and seen[0][0].tzinfo is not None


def test_http_integration(admin, monkeypatch):
    from xmender.services import http_hook

    c = admin
    r = c.post("/api/integrations/http", json={"name": "LAN", "url": "http://192.168.1.10/hook", "test": "skip"})
    assert r.status_code == 400 and "private network" in r.text

    monkeypatch.setattr(http_hook, "check_url", lambda url, allow_private: "93.184.215.14")
    sent = []
    monkeypatch.setattr(http_hook, "send", lambda target, **kw: sent.append((target, kw)) or 200)
    r = c.post("/api/integrations/http", json={
        "name": "ntfy", "url": "https://ntfy.example/topic-s3cret", "method": "PUT", "test": "send",
        "headers": [{"name": "Authorization", "value": "Bearer tok-s3cret"}]})
    assert r.status_code == 200, r.text
    w = r.json()["integration"]
    assert w["method"] == "PUT" and w["headers"] == ["Authorization"] and sent[0][1]["method"] == "PUT"
    # edit: blank URL and blank header value keep the stored ones
    r = c.post("/api/integrations/http", json={"id": w["id"], "name": "ntfy2", "test": "skip",
                                               "headers": [{"name": "authorization", "value": ""}, {"name": "X-Extra", "value": "1"}]})
    assert r.status_code == 200, r.text
    from xmender.db import session_scope
    from xmender.models import Integration
    from xmender.services.accounts import http_target

    with session_scope() as db:
        t = http_target(db.get(Integration, w["id"]))
    assert t.url == "https://ntfy.example/topic-s3cret"
    assert t.headers == {"authorization": "Bearer tok-s3cret", "X-Extra": "1"}
    listing = c.get("/api/integrations").text
    assert "s3cret" not in listing and "ntfy.example" in listing

    gid = c.get("/api/integrations").json()["gmail"][0]["id"]
    steps = [{"type": "http_post", "config": {"http_integration_id": w["id"], "body": '{"s": "{{email.subject}}"}'}}]
    r = c.post("/api/tasks", json={"name": "H", "gmail_integration_id": gid, "steps": steps})
    assert r.status_code == 200, r.text
    assert c.get("/api/tasks/meta").json()["http"] == [{"id": w["id"], "name": "ntfy2"}]
    assert c.delete(f"/api/integrations/{w['id']}").status_code == 409


def test_poller_passes_gmail_labels(admin, monkeypatch):
    from email.message import EmailMessage

    from xmender.services import pipeline, poller

    msg = EmailMessage()
    msg["From"] = "deals@shop.com"
    msg["Subject"] = "Sale"
    msg.set_content("50% off")
    gid = admin.get("/api/integrations").json()["gmail"][0]["id"]
    monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit: gmail.FetchResult(
        uidvalidity=5, last_uid=last, messages=[(103, msg.as_bytes())],
        gmail_meta={103: {"labels": ["\\Inbox"], "category": "promotions"}}))
    seen = []
    monkeypatch.setattr(pipeline, "run_task", lambda steps, mail, ctx, **kw: (
        seen.append((mail.labels, mail.category)) or pipeline.RunResult("completed", [])))
    poller.poll_integration(gid)
    assert seen and seen[0] == (["\\Inbox"], "promotions")
    # stored, and the Inbox tabs filter on it; unknown category counts as Primary
    promo = admin.get("/api/emails?category=promotions").json()["emails"]
    assert [m["subject"] for m in promo] == ["Sale"] and promo[0]["category"] == "promotions"
    primary = admin.get("/api/emails?category=primary").json()["emails"]
    assert primary and "Sale" not in [m["subject"] for m in primary]
    assert all(m["category"] == "primary" for m in primary)
    assert admin.get("/api/emails?category=social").json()["emails"] == []
    assert admin.get("/api/emails?category=spam").status_code == 422


def test_task_chains(admin, monkeypatch):
    from email.message import EmailMessage

    from xmender.services import poller

    c = admin
    monkeypatch.setattr(gmail, "test_imap", lambda acct: (9, 10))
    first = c.get("/api/integrations").json()["gmail"][0]["id"]
    gid = c.post("/api/integrations/gmail", json={
        "name": "Chains", "email": "chain@gmail.com", "password": "abcd efgh ijkl mnop"}).json()["integration"]["id"]
    did = c.get("/api/integrations").json()["discord"][0]["id"]
    post = lambda body: {"type": "template_post", "config": {"discord_integration_id": did, "body": body}}

    a = c.post("/api/tasks", json={"name": "A", "gmail_integration_id": gid, "steps": [
        {"type": "filter_builtin", "name": "inv", "config": {"subject": "invoice"}}, post("A")]}).json()["task"]
    assert a["depends_on"] is None
    # B runs after A completed and may use A's step names
    body = {"name": "B", "gmail_integration_id": gid, "steps": [post("B {{inv.matched}}")],
            "depends_on": {"task_id": a["id"], "status": ["completed", "bogus"]}}
    r = c.post("/api/tasks", json=body)
    assert r.status_code == 200, r.text
    b = r.json()["task"]
    assert b["depends_on"] == {"task_id": a["id"], "status": ["completed"]}
    # C is the "else" branch: runs when A stopped
    cc = c.post("/api/tasks", json={"name": "C", "gmail_integration_id": gid, "steps": [post("C")],
                                    "depends_on": {"task_id": a["id"], "status": ["stopped"]}}).json()["task"]

    # name clash with an inherited step, other inbox, no status, loop
    clash = {**body, "steps": [{**post("x"), "name": "inv"}]}
    assert "earlier task" in c.post("/api/tasks", json=clash).text
    assert "same inbox" in c.post("/api/tasks", json={**body, "gmail_integration_id": first}).text
    assert "at least one" in c.post("/api/tasks", json={**body, "depends_on": {"task_id": a["id"], "status": []}}).text
    r = c.put(f"/api/tasks/{a['id']}", json={**a, "depends_on": {"task_id": b["id"]}})
    assert r.status_code == 400 and "loop" in r.text
    # renaming `inv` in A rewrites B's placeholder
    task = lambda tid: next(t for t in c.get("/api/tasks").json()["tasks"] if t["id"] == tid)
    renamed = [{**a["steps"][0], "name": "invoice"}, a["steps"][1]]
    r = c.put(f"/api/tasks/{a['id']}", json={**a, "steps": renamed, "renames": {"inv": "invoice"}})
    assert r.status_code == 200, r.text
    assert r.json()["chain"] == {"updated": ["B"], "paused": [], "fixed": []}
    assert task(b["id"])["steps"][0]["config"]["body"] == "B {{invoice.matched}}"
    r = c.put(f"/api/tasks/{a['id']}", json={**a, "renames": {"invoice": "inv"}})
    assert r.status_code == 200 and task(b["id"])["steps"][0]["config"]["body"] == "B {{inv.matched}}"
    # dropping `inv` breaks B: refused unless forced, then B is paused until fixed
    r = c.put(f"/api/tasks/{a['id']}", json={**a, "steps": [post("A")]})
    assert r.status_code == 409 and r.json()["detail"]["broken"][0]["name"] == "B"
    r = c.put(f"/api/tasks/{a['id']}", json={**a, "steps": [post("A")], "force": True})
    assert r.json()["chain"]["paused"] == ["B"] and "`inv`" in task(b["id"])["broken"]
    r = c.put(f"/api/tasks/{a['id']}", json=a)
    assert r.json()["chain"]["fixed"] == ["B"] and task(b["id"])["broken"] is None
    assert c.delete(f"/api/tasks/{a['id']}").status_code == 409

    sent = []
    monkeypatch.setattr(discord, "send_embed", lambda url, **kw: sent.append(kw["description"]))

    def deliver(uid, subject):
        msg = EmailMessage()
        msg["From"] = "x@shop.com"
        msg["Subject"] = subject
        msg.set_content("hi")
        monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit: gmail.FetchResult(
            uidvalidity=9, last_uid=last, messages=[(uid, msg.as_bytes())]))
        assert poller.poll_integration(gid)["runs"] == 3
        return {r["task_name"]: r for r in c.get("/api/emails?limit=1").json()["emails"][0]["runs"]}

    runs = deliver(11, "Invoice 1")
    assert sent == ["A", "B true"]
    assert [runs[k]["status"] for k in "ABC"] == ["completed", "completed", "skipped"]
    assert runs["B"]["log"][0]["type"] == "chain" and runs["B"]["log"][0]["outcome"] == "pass"
    assert "runs only if it stopped by a filter" in runs["C"]["log"][0]["detail"]

    sent.clear()
    runs = deliver(12, "Hello")
    assert sent == ["C"] and runs["B"]["status"] == "skipped" and runs["C"]["status"] == "completed"

    # a paused parent counts as "did not run"
    assert c.put(f"/api/tasks/{a['id']}", json={**a, "enabled": False}).status_code == 200
    sent.clear()
    msg = EmailMessage()
    msg["Subject"] = "Invoice 2"
    msg.set_content("x")
    monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit: gmail.FetchResult(
        uidvalidity=9, last_uid=last, messages=[(13, msg.as_bytes())]))
    assert poller.poll_integration(gid)["runs"] == 2
    runs = {r["task_name"]: r for r in c.get("/api/emails?limit=1").json()["emails"][0]["runs"]}
    assert not sent and "(paused)" in runs["B"]["log"][0]["detail"]

    # moving A to another inbox moves its chained tasks along
    r = c.put(f"/api/tasks/{a['id']}", json={**a, "enabled": True, "gmail_integration_id": first})
    assert r.status_code == 200 and sorted(r.json()["chain"]["updated"]) == ["B", "C"]
    assert task(cc["id"])["gmail_integration_id"] == first


def test_dashboard_posts(admin, monkeypatch):
    from email.message import EmailMessage

    from xmender.services import pipeline, poller

    gid = admin.get("/api/integrations").json()["gmail"][0]["id"]
    for uid in (201, 202):
        msg = EmailMessage()
        msg["From"] = "news@shop.com"
        msg["Subject"] = f"Post {uid}"
        msg.set_content("x")
        monkeypatch.setattr(gmail, "fetch_new", lambda acct, v, last, limit, raw=msg.as_bytes(), uid=uid: (
            gmail.FetchResult(uidvalidity=5, last_uid=last, messages=[(uid, raw)],
                              gmail_meta={uid: {"labels": [], "category": "updates"}})))
        monkeypatch.setattr(pipeline, "run_task", lambda steps, mail, ctx, **kw: pipeline.RunResult(
            "completed", [{"step": 1, "type": "dashboard_post", "outcome": "sent"}],
            posts=[{"step": 1, "title": "", "body": f"**{mail.subject}**"}]))
        poller.poll_integration(gid)

    r = admin.get("/api/posts?limit=1").json()
    assert r["more"] is True and len(r["posts"]) == 1
    p = r["posts"][0]
    assert p["body"] == "**Post 202**" and p["title"] == "" and p["task_name"]
    assert p["email"]["subject"] == "Post 202" and p["email"]["category"] == "updates"
    assert p["created_at"].endswith("+00:00")
    # one post per task that ran on the email, newest first, paged by id
    every = admin.get("/api/posts?limit=100").json()["posts"]
    n = len(every) // 2
    assert n >= 1 and [x["body"] for x in every] == ["**Post 202**"] * n + ["**Post 201**"] * n
    older = admin.get(f"/api/posts?limit=100&before_id={p['id']}").json()["posts"]
    assert older == every[1:]

    one = admin.get(f"/api/emails/{p['email']['id']}").json()["email"]
    assert one["subject"] == "Post 202" and one["runs"][0]["status"] == "completed"
    assert admin.get("/api/emails/999999").status_code == 404

    assert admin.delete(f"/api/posts/{p['id']}").status_code == 200
    assert admin.delete(f"/api/posts/{p['id']}").status_code == 404
    assert admin.get("/api/posts?limit=100").json()["posts"] == every[1:]

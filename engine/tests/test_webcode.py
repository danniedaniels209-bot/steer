"""Code studio: STEER and the person build HTML/CSS/JS projects that run sealed (no network, no app access)."""

import pytest

from steer.webcode import service
from tests.conftest import reply, tool_call

GAME = {
    "index.html": '<!doctype html><html><head><title>Tap</title><link rel="stylesheet" href="style.css"></head>'
                  '<body><canvas id="c"></canvas><button id="go">Start</button><script src="script.js"></script></body></html>',
    "style.css": "body{margin:0;font-family:system-ui} #go{min-height:48px}",
    "script.js": "const c=document.getElementById('c');let score=0;document.getElementById('go').onclick=()=>{score++};",
}


def test_only_html_css_js_and_self_contained():
    assert set(service.check_files(GAME)) == {"index.html", "style.css", "script.js"}
    bad = [
        ({"index.html": "<p>x</p>", "app.py": "print(1)"}, "Only HTML, CSS and JavaScript"),
        ({"style.css": "body{}"}, "needs an index.html"),
        ({"index.html": '<script src="https://cdn.example.com/lib.js"></script>'}, "internet"),
        ({"index.html": '<link rel="stylesheet" href="//fonts.example.com/a.css">'}, "internet"),
        ({"index.html": "<p>x</p>", "a.css": "body{background:url(https://x.example/bg.png)}"}, "internet"),
        ({"index.html": "<p>x</p>", "a.js": "import x from 'https://esm.example/x.js'"}, "internet"),
        ({"index.html": '<iframe srcdoc="x"></iframe>'}, "iframe"),
        ({"index.html": "<p>x</p>", "../secret.js": "x"}, "valid file name"),
    ]
    for files, words in bad:
        with pytest.raises(service.WebCodeError) as e:
            service.check_files(files)
        assert words.lower() in str(e.value).lower(), (files, str(e.value))
    with pytest.raises(service.WebCodeError):
        service.check_files({"index.html": "x" * (service.MAX_FILE_BYTES + 1)})


def test_bundle_inlines_files_and_seals_the_page():
    page = service.bundle(GAME)
    assert 'data-file="style.css"' in page and 'data-file="script.js"' in page
    assert 'src="script.js"' not in page and 'href="style.css"' not in page
    assert "connect-src 'none'" in page and "default-src 'none'" in page  # CSP meta inside the page too
    tricky = service.bundle({"index.html": "<html><head></head><body><script src='a.js'></script></body></html>",
                             "a.js": "const s='</script><b>';"})
    assert "</script><b>" not in tricky  # a closing tag inside JS can't break out of the inlined script


@pytest.mark.asyncio
async def test_person_routes_preview_is_sealed_and_private(client):
    r = await client.post("/v1/webcode/projects", json={"title": "Tap game", "kind": "game", "files": GAME})
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    bad = await client.post("/v1/webcode/projects", json={"title": "X", "files": {"index.html": "<p>x</p>", "x.php": "<?php ?>"}})
    assert bad.status_code == 422

    prev = await client.get(f"/v1/webcode/projects/{pid}/preview")
    assert prev.status_code == 200 and prev.headers["content-type"].startswith("text/html")
    csp = prev.headers["content-security-policy"]
    assert "connect-src 'none'" in csp and "sandbox allow-scripts" in csp and "allow-same-origin" not in csp
    b = (await client.get(f"/v1/webcode/projects/{pid}/bundle")).json()
    assert b["html"].count("<script") == 1 and b["version"] == 1
    exp = await client.get(f"/v1/webcode/projects/{pid}/export")
    assert 'filename="tap-game.html"' in exp.headers["content-disposition"]

    other = {"X-User-Id": "someone-else"}
    assert (await client.get(f"/v1/webcode/projects/{pid}", headers=other)).status_code == 404
    assert (await client.get(f"/v1/webcode/projects/{pid}/preview", headers=other)).status_code == 404

    up = await client.patch(f"/v1/webcode/projects/{pid}", json={"files": {"script.js": "let score=10;"}})
    assert up.json()["version"] == 2 and up.json()["files"]["script.js"] == "let score=10;"
    un = await client.post(f"/v1/webcode/projects/{pid}/undo")
    assert un.json()["files"]["script.js"] == GAME["script.js"]
    assert (await client.delete(f"/v1/webcode/projects/{pid}")).status_code == 204
    assert (await client.get(f"/v1/webcode/projects/{pid}")).status_code == 404


@pytest.mark.asyncio
async def test_steer_builds_and_edits_with_tools(client, fake_gateway):
    fake_gateway.script = [
        reply(tool_calls=[tool_call("webcode_create", {"title": "Fraction quiz", "kind": "learning", "files": GAME})]),
        reply("Your fraction quiz is ready in Code studio."),
    ]
    r = (await client.post("/v1/agent/run", json={"goal": "Make me a fraction quiz game"})).json()
    assert r["status"] == "completed" and r["activity"][0]["tool"] == "webcode_create" and r["activity"][0]["status"] == "done"
    projects = (await client.get("/v1/webcode/projects")).json()["projects"]
    assert projects[0]["title"] == "Fraction quiz" and projects[0]["created_by"] == "steer"

    fake_gateway.script = [reply(tool_calls=[tool_call("webcode_create", {"title": "Bad", "files": {"main.py": "x"}})]),
                           reply("I'll fix that.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Make it in Python"})).json()
    assert r["activity"][0]["status"] == "failed" and "Only HTML" in r["activity"][0]["summary"]

    fake_gateway.script = [reply(tool_calls=[tool_call("webcode_delete", {"project_id": projects[0]["id"]})]), reply("Asked.")]
    r = (await client.post("/v1/agent/run", json={"goal": "Delete it"})).json()
    assert r["approvals"] and r["activity"][0]["status"] == "needs_approval"  # deleting needs the person's OK


@pytest.mark.asyncio
async def test_code_slash_command(client, fake_gateway):
    cmds = (await client.get("/v1/agent/commands")).json()
    assert any(c["name"] == "code" for c in cmds["built_in"])
    fake_gateway.script = [reply("What would you like me to build?")]
    r = (await client.post("/v1/agent/command", json={"text": "/code a times-tables game"})).json()
    assert r["kind"] == "run" and r["command"] == "/code"
    system = fake_gateway.calls[-1]["messages"][0]["content"]
    assert "ONLY HTML, CSS and JavaScript" in system
    assert (await client.post("/v1/skills", json={"name": "code", "description": "x", "instructions": "y"})).status_code == 422

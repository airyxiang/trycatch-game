import asyncio
import json
from pathlib import Path
import unittest
from unittest.mock import patch

from webapp.app import app


async def request(path, payload=None):
    body = json.dumps(payload).encode() if payload is not None else b""
    messages = []
    delivered = False

    async def receive():
        nonlocal delivered
        if not delivered:
            delivered = True
            return {"type": "http.request", "body": body, "more_body": False}
        await asyncio.Event().wait()

    async def send(message):
        messages.append(message)

    await app(
        {
            "type": "http", "asgi": {"version": "3.0"}, "http_version": "1.1",
            "method": "POST" if payload is not None else "GET",
            "scheme": "http", "path": path, "raw_path": path.encode(),
            "query_string": b"", "root_path": "",
            "headers": [(b"content-type", b"application/json")],
            "client": ("127.0.0.1", 1234), "server": ("test", 80),
        },
        receive, send,
    )
    status = next(message["status"] for message in messages if message["type"] == "http.response.start")
    content = b"".join(message.get("body", b"") for message in messages if message["type"] == "http.response.body")
    return status, content


class BulletApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        seed_patch = patch("webapp.game_service.secrets.randbits", return_value=42)
        seed_patch.start()
        self.addCleanup(seed_patch.stop)

    async def test_page_and_full_game_via_api(self):
        status, page = await request("/bullet")
        self.assertEqual(status, 200)
        self.assertIn(b'youHidden', page)
        self.assertIn(b'oppStreak', page)
        status, content = await request("/api/game/new", {})
        self.assertEqual(status, 200)
        data = json.loads(content)
        game_id = data["game_id"]
        state = data["state"]
        self.assertEqual((state["you"]["hp"], state["you"]["dodges_left"]), (3, 3))
        for _ in range(100):
            if state["phase"] != "awaiting_rps":
                break
            status, content = await request(f"/api/game/{game_id}/rps", {"choice": "rock"})
            self.assertEqual(status, 200)
            state = json.loads(content)
        self.assertNotEqual(state["phase"], "awaiting_rps")
        for _ in range(200):
            if state["phase"] == "finished":
                break
            if state["phase"] == "awaiting_human_dodge":
                payload = {"dodge": state["you"]["dodges_left"] > 0}
            elif state["you"]["hidden_bullets"]:
                payload = {"bullet_type": "hidden", "hidden_index": 0}
            else:
                payload = {"bullet_type": "live" if state["you"]["live_bullets"] else "blank"}
            status, content = await request(f"/api/game/{game_id}/action", payload)
            self.assertEqual(status, 200, content)
            state = json.loads(content)
            self.assertTrue(all(value == "?" for value in state["opponent"]["hidden_bullets"]))
            self.assertNotIn("pending_ai_bullet", state)
            self.assertTrue(all(event["bullet_type"] in ["live", "blank"] for event in state["events"]))
        self.assertEqual(state["phase"], "finished")
        status, content = await request(f"/api/game/{game_id}/state")
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(content), state)

    async def test_duel_assets_are_served_without_changing_other_pages(self):
        status, page = await request("/bullet")
        self.assertEqual(status, 200)
        self.assertIn(b"/static/duel.css", page)
        status, style = await request("/static/duel.css")
        self.assertEqual(status, 200)
        self.assertIn(b"/static/assets/back.png", style)
        status, background = await request("/static/assets/back.png")
        self.assertEqual(status, 200)
        self.assertEqual(background, (Path(__file__).resolve().parents[1] / "back.png").read_bytes())
        for asset in ["gunslinger.svg", "rival.svg"]:
            status, content = await request(f"/static/assets/{asset}")
            self.assertEqual(status, 200)
            self.assertIn(b"<svg", content)
        status, menu = await request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"/static/style.css", menu)
        self.assertNotIn(b"/static/duel.css", menu)

    async def test_negative_hidden_index_is_rejected(self):
        status, content = await request("/api/game/new", {})
        game_id = json.loads(content)["game_id"]
        status, _ = await request(
            f"/api/game/{game_id}/action", {"bullet_type": "hidden", "hidden_index": -1}
        )
        self.assertEqual(status, 422)


if __name__ == "__main__":
    unittest.main()

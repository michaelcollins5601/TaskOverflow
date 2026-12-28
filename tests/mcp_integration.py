"""Run with .venv-mcp/bin/python tests/mcp_integration.py on macOS/Linux."""

import asyncio
import os
import socket
import subprocess
import sys
import tempfile
from pathlib import Path
from uuid import uuid4

import httpx
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[1]


async def exercise(session):
    async def call(tool, *, error=False, **args):
        result = await session.call_tool(tool, args)
        assert result.isError == error, (tool, result.content)
        return result.structuredContent

    day = "2026-12-31"
    categories = await call("list_categories")
    category = categories["categories"][0]
    steps = [{"name": "צעד", "finished": True}]
    parent = await call("create_task", category=category, name="ריצה", subtasks=steps, details="10 km")
    key = parent["id"]
    await call("update_task", task_id=key, name="Running")
    assert (await call("list_tasks", query="run"))["tasks"][0]["id"] == key
    await call("update_task", task_id=str(uuid4()), finished=True, error=True)
    await call("create_task", name="invalid", day=day, category=category, error=True)
    task = await call("create_task", name="אימון", day=day, linked_id=key, subtasks=steps)
    daily = task["id"]
    await call("update_task", task_id=daily, day=day, finished=True)
    await call("postpone_task", task_id=daily, day=day, error=True)
    await call("update_task", task_id=daily, day=day, finished=False)
    moved = await call("postpone_task", task_id=daily, day=day)
    assert moved["day"] == "2027-01-01"
    assert not (await call("list_tasks", day=day))["tasks"]
    after = await call("get_task", task_id=daily, day=moved["day"])
    assert after["linked_id"] == key and after["subtasks"] == steps
    general = await call("get_task", task_id=key)
    assert general["subtasks"] == steps and general["details"] == "10 km" and not general["finished"]
    await call("update_journal", day=day, note="פרטי", add_activity_ids=[key])
    await call("update_journal", day=day, rating=5)
    entry = await call("read_journal", day=day)
    assert entry == {"rating": 5, "item_ids": [key], "note": "פרטי"}
    week = await call("weekly_summary", day=day)
    assert week["days"][5]["total"] == 1 and "note" not in week["days"][4]


async def main():
    with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        assert port != 8765
        api = subprocess.Popen(
            [ROOT / ".venv/bin/python", "-m", "uvicorn", "app.main:app",
             "--fd", str(sock.fileno()), "--no-access-log"],
            pass_fds=(sock.fileno(),), cwd=ROOT,
            env={**os.environ, "TASKOVERFLOW_DB": str(Path(folder) / "test.sqlite3")},
        )
        try:
            async with httpx.AsyncClient(trust_env=False) as client:
                for _ in range(100):
                    try:
                        response = await client.get(f"http://127.0.0.1:{port}/api/items")
                        response.raise_for_status()
                        assert response.json() == []
                        break
                    except httpx.ConnectError:
                        await asyncio.sleep(.05)
                else:
                    raise RuntimeError("Test API did not start")
            params = StdioServerParameters(command=sys.executable, args=["-I", str(ROOT / "taskoverflow_mcp.py")],
                                           env={"TASKOVERFLOW_PORT": str(port)})
            async with stdio_client(params) as streams, ClientSession(*streams) as session:
                info = await session.initialize()
                assert info.serverInfo.name == "TaskOverflow"
                await exercise(session)
        finally:
            api.terminate()
            api.wait(timeout=10)
    print("MCP integration passed")


if __name__ == "__main__":
    asyncio.run(main())

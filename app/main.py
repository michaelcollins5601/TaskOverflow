import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from . import categories, items, journal, ordering, weeks
from .database import DEFAULT_DB, initialize

STATIC = Path(__file__).with_name("static")


class InterfaceFiles(StaticFiles):
    async def get_response(self, path, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response


def create_app(db_path: Path = DEFAULT_DB) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        initialize(db_path)
        yield

    app = FastAPI(title="TaskOverflow", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.db_path = db_path
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    app.include_router(categories.router)
    app.include_router(items.router)
    app.include_router(journal.router)
    app.include_router(ordering.router)
    app.include_router(weeks.router)
    # A new base URL also invalidates previously cached relative JS imports.
    static = InterfaceFiles(directory=STATIC)
    app.mount("/static/v2", static, name="interface")
    app.mount("/static", static, name="static")

    @app.get("/")
    def home():
        return FileResponse(STATIC / "index.html", headers={"Cache-Control": "no-cache"})

    return app


app = create_app(Path(os.getenv("TASKOVERFLOW_DB", os.getenv("TASK_MANAGER_DB", DEFAULT_DB))).expanduser())

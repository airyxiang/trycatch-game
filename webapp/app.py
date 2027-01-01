from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, status
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from webapp.game_service import new_session, resolve_action, resolve_rps, to_state_response
from webapp.schemas import ActionRequest, NewGameResponse, RpsRequest, StateResponse
from webapp.store import close_redis, load_session, save_session


BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
KATA_TYPING_DIR = BASE_DIR.parent / "kata-typing"
RESOURCES_DIR = BASE_DIR.parent / "resources"


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await close_redis()


app = FastAPI(title="Web Game (Logic + Redis Sessions)", lifespan=lifespan)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.mount("/kana", StaticFiles(directory=KATA_TYPING_DIR, html=True), name="kana")
app.mount("/resources", StaticFiles(directory=RESOURCES_DIR), name="resources")


@app.get("/", response_class=FileResponse)
async def menu() -> FileResponse:
    return FileResponse(STATIC_DIR / "menu.html")


@app.get("/bullet", response_class=FileResponse, include_in_schema=False)
@app.get("/bullet/", response_class=FileResponse, include_in_schema=False)
async def bullet() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/sidescroller", response_class=FileResponse, include_in_schema=False)
@app.get("/sidescroller/", response_class=FileResponse, include_in_schema=False)
async def sidescroller() -> FileResponse:
    return FileResponse(STATIC_DIR / "sidescroller.html")


@app.get("/topdown-v2", response_class=FileResponse, include_in_schema=False)
@app.get("/topdown-v2/", response_class=FileResponse, include_in_schema=False)
@app.get("/topdown", response_class=FileResponse, include_in_schema=False)
@app.get("/topdown/", response_class=FileResponse, include_in_schema=False)
async def topdown() -> FileResponse:
    return FileResponse(STATIC_DIR / "topdown.html")


@app.post("/api/game/new", response_model=NewGameResponse)
async def api_new_game() -> NewGameResponse:
    session = new_session()
    await save_session(session)
    return NewGameResponse(game_id=session.game_id, state=to_state_response(session))


@app.get("/api/game/{game_id}/state", response_model=StateResponse)
async def api_state(game_id: str) -> StateResponse:
    session = await load_session(game_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")
    return to_state_response(session)


@app.post("/api/game/{game_id}/rps", response_model=StateResponse)
async def api_rps(game_id: str, payload: RpsRequest) -> StateResponse:
    session = await load_session(game_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")

    resolve_rps(session, human_choice=payload.choice)
    await save_session(session)
    return to_state_response(session)


@app.post("/api/game/{game_id}/action", response_model=StateResponse)
async def api_action(game_id: str, payload: ActionRequest) -> StateResponse:
    session = await load_session(game_id)
    if session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game not found.")

    resolve_action(
        session, bullet_type=payload.bullet_type, dodge=payload.dodge,
        hidden_index=payload.hidden_index,
    )
    await save_session(session)
    return to_state_response(session)

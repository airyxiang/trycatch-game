from __future__ import annotations

from enum import Enum
from typing import Literal

from pydantic import BaseModel, Field

from game.models import BulletType, RPS


class Phase(str, Enum):
    AWAITING_RPS = "awaiting_rps"
    AWAITING_HUMAN_BULLET = "awaiting_human_bullet"
    AWAITING_HUMAN_DODGE = "awaiting_human_dodge"
    FINISHED = "finished"


class PlayerStateModel(BaseModel):
    name: str
    hp: int
    dodges_left: int
    live_bullets: int
    blank_bullets: int
    hidden_bullets: list[Literal[BulletType.LIVE, BulletType.BLANK]] = Field(default_factory=list)
    dodge_streak: int = 0

    @property
    def total_bullets(self) -> int:
        return self.live_bullets + self.blank_bullets + len(self.hidden_bullets)


class PublicPlayerModel(BaseModel):
    name: str
    hp: int
    dodges_left: int
    total_bullets: int
    live_bullets: int
    blank_bullets: int
    hidden_bullets: list[Literal["?"]] = Field(default_factory=list)
    dodge_streak: int = 0


class PublicEventModel(BaseModel):
    turn_index: int
    attacker_name: str
    defender_name: str
    bullet_type: BulletType
    defender_dodged: bool
    hit: bool
    attacker_hp_after: int
    defender_hp_after: int
    defender_dodges_left_after: int
    defender_dodge_streak_after: int = 0
    hidden_bullet_awarded: bool = False
    dodge_bonus: bool = False


class EventModel(PublicEventModel):
    attacker_live_after: int
    attacker_blank_after: int
    defender_live_after: int
    defender_blank_after: int


class SessionModel(BaseModel):
    game_id: str
    seed: int
    rng_nonce: int = 0
    ttl_seconds: int = 3600

    human_index: Literal[0, 1] = 0
    phase: Phase = Phase.AWAITING_RPS

    turn_index: int = 1
    attacker_index: int | None = None
    pending_ai_bullet: BulletType | None = None
    last_rps_human: RPS | None = None
    last_rps_ai: RPS | None = None

    players: list[PlayerStateModel] = Field(default_factory=list)
    events: list[EventModel] = Field(default_factory=list)
    winner: str | None = None


class NewGameResponse(BaseModel):
    game_id: str
    state: "StateResponse"


class StateResponse(BaseModel):
    game_id: str
    phase: Phase
    message: str
    winner: str | None

    turn_index: int
    you: PlayerStateModel
    opponent: PublicPlayerModel
    attacker_name: str | None
    events: list[PublicEventModel]


class RpsRequest(BaseModel):
    choice: RPS


class ActionRequest(BaseModel):
    bullet_type: BulletType | None = None
    dodge: bool | None = None
    hidden_index: int | None = Field(default=None, ge=0)

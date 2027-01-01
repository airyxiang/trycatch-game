from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum


class BulletType(str, Enum):
    LIVE = "live"
    BLANK = "blank"
    HIDDEN = "hidden"


class RPS(str, Enum):
    ROCK = "rock"
    PAPER = "paper"
    SCISSORS = "scissors"


class GameRuleError(ValueError):
    pass


@dataclass(slots=True)
class GameConfig:
    initial_hp: int = 3
    initial_dodges: int = 3
    initial_live_bullets: int = 3
    initial_blank_bullets: int = 3
    max_total_bullets: int = 6
    max_live_bullets: int = 3
    max_blank_bullets: int = 3


@dataclass(slots=True)
class Ammo:
    live: int
    blank: int
    max_total: int
    max_live: int
    max_blank: int
    hidden: list[BulletType] = field(default_factory=list)

    @property
    def total(self) -> int:
        return self.live + self.blank + len(self.hidden)

    def can_fire(self, bullet_type: BulletType) -> bool:
        if bullet_type is BulletType.HIDDEN:
            return bool(self.hidden)
        if bullet_type is BulletType.LIVE:
            return self.live > 0
        if bullet_type is BulletType.BLANK:
            return self.blank > 0
        raise GameRuleError(f"Unknown bullet type: {bullet_type}")

    def fire(self, bullet_type: BulletType, hidden_index: int = 0) -> BulletType:
        if not self.can_fire(bullet_type):
            raise GameRuleError(f"No ammo available for: {bullet_type}")
        if bullet_type is BulletType.HIDDEN:
            if not 0 <= hidden_index < len(self.hidden):
                raise GameRuleError("Invalid hidden bullet index.")
            return self.hidden.pop(hidden_index)
        if bullet_type is BulletType.LIVE:
            self.live -= 1
        else:
            self.blank -= 1
        return bullet_type


@dataclass(slots=True)
class PlayerState:
    name: str
    hp: int
    dodges_left: int
    ammo: Ammo
    dodge_streak: int = 0

    @property
    def is_dead(self) -> bool:
        return self.hp <= 0


@dataclass(frozen=True, slots=True)
class PlayerView:
    name: str
    hp: int
    dodges_left: int
    live_bullets: int
    blank_bullets: int
    hidden_bullets: tuple[BulletType, ...] = ()
    hidden_count: int = 0
    dodge_streak: int = 0


@dataclass(frozen=True, slots=True)
class TurnContext:
    turn_index: int
    attacker: PlayerView
    defender: PlayerView


@dataclass(frozen=True, slots=True)
class GameEvent:
    turn_index: int
    attacker_name: str
    defender_name: str
    bullet_type: BulletType
    defender_dodged: bool
    hit: bool
    attacker_hp_after: int
    defender_hp_after: int
    attacker_live_after: int
    attacker_blank_after: int
    defender_live_after: int
    defender_blank_after: int
    defender_dodges_left_after: int
    defender_dodge_streak_after: int = 0
    hidden_bullet_awarded: bool = False
    dodge_bonus: bool = False


@dataclass(frozen=True, slots=True)
class GameResult:
    first_attacker: str
    first_attacker_index: int
    winner: str | None
    events: tuple[GameEvent, ...]

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class BulletType(str, Enum):
    LIVE = "live"
    BLANK = "blank"


class RPS(str, Enum):
    ROCK = "rock"
    PAPER = "paper"
    SCISSORS = "scissors"


class GameRuleError(ValueError):
    pass


@dataclass(slots=True)
class GameConfig:
    initial_hp: int = 3
    initial_dodges: int = 5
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

    @property
    def total(self) -> int:
        return self.live + self.blank

    def can_fire(self, bullet_type: BulletType) -> bool:
        if bullet_type is BulletType.LIVE:
            return self.live > 0
        if bullet_type is BulletType.BLANK:
            return self.blank > 0
        raise GameRuleError(f"Unknown bullet type: {bullet_type}")

    def fire(self, bullet_type: BulletType) -> None:
        if not self.can_fire(bullet_type):
            raise GameRuleError(f"No ammo available for: {bullet_type}")

        if bullet_type is BulletType.LIVE:
            self.live -= 1
            return
        self.blank -= 1

    def recover_live(self, amount: int = 1) -> int:
        if amount <= 0:
            return 0

        capacity_by_live = self.max_live - self.live
        capacity_by_total = self.max_total - self.total
        addable = min(amount, capacity_by_live, capacity_by_total)
        if addable <= 0:
            return 0

        self.live += addable
        return addable


@dataclass(slots=True)
class PlayerState:
    name: str
    hp: int
    dodges_left: int
    ammo: Ammo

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


@dataclass(frozen=True, slots=True)
class GameResult:
    first_attacker: str
    first_attacker_index: int
    winner: str | None
    events: tuple[GameEvent, ...]

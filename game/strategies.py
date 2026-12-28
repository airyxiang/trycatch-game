from __future__ import annotations

import random
from dataclasses import dataclass
from typing import Protocol

from game.models import BulletType, PlayerView, RPS, TurnContext


class Strategy(Protocol):
    def choose_rps(self, *, self_view: PlayerView) -> RPS: ...

    def choose_bullet(self, *, context: TurnContext) -> BulletType: ...

    def choose_dodge(self, *, context: TurnContext) -> bool: ...


@dataclass(slots=True)
class RandomStrategy:
    rng: random.Random
    dodge_probability: float = 0.35
    prefer_live_probability: float = 0.65

    def choose_rps(self, *, self_view: PlayerView) -> RPS:
        return self.rng.choice([RPS.ROCK, RPS.PAPER, RPS.SCISSORS])

    def choose_bullet(self, *, context: TurnContext) -> BulletType:
        attacker = context.attacker
        live = attacker.live_bullets
        blank = attacker.blank_bullets

        if live <= 0 and blank <= 0:
            raise ValueError("Attacker has no bullets remaining.")
        if live <= 0:
            return BulletType.BLANK
        if blank <= 0:
            return BulletType.LIVE

        if self.rng.random() < self.prefer_live_probability:
            return BulletType.LIVE
        return BulletType.BLANK

    def choose_dodge(self, *, context: TurnContext) -> bool:
        defender = context.defender
        if defender.dodges_left <= 0:
            return False
        return self.rng.random() < self.dodge_probability


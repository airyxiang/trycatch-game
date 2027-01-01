from __future__ import annotations

import random

from game.models import BulletType, PlayerState


def resolve_defense(
    defender: PlayerState, *, bullet_type: BulletType, dodged: bool, rng: random.Random
) -> tuple[bool, bool, bool]:
    """Return hit, hidden ammo reward, and dodge bonus for a resolved shot."""
    if dodged:
        defender.dodges_left -= 1
        if bullet_type is BulletType.LIVE:
            defender.ammo.hidden.append(rng.choice([BulletType.LIVE, BulletType.BLANK]))
            defender.dodge_streak += 1
            bonus = defender.dodge_streak == 2
            if bonus:
                defender.dodges_left += 1
                defender.dodge_streak = 0
            return False, True, bonus
    defender.dodge_streak = 0
    hit = not dodged and bullet_type is BulletType.LIVE
    if hit:
        defender.hp -= 1
    return hit, False, False

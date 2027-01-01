from __future__ import annotations

import random

from game.models import (
    Ammo,
    BulletType,
    GameConfig,
    GameEvent,
    GameResult,
    GameRuleError,
    PlayerState,
    PlayerView,
    RPS,
    TurnContext,
)
from game.rules import resolve_defense
from game.strategies import Strategy


class GameEngine:
    def __init__(
        self,
        *,
        player_a_name: str = "Player A",
        player_b_name: str = "Player B",
        config: GameConfig | None = None,
        rng: random.Random | None = None,
    ) -> None:
        self.config = config or GameConfig()
        self.rng = rng or random.Random()

        self._players = [
            self._new_player(player_a_name),
            self._new_player(player_b_name),
        ]

    def _new_player(self, name: str) -> PlayerState:
        config = self.config
        ammo = Ammo(
            live=config.initial_live_bullets,
            blank=config.initial_blank_bullets,
            max_total=config.max_total_bullets,
            max_live=config.max_live_bullets,
            max_blank=config.max_blank_bullets,
        )
        return PlayerState(
            name=name,
            hp=config.initial_hp,
            dodges_left=config.initial_dodges,
            ammo=ammo,
        )

    @staticmethod
    def _beats(a: RPS, b: RPS) -> bool:
        return (a, b) in {
            (RPS.ROCK, RPS.SCISSORS),
            (RPS.SCISSORS, RPS.PAPER),
            (RPS.PAPER, RPS.ROCK),
        }

    def _view(self, player: PlayerState, *, private: bool = True) -> PlayerView:
        return PlayerView(
            name=player.name,
            hp=player.hp,
            dodges_left=player.dodges_left,
            live_bullets=player.ammo.live,
            blank_bullets=player.ammo.blank,
            hidden_bullets=tuple(player.ammo.hidden) if private else (),
            hidden_count=len(player.ammo.hidden),
            dodge_streak=player.dodge_streak,
        )

    def decide_first_attacker(self, *, strat_a: Strategy, strat_b: Strategy) -> int:
        for _ in range(1000):
            a_view = self._view(self._players[0])
            b_view = self._view(self._players[1])

            a_choice = strat_a.choose_rps(self_view=a_view)
            b_choice = strat_b.choose_rps(self_view=b_view)

            if a_choice == b_choice:
                continue
            return 0 if self._beats(a_choice, b_choice) else 1

        raise GameRuleError("Unable to resolve RPS first attacker (too many ties).")

    def play(self, *, strat_a: Strategy, strat_b: Strategy) -> GameResult:
        strategies: dict[int, Strategy] = {0: strat_a, 1: strat_b}
        attacker_index = self.decide_first_attacker(strat_a=strat_a, strat_b=strat_b)
        first_attacker_index = attacker_index

        events: list[GameEvent] = []
        turn_index = 1

        while True:
            attacker = self._players[attacker_index]
            defender = self._players[1 - attacker_index]

            if attacker.is_dead or defender.is_dead:
                break
            if attacker.ammo.total == 0:
                if defender.ammo.total == 0:
                    break
                attacker_index = 1 - attacker_index
                turn_index += 1
                continue

            attacker_view = self._view(attacker)
            defender_view = self._view(defender, private=False)
            context = TurnContext(
                turn_index=turn_index,
                attacker=attacker_view,
                defender=defender_view,
            )

            bullet_type = strategies[attacker_index].choose_bullet(context=context)
            if not attacker.ammo.can_fire(bullet_type):
                raise GameRuleError(
                    f"{attacker.name} cannot fire {bullet_type} (insufficient ammo)."
                )

            defense_context = TurnContext(
                turn_index=turn_index,
                attacker=self._view(attacker, private=False),
                defender=self._view(defender),
            )
            defender_dodged = strategies[1 - attacker_index].choose_dodge(context=defense_context)
            if defender_dodged and defender.dodges_left <= 0:
                raise GameRuleError(f"{defender.name} tried to dodge with 0 dodges left.")

            bullet_type = attacker.ammo.fire(bullet_type)
            hit, rewarded, bonus = resolve_defense(
                defender, bullet_type=bullet_type, dodged=defender_dodged, rng=self.rng
            )

            events.append(
                GameEvent(
                    turn_index=turn_index,
                    attacker_name=attacker.name,
                    defender_name=defender.name,
                    bullet_type=bullet_type,
                    defender_dodged=defender_dodged,
                    hit=hit,
                    attacker_hp_after=attacker.hp,
                    defender_hp_after=defender.hp,
                    attacker_live_after=attacker.ammo.live,
                    attacker_blank_after=attacker.ammo.blank,
                    defender_live_after=defender.ammo.live,
                    defender_blank_after=defender.ammo.blank,
                    defender_dodges_left_after=defender.dodges_left,
                    defender_dodge_streak_after=defender.dodge_streak,
                    hidden_bullet_awarded=rewarded,
                    dodge_bonus=bonus,
                )
            )

            if defender.is_dead:
                break

            attacker_index = 1 - attacker_index
            turn_index += 1

        winner: str | None
        if self._players[0].is_dead and self._players[1].is_dead:
            winner = None
        elif self._players[0].is_dead:
            winner = self._players[1].name
        elif self._players[1].is_dead:
            winner = self._players[0].name
        else:
            winner = None

        first_attacker = self._players[first_attacker_index].name
        return GameResult(
            first_attacker=first_attacker,
            first_attacker_index=first_attacker_index,
            winner=winner,
            events=tuple(events),
        )

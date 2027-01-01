import random
import unittest
from unittest.mock import patch

from fastapi import HTTPException

from game.engine import GameEngine
from game.models import Ammo, BulletType, GameConfig, PlayerState
from game.rules import resolve_defense
from game.strategies import RandomStrategy
from webapp.game_service import (
    _advance_to_playable_turn,
    _prepare_turn_phase,
    _turn_context,
    new_session,
    resolve_action,
    to_state_response,
)
from webapp.schemas import Phase, SessionModel


class DefenseRulesTests(unittest.TestCase):
    def player(self):
        return PlayerState("Player", 3, 3, Ammo(3, 3, 6, 3, 3))

    def resolve(self, player, bullet, dodged):
        return resolve_defense(
            player, bullet_type=bullet, dodged=dodged, rng=random.Random(42)
        )

    def test_four_outcomes(self):
        for bullet, dodged, hp, dodges, reward in [
            (BulletType.LIVE, False, 2, 3, False),
            (BulletType.LIVE, True, 3, 2, True),
            (BulletType.BLANK, False, 3, 3, False),
            (BulletType.BLANK, True, 3, 2, False),
        ]:
            with self.subTest(bullet=bullet, dodged=dodged):
                player = self.player()
                hit, awarded, bonus = self.resolve(player, bullet, dodged)
                self.assertEqual((player.hp, player.dodges_left), (hp, dodges))
                self.assertEqual(hit, bullet is BulletType.LIVE and not dodged)
                self.assertEqual(awarded, reward)
                self.assertFalse(bonus)
                self.assertEqual(len(player.ammo.hidden), int(reward))
                self.assertEqual((player.ammo.live, player.ammo.blank), (3, 3))

    def test_two_successes_award_bonus_and_reset(self):
        player = self.player()
        for expected in [(2, 1, False), (2, 0, True), (1, 1, False), (1, 0, True)]:
            _, _, bonus = self.resolve(player, BulletType.LIVE, True)
            self.assertEqual((player.dodges_left, player.dodge_streak, bonus), expected)
        self.assertEqual(len(player.ammo.hidden), 4)
        self.assertEqual(player.ammo.total, 10)

    def test_non_success_breaks_streak(self):
        for bullet, dodged in [(BulletType.BLANK, True), (BulletType.BLANK, False), (BulletType.LIVE, False)]:
            with self.subTest(bullet=bullet, dodged=dodged):
                player = self.player()
                self.resolve(player, BulletType.LIVE, True)
                self.resolve(player, bullet, dodged)
                self.assertEqual(player.dodge_streak, 0)
                _, _, bonus = self.resolve(player, BulletType.LIVE, True)
                self.assertFalse(bonus)

    def test_rewards_only_contain_actual_bullet_types(self):
        player = self.player()
        rng = random.Random(7)
        for _ in range(100):
            resolve_defense(player, bullet_type=BulletType.LIVE, dodged=True, rng=rng)
        self.assertEqual(set(player.ammo.hidden), {BulletType.LIVE, BulletType.BLANK})

    def test_hidden_shot_consumes_selected_bullet(self):
        ammo = Ammo(0, 0, 6, 3, 3, [BulletType.LIVE, BulletType.BLANK])
        self.assertEqual(ammo.fire(BulletType.HIDDEN, 1), BulletType.BLANK)
        self.assertEqual(ammo.hidden, [BulletType.LIVE])
        self.assertEqual(ammo.total, 1)


class WebRulesTests(unittest.TestCase):
    def session(self, attacker=1):
        session = new_session()
        session.attacker_index = attacker
        session.phase = Phase.AWAITING_HUMAN_DODGE if attacker else Phase.AWAITING_HUMAN_BULLET
        session.pending_ai_bullet = BulletType.LIVE if attacker else None
        return session

    def test_initial_state(self):
        state = to_state_response(new_session())
        for player in [state.you, state.opponent]:
            self.assertEqual((player.hp, player.dodges_left), (3, 3))
            self.assertEqual((player.live_bullets, player.blank_bullets), (3, 3))
            self.assertEqual(player.hidden_bullets, [])

    def test_human_defense_reward_and_chain_across_attack(self):
        session = self.session()
        resolve_action(session, bullet_type=None, dodge=True)
        self.assertEqual((session.players[0].dodge_streak, len(session.players[0].hidden_bullets)), (1, 1))
        with patch.object(RandomStrategy, "choose_dodge", return_value=False):
            resolve_action(session, bullet_type=BulletType.BLANK, dodge=None)
        self.assertEqual(session.players[0].dodge_streak, 1)
        session.pending_ai_bullet = BulletType.LIVE
        resolve_action(session, bullet_type=None, dodge=True)
        self.assertEqual((session.players[0].dodges_left, session.players[0].dodge_streak), (2, 0))
        self.assertTrue(session.events[-1].dodge_bonus)

    def test_ai_defense_uses_same_rules(self):
        session = self.session(attacker=0)
        session.players[1].dodge_streak = 1
        with patch.object(RandomStrategy, "choose_dodge", return_value=True):
            resolve_action(session, bullet_type=BulletType.LIVE, dodge=None)
        defender = session.players[1]
        self.assertEqual((defender.hp, defender.dodges_left, defender.dodge_streak), (3, 3, 0))
        self.assertEqual(len(defender.hidden_bullets), 1)
        self.assertTrue(session.events[-1].dodge_bonus)

    def test_public_state_and_ai_context_hide_opponent_cards(self):
        session = self.session(attacker=0)
        session.players[0].hidden_bullets = [BulletType.BLANK]
        session.players[1].hidden_bullets = [BulletType.LIVE]
        state = to_state_response(session).model_dump(mode="json")
        self.assertEqual(state["you"]["hidden_bullets"], ["blank"])
        self.assertEqual(state["opponent"]["hidden_bullets"], ["?"])
        self.assertNotIn("pending_ai_bullet", state)
        self.assertNotIn("seed", state)
        context = _turn_context(session)
        self.assertEqual(context.attacker.hidden_bullets, ())
        self.assertEqual(context.attacker.hidden_count, 1)
        self.assertEqual(context.defender.hidden_bullets, (BulletType.LIVE,))
        session.attacker_index = 1
        context = _turn_context(session)
        self.assertEqual(context.attacker.hidden_bullets, (BulletType.LIVE,))
        self.assertEqual(context.defender.hidden_bullets, ())

    def test_hidden_ammo_played_by_both_sides(self):
        for attacker in [0, 1]:
            with self.subTest(attacker=attacker):
                session = self.session(attacker)
                session.players[attacker].hidden_bullets = [BulletType.LIVE, BulletType.BLANK]
                if attacker == 0:
                    with patch.object(RandomStrategy, "choose_dodge", return_value=False):
                        resolve_action(session, bullet_type=BulletType.HIDDEN, hidden_index=1, dodge=None)
                    self.assertEqual(session.players[attacker].hidden_bullets, [BulletType.LIVE])
                    self.assertFalse(session.events[-1].hit)
                else:
                    session.pending_ai_bullet = BulletType.HIDDEN
                    resolve_action(session, bullet_type=None, dodge=False)
                    self.assertEqual(session.players[attacker].hidden_bullets, [BulletType.BLANK])
                    self.assertTrue(session.events[-1].hit)
                self.assertEqual(session.events[-1].bullet_type, BulletType.BLANK if attacker == 0 else BulletType.LIVE)
                self.assertNotIn("hidden_bullets", to_state_response(session).model_dump()["events"][-1])

    def test_invalid_actions_leave_state_unchanged(self):
        for source, index in [(BulletType.HIDDEN, 0), (BulletType.HIDDEN, -1), (BulletType.LIVE, 0)]:
            session = self.session(attacker=0)
            before = session.model_dump()
            with self.assertRaises(HTTPException):
                resolve_action(session, bullet_type=source, hidden_index=index, dodge=None)
            self.assertEqual(session.model_dump(), before)
        session = self.session()
        session.players[0].dodges_left = 0
        before = session.model_dump()
        with self.assertRaises(HTTPException):
            resolve_action(session, bullet_type=None, dodge=True)
        self.assertEqual(session.model_dump(), before)

    def test_death_draw_and_empty_turn(self):
        session = self.session()
        session.players[0].hp = 1
        resolve_action(session, bullet_type=None, dodge=False)
        self.assertEqual(session.phase, Phase.FINISHED)
        self.assertEqual(session.winner, "AI")
        session = self.session(attacker=0)
        session.players[0].live_bullets = session.players[0].blank_bullets = 0
        _advance_to_playable_turn(session)
        self.assertEqual(session.attacker_index, 1)
        session.players[1].live_bullets = session.players[1].blank_bullets = 0
        _advance_to_playable_turn(session)
        self.assertEqual(session.phase, Phase.FINISHED)
        self.assertIsNone(session.winner)

    def test_hidden_only_ammo_is_playable_and_persists(self):
        session = self.session()
        for player in session.players:
            player.live_bullets = player.blank_bullets = 0
            player.hidden_bullets = [BulletType.BLANK]
        session.pending_ai_bullet = None
        _prepare_turn_phase(session)
        self.assertEqual(session.pending_ai_bullet, BulletType.HIDDEN)
        restored = SessionModel.model_validate_json(session.model_dump_json())
        self.assertEqual(restored.players[1].hidden_bullets, [BulletType.BLANK])
        resolve_action(restored, bullet_type=None, dodge=False)
        self.assertEqual(restored.phase, Phase.AWAITING_HUMAN_BULLET)


class EngineTests(unittest.TestCase):
    def test_filtered_strategy_views_and_initial_config(self):
        engine = GameEngine(rng=random.Random(42))
        self.assertEqual(GameConfig().initial_dodges, 3)
        engine._players[0].ammo.hidden = [BulletType.LIVE]
        engine._players[1].ammo.hidden = [BulletType.BLANK]

        class CheckingStrategy(RandomStrategy):
            def choose_bullet(self, *, context):
                assert context.defender.hidden_bullets == ()
                return super().choose_bullet(context=context)

            def choose_dodge(self, *, context):
                assert context.attacker.hidden_bullets == ()
                return super().choose_dodge(context=context)

        result = engine.play(
            strat_a=CheckingStrategy(random.Random(1)),
            strat_b=CheckingStrategy(random.Random(2)),
        )
        self.assertTrue(result.events)
        self.assertTrue(all(event.bullet_type in (BulletType.LIVE, BulletType.BLANK) for event in result.events))


if __name__ == "__main__":
    unittest.main()

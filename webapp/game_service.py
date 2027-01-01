from __future__ import annotations

import random
import secrets

from fastapi import HTTPException, status

from game.models import Ammo, BulletType, GameConfig, PlayerState, PlayerView, RPS, TurnContext
from game.rules import resolve_defense
from game.strategies import RandomStrategy
from webapp.schemas import (
    EventModel,
    Phase,
    PlayerStateModel,
    PublicEventModel,
    PublicPlayerModel,
    SessionModel,
    StateResponse,
)


def _new_player(name: str, config: GameConfig) -> PlayerState:
    ammo = Ammo(
        live=config.initial_live_bullets,
        blank=config.initial_blank_bullets,
        max_total=config.max_total_bullets,
        max_live=config.max_live_bullets,
        max_blank=config.max_blank_bullets,
    )
    return PlayerState(name=name, hp=config.initial_hp, dodges_left=config.initial_dodges, ammo=ammo)


def new_session(*, human_name: str = "You", ai_name: str = "AI") -> SessionModel:
    config = GameConfig()
    players = [_new_player(human_name, config), _new_player(ai_name, config)]
    return SessionModel(
        game_id=secrets.token_urlsafe(12),
        seed=secrets.randbits(32),
        human_index=0,
        phase=Phase.AWAITING_RPS,
        players=[
            PlayerStateModel(
                name=players[0].name,
                hp=players[0].hp,
                dodges_left=players[0].dodges_left,
                live_bullets=players[0].ammo.live,
                blank_bullets=players[0].ammo.blank,
            ),
            PlayerStateModel(
                name=players[1].name,
                hp=players[1].hp,
                dodges_left=players[1].dodges_left,
                live_bullets=players[1].ammo.live,
                blank_bullets=players[1].ammo.blank,
            ),
        ],
    )


def _rps_beats(a: RPS, b: RPS) -> bool:
    return (a, b) in {
        (RPS.ROCK, RPS.SCISSORS),
        (RPS.SCISSORS, RPS.PAPER),
        (RPS.PAPER, RPS.ROCK),
    }


def _player_view(model: PlayerStateModel, *, private: bool = True) -> PlayerView:
    return PlayerView(
        name=model.name,
        hp=model.hp,
        dodges_left=model.dodges_left,
        live_bullets=model.live_bullets,
        blank_bullets=model.blank_bullets,
        hidden_bullets=tuple(model.hidden_bullets) if private else (),
        hidden_count=len(model.hidden_bullets),
        dodge_streak=model.dodge_streak,
    )


def _turn_context(session: SessionModel) -> TurnContext:
    if session.attacker_index is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="RPS not resolved yet.")
    attacker = session.players[session.attacker_index]
    defender = session.players[1 - session.attacker_index]
    return TurnContext(
        turn_index=session.turn_index,
        attacker=_player_view(attacker, private=session.attacker_index != session.human_index),
        defender=_player_view(defender, private=session.attacker_index == session.human_index),
    )


def _next_rng(session: SessionModel) -> random.Random:
    rng = random.Random((session.seed << 32) ^ session.rng_nonce)
    session.rng_nonce += 1
    return rng


def _ai_strategy(session: SessionModel) -> RandomStrategy:
    return RandomStrategy(rng=_next_rng(session))


def _advance_to_playable_turn(session: SessionModel) -> None:
    while True:
        if session.attacker_index is None:
            return

        a = session.players[0]
        b = session.players[1]
        if a.hp <= 0 and b.hp <= 0:
            session.phase = Phase.FINISHED
            session.winner = None
            return
        if a.hp <= 0:
            session.phase = Phase.FINISHED
            session.winner = b.name
            return
        if b.hp <= 0:
            session.phase = Phase.FINISHED
            session.winner = a.name
            return

        if a.total_bullets == 0 and b.total_bullets == 0:
            session.phase = Phase.FINISHED
            session.winner = None
            return

        attacker = session.players[session.attacker_index]
        defender = session.players[1 - session.attacker_index]
        if attacker.total_bullets == 0:
            session.attacker_index = 1 - session.attacker_index
            session.turn_index += 1
            session.pending_ai_bullet = None
            continue

        if defender.hp <= 0:
            session.phase = Phase.FINISHED
            session.winner = attacker.name
            return

        return


def _prepare_turn_phase(session: SessionModel) -> None:
    _advance_to_playable_turn(session)
    if session.phase is Phase.FINISHED:
        return
    if session.attacker_index is None:
        session.phase = Phase.AWAITING_RPS
        return

    human = session.players[session.human_index]
    attacker = session.players[session.attacker_index]
    if attacker.name == human.name:
        session.pending_ai_bullet = None
        session.phase = Phase.AWAITING_HUMAN_BULLET
        return

    if session.pending_ai_bullet is None:
        context = _turn_context(session)
        bullet_type = _ai_strategy(session).choose_bullet(context=context)
        session.pending_ai_bullet = bullet_type
    session.phase = Phase.AWAITING_HUMAN_DODGE


def _event_from_models(
    *,
    session: SessionModel,
    bullet_type: BulletType,
    defender_dodged: bool,
    hit: bool,
    rewarded: bool,
    bonus: bool,
) -> EventModel:
    attacker = session.players[session.attacker_index or 0]
    defender = session.players[1 - (session.attacker_index or 0)]
    return EventModel(
        turn_index=session.turn_index,
        attacker_name=attacker.name,
        defender_name=defender.name,
        bullet_type=bullet_type,
        defender_dodged=defender_dodged,
        hit=hit,
        attacker_hp_after=attacker.hp,
        defender_hp_after=defender.hp,
        attacker_live_after=attacker.live_bullets,
        attacker_blank_after=attacker.blank_bullets,
        defender_live_after=defender.live_bullets,
        defender_blank_after=defender.blank_bullets,
        defender_dodges_left_after=defender.dodges_left,
        defender_dodge_streak_after=defender.dodge_streak,
        hidden_bullet_awarded=rewarded,
        dodge_bonus=bonus,
    )


def resolve_rps(session: SessionModel, *, human_choice: RPS) -> tuple[RPS, int]:
    if session.phase is not Phase.AWAITING_RPS:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Not awaiting RPS.")

    ai_choice = _next_rng(session).choice([RPS.ROCK, RPS.PAPER, RPS.SCISSORS])
    session.last_rps_human = human_choice
    session.last_rps_ai = ai_choice
    if ai_choice == human_choice:
        return ai_choice, -1

    human_wins = _rps_beats(human_choice, ai_choice)
    first_attacker_index = session.human_index if human_wins else 1 - session.human_index
    session.attacker_index = first_attacker_index
    session.turn_index = 1
    session.pending_ai_bullet = None

    _prepare_turn_phase(session)
    return ai_choice, first_attacker_index


def resolve_action(
    session: SessionModel, *, bullet_type: BulletType | None, dodge: bool | None,
    hidden_index: int | None = None,
) -> None:
    if hidden_index is not None and bullet_type is not BulletType.HIDDEN:
        raise HTTPException(status_code=422, detail="hidden_index requires a hidden bullet.")
    if session.phase is Phase.AWAITING_HUMAN_BULLET:
        if bullet_type is None or dodge is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Provide bullet_type only.",
            )
        _resolve_turn_human_attacks(session, bullet_type=bullet_type, hidden_index=hidden_index or 0)
        _prepare_turn_phase(session)
        return

    if session.phase is Phase.AWAITING_HUMAN_DODGE:
        if dodge is None or bullet_type is not None:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Provide dodge only.",
            )
        _resolve_turn_ai_attacks(session, defender_dodged=dodge)
        _prepare_turn_phase(session)
        return

    raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Not awaiting an action.")


def _validate_shot(player: PlayerStateModel, source: BulletType, hidden_index: int) -> None:
    available = (
        player.live_bullets > 0 if source is BulletType.LIVE else
        player.blank_bullets > 0 if source is BulletType.BLANK else
        0 <= hidden_index < len(player.hidden_bullets)
    )
    if not available:
        raise HTTPException(status_code=409, detail="Selected bullet is unavailable.")


def _fire_shot(player: PlayerStateModel, source: BulletType, hidden_index: int) -> BulletType:
    if source is BulletType.HIDDEN:
        return player.hidden_bullets.pop(hidden_index)
    if source is BulletType.LIVE:
        player.live_bullets -= 1
    else:
        player.blank_bullets -= 1
    return source


def _apply_defense(
    session: SessionModel, defender: PlayerStateModel, *, bullet_type: BulletType, dodged: bool
) -> tuple[bool, bool, bool]:
    config = GameConfig()
    player = PlayerState(
        name=defender.name, hp=defender.hp, dodges_left=defender.dodges_left,
        ammo=Ammo(
            live=defender.live_bullets, blank=defender.blank_bullets,
            max_total=config.max_total_bullets, max_live=config.max_live_bullets,
            max_blank=config.max_blank_bullets, hidden=list(defender.hidden_bullets),
        ),
        dodge_streak=defender.dodge_streak,
    )
    result = resolve_defense(player, bullet_type=bullet_type, dodged=dodged, rng=_next_rng(session))
    defender.hp = player.hp
    defender.dodges_left = player.dodges_left
    defender.dodge_streak = player.dodge_streak
    defender.hidden_bullets = player.ammo.hidden
    return result


def _resolve_turn_human_attacks(
    session: SessionModel, *, bullet_type: BulletType, hidden_index: int = 0
) -> None:
    if session.attacker_index != session.human_index:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Not your attack turn.")

    attacker = session.players[session.attacker_index]
    defender = session.players[1 - session.attacker_index]
    _validate_shot(attacker, bullet_type, hidden_index)

    context = _turn_context(session)
    defender_dodged = _ai_strategy(session).choose_dodge(context=context)
    if defender_dodged and defender.dodges_left <= 0:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="AI attempted to dodge with 0 dodges left.",
        )

    bullet_type = _fire_shot(attacker, bullet_type, hidden_index)
    hit, rewarded, bonus = _apply_defense(
        session, defender, bullet_type=bullet_type, dodged=defender_dodged
    )

    session.events.append(
        _event_from_models(
            session=session,
            bullet_type=bullet_type,
            defender_dodged=defender_dodged,
            hit=hit,
            rewarded=rewarded,
            bonus=bonus,
        )
    )
    session.attacker_index = 1 - session.attacker_index
    session.turn_index += 1
    session.pending_ai_bullet = None


def _resolve_turn_ai_attacks(session: SessionModel, *, defender_dodged: bool) -> None:
    if session.attacker_index == session.human_index:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Not your defend turn.")
    if session.pending_ai_bullet is None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Missing AI bullet selection.")

    attacker = session.players[session.attacker_index]
    defender = session.players[1 - session.attacker_index]

    bullet_type = session.pending_ai_bullet
    _validate_shot(attacker, bullet_type, 0)

    if defender_dodged and defender.dodges_left <= 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="No dodges left.")

    bullet_type = _fire_shot(attacker, bullet_type, 0)
    hit, rewarded, bonus = _apply_defense(
        session, defender, bullet_type=bullet_type, dodged=defender_dodged
    )

    session.events.append(
        _event_from_models(
            session=session,
            bullet_type=bullet_type,
            defender_dodged=defender_dodged,
            hit=hit,
            rewarded=rewarded,
            bonus=bonus,
        )
    )
    session.attacker_index = 1 - session.attacker_index
    session.turn_index += 1
    session.pending_ai_bullet = None


def to_state_response(session: SessionModel) -> StateResponse:
    you = session.players[session.human_index]
    opp = session.players[1 - session.human_index]
    attacker_name = session.players[session.attacker_index].name if session.attacker_index is not None else None

    opponent_public = PublicPlayerModel(
        name=opp.name,
        hp=opp.hp,
        dodges_left=opp.dodges_left,
        total_bullets=opp.total_bullets,
        live_bullets=opp.live_bullets,
        blank_bullets=opp.blank_bullets,
        hidden_bullets=["?"] * len(opp.hidden_bullets),
        dodge_streak=opp.dodge_streak,
    )

    rps_prefix = ""
    if session.last_rps_human is not None and session.last_rps_ai is not None:
        rps_prefix = f"RPS: you={session.last_rps_human.value}, ai={session.last_rps_ai.value}. "

    if session.phase is Phase.AWAITING_RPS:
        if session.last_rps_human is not None and session.last_rps_human == session.last_rps_ai:
            message = f"{rps_prefix}Tie. Choose again."
        else:
            message = "Choose rock / paper / scissors to decide who attacks first."
    elif session.phase is Phase.AWAITING_HUMAN_BULLET:
        message = f"{rps_prefix}Your turn to attack: choose a known or hidden bullet."
    elif session.phase is Phase.AWAITING_HUMAN_DODGE:
        message = f"{rps_prefix}Your turn to defend: choose whether to dodge (bullet type is hidden)."
    else:
        message = "Game finished."

    events = [
        PublicEventModel.model_validate(event.model_dump()) for event in session.events[-20:]
    ]
    return StateResponse(
        game_id=session.game_id,
        phase=session.phase,
        message=message,
        winner=session.winner,
        turn_index=session.turn_index,
        you=you,
        opponent=opponent_public,
        attacker_name=attacker_name,
        events=events,
    )

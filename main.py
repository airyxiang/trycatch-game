from __future__ import annotations

import argparse
import random

from game import GameEngine, RandomStrategy


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Two-player bullet & dodge game (logic demo).")
    parser.add_argument("--seed", type=int, default=None, help="Random seed for reproducibility.")
    parser.add_argument(
        "--simulate",
        type=int,
        default=0,
        metavar="N",
        help="Run N games and print first-mover win rate.",
    )
    parser.add_argument("--quiet", action="store_true", help="Only print the winner.")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)

    base_rng = random.Random(args.seed)

    if args.simulate:
        games = args.simulate
        first_mover_wins = 0
        draws = 0
        starts = {"Player A": 0, "Player B": 0}
        wins = {"Player A": 0, "Player B": 0}

        for _ in range(games):
            engine = GameEngine(rng=base_rng)
            strat_a = RandomStrategy(rng=random.Random(base_rng.getrandbits(64)))
            strat_b = RandomStrategy(rng=random.Random(base_rng.getrandbits(64)))
            result = engine.play(strat_a=strat_a, strat_b=strat_b)

            starts[result.first_attacker] += 1
            if result.winner is None:
                draws += 1
            else:
                wins[result.winner] += 1
                if result.winner == result.first_attacker:
                    first_mover_wins += 1

        decided_games = games - draws
        rate = (first_mover_wins / decided_games) if decided_games else 0.0
        print(f"Games: {games} (draws={draws})")
        print(f"Starts: A={starts['Player A']} B={starts['Player B']}")
        print(f"Wins:   A={wins['Player A']} B={wins['Player B']}")
        print(f"First-mover win rate (excluding draws): {rate:.3f}")
        return 0

    engine = GameEngine(rng=base_rng)
    strat_a = RandomStrategy(rng=random.Random(base_rng.getrandbits(64)))
    strat_b = RandomStrategy(rng=random.Random(base_rng.getrandbits(64)))
    result = engine.play(strat_a=strat_a, strat_b=strat_b)

    if not args.quiet:
        for event in result.events:
            outcome = "DODGED" if event.defender_dodged else ("HIT" if event.hit else "MISS")
            print(
                f"Turn {event.turn_index}: {event.attacker_name} fired {event.bullet_type.value} "
                f"-> {outcome} | {event.defender_name} HP={event.defender_hp_after} "
                f"(dodges={event.defender_dodges_left_after})"
            )

    winner = result.winner or "DRAW"
    print(f"Winner: {winner}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

"""Kommandozeile: python -m app <befehl>. Befehle werden in späteren Modulen ergänzt."""
import sys


def main(argv: list[str] | None = None) -> int:
    print("Befehle folgen: run, demo, scan-once, check, backtest, gate")
    return 0


if __name__ == "__main__":
    sys.exit(main())

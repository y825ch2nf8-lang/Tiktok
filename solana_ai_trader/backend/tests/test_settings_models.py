import pytest
from pydantic import ValidationError

from app.core.settings import load_settings
from app.core.models import AgentReport, Evidence, EvidenceKind, Signal


def test_defaults_from_config_yaml():
    s = load_settings()
    assert s.risk.max_trade_eur == 20
    assert s.risk.start_capital_eur == 100
    assert s.risk.max_open_positions == 3
    assert s.risk.reserve_eur == 20
    assert s.risk.daily_loss_limit_eur == 10
    assert s.risk.total_loss_kill_eur == 30
    assert s.risk.loss_streak == 3
    assert s.nursery.min_age_min == 45
    assert s.nursery.max_age_h == 72
    assert s.nursery.min_liquidity_usd == 20000
    assert s.decision.min_data_quality == 0.6
    assert s.live.enabled is False


def test_env_overrides_database_url(monkeypatch):
    monkeypatch.setenv("DATABASE_URL", "postgresql+asyncpg://u:p@db/x")
    s = load_settings()
    assert s.database_url == "postgresql+asyncpg://u:p@db/x"


def test_agent_report_bounds():
    r = AgentReport(agent="x", score=55, confidence=0.5, data_quality=1, signal=Signal.NEUTRAL)
    assert r.evidence == []
    with pytest.raises(ValidationError):
        AgentReport(agent="x", score=120, confidence=0.5, data_quality=1, signal=Signal.NEUTRAL)
    with pytest.raises(ValidationError):
        AgentReport(agent="x", score=50, confidence=1.5, data_quality=1, signal=Signal.NEUTRAL)


def test_evidence_kinds():
    e = Evidence(kind=EvidenceKind.MISSING, code="RUGCHECK", message="fehlt")
    assert e.kind.value == "missing"
    assert e.severity == "info"

from sqlmodel import SQLModel, Session, create_engine, select

from app import migrations


def test_run_migrations_on_fresh_db_records_all(tmp_path, monkeypatch):
    db_url = f"sqlite:///{tmp_path / 'mig.db'}"
    monkeypatch.setenv("DATABASE_URL", db_url)
    engine = create_engine(db_url, connect_args={"check_same_thread": False})
    SQLModel.metadata.create_all(engine)

    migrations.run_migrations()
    # Running twice must be a no-op
    migrations.run_migrations()

    with Session(engine) as s:
        names = s.exec(select(migrations.Migration.name)).all()
    engine.dispose()

    assert sorted(names) == [
        "001_performance_indexes",
        "002_cleanup_indexes",
        "003_add_completed_at",
        "004_foundset",
    ]

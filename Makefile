.PHONY: run test lint check

run:
	PORT=8050 bash start.sh

lint:
	python3 -m py_compile app/main.py app/rules.py

test:
	PYTHONPATH=. .venv/bin/pytest -v

check: lint test

#!/bin/sh
set -eu
cd "$(dirname "$0")/MeowBot"
if [ ! -d .venv ]; then python3 -m venv .venv; fi
if [ ! -f .venv/.meowbot-031-ready ]; then
  .venv/bin/python -m pip install -r requirements.txt
  touch .venv/.meowbot-031-ready
fi
exec .venv/bin/python run.py "$@"

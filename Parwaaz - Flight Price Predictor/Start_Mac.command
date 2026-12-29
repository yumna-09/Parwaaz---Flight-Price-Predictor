#!/bin/bash
cd "$(dirname "$0")"
[ -d .venv-mac ] || python3 -m venv .venv-mac
source .venv-mac/bin/activate
if [ ! -f .venv-mac/ready ]; then
  python -m pip install flask pandas numpy "scikit-learn>=1.4" || exit 1
  touch .venv-mac/ready
fi
python server.py

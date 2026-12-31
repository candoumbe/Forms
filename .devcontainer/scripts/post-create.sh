#!/usr/bin/env bash
set -euo pipefail

sudo apt-get update
sudo apt-get install -y xdg-utils
npm install -g @bradygaster/squad-cli

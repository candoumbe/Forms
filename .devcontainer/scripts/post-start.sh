#!/usr/bin/env bash
set -euo pipefail

dotnet restore Forms.sln
dotnet tool restore
dotnet build Forms.sln --no-restore

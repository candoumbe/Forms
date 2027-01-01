# Dev container scripts

- `post-create.sh` installs `xdg-utils` and the Squad CLI once when the
  container is created.
- `post-start.sh` restores the solution and local .NET tools, then builds the
  solution each time the container starts.

To initialize Squad for this repository, run `squad init` in the container.
Authenticate with GitHub using `gh auth login` when needed.

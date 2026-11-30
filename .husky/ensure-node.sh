# Sourced by the Husky hooks. Makes sure Node.js is available even when Git runs
# from a GUI client or a shell where the version manager isn't loaded.
# Primary mechanism: ~/.config/husky/init.sh (see README). This is the fallback.
# Fails closed: if Node still can't be found, the hook (and the commit/push) fails.

if ! command -v node >/dev/null 2>&1; then
  NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
  if [ -s "$NVM_DIR/nvm.sh" ]; then
    export NVM_DIR
    set +e
    . "$NVM_DIR/nvm.sh"
    set -e
  fi
fi

if ! command -v node >/dev/null 2>&1 && command -v fnm >/dev/null 2>&1; then
  eval "$(fnm env)"
fi

if ! command -v node >/dev/null 2>&1 && [ -d "$HOME/.volta/bin" ]; then
  PATH="$HOME/.volta/bin:$PATH"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "husky: Node.js was not found, so the Git hook cannot run its safety checks." >&2
  echo "husky: Install Node via nvm/fnm and see README → 'Git hooks and GUI clients'." >&2
  exit 1
fi

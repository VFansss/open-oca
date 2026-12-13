# open-oca

A "game of the goose" web browser-based engine

## Run it on this machine

One command does it all (Python 3, Node 24 and Bun 1.4.5+ needed):

```
py build.py            # a menu
py build.py dev        # the game (reloads on save) + the room server
py build.py dev --lan  # the same, open to the other devices (home network, Tailscale)
py build.py serve --lan --watch   # the built game, rebuilt on save, + the room server
py build.py serve --lan --cloud   # the built game, rooms on the deployed server
py build.py test       # unit + server tests (online e2e: py build.py test online)
py build.py info       # tools and this machine's addresses
```

With `--lan` the other devices open the printed address (the Tailscale name works too) and
join a room with its code. The room server is `server/` (see its README). `dev` and `serve`
keep the rooms on this machine; `--cloud`, and every other build (`npm run build`), use the
deployed one in `data/config.json` (`network.relay_url`).

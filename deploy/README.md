sp# Deploying Daily Set

Production runs on a VPS managed by [topnetio](https://github.com/clxrityy/topnetio):
Docker Compose behind a Cloudflare Tunnel, with no open ports besides SSH.

| Hostname             | Service    | Port |
| -------------------- | ---------- | ---- |
| `set.clxrity.xyz`    | `app`      | 8001 |
| `rt.set.clxrity.xyz` | `realtime` | 8081 |
| (private)            | `nats`     | 4222 |

[`topnet.toml`](./topnet.toml) is the project file. topnet builds both images
straight from this repo's git URL, so everything the images need must be
committed. The root `Dockerfile` builds the frontend itself.

## 1. Add the project to your estate

```sh
cp deploy/topnet.toml <estate>/projects/daily-set.toml
```

Set `host` to your estate's host name and adjust the `op://` references.

## 2. Create the secrets (1Password)

| Reference                                  | Value                                    |
| ------------------------------------------ | ---------------------------------------- |
| `op://infra/daily-set/session-secret`      | `SESSION_SECRET`: reuse the old value to keep sessions valid |
| `op://infra/daily-set/realtime-jwt-secret` | `REALTIME_JWT_SECRET`                    |

`NATS_URL` is no longer a secret: topnet resolves it to
`nats://daily-set--nats:4222`.

## 3. Validate and render

```sh
cd <estate>
topnet validate
topnet render --project daily-set
```

Output goes to `.topnet/out/<host>/`: `_host/` (cloudflared), `_tunnel/`
(ingress, DNS), and `daily-set/compose.yaml` with `secrets/*.env`.

## 4. Apply

`topnet apply` isn't released yet (as of 0.1.0). Until it ships, apply by hand:

1. Copy `.topnet/out/<host>/` to the host's topnet root, such as `/opt/topnetio`.
2. In `*/secrets/*.env`, replace each `<op://…>` placeholder with its real value.
3. On the host, create the shared network once: `docker network create topnet-edge`.
4. Create the Cloudflare Tunnel and DNS records from `_tunnel/ingress.json` and
   `_tunnel/dns.json`, then `docker compose up -d` in `_host/`.
5. Run `docker compose up -d --build` in `daily-set/`.

Once `topnet apply` is available, steps 1–5 become `topnet apply`.

## 5. Optional: carry over the database

The Fly app never had a volume, so its SQLite file is in the container
filesystem. To keep the current leaderboard data, copy it out before cutover:

```sh
fly ssh sftp get /set.db ./set.db -a daily-set
```

Then copy it into the app's volume before the first start:

```sh
docker compose -p daily-set create app
docker cp ./set.db "$(docker compose -p daily-set ps -aq app)":/data/set.db
docker compose -p daily-set up -d
```

## 6. Cutover

1. Check `https://set.clxrity.xyz/health` and `https://rt.set.clxrity.xyz/health`.
2. Play a game and confirm the leaderboard updates live.
3. Tear down Fly:

```sh
fly apps destroy daily-set
fly apps destroy daily-set-realtime
fly apps destroy daily-set-nats
```

## Local NATS

For development, `bash scripts/run_nats.sh` (or `make nats-dev`) starts NATS in
Docker. Use `NATS_URL=nats://127.0.0.1:4222`. `make dev` (`scripts/dev_full.sh`)
already sets it for the backend and gateway.

# Daily Set Realtime (Go)

[![Live - daily-set-realtime](https://img.shields.io/badge/live-daily--set--realtime-5B21B6)](https://rt.set.clxrity.xyz/)
[![Health](https://img.shields.io/badge/health-%2Fhealth-brightgreen)](https://rt.set.clxrity.xyz/health)
[![Status](https://img.shields.io/website?url=https%3A%2F%2Frt.set.clxrity.xyz%2Fhealth&label=status)](https://rt.set.clxrity.xyz/health)
[![Go](https://img.shields.io/badge/Go-1.22-00ADD8?logo=go&logoColor=white)](https://go.dev/)

A lightweight WebSocket gateway in Go that bridges clients to backend events via NATS.

- Endpoint: /ws
- Auth: optional JWT via Authorization: Bearer <token> or ?token=
- Broker: NATS (optional in dev)

## Env

- REALTIME_ADDR=:8081
- REALTIME_JWT_SECRET=devsecret (optional)
- NATS_URL=nats://localhost:4222 (optional in dev)

## Message Envelope

```json
{
  "v": 1,
  "type": "action|update|presence|subscribe",
  "room": "room-id",
  "from": "user-id",
  "id": "uuid",
  "ts": "ISO-8601",
  "payload": {}
}
```

## Subjects

- room.<room>.action (client->backend)
- room.<room>.update (backend->clients)

## Build & Run

- `go build ./realtime && ./realtime`
- Container: see Dockerfile in this folder

## Deploy

Deployed to the VPS with topnetio as the `realtime` service in [`deploy/topnet.toml`](../deploy/topnet.toml). See [`deploy/README.md`](../deploy/README.md).

- Public at `https://rt.set.clxrity.xyz` (health: `/health`, WebSocket: `wss://rt.set.clxrity.xyz/ws`)
- `NATS_URL` is `nats://daily-set--nats:4222` on the private network
- `REALTIME_JWT_SECRET` comes from 1Password
- The frontend only uses the gateway when it's built with `VITE_REALTIME_WS_URL` set; it isn't today, so browsers use the backend's `/ws`

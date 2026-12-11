# <img src="./app/static/favicon-32x32.png" width="28" /> Daily Set Game

[![Backend CI](https://github.com/clxrityy/daily-set/actions/workflows/backend.yml/badge.svg?branch=main)](https://github.com/clxrityy/daily-set/actions/workflows/backend.yml)[![Backend Coverage](https://codecov.io/gh/clxrityy/daily-set/branch/main/graph/badge.svg?flag=backend)](https://codecov.io/gh/clxrityy/daily-set)

[![Realtime CI](https://github.com/clxrityy/daily-set/actions/workflows/realtime.yml/badge.svg?branch=main)](https://github.com/clxrityy/daily-set/actions/workflows/realtime.yml)[![Realtime Coverage](https://codecov.io/gh/clxrityy/daily-set/branch/main/graph/badge.svg?flag=realtime)](https://codecov.io/gh/clxrityy/daily-set)[![Realtime Live](https://img.shields.io/badge/Live%20-%20Realtime?style=flat&logo=sequelize&logoColor=%23dddddd&label=Realtime&color=%2398c901&link=https%3A%2F%2Frt.set.clxrity.xyz%2Fhealth)](https://rt.set.clxrity.xyz/health)

[![Frontend CI](https://github.com/clxrityy/daily-set/actions/workflows/frontend.yml/badge.svg?branch=main)](https://github.com/clxrityy/daily-set/actions/workflows/frontend.yml)[![Frontend Coverage](https://codecov.io/gh/clxrityy/daily-set/branch/main/graph/badge.svg?flag=frontend)](https://codecov.io/gh/clxrityy/daily-set)

A web application for playing the card game "Set" online.

> https://set.clxrity.xyz/

<img src="example.gif" alt="example" />

## Usage

```bash
# Clone the repository
git clone https://github.com/clxrityy/daily-set.git
cd daily-set

# Run the application
make dev
# -> [ http://localhost:8000 ]

# Run tests
make test

# View all commands
make help
```

## Application Structure

```mermaid
flowchart TD
    A{Frontend} <--> B[[Backend]]
    B <--> C[(PostgreSQL)]
    B <--> D(Realtime Gateway)
    D <--> E[[NATS Server]]
    E <--> B
```

<details>
<summary><strong>Read more</strong></summary>
<br />

- **Backend (Python)** - The main backend service is built with FastAPI and SQLModel, providing a RESTful API for the application. See [`app/README.md`](./app/README.md) for details.
- **Frontend (React)** - The client-side application is built with React and Vite, offering a responsive user interface for the game. See [`frontend/README.md`](./frontend/README.md) for details.
- **Realtime Gateway (Go)** - An optional Go WebSocket gateway lives under `realtime/`. It bridges clients to backend events via NATS and is designed for horizontal scalability. See [`realtime/README.md`](./realtime/README.md) for details.
- **NATS Server (with JetStream)** - A lightweight, high-performance messaging system used for real-time communication between services. Runs as a private service next to the backend and gateway in production; see [`deploy/README.md`](./deploy/README.md#local-nats) for local use.
- **ZAP Baseline Scan** - A GitHub Actions workflow for automated security scanning of the backend using OWASP ZAP. It helps identify common security vulnerabilities. See [`.zap/README.md`](./.zap/README.md) for details.
- **VPS Deployment** - The backend, gateway and NATS run on a VPS as Docker Compose behind a Cloudflare Tunnel, managed by [topnetio](https://github.com/clxrityy/topnetio). See [`deploy/README.md`](./deploy/README.md) and [`deploy/topnet.toml`](./deploy/topnet.toml).

</details>

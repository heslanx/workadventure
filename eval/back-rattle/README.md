# Experimental WorkAdventure `back` Prototype in Rattle

**Status:** Uncompiled locally: requires x86-64 Linux + AnTT toolchain (host is `Darwin arm64`, Docker daemon stopped, `rattle` not in `PATH`).

## Goal

Evaluate Anthropic's [Rattle](https://github.com/anthropics/rattle) language (a Rust dialect with AnTT `requires`/`ensures` formal contracts) on a core WorkAdventure `back` domain slice (`GameRoom.ts` invariants: bounded room capacity, tag-gated access, and bounded variable updates).

## Feasibility & Gap Analysis

### What Rattle + AnTT Guarantee
- **Memory safety without UB:** Verified programs without foreign code have no undefined behavior; `unsafe` blocks are verified alongside safe code.
- **Formal contracts (`requires` / `ensures`):** Functions declare preconditions and postconditions in AnTT propositions over mathematical values (`ℕ`, `ℤ`, lists), checked at compile time.
- **Totality & no-panic (`#[total]`, `#[never_panics]`):** Pure domain logic (e.g., room capacity checks, permission/tag-gating, variable bounds) can be proven to never panic and to terminate.

### What `back` Needs That Rattle Lacks
WorkAdventure's `back` service (`back/src/Model/GameRoom.ts`, `back/src/Services/`) relies on runtime and ecosystem capabilities that Rattle's x86-64 research preview does not provide:
1. **Networking & RPC:** gRPC servers/clients (`@grpc/grpc-js`) communicating with `pusher` and `map-storage`, plus HTTP/WebSocket handling.
2. **Persistence & Pub/Sub:** Redis (`ioredis`) for room state, variable persistence, and cross-instance messaging.
3. **Ecosystem & Platform:** Rattle only targets `x86-64 Linux` (with AVX2, Bazelisk, and a 4–6 hour AnTT bootstrap) and has an incomplete standard library (`rattle/docs/GUIDE.md#what-is-missing`). It cannot currently replace Node.js/TypeScript for `back` I/O, though isolated pure-logic kernels could theoretically be FFI-linked if compiled on x86-64 Linux.

## Prototype Slice (`src/lib.rt`)

Models a simplified `GameRoom` state slice from `back/src/Model/GameRoom.ts`:
- `RoomState`: tracks `player_count`, `max_players`, `require_tag`, and `variable_count`.
- `join_room`: `#[total]` function with `requires` / `ensures` enforcing `player_count < max_players` and tag-gated access.
- `leave_room`: `#[total]` function with `requires { self.player_count > 0 }` and `ensures` decrementing `player_count`.
- `set_variable`: `#[total]` function enforcing `variable_count < max_variables` before registering a new variable.

## Reproducing on x86-64 Linux

Per `anthropics/rattle` (`rattle/README.md` & `rattle/docs/GUIDE.md`), on an `x86-64 Linux` machine with AVX2, 16–32 GiB RAM, `gcc`, `rustup`, and `bazel` (Bazelisk):

```sh
# 1. Clone and bootstrap Rattle + AnTT (4-6 hours on 12 cores)
git clone https://github.com/anthropics/rattle.git
cd rattle/rattle
(cd ../antt && rustup target add x86_64-unknown-linux-musl)
./bootstrap.sh

# 2. Verify/build this crate (after wiring @rattle in MODULE.bazel)
bazel build //eval/back-rattle:back_rattle
```

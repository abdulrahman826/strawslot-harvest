# Plan: AI inside StrawSlot

**Goal.** An AI adviser that studies the coordinator's situation with real tools, and recommends. The exact planner still makes every plan. A person still approves.

| Layer | What it does | Where |
|---|---|---|
| Predict | Chance of rain on each day, and what that does to each field and to the value of an extra truck | `predict.js`, numbers from `rain_test/` |
| Advise | A language model chooses which analyses to run, reads the results, recommends and explains | `ai/`, `server.js`, shown by `ai.js` |
| Plan | The exact dynamic program and its separate checker | `engine.js`, same algorithm |

**Changes.** Assessment and rain outlook on Plan. An Adviser beside the other helpers on Harvest. Chance of collection on Fields. Rain-adjusted truck value on Money. Explanations on request everywhere, and an Ask panel. A small Node server that holds the key.

**Does not change.** The algorithm, limits, money formula, saved files, five pages, look, and opening `index.html` by double-click. Without the server or a key, only the AI text is missing.

**How the AI reaches the engine.** The browser sends the scenario to the local server. The server checks it again, then lets the model call 11 read-only tools that run `engine.js` and `predict.js`. The answer must use a fixed form. Code rejects it if it names an unchecked plan, cites a tool that was not used, or has a figure that no tool returned. Code cannot check the meaning of a sentence, and the page says so. The browser takes only the number of the chosen option and shows its own plan for it.

**Needs.** Node 20.12 or later. No packages. A model with tool calling behind an OpenAI-style address, hosted or on the laptop.

**Checks.** Old tests stay green. New tests use a scripted stand-in for the model, to force bad arguments, invented numbers, failed checks and lost connections. A separate reviewer. One run with a real model before claiming that the AI part works.

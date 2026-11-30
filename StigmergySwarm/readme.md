# Stigmergy & Liquid Nets Simulation — User Manual (`readme.md`)

## Launching
Run the root development server from the repository root:
```bash
python server.py
```
Open **http://127.0.0.1:8080/StigmergySwarm/** (or select **Stigmergy Swarm** from `vibe.htm`).

## Overview
A 450-ant heterogeneous swarm simulation combining **Liquid Time-Constant (LTC) continuous-time steering ODEs** with multi-channel **stigmergic pheromone grids** and a **BFS Queen's Concentric Aura**:

- **Scouts (Cyan, ~20%) vs Recruits (Gray, ~80%)**: Scouts suppress food-pheromone sensitivity (`0.05×`) so they cross existing trails to discover new food sources and prevent local-optima traps, while Recruits (`1.0×`) exploit directional pheromone highways.
- **Dynamic Time-Constant Steering**:
  $$\tau_{\text{eff}} = \frac{\tau_{\text{base}}}{1 + 0.05 \cdot \text{sensory\_influx}}$$
  High trail signal shrinks $\tau_{\text{eff}}$ for rapid trail snapping; open space grows $\tau_{\text{eff}}$ for smooth forward momentum.
- **BFS Queen's Concentric Aura**: A breadth-first geodesic potential radiates from the central nest around both obstacle walls so returning ants navigate around barriers without getting stuck.
- **Ant-to-Ant Interaction**: Nearby ants synchronize shortest step distance from the nest (gold ring) and perform trophallaxis energy sharing (violet glow).

## Controls & Interactions
- **Click Canvas**: Drop a fresh food source (`amount = 5000`) anywhere in the arena.
- **Restart Swarm**: Reset all 450 ants, pheromone grids, food sources, and counters.
- **Pause / Resume**: Freeze or resume simulation ticks while inspecting trail formation.
- **Speed: 1x / 2x**: Toggle between normal (`1x`) and double-speed (`2x`) simulation stepping.

## Running Tests
```bash
node --test StigmergySwarm/tests/swarm-engine.test.mjs
node StigmergySwarm/tests/browser-smoke.mjs
```

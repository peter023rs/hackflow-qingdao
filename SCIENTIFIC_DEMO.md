# Scientific analysis

The venue launcher starts this service too. On the [ResearchVault laptop](http://127.0.0.1:8767/?from=venue&tool=science), use **Analyze with Spark** for the fictional example, or **Open CSV / XLSX workspace** for the full workbench below.

Use fictional data. The local workspace has Chinese controls. Follow the [normal setup](README.md) and run `.\start.cmd --scientific` on Windows or `./start.sh --scientific` on macOS. Leave the terminal open. The [workspace](http://127.0.0.1:8768/) uses the shared Spark service on 18088. Close any older standalone rules workspace on 8768 first. Ctrl+C stops the services this command started.

1. Load the built-in hardness example or a fictional CSV or XLSX file. Confirm the measured and predicted columns, excluded identifiers and shared unit.
2. Run paired analysis with 18088 selected. Spark checks intent, review needs and the proposed pair. Local tools validate the choice, compute the metrics and compare a reported MAE at its stated decimal precision.
3. The three example errors are +1, −2 and +3 HV. Expect MAE 2 HV and R² 0.93. The 0.15 HV claim should fail. Inspect the scatter, residual and error distribution plots.
4. Try the synthetic batch example. Descriptive and group statistics use local rules. The two groups have 12 observations each and means of 108 and 124 HV. Error bars show one sample standard deviation.

Review charts before saving PNG, SVG or HTML. Plots can disclose exact values. Local fixtures and run traces live under `.rv-scientific/`. The launcher uses simulated planning. Only the built-in public batch fixtures support simulated aggregate analysis. User data and derived statistics cannot be sent to a live service. The separate opt-in HTTPS planner accepts constrained task metadata only.

## Verification from the repository root

Run `.\start.cmd --scientific --check` or `./start.sh --scientific --check` for a Spark check on a temporary workspace port. With the project environment active, run `python -m pytest tests/test_f3.py tests/test_visual.py` for offline tests or `python -m rv_visual.server --backend rules` for an offline demo.

The optional browser test requires Edge, Node and the Playwright dependency installed by running `npm ci` in the `game` directory. Run `python -m rv_visual.bridge --backend 18088` with Spark running. This exercises a temporary test bridge and confirmation gate. Protocol Zero still has its original two missions.

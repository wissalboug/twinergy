"""
optimization/optimization.py
BESS Energy Management System — SONELGAZ Tarif 41
Algerian Tertiary Building (University / Administrative)

Importable:
    from optimization.optimization import run_optimization
    result = run_optimization(load_kw, solar_kw)

Standalone (generates plots + prints results):
    python optimization/optimization.py
"""

import os
import numpy as np
import pulp

# ─────────────────────────────────────────────────────────────────────────────
# SONELGAZ TARIF 41 — PRICE CONSTANTS (DA/kWh)
# ─────────────────────────────────────────────────────────────────────────────
PRICE_NUIT    = 102.40 / 100   # 1.0240 DA/kWh  — hours 0–5, 23
PRICE_PLEINES = 193.76 / 100   # 1.9376 DA/kWh  — hours 6–16, 21–22
PRICE_POINTE  = 872.02 / 100   # 8.7202 DA/kWh  — hours 17–20

# 24-element hourly price schedule (index = hour of day)
ELECTRICITY_PRICE: list[float] = [
    PRICE_NUIT,    PRICE_NUIT,    PRICE_NUIT,    PRICE_NUIT,    # 0–3
    PRICE_NUIT,    PRICE_NUIT,                                   # 4–5
    PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES, # 6–9
    PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES, # 10–13
    PRICE_PLEINES, PRICE_PLEINES, PRICE_PLEINES,                 # 14–16
    PRICE_POINTE,  PRICE_POINTE,  PRICE_POINTE,  PRICE_POINTE,  # 17–20
    PRICE_PLEINES, PRICE_PLEINES,                                 # 21–22
    PRICE_NUIT,                                                   # 23
]

# ─────────────────────────────────────────────────────────────────────────────
# BATTERY (BESS) PARAMETERS
# ─────────────────────────────────────────────────────────────────────────────
BATTERY: dict = {
    'capacity_kWh'  : 50.0,   # E_cap  — total energy capacity
    'max_power_kW'  : 10.0,   # P_max  — max charge / discharge rate
    'eta_charge'    : 0.95,   # η_c    — charging efficiency
    'eta_discharge' : 0.95,   # η_d    — discharging efficiency
    'soc_min'       : 0.10,   # SOC_min — minimum state of charge (10 %)
    'soc_max'       : 0.90,   # SOC_max — maximum state of charge (90 %)
    'soc_initial'   : 0.50,   # SOC_0  — initial state of charge   (50 %)
}


# ─────────────────────────────────────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────────────────────────────────────

def _tariff_period(price: float) -> str:
    if price == PRICE_NUIT:
        return 'nuit'
    if price == PRICE_POINTE:
        return 'pointe'
    return 'pleines'


# ─────────────────────────────────────────────────────────────────────────────
# PUBLIC API
# ─────────────────────────────────────────────────────────────────────────────

def run_optimization(
    load_forecast_kw: list,
    solar_forecast_kw: list,
) -> dict:
    """
    Runs MILP optimization and returns results as a dictionary.

    Parameters
    ----------
    load_forecast_kw  : list of 24 floats — hourly building load [kW]
    solar_forecast_kw : list of 24 floats — hourly solar PV generation [kW]

    Returns
    -------
    dict with keys:
        status                 : str   — 'Optimal' or 'Infeasible'
        cost_no_optimization   : float — naive daily cost (no solar, no battery) [DA]
        cost_with_optimization : float — MILP-optimised daily cost [DA]
        cost_savings           : float — absolute savings [DA]
        savings_percent        : float — percentage savings vs naive scenario
        schedule               : list[dict] — 24 dicts, one per hour
        kpis                   : dict  — key performance indicators
    """
    assert len(load_forecast_kw)  == 24, "load_forecast_kw must have exactly 24 values"
    assert len(solar_forecast_kw) == 24, "solar_forecast_kw must have exactly 24 values"

    T  = 24
    dt = 1.0

    load  = [float(v) for v in load_forecast_kw]
    solar = [float(v) for v in solar_forecast_kw]
    price = ELECTRICITY_PRICE

    # Battery parameters
    E_cap   = BATTERY['capacity_kWh']
    P_max   = BATTERY['max_power_kW']
    eta_c   = BATTERY['eta_charge']
    eta_d   = BATTERY['eta_discharge']
    soc_min = BATTERY['soc_min']
    soc_max = BATTERY['soc_max']
    soc_0   = BATTERY['soc_initial']

    # ── Create problem ────────────────────────────────────────────────────────
    prob = pulp.LpProblem("BESS_EMS_Tarif41", pulp.LpMinimize)

    # ── Decision variables ────────────────────────────────────────────────────
    # Continuous
    P_charge    = [pulp.LpVariable(f"P_charge_{t}",    0, P_max, 'Continuous') for t in range(T)]
    P_discharge = [pulp.LpVariable(f"P_discharge_{t}", 0, P_max, 'Continuous') for t in range(T)]
    P_grid      = [pulp.LpVariable(f"P_grid_{t}",      0, None,  'Continuous') for t in range(T)]
    P_curtail   = [pulp.LpVariable(f"P_curtail_{t}",   0, None,  'Continuous') for t in range(T)]
    SOC         = [pulp.LpVariable(f"SOC_{t}",    soc_min, soc_max, 'Continuous') for t in range(T)]
    # Binary
    b_charge    = [pulp.LpVariable(f"b_charge_{t}",    cat='Binary') for t in range(T)]
    b_discharge = [pulp.LpVariable(f"b_discharge_{t}", cat='Binary') for t in range(T)]

    # ── Objective: minimise total grid electricity cost ───────────────────────
    prob += pulp.lpSum(price[t] * P_grid[t] * dt for t in range(T))

    # ── Constraints ───────────────────────────────────────────────────────────
    for t in range(T):

        # C1 — Power balance (single definition, curtailment included from the start)
        #      solar - curtail + grid + discharge  ==  load + charge
        prob += (
            solar[t] - P_curtail[t] + P_grid[t] + P_discharge[t]
            == load[t] + P_charge[t],
            f"PowerBalance_{t}"
        )

        # C2 — SOC dynamics
        if t == 0:
            prob += (
                SOC[0] == soc_0
                         + (eta_c * P_charge[0] - P_discharge[0] / eta_d) * dt / E_cap,
                "SOC_dynamics_0"
            )
        else:
            prob += (
                SOC[t] == SOC[t - 1]
                         + (eta_c * P_charge[t] - P_discharge[t] / eta_d) * dt / E_cap,
                f"SOC_dynamics_{t}"
            )

        # C3 — SOC bounds (explicit; also enforced by variable bounds)
        prob += (SOC[t] >= soc_min, f"SOC_lower_{t}")
        prob += (SOC[t] <= soc_max, f"SOC_upper_{t}")

        # C4 — Power limits via binary Big-M
        prob += (P_charge[t]    <= P_max * b_charge[t],    f"ChargePowerLimit_{t}")
        prob += (P_discharge[t] <= P_max * b_discharge[t], f"DischargePowerLimit_{t}")

        # C5 — Mutual exclusivity: cannot charge and discharge simultaneously
        prob += (b_charge[t] + b_discharge[t] <= 1, f"MutualExclusivity_{t}")

    # C6 — No grid export: enforced by P_grid[t] >= 0 (variable lower bound)

    # C7 — Terminal SOC: battery must end the day at least at its initial level
    prob += (SOC[T - 1] >= soc_0, "FinalSOC")

    # ── Solve ─────────────────────────────────────────────────────────────────
    solver = pulp.PULP_CBC_CMD(msg=0)
    prob.solve(solver)

    status_str = pulp.LpStatus[prob.status]

    if status_str != 'Optimal':
        return {
            'status'                : status_str,
            'cost_no_optimization'  : None,
            'cost_with_optimization': None,
            'cost_savings'          : None,
            'savings_percent'       : None,
            'schedule'              : [],
            'kpis'                  : {},
        }

    # ── Extract results ───────────────────────────────────────────────────────
    p_charge_opt    = [max(0.0, pulp.value(P_charge[t]))    for t in range(T)]
    p_discharge_opt = [max(0.0, pulp.value(P_discharge[t])) for t in range(T)]
    p_grid_opt      = [max(0.0, pulp.value(P_grid[t]))      for t in range(T)]
    p_curtail_opt   = [max(0.0, pulp.value(P_curtail[t]))   for t in range(T)]
    soc_opt         = [pulp.value(SOC[t])                   for t in range(T)]
    b_ch_opt        = [round(pulp.value(b_charge[t]))       for t in range(T)]
    b_dis_opt       = [round(pulp.value(b_discharge[t]))    for t in range(T)]

    # ── Costs ─────────────────────────────────────────────────────────────────
    J_naive = sum(price[t] * load[t]       * dt for t in range(T))
    J_opt   = sum(price[t] * p_grid_opt[t] * dt for t in range(T))

    # ── KPIs ──────────────────────────────────────────────────────────────────
    total_solar_kwh     = sum(solar)           * dt
    total_load_kwh      = sum(load)            * dt
    total_grid_kwh      = sum(p_grid_opt)      * dt
    total_charge_kwh    = sum(p_charge_opt)    * dt
    total_discharge_kwh = sum(p_discharge_opt) * dt
    total_curtail_kwh   = sum(p_curtail_opt)   * dt

    solar_self_consumed  = total_solar_kwh - total_curtail_kwh
    self_consumption_pct = (solar_self_consumed / total_solar_kwh * 100
                            if total_solar_kwh > 0 else 0.0)
    if total_load_kwh > 0:
        self_sufficiency_pct = (total_load_kwh - total_grid_kwh) / total_load_kwh * 100
    else:
        self_sufficiency_pct = 100.0

    # ── Build 24-row schedule ─────────────────────────────────────────────────
    schedule = [
        {
            'hour'       : t,
            'load'       : round(load[t],            3),
            'solar'      : round(solar[t],           3),
            'grid'       : round(p_grid_opt[t],      3),
            'charge'     : round(p_charge_opt[t],    3),
            'discharge'  : round(p_discharge_opt[t], 3),
            'curtail'    : round(p_curtail_opt[t],   3),
            'soc'        : round(soc_opt[t],         4),
            'price'      : price[t],
            'hourly_cost': round(price[t] * p_grid_opt[t] * dt, 4),
            'tariff'     : _tariff_period(price[t]),
            'b_charge'   : b_ch_opt[t],
            'b_discharge': b_dis_opt[t],
        }
        for t in range(T)
    ]

    return {
        'status'                : 'Optimal',
        'cost_no_optimization'  : round(J_naive, 4),
        'cost_with_optimization': round(J_opt,   4),
        'cost_savings'          : round(J_naive - J_opt, 4),
        'savings_percent'       : round((J_naive - J_opt) / J_naive * 100, 2),
        'schedule'              : schedule,
        'kpis'                  : {
            'self_consumption_pct' : round(self_consumption_pct,  2),
            'self_sufficiency_pct' : round(self_sufficiency_pct,  2),
            'peak_grid_kw'         : round(max(p_grid_opt),        3),
            'total_grid_kwh'       : round(total_grid_kwh,         3),
            'total_solar_kwh'      : round(total_solar_kwh,        3),
            'total_load_kwh'       : round(total_load_kwh,         3),
            'total_charge_kwh'     : round(total_charge_kwh,       3),
            'total_discharge_kwh'  : round(total_discharge_kwh,    3),
            'total_curtail_kwh'    : round(total_curtail_kwh,      3),
        },
    }


# ─────────────────────────────────────────────────────────────────────────────
# STANDALONE: synthetic data + run + print + save plots
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == '__main__':
    import matplotlib.pyplot as plt
    import matplotlib.patches as mpatches

    _SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))

    # ── Plot helpers ──────────────────────────────────────────────────────────

    def shade_tariff_periods(ax):
        ax.axvspan(0,  6,  alpha=0.3, color='#AED6F1', label='_nolegend_')
        ax.axvspan(23, 24, alpha=0.3, color='#AED6F1', label='_nolegend_')
        ax.axvspan(17, 21, alpha=0.3, color='#F1948A', label='_nolegend_')

    def add_tariff_legend():
        return [
            mpatches.Patch(color='#AED6F1', alpha=0.5, label=f'Nuit: {PRICE_NUIT:.4f} DA/kWh'),
            mpatches.Patch(color='white',               label=f'Pleines: {PRICE_PLEINES:.4f} DA/kWh'),
            mpatches.Patch(color='#F1948A', alpha=0.5, label=f'Pointe: {PRICE_POINTE:.4f} DA/kWh'),
        ]

    # ── Reproduce original synthetic profiles (seed=42) ──────────────────────
    np.random.seed(42)
    _hours = np.arange(24)

    # Gaussian load profile (same parameters as original script)
    _load = np.clip(
        6.0 + 24.0 * np.exp(-((_hours - 13.0) ** 2) / (2 * 4.5 ** 2))
        + np.random.normal(0, 0.8, 24),
        6.0 * 0.8, None
    )

    # Gaussian solar profile (same parameters as original script)
    _solar_clean = 20.0 * np.exp(-((_hours - 13.0) ** 2) / (2 * 3.5 ** 2))
    _solar_clean[(_hours < 6) | (_hours > 19)] = 0.0
    _solar = np.clip(_solar_clean + np.random.normal(0, 0.05, 24), 0, None)

    # ── Run optimisation ──────────────────────────────────────────────────────
    print("Running MILP optimisation...")
    result = run_optimization(_load.tolist(), _solar.tolist())

    # ── Print summary ─────────────────────────────────────────────────────────
    print(f"\nStatus : {result['status']}")
    print(f"Cost (naive, no solar/battery) : {result['cost_no_optimization']:>8.2f} DA/day")
    print(f"Cost (MILP optimised)          : {result['cost_with_optimization']:>8.2f} DA/day")
    print(f"Savings                        : {result['cost_savings']:>8.2f} DA  "
          f"({result['savings_percent']:.1f}%)")

    kpis = result['kpis']
    print(f"\nKPIs:")
    print(f"  Self-consumption  : {kpis['self_consumption_pct']:.1f}%")
    print(f"  Self-sufficiency  : {kpis['self_sufficiency_pct']:.1f}%")
    print(f"  Peak grid demand  : {kpis['peak_grid_kw']:.2f} kW")
    print(f"  Total grid import : {kpis['total_grid_kwh']:.2f} kWh/day")
    print(f"  Total solar       : {kpis['total_solar_kwh']:.2f} kWh/day")

    print(f"\n{'Hr':>3} {'Load':>6} {'Solar':>6} {'Grid':>6} "
          f"{'Chg':>6} {'Dis':>6} {'SOC%':>6} {'Cost(DA)':>9}  Tariff")
    print("-" * 72)
    for row in result['schedule']:
        marker = '*' if row['tariff'] == 'pointe' else ' '
        print(
            f"{row['hour']:>3}{marker} "
            f"{row['load']:>6.2f} {row['solar']:>6.2f} {row['grid']:>6.2f} "
            f"{row['charge']:>6.2f} {row['discharge']:>6.2f} "
            f"{row['soc']*100:>5.1f}% {row['hourly_cost']:>9.4f}  {row['tariff']}"
        )
    print("  * = Pointe period (8.7202 DA/kWh)")

    # ── Plots ─────────────────────────────────────────────────────────────────
    sched           = result['schedule']
    p_grid_opt      = [r['grid']        for r in sched]
    p_charge_opt    = [r['charge']      for r in sched]
    p_discharge_opt = [r['discharge']   for r in sched]
    soc_pct         = [r['soc'] * 100   for r in sched]
    opt_hourly_cost = [r['hourly_cost'] for r in sched]

    price_arr    = np.array(ELECTRICITY_PRICE)
    naive_hourly = price_arr * _load
    solar_hourly = price_arr * np.maximum(0, _load - _solar)

    fig, axes = plt.subplots(4, 1, figsize=(15, 18))
    fig.suptitle(
        'MILP Optimisation Results — Algerian Tertiary Building\n'
        'SONELGAZ Tarif 41  |  Solar PV 20 kWp  |  BESS 50 kWh',
        fontsize=13, fontweight='bold', y=0.98
    )

    # Plot 1 — Power flows
    ax1 = axes[0]
    shade_tariff_periods(ax1)
    ax1.fill_between(_hours, _load,       alpha=0.15, color='#E74C3C')
    ax1.fill_between(_hours, _solar,      alpha=0.15, color='#F39C12')
    ax1.fill_between(_hours, p_grid_opt,  alpha=0.20, color='#2980B9')
    ax1.plot(_hours, _load,      'o-', color='#C0392B', lw=2, ms=5, mfc='white', mew=1.5,
             label=f'Building load ({sum(_load):.1f} kWh/day)')
    ax1.plot(_hours, _solar,     's-', color='#E67E22', lw=2, ms=5, mfc='white', mew=1.5,
             label=f'Solar PV ({sum(_solar):.1f} kWh/day)')
    ax1.plot(_hours, p_grid_opt, '^-', color='#2980B9', lw=2, ms=5, mfc='white', mew=1.5,
             label=f"Grid import ({kpis['total_grid_kwh']:.1f} kWh/day)")
    ax1.set_ylabel('Power (kW)', fontsize=11)
    ax1.set_title('Power Flows — Load vs Solar vs Grid Import', fontsize=11)
    ax1.legend(loc='upper left', fontsize=9)
    ax1.set_xlim(0, 23); ax1.set_xticks(_hours); ax1.grid(True, alpha=0.3)

    # Plot 2 — Battery charge / discharge
    ax2 = axes[1]
    shade_tariff_periods(ax2)
    ax2.bar(_hours, p_charge_opt,                 color='#27AE60', alpha=0.8, width=0.6,
            label='Battery charging (↑)')
    ax2.bar(_hours, [-v for v in p_discharge_opt], color='#8E44AD', alpha=0.8, width=0.6,
            label='Battery discharging (↓)')
    ax2.axhline(0, color='black', linewidth=0.8)
    ax2.set_ylabel('Power (kW)', fontsize=11)
    ax2.set_title('Battery Charge / Discharge Decisions', fontsize=11)
    ax2.legend(loc='upper left', fontsize=9)
    ax2.set_xlim(-0.5, 23.5); ax2.set_xticks(_hours); ax2.grid(True, alpha=0.3, axis='y')

    # Plot 3 — SOC trajectory
    ax3 = axes[2]
    shade_tariff_periods(ax3)
    ax3.fill_between(_hours, soc_pct, alpha=0.25, color='#27AE60')
    ax3.plot(_hours, soc_pct, 'o-', color='#1E8449', lw=2.5, ms=6, mfc='white', mew=2,
             label='Battery SOC (%)')
    ax3.axhline(BATTERY['soc_min'] * 100, color='#E74C3C', ls='--', lw=1.5, alpha=0.8,
                label=f"SOC min = {BATTERY['soc_min']*100:.0f}%")
    ax3.axhline(BATTERY['soc_max'] * 100, color='#2980B9', ls='--', lw=1.5, alpha=0.8,
                label=f"SOC max = {BATTERY['soc_max']*100:.0f}%")
    ax3.axhline(BATTERY['soc_initial'] * 100, color='#F39C12', ls=':', lw=1.5, alpha=0.8,
                label=f"Initial SOC = {BATTERY['soc_initial']*100:.0f}%")
    ax3.set_ylabel('State of Charge (%)', fontsize=11)
    ax3.set_title('Battery State of Charge Trajectory', fontsize=11)
    ax3.legend(loc='upper left', fontsize=9)
    ax3.set_xlim(0, 23); ax3.set_ylim(0, 105); ax3.set_xticks(_hours); ax3.grid(True, alpha=0.3)

    # Plot 4 — Hourly cost comparison
    ax4 = axes[3]
    shade_tariff_periods(ax4)
    w = 0.28
    ax4.bar(_hours - w, naive_hourly,   width=w, color='#E74C3C', alpha=0.8,
            label=f"Naive — {result['cost_no_optimization']:.1f} DA")
    ax4.bar(_hours,     solar_hourly,   width=w, color='#F39C12', alpha=0.8,
            label=f"Solar only — {sum(solar_hourly):.1f} DA")
    ax4.bar(_hours + w, opt_hourly_cost, width=w, color='#27AE60', alpha=0.8,
            label=f"MILP optimised — {result['cost_with_optimization']:.1f} DA")
    ax4.set_xlabel('Hour of Day', fontsize=11)
    ax4.set_ylabel('Hourly Cost (DA)', fontsize=11)
    ax4.set_title('Hourly Electricity Cost — Three Scenarios Compared', fontsize=11)
    ax4.legend(handles=ax4.get_legend_handles_labels()[0] + add_tariff_legend(),
               loc='upper left', fontsize=9)
    ax4.set_xlim(-0.5, 23.5); ax4.set_xticks(_hours)
    ax4.set_xticklabels([f'{h:02d}h' for h in _hours], rotation=45)
    ax4.grid(True, alpha=0.3, axis='y')

    plt.tight_layout()
    _out = os.path.join(_SCRIPT_DIR, 'step7_optimization_results.png')
    plt.savefig(_out, dpi=150, bbox_inches='tight')
    plt.show()
    print(f"\nPlot saved -> {_out}")

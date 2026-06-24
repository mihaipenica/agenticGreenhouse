/**
 * E8 — Rule-based fallback ablation (LLM-only vs LLM+fallback)
 *
 * Reads two capture sessions by id: one taken with rule_based_fallback ON,
 * one OFF (re-running the same scenario). Compares:
 *   - actuator churn (action_log row count per device)
 *   - mean setpoint deviation (setpoint_deviation_log)
 *   - mean device power (device_power_log)
 *   - unaided rate + cycles (function_call_log)
 *
 * Use:  npm run research:run -- E8 --sessionOn 12 --sessionOff 13
 */
import { getSession, getSessionMetrics } from '../../src/db/sessions-repo.js';
import { num, pct, mean } from '../stats.mjs';

function reduceMetrics(slice) {
  if (!slice) return null;
  const fc = slice.function_calls || [];
  const dp = slice.device_power || [];
  const sd = slice.setpoint_dev || [];
  const al = slice.inference_latency || []; // action_log
  const unaidedCount = fc.filter((r) => r.unaided === 1).length;
  const unaidedEval  = fc.filter((r) => r.unaided != null).length;
  return {
    cycles: fc.length,
    unaidedRate: unaidedEval ? unaidedCount / unaidedEval : null,
    actionsTotal: al.length,
    actionsByDevice: ['heater', 'fan', 'light'].reduce((acc, d) => {
      acc[d] = al.filter((r) => r.device === d).length;
      return acc;
    }, {}),
    meanPowerW: mean(dp.map((r) => Number(r.power_w) || 0)),
    meanTempDevC: mean(sd.map((r) => Math.abs(Number(r.temperature_deviation) || 0))),
    meanHumDev:   mean(sd.map((r) => Math.abs(Number(r.humidity_deviation)    || 0))),
  };
}

export default {
  id: 'E8',
  title: 'Rule-based fallback ablation (capture sessions)',
  inputs: ['capture_sessions + function_call_log + action_log + device_power_log + setpoint_deviation_log'],
  flags: [
    { key: 'sessionOn',  label: 'Session id (fallback ON)',  type: 'session', required: true },
    { key: 'sessionOff', label: 'Session id (fallback OFF)', type: 'session', required: true },
  ],
  async build({ args }) {
    const onId  = Number(args.sessionOn);
    const offId = Number(args.sessionOff);
    if (!onId || !offId) {
      throw new Error('Usage: research:run -- E8 --sessionOn <id> --sessionOff <id>');
    }
    const on  = getSession(onId);
    const off = getSession(offId);
    if (!on)  throw new Error(`No session ${onId}`);
    if (!off) throw new Error(`No session ${offId}`);
    const onMetrics  = reduceMetrics(getSessionMetrics(onId));
    const offMetrics = reduceMetrics(getSessionMetrics(offId));

    const headers = ['Metric', 'LLM + fallback (on)', 'LLM only (off)', 'Δ'];
    const raw = new Set(['LLM + fallback (on)', 'LLM only (off)', 'Δ']);
    const fmtRow = (label, on, off, fmt) => ({
      'Metric': label,
      'LLM + fallback (on)': on == null ? '—' : fmt(on),
      'LLM only (off)':      off == null ? '—' : fmt(off),
      'Δ':                   (on == null || off == null) ? '—' : fmt(on - off),
    });

    const rows = [
      fmtRow('Cycles',                  onMetrics.cycles,        offMetrics.cycles,        (v) => num(v, 0)),
      fmtRow('Unaided rate',            onMetrics.unaidedRate,   offMetrics.unaidedRate,   (v) => pct(v)),
      fmtRow('Actuator calls (total)',  onMetrics.actionsTotal,  offMetrics.actionsTotal,  (v) => num(v, 0)),
      fmtRow('   heater',               onMetrics.actionsByDevice.heater, offMetrics.actionsByDevice.heater, (v) => num(v, 0)),
      fmtRow('   fan',                  onMetrics.actionsByDevice.fan,    offMetrics.actionsByDevice.fan,    (v) => num(v, 0)),
      fmtRow('   light',                onMetrics.actionsByDevice.light,  offMetrics.actionsByDevice.light,  (v) => num(v, 0)),
      fmtRow('Mean power draw (W)',     onMetrics.meanPowerW,    offMetrics.meanPowerW,    (v) => num(v, 1)),
      fmtRow('Mean |temp deviation| (°C)', onMetrics.meanTempDevC, offMetrics.meanTempDevC, (v) => num(v, 2)),
      fmtRow('Mean |humidity deviation| (%)', onMetrics.meanHumDev, offMetrics.meanHumDev,  (v) => num(v, 2)),
    ];
    return {
      headers, rows, rawColumns: raw,
      latexCaption: `Rule-based fallback ablation: session \\#${onId} (\\texttt{${on.tag}}, fallback ON) vs session \\#${offId} (\\texttt{${off.tag}}, fallback OFF). Δ is on − off.`,
      latexLabel: 'e8-ablation',
      meta: { onId, offId, generatedAt: new Date().toISOString() },
    };
  },
};

import type { RunRecord } from '../core/store';

export type Tone = 'ok' | 'hold' | 'stop' | 'none';

export function outcomeOf(run: RunRecord): { label: string; tone: Tone } {
  if (run.refusal || !run.decision) return { label: 'Not processed', tone: 'none' };
  if (run.decision.outcome === 'approved') return { label: 'Approved to pay', tone: 'ok' };
  if (run.decision.outcome === 'doNotPay') return { label: 'Do not pay', tone: 'stop' };
  return { label: 'On hold', tone: 'hold' };
}

export function duration(ms: number): string {
  if (ms < 1) return 'under 1 ms';
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`;
}

export const workTime = (run: RunRecord) => run.stages.reduce((sum, s) => sum + s.ms, 0);

export const clock = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

import {limits, replayDozens, shadowDecision, wheelOrder} from './motor106.mjs';

export const VERSION = 'E V1.0.7 LAB';
export const D6_OFFSETS = Object.freeze([11,12,13,14,15,16]);
export const D6_SCALE = Object.freeze([1,1,1,1,2,2,2,3,3,4,5,6,7,8,10,12,14,17,21,25,30,36,43,52]);
export const INITIAL_BANK = 500;

export function d6Proposal(previous, mode, step) {
  if (previous === undefined) return null;
  const wheel = wheelOrder[mode];
  const index = wheel.indexOf(previous);
  const unit = D6_SCALE[step-1];
  if (index < 0 || !unit) throw new Error('Referencia o paso D6 inválido');
  return {
    family:'D6', id:'D6', k:6, step, unit, exposure:6*unit,
    nums:D6_OFFSETS.map(offset => wheel[(index+offset)%wheel.length]),
  };
}

export function stakesFor(dozen, d6) {
  const stakes = Object.create(null);
  for (const [family, bet] of [['dozen',dozen],['d6',d6]]) {
    if (!bet) continue;
    for (const pocket of bet.nums) {
      const entry = stakes[pocket] ??= {dozen:0,d6:0,total:0};
      entry[family] += bet.unit;
      entry.total += bet.unit;
    }
  }
  return stakes;
}

function ledger() {
  return {net:0, exposure:0, bets:0, hits:0, exhaustions:0,
    peak:0, minimum:0, maxDrawdown:0, capitalRequired:0};
}
function update(a, cost, delta, hit, exhausted) {
  a.capitalRequired = Math.max(a.capitalRequired,cost-a.net);
  a.net += delta;
  a.exposure += cost;
  a.bets += Number(cost>0);
  a.hits += Number(hit);
  a.exhaustions += Number(exhausted);
  a.peak = Math.max(a.peak,a.net);
  a.minimum = Math.min(a.minimum,a.net);
  a.maxDrawdown = Math.max(a.maxDrawdown,a.peak-a.net);
}

export function replayLab(hist, mode, {neuralActive=false, capital=null}={}) {
  const base = replayDozens(hist,mode,limits,neuralActive ? shadowDecision : undefined);
  const summaries = {dozen:ledger(),d6:ledger(),combined:ledger(),
    simultaneous:0, overlapping:0, simultaneousHits:0, maxD6Step:0};
  const rows = [];
  let step = 1;
  let stoppedAt = null;
  for (const row of base.rows) {
    const dozen = row.bets[0] ?? null;
    const d6 = d6Proposal(hist[row.spin-2],mode,step);
    const stakes = stakesFor(dozen,d6);
    const exposure = (dozen?.exposure ?? 0)+(d6?.exposure ?? 0);
    const available = capital === null ? null : capital+summaries.combined.net;
    if (available !== null && stoppedAt === null && exposure>available) {
      stoppedAt = {spin:row.spin, available, exposure, shortfall:exposure-available};
    }
    const executed = stoppedAt === null;
    const hitDozen = executed && !!dozen && row.delta>0;
    const hitD6 = executed && !!d6 && d6.nums.includes(row.actual);
    const exhaustedDozen = executed && row.closed.some(item=>item.outcome==='Venció');
    const exhaustedD6 = executed && !!d6 && !hitD6 && step===D6_SCALE.length;
    const deltaDozen = executed ? row.delta : 0;
    const deltaD6 = executed && d6 ? (hitD6 ? 30*d6.unit : -d6.exposure) : 0;
    if (executed) {
      update(summaries.dozen,dozen?.exposure??0,deltaDozen,hitDozen,exhaustedDozen);
      update(summaries.d6,d6?.exposure??0,deltaD6,hitD6,exhaustedD6);
      update(summaries.combined,exposure,deltaDozen+deltaD6,hitDozen||hitD6,Number(exhaustedDozen)+Number(exhaustedD6));
      summaries.simultaneous += Number(!!dozen && !!d6);
      summaries.overlapping += Number(Object.values(stakes).some(s=>s.dozen>0 && s.d6>0));
      summaries.simultaneousHits += Number(hitDozen && hitD6);
      if (d6) {
        summaries.maxD6Step = Math.max(summaries.maxD6Step,step);
        step = hitD6 || exhaustedD6 ? 1 : step+1;
      }
    }
    rows.push({spin:row.spin,actual:row.actual,proposals:{dozen,d6},stakes,
      exposure:{dozen:dozen?.exposure??0,d6:d6?.exposure??0,total:exposure,executed:executed?exposure:0},
      executed, reason:executed?null:'caja_insuficiente_experimento_detenido',
      hits:{dozen:hitDozen,d6:hitD6,both:hitDozen&&hitD6},
      exhausted:{dozen:exhaustedDozen,d6:exhaustedD6},
      delta:{dozen:deltaDozen,d6:deltaD6,combined:deltaDozen+deltaD6},
      balances:{dozen:summaries.dozen.net,d6:summaries.d6.net,combined:summaries.combined.net},
      photo:row.photo??null});
  }
  const dozen = base.bets[0]??null;
  const d6 = d6Proposal(hist.at(-1),mode,step);
  const lastExecuted=rows.findLast(row=>row.executed);
  const pending = {
    spin:hist.length+1,proposals:{dozen,d6},stakes:stakesFor(dozen,d6),
    series:{dozen:stoppedAt ? Boolean(lastExecuted?.proposals.dozen && !lastExecuted.hits.dozen &&
      !lastExecuted.exhausted.dozen) : Boolean(dozen&&dozen.step>1),d6:step>1},
  };
  return {base,rows,summaries,pending,stoppedAt};
}

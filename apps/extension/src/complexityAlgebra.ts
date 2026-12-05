// A small algebra for products of independent bounds and sums of sequential work.
// Symbols denote nonnegative input sizes; all dominance claims assume sizes >= 1.
export type Term = { powers: Record<string, number>; logs: Record<string, number> };
export type Cost = Term[];

export const constant = (): Cost => [{ powers: {}, logs: {} }];
export const variable = (name: string): Cost => [{ powers: { [name]: 1 }, logs: {} }];
export const logarithm = (name: string): Cost => [{ powers: {}, logs: { [name]: 1 } }];

function key(term: Term) { return JSON.stringify([Object.entries(term.powers).sort(), Object.entries(term.logs).sort()]); }
function dominates(a: Term, b: Term): boolean {
  const names = new Set([...Object.keys(a.powers), ...Object.keys(a.logs), ...Object.keys(b.powers), ...Object.keys(b.logs)]);
  let strictly = false;
  for (const name of names) {
    const ap = a.powers[name] ?? 0; const bp = b.powers[name] ?? 0;
    if (ap < bp) return false;
    if (ap > bp) { strictly = true; continue; }
    const al = a.logs[name] ?? 0; const bl = b.logs[name] ?? 0;
    if (al < bl) return false;
    if (al > bl) strictly = true;
  }
  return strictly;
}

export function simplify(cost: Cost): Cost {
  const unique = [...new Map(cost.map((term) => [key(term), term])).values()];
  return unique.filter((term, index) => !unique.some((other, otherIndex) => index !== otherIndex && dominates(other, term)));
}
export function add(...costs: Cost[]): Cost { return simplify(costs.flat()); }
export function multiply(a: Cost, b: Cost): Cost {
  return simplify(a.flatMap((left) => b.map((right) => {
    const powers = { ...left.powers }; const logs = { ...left.logs };
    for (const [name, power] of Object.entries(right.powers)) powers[name] = (powers[name] ?? 0) + power;
    for (const [name, power] of Object.entries(right.logs)) logs[name] = (logs[name] ?? 0) + power;
    return { powers, logs };
  })));
}
export function multiplyAll(costs: Cost[]): Cost { return costs.reduce(multiply, constant()); }

function power(n: number) { return n === 1 ? '' : n === 2 ? '²' : n === 3 ? '³' : `^${n}`; }
function renderTerm(term: Term): string {
  const order = (name: string) => ['n', 'm', 'k', 'p', 'q'].indexOf(name) < 0 ? 100 : ['n', 'm', 'k', 'p', 'q'].indexOf(name);
  const vars = Object.entries(term.powers).sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b)).map(([name, degree]) => `${name}${power(degree)}`);
  const logs = Object.entries(term.logs).map(([name, degree]) => `log ${name}${power(degree)}`);
  if (!vars.length && !logs.length) return '1';
  if (vars.length === 1 && logs.length === 1 && Object.keys(term.logs)[0] === Object.keys(term.powers)[0]) return `${vars[0]} ${logs[0]}`;
  return [...vars, ...logs].join(' * ');
}
export function format(cost: Cost): string { return `O(${simplify(cost).map(renderTerm).join(' + ') || '1'})`; }

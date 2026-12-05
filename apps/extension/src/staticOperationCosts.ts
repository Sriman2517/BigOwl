import { constant, logarithm, variable, type Cost } from './complexityAlgebra';
import type { ContainerSymbol, ContainerKind } from './staticSymbols';

export type OperationCost = {
  expected: Cost;
  worst: Cost;
  basis: 'deterministic' | 'expected' | 'amortized';
  grows: boolean;
  assumption?: string;
};
type Rule = 'constant' | 'hash' | 'ordered' | 'heap' | 'append';
const operationRegistry: Record<ContainerKind, Partial<Record<string, Rule>>> = {
  vector: { size: 'constant', empty: 'constant', begin: 'constant', end: 'constant', front: 'constant', back: 'constant', at: 'constant', 'operator[]': 'constant', push_back: 'append', emplace_back: 'append', pop_back: 'constant' },
  unordered_map: { size: 'constant', empty: 'constant', begin: 'constant', end: 'constant', find: 'hash', count: 'hash', contains: 'hash', insert: 'hash', emplace: 'hash', erase: 'hash', 'operator[]': 'hash' },
  unordered_set: { size: 'constant', empty: 'constant', begin: 'constant', end: 'constant', find: 'hash', count: 'hash', contains: 'hash', insert: 'hash', emplace: 'hash', erase: 'hash' },
  map: { size: 'constant', empty: 'constant', begin: 'constant', end: 'constant', find: 'ordered', count: 'ordered', contains: 'ordered', insert: 'ordered', emplace: 'ordered', erase: 'ordered', 'operator[]': 'ordered' },
  set: { size: 'constant', empty: 'constant', begin: 'constant', end: 'constant', find: 'ordered', count: 'ordered', contains: 'ordered', insert: 'ordered', emplace: 'ordered', erase: 'ordered' },
  stack: { size: 'constant', empty: 'constant', top: 'constant', push: 'constant', emplace: 'constant', pop: 'constant' },
  queue: { size: 'constant', empty: 'constant', front: 'constant', back: 'constant', push: 'constant', emplace: 'constant', pop: 'constant' },
  deque: { size: 'constant', empty: 'constant', front: 'constant', back: 'constant', at: 'constant', 'operator[]': 'constant', push_back: 'constant', push_front: 'constant', emplace_back: 'constant', emplace_front: 'constant', pop_back: 'constant', pop_front: 'constant' },
  priority_queue: { size: 'constant', empty: 'constant', top: 'constant', push: 'heap', emplace: 'heap', pop: 'heap' },
  string: { size: 'constant', length: 'constant', empty: 'constant', front: 'constant', back: 'constant', at: 'constant', 'operator[]': 'constant', push_back: 'append', pop_back: 'constant' },
};
const grows = new Set(['push_back', 'emplace_back', 'push_front', 'emplace_front', 'push', 'emplace', 'insert', 'operator[]']);
const keyOperations = new Set(['find', 'count', 'contains', 'insert', 'emplace', 'erase', 'operator[]']);

export function operationCost(container: ContainerSymbol, method: string, growthBound?: Cost): OperationCost | undefined {
  const rule = operationRegistry[container.kind][method];
  if (!rule) return undefined;
  const inserting = grows.has(method);
  if (!container.standardComparator && ['hash', 'ordered', 'heap'].includes(rule)) return undefined;
  if ((rule === 'hash' || rule === 'ordered') && keyOperations.has(method) && !container.constantKey) return undefined;
  if (inserting && !container.constantElement) return undefined;
  const size = growthBound ?? variable(container.sizeSymbol);
  const growthVariable = growthBound?.length === 1 && Object.keys(growthBound[0]!.logs).length === 0 && Object.values(growthBound[0]!.powers).every((power) => power === 1) && Object.keys(growthBound[0]!.powers).length === 1 ? Object.keys(growthBound[0]!.powers)[0] : undefined;
  const logSize = logarithm(growthVariable ?? container.sizeSymbol);
  const result = (expected: Cost, worst: Cost, basis: OperationCost['basis'], assumption?: string): OperationCost => ({ expected, worst, basis, grows: inserting, assumption });
  if (rule === 'constant') return result(constant(), constant(), 'deterministic');
  if (rule === 'hash') return result(constant(), size, 'expected', 'Fixed-size key hashing/equality is assumed; collisions can make one operation linear in container size.');
  if (rule === 'ordered') return result(logSize, logSize, 'deterministic', 'Key comparison is constant time; container size may be zero, interpreted as log(size + 1).');
  if (rule === 'heap') return result(logSize, logSize, 'deterministic', 'Element comparison is constant time; interpreted as log(size + 1).');
  return result(constant(), constant(), 'amortized', 'Append is amortized constant time over a sequence; an individual reallocation may copy existing elements.');
}

export function operationMayGrow(kind: ContainerKind, method: string): boolean {
  return operationRegistry[kind][method] !== undefined && grows.has(method);
}

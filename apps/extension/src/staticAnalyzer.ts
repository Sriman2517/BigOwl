import type { StaticFacts } from '@bigowl/contracts';
import type { Parser, Node as SyntaxNode } from 'web-tree-sitter';
import { add, constant, format, logarithm, multiply, variable, type Cost } from './complexityAlgebra';
import { CppSymbols, type ContainerSymbol } from './staticSymbols';
import { operationCost, operationMayGrow } from './staticOperationCosts';

type Bound = { cost: Cost; symbol?: string; explanation: string };
type Work = { expected: Cost; worst: Cost; unknown: boolean; probabilistic: boolean; amortized: boolean };
const unit = (): Work => ({ expected: constant(), worst: constant(), unknown: false, probabilistic: false, amortized: false });
const sum = (a: Work, b: Work): Work => ({ expected: add(a.expected, b.expected), worst: add(a.worst, b.worst), unknown: a.unknown || b.unknown, probabilistic: a.probabilistic || b.probabilistic, amortized: a.amortized || b.amortized });
const scale = (a: Work, bound: Cost): Work => ({ ...a, expected: multiply(a.expected, bound), worst: multiply(a.worst, bound) });
const clean = (value: string) => value.replace(/\s+/g, '').replace(/^std::/, '');
const children = (node: SyntaxNode) => node.namedChildren.filter((child): child is SyntaxNode => child !== null);
const descendant = (node: SyntaxNode, type: string): SyntaxNode | undefined => {
  const queue = [...children(node)];
  while (queue.length) { const current = queue.shift()!; if (current.type === type) return current; queue.push(...children(current)); }
  return undefined;
};
const line = (node: SyntaxNode) => ({ startLine: node.startPosition.row + 1, endLine: node.endPosition.row + 1 });

export function analyzeCpp(source: string, parser: Parser): StaticFacts {
  const tree = parser.parse(source);
  if (!tree) throw new Error('Tree-sitter did not return a syntax tree');
  const symbols = new CppSymbols(tree.rootNode);
  const observations: NonNullable<StaticFacts['observations']> = [];
  const observedOperations = new Set<string>();
  const assumptions = new Set<string>();
  const unknownReasons = new Set<string>();
  const unknownSpace = new Set<string>();
  const growth = new Map<ContainerSymbol, Cost>();
  const constructorCosts = new Map<number, Cost>();
  const indexedVectors = new Set<string>();
  let unsupportedGrowth = false;
  let hasSort = false;
  let hasRecursion = false;
  let recursiveFunction: SyntaxNode | undefined;
  let recursionStack: Cost | undefined;
  let iterationDepth = 0;
  const observe = (message: string, node: SyntaxNode) => observations.push({ message, range: line(node) });
  const observeOperation = (key: string, message: string, node: SyntaxNode) => {
    if (!observedOperations.has(key)) { observedOperations.add(key); observe(message, node); }
  };
  const boundValue = (value: string, node: SyntaxNode): Bound | undefined => {
    const text = clean(value);
    if (/^\d+$/.test(text)) return { cost: constant(), explanation: 'constant bound' };
    const symbol = symbols.resolveSize(text, node);
    return symbol ? { cost: variable(symbol), symbol, explanation: `${symbol} iterations` } : undefined;
  };
  const scanConstructors = (node: SyntaxNode, depth = 0): void => {
    if (depth > 160) { unknownReasons.add('AST nesting exceeds the supported traversal limit'); return; }
    if (node.type === 'declaration') {
      const container = symbols.containers.find((item) => item.local && item.name === node.childForFieldName('declarator')?.text.match(/^([A-Za-z_]\w*)/)?.[1] && symbols.resolveContainer(item.name, node) === item);
      if (container) {
        const initializer = new RegExp(`\\b${container.name}\\s*\\(\\s*([^,)]+)\\s*\\)`).exec(node.text);
        if (initializer && container.kind === 'vector') {
          const bound = boundValue(initializer[1]!, node);
          if (bound) { growth.set(container, bound.cost); constructorCosts.set(node.startIndex, bound.cost); }
          else { unknownReasons.add('Vector constructor size is unsupported'); unknownSpace.add('Vector constructor size is unsupported'); }
        } else if (new RegExp(`\\b${container.name}\\s*(?:\\(|=)`).test(node.text)) {
          unknownReasons.add('Container copy or initializer cost is unsupported');
          unknownSpace.add('Container copy or initializer size is unsupported');
        }
      }
    }
    for (const child of children(node)) scanConstructors(child, depth + 1);
  };
  scanConstructors(tree.rootNode);

  const loopBound = (node: SyntaxNode): Bound | undefined => {
    const init = clean(node.childForFieldName('initializer')?.text ?? '').replace(/;$/, '').replace(/^(?:unsigned)?(?:int|long|size_t)/, '');
    const condition = clean(node.childForFieldName('condition')?.text ?? '');
    const update = clean(node.childForFieldName('update')?.text ?? '');
    const body = node.childForFieldName('body');
    const start = /(?:^|[=])([A-Za-z_]\w*)=(\d+|[A-Za-z_]\w*(?:\.size\(\))?)$/.exec(init);
    const cond = /^([A-Za-z_]\w*)(<=|<|>=|>)(\d+|[A-Za-z_]\w*(?:\.size\(\))?)$/.exec(condition);
    if (!start || !cond || start[1] !== cond[1]) return undefined;
    const index = start[1]!;
    const initial = start[2]!;
    const limit = cond[3]!;
    if (body && new RegExp(`\\b${index}\\s*(?:\\+\\+|--|[+*\\/-]?=)`).test(body.text)) return undefined;
    if (body && !/^\d+$/.test(limit) && new RegExp(`\\b${limit.replace(/\.size\(\)/, '')}\\s*(?:\\+\\+|--|[+*\\/-]?=)(?!\\s*0\\b)`).test(body.text)) return undefined;
    if (body && limit.includes('.size()') && new RegExp(`\\b${limit.split('.')[0]}\\s*\\.\\s*(?:push_back|emplace_back|insert|emplace|erase|clear)\\s*\\(`).test(body.text)) return undefined;
    const forward = cond[2] === '<' || cond[2] === '<=';
    const plus = update === `${index}++` || update === `++${index}` || new RegExp(`^${index}\\+=(\\d+)$`).test(update) || new RegExp(`^${index}=${index}\\+(\\d+)$`).test(update);
    const minus = update === `${index}--` || update === `--${index}` || new RegExp(`^${index}-=(\\d+)$`).test(update) || new RegExp(`^${index}=${index}-(\\d+)$`).test(update);
    const factorUp = new RegExp(`^${index}\\*=(\\d+)$`).exec(update) ?? new RegExp(`^${index}=${index}\\*(\\d+)$`).exec(update);
    const factorDown = new RegExp(`^${index}/=(\\d+)$`).exec(update) ?? new RegExp(`^${index}=${index}/(\\d+)$`).exec(update);
    const b = forward ? boundValue(limit, node) : boundValue(initial, node);
    if (!b) return undefined;
    if (forward && plus && /^\d+$/.test(initial) && Number(initial) >= 0 && !/\+=[0]|\+0$/.test(update)) return b;
    if (!forward && minus && /^\d+$/.test(limit) && Number(limit) >= 0 && !/-=[0]|-0$/.test(update)) return b;
    if (forward && factorUp && Number(factorUp[1]!) >= 2 && /^\d+$/.test(initial) && Number(initial) >= 1 && b.symbol) return { cost: logarithm(b.symbol), symbol: b.symbol, explanation: `logarithmic growth in ${b.symbol}` };
    if (!forward && factorDown && Number(factorDown[1]!) >= 2 && /^\d+$/.test(limit) && Number(limit) >= 1 && b.symbol) return { cost: logarithm(b.symbol), symbol: b.symbol, explanation: `logarithmic decay in ${b.symbol}` };
    return undefined;
  };

  // Record growth before costing hash operations, so lookup can occur before insertion in source order.
  const findGrowth = (node: SyntaxNode, bounds: Cost, depth = 0, bounded = true) => {
    if (depth > 160) { unknownReasons.add('AST nesting exceeds the supported traversal limit'); return; }
    if (node.type === 'for_statement') {
      const bound = loopBound(node);
      if (bound) bounds = multiply(bounds, bound.cost);
      else bounded = false;
    }
    if (node.type === 'while_statement' || node.type === 'do_statement') bounded = false;
    let growing: ContainerSymbol | undefined;
    if (node.type === 'assignment_expression' || node.type === 'update_expression') {
      const owner = /^(?:this->)?([A-Za-z_]\w*)\s*\[/.exec(node.text)?.[1];
      const container = owner ? symbols.resolveContainer(owner, node) : undefined;
      if (container && ['unordered_map', 'map'].includes(container.kind)) growing = container;
    }
    if (node.type === 'call_expression') {
      const fn = clean(node.childForFieldName('function')?.text ?? '').replace(/^this->/, '');
      const member = /^([A-Za-z_]\w*)\.(\w+)$/.exec(fn);
      const container = member ? symbols.resolveContainer(member[1]!, node) : undefined;
      if (container && operationMayGrow(container.kind, member![2]!)) growing = container;
    }
    if (growing?.local) {
      if (!bounded) unsupportedGrowth = true;
      else growth.set(growing, add(growth.get(growing) ?? constant(), bounds));
    }
    for (const child of children(node)) findGrowth(child, bounds, depth + 1, bounded);
  };
  findGrowth(tree.rootNode, constant());
  const growthOf = (container: ContainerSymbol): Cost | undefined => growth.get(container) ?? (container.local ? constant() : undefined);

  const callCost = (node: SyntaxNode): Work => {
    const fn = clean(node.childForFieldName('function')?.text ?? '');
    const args = clean(node.childForFieldName('arguments')?.text ?? '');
    const sort = /^(?:std::)?sort$/.test(fn);
    if (sort) {
      const pair = /^\(([A-Za-z_]\w*)\.begin\(\),\1\.end\(\)\)$/.exec(args);
      const container = pair && symbols.resolveContainer(pair[1]!, node);
      if (!container || !['vector', 'deque'].includes(container.kind) || !container.constantElement) {
        unknownReasons.add('Sorting range or element comparison cost is unsupported');
        unknownSpace.add('Sorting auxiliary storage is implementation-dependent');
        return unit();
      }
      hasSort = true;
      const symbol = container.sizeSymbol;
      assumptions.add(`${symbol} = ${pair![1]}.size() for the sorted range`);
      assumptions.add('Sorting comparator costs O(1); auxiliary storage depends on the implementation');
      observe(`sort over ${symbol} elements; O(${symbol} log ${symbol}) comparisons`, node);
      const cost = multiply(variable(symbol), logarithm(symbol));
      return { ...unit(), expected: cost, worst: cost };
    }
    const member = /^([A-Za-z_]\w*)\.(\w+)$/.exec(fn.replace(/^this->/, ''));
    if (member) {
      const container = symbols.resolveContainer(member[1]!, node);
      if (!container) { unknownReasons.add(`Unknown member operation ${member[2]}`); unknownSpace.add('Unresolved member call may allocate'); return unit(); }
      const method = member[2]!;
      const rule = operationCost(container, method, growthOf(container));
      if (rule) {
        if (rule.assumption) assumptions.add(rule.assumption);
        if (rule.basis !== 'deterministic' || format(rule.expected) !== 'O(1)') observeOperation(`${container.kind}.${method}`, `${container.kind} ${method}: ${rule.basis} ${format(rule.expected)} per operation`, node);
        return { expected: rule.expected, worst: rule.worst, unknown: false, probabilistic: rule.basis === 'expected', amortized: rule.basis === 'amortized' };
      }
      unknownReasons.add(`Unsupported ${container.kind} operation ${method} or nonconstant key/element cost`);
      unknownSpace.add('Unsupported container operation may allocate');
      return unit();
    }
    if (/^(?:std::)?(min|max|abs|swap|move)$/.test(fn)) return unit();
    unknownReasons.add(`Unknown call ${fn || node.text.slice(0, 24)}`);
    unknownSpace.add('Unknown call may allocate or recurse');
    return unit();
  };

  const whileBound = (node: SyntaxNode): Bound | undefined => {
    const condition = clean(node.childForFieldName('condition')?.text ?? '').replace(/^\(|\)$/g, '');
    const match = /^([A-Za-z_]\w*)(<=|<)([A-Za-z_]\w*)$/.exec(condition);
    if (!match) return undefined;
    const left = match[1]!; const right = match[3]!;
    const prefix = clean(source.slice(0, node.startIndex));
    if (!new RegExp(`(?:int|long|size_t)${left}=0;`).test(prefix)) return undefined;
    const rightInit = new RegExp(`(?:int|long|size_t)${right}=(?:\\(int\\))?([A-Za-z_]\\w*(?:\\.size\\(\\))?)-1;`).exec(prefix);
    const symbol = rightInit && symbols.resolveSize(rightInit[1]!, node);
    if (!symbol) return undefined;
    const rawBody = node.childForFieldName('body')?.text ?? '';
    const body = clean(rawBody);
    if (!/if\(/.test(body) || !/else/.test(body)) return undefined;
    if (/continue|goto/.test(body)) return undefined;
    const midpoint = new RegExp(`(?:int|auto)mid=${left}\\+\\(${right}-${left}\\)/2;`).test(body);
    const halves = new RegExp(`if\\([^()]+\\)\\{?${left}=mid\\+1;\\}?else\\{?${right}=mid-1;`).test(body);
    const increments = new RegExp(`if\\([^()]+\\)\\{?(?:${left}\\+\\+|\\+\\+${left});\\}?else`).test(body);
    const decrements = new RegExp(`else\\{?(?:${right}--|--${right});`).test(body);
    const leftWrites = [...rawBody.matchAll(new RegExp(`\\b${left}\\s*(?:=|\\+\\+|--|[+*/-]=)`, 'g'))].length;
    const rightWrites = [...rawBody.matchAll(new RegExp(`\\b${right}\\s*(?:=|\\+\\+|--|[+*/-]=)`, 'g'))].length;
    if (midpoint && halves && leftWrites === 1 && rightWrites === 1) {
      assumptions.add('Binary-search bounds are initialized to the full range and both branches reduce the interval by about half');
      return { cost: logarithm(symbol), symbol, explanation: `binary search over ${symbol} elements` };
    }
    if (increments && decrements && match[2] === '<' && leftWrites === 1 && rightWrites === 1) {
      assumptions.add('Each two-pointer iteration advances one endpoint; pointers stay inside the initial range');
      return { cost: variable(symbol), symbol, explanation: `bounded two-pointer scan over ${symbol} elements` };
    }
    return undefined;
  };

  const visit = (node: SyntaxNode, functionName = '', functionNode?: SyntaxNode, depth = 0, outerLoop?: { index: string; symbol?: string }): Work => {
    if (depth > 160) { unknownReasons.add('AST nesting exceeds the supported traversal limit'); return unit(); }
    const constructor = node.type === 'declaration' ? constructorCosts.get(node.startIndex) : undefined;
    if (constructor) { observe('vector allocation and initialization', node); return { ...unit(), expected: constructor, worst: constructor }; }
    if (node.type === 'new_expression') unknownSpace.add('Dynamic allocation has no supported bound');
    if (node.type === 'function_definition') {
      functionNode = node;
      const declarator = node.childForFieldName('declarator')?.text ?? '';
      functionName = declarator.match(/([A-Za-z_]\w*)\s*\(/)?.[1] ?? '';
    }
    if (node.type === 'for_statement') {
      const bound = loopBound(node);
      if (!bound) { unknownReasons.add('Loop initialization, bound, update, or termination is unsupported'); unknownSpace.add('Unsupported loop body may allocate'); observe('unsupported loop bound or update', node); return unit(); }
      iterationDepth++;
      observe(bound.explanation.includes('iterations') ? `linear loop: ${bound.explanation}` : `${bound.explanation} loop`, node);
      assumptions.add('Loop bound is stable during iteration and arithmetic does not overflow');
      if (bound.symbol) assumptions.add(`${bound.symbol} is nonnegative; logarithmic decay requires a positive starting value`);
      const body = node.childForFieldName('body');
      const index = clean(node.childForFieldName('condition')?.text ?? '').match(/^([A-Za-z_]\w*)(?:<|<=)/)?.[1];
      const work = body ? visit(body, functionName, functionNode, depth + 1, index ? { index, symbol: bound.symbol } : undefined) : unit();
      iterationDepth--;
      return scale(work, bound.cost);
    }
    if (node.type === 'while_statement') {
      const bound = whileBound(node);
      if (!bound && outerLoop) {
        const condition = clean(node.childForFieldName('condition')?.text ?? '').replace(/^\(|\)$/g, '');
        const left = new RegExp(`^([A-Za-z_]\\w*)<${outerLoop.index}(?:&&.+)?$`).exec(condition)?.[1];
        const rawBody = node.childForFieldName('body')?.text ?? '';
        const bodyText = clean(rawBody);
        const prefix = clean(source.slice(0, node.startIndex));
        const leftWrites = left ? [...rawBody.matchAll(new RegExp(`\\b${left}\\s*(?:=|\\+\\+|--|[+*/-]=)`, 'g'))].length : 0;
        if (left && outerLoop.symbol && new RegExp(`(?:int|long|size_t)${left}=0;`).test(prefix) && new RegExp(`(?:${left}\\+\\+|\\+\\+${left});\\}$`).test(bodyText) && leftWrites === 1 && !/continue|goto/.test(bodyText) && !new RegExp(`\\b${outerLoop.index}(?:\\+\\+|--|[+*\\/-]?=)`).test(bodyText)) {
          observe('monotone sliding-window left pointer; total advances bounded by the outer range', node);
          assumptions.add('Left pointer starts at zero and advances at most once per input position across the whole outer loop');
          const body = node.childForFieldName('body');
          const work = body ? visit(body, functionName, functionNode, depth + 1, outerLoop) : unit();
          return { ...work, amortized: true };
        }
      }
      if (!bound) { unknownReasons.add('Data-dependent while loop has no supported bound'); unknownSpace.add('Unsupported while body may allocate'); observe('unsupported while loop', node); return unit(); }
      observe(bound.explanation, node);
      const body = node.childForFieldName('body');
      return scale(body ? visit(body, functionName, functionNode, depth + 1) : unit(), bound.cost);
    }
    if (node.type === 'do_statement') { unknownReasons.add('Do-while loop has no supported bound'); observe('unsupported do-while loop', node); return unit(); }
    if (node.type === 'call_expression') {
      const fn = clean(node.childForFieldName('function')?.text ?? '');
      if (functionName && fn === functionName) {
        hasRecursion = true;
        recursiveFunction = functionNode;
        observe('direct recursion', node);
        return unit();
      }
      // Do not charge begin/end/size calls twice inside a recognized sort.
      if (/^(?:std::)?sort$/.test(fn)) return callCost(node);
      let result = callCost(node);
      const args = node.childForFieldName('arguments');
      if (args) for (const child of children(args)) result = sum(result, visit(child, functionName, functionNode, depth + 1, outerLoop));
      return result;
    }
    if (node.type === 'subscript_expression') {
      const owner = /^(?:this->)?([A-Za-z_]\w*)\s*\[/.exec(node.text)?.[1];
      const container = owner ? symbols.resolveContainer(owner, node) : undefined;
      if (container) {
        const rule = operationCost(container, 'operator[]', growthOf(container));
        if (!rule) { unknownReasons.add(`Unsupported ${container.kind} indexing or nonconstant key cost`); unknownSpace.add('Indexed element cost is unresolved'); return unit(); }
        if (rule.assumption) assumptions.add(rule.assumption);
        if (owner && !indexedVectors.has(owner)) { indexedVectors.add(owner); observe(`${container.kind} ${owner} indexing: ${rule.basis} ${format(rule.expected)} per operation`, node); }
        let result: Work = { expected: rule.expected, worst: rule.worst, unknown: false, probabilistic: rule.basis === 'expected', amortized: rule.basis === 'amortized' };
        for (const child of children(node)) if (child.text !== owner) result = sum(result, visit(child, functionName, functionNode, depth + 1, outerLoop));
        return result;
      }
      unknownReasons.add('Indexing an unresolved container'); unknownSpace.add('Unresolved container indexing may allocate');
    }
    let work = unit();
    for (const child of children(node)) work = sum(work, visit(child, functionName, functionNode, depth + 1, outerLoop));
    return work;
  };
  let work = visit(tree.rootNode);
  // Simple single-branch decreasing recursion with an explicit base return.
  if (hasRecursion) {
    const functionNode = recursiveFunction;
    const name = functionNode?.childForFieldName('declarator')?.text.match(/([A-Za-z_]\w*)\s*\(/)?.[1];
    const body = functionNode?.childForFieldName('body')?.text ?? '';
    const parameter = functionNode && descendant(functionNode.childForFieldName('declarator') ?? functionNode, 'parameter_declaration');
    const parameterName = parameter?.childForFieldName('declarator')?.text.match(/([A-Za-z_]\w*)\s*$/)?.[1];
    const calls = name ? [...body.matchAll(new RegExp(`\\b${name}\\s*\\(`, 'g'))] : [];
    const base = parameterName && new RegExp(`if\\s*\\(\\s*${parameterName}\\s*(?:<=\\s*1|==\\s*0)\\s*\\)\\s*(?:\\{\\s*)?return\\b`).test(body);
    const decrement = name && parameterName && new RegExp(`\\b${name}\\s*\\(\\s*${parameterName}\\s*-\\s*1\\s*\\)`).test(body);
    const symbol = parameterName && functionNode ? symbols.resolveSize(parameterName, functionNode) : undefined;
    if (name && calls.length === 1 && base && decrement && symbol && !unknownReasons.size && !iterationDepth) {
      work = { ...unit(), expected: variable(symbol), worst: variable(symbol) };
      recursionStack = variable(symbol);
      assumptions.add(`${symbol} is nonnegative; each call reduces it by one and reaches the base case; per-call work is constant`);
      observe('one decreasing recursive call per level with a base case', functionNode!);
    } else { unknownReasons.add('Recurrence or base case is unsupported'); unknownSpace.add('Recursive stack depth is unsupported'); }
  }
  if (tree.rootNode.hasError) unknownReasons.add('C++ syntax contains parse errors');
  const spaceCosts = [...growth.values()];
  if (recursionStack) spaceCosts.push(recursionStack);
  if (unsupportedGrowth) unknownSpace.add('Container insertion occurs under an unsupported loop bound');
  const auxiliarySpace = hasSort || unknownSpace.size ? 'Unknown' : format(spaceCosts.length ? add(...spaceCosts) : constant());
  const confidence = unknownReasons.size ? 'unknown' : 'supported';
  const time = unknownReasons.size ? 'Unknown' : `${format(work.expected)}${work.probabilistic ? ' expected' : work.amortized ? ' amortized' : ''}`;
  const worstCaseTime = !unknownReasons.size && work.probabilistic ? format(work.worst) : undefined;
  if (unknownReasons.size) for (const reason of unknownReasons) assumptions.add(`Unknown time: ${reason}`);
  if (hasSort) assumptions.add('Auxiliary sort space is implementation-dependent');
  return {
    schemaVersion: 1, analyzerVersion: 'cpp-tree-sitter-2.2', language: 'cpp', observations,
    parseErrors: tree.rootNode.hasError, time, worstCaseTime, auxiliarySpace,
    spaceConfidence: hasSort || unknownSpace.size ? 'unknown' : 'supported', confidence,
    variables: [...symbols.variables].map(([symbol, meaning]) => ({ symbol, meaning })),
    derivation: unknownReasons.size ? [...unknownReasons].join('; ') : `AST rules: ${observations.map((item) => item.message).join('; ') || 'constant supported work'}. Sequential work is added; independent nested bounds are multiplied.`,
    assumptions: [...assumptions],
  };
}

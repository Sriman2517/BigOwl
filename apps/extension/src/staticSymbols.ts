import type { Node as SyntaxNode } from 'web-tree-sitter';

export type ContainerKind = 'vector' | 'unordered_map' | 'unordered_set' | 'map' | 'set' | 'stack' | 'queue' | 'deque' | 'priority_queue' | 'string';
export type ContainerSymbol = {
  name: string;
  kind: ContainerKind;
  sizeSymbol: string;
  local: boolean;
  constantKey: boolean;
  constantElement: boolean;
  standardComparator: boolean;
};
type Binding<T> = { value: T; declaredAt: number };
type Scope = {
  start: number;
  end: number;
  parent?: Scope;
  containers: Map<string, Binding<ContainerSymbol>>;
  sizes: Map<string, Binding<string>>;
  blocked: Map<string, number>;
  writes: Map<string, number[]>;
};

const kinds = /\b(?:std::)?(priority_queue|unordered_map|unordered_set|vector|deque|stack|queue|map|set|string)\b/;
const primitive = /^(?:unsigned(?:int|long|char)?|int|long|longlong|size_t|char|bool|float|double|short)$/;
const compact = (value: string) => value.replace(/\s+/g, '').replace(/^std::/, '');
const named = (node: SyntaxNode) => node.namedChildren.filter((child): child is SyntaxNode => child !== null);
const typeArgs = (text: string, kind: string): string[] => {
  const start = text.indexOf('<', text.indexOf(kind) + kind.length);
  if (start < 0) return [];
  const args: string[] = []; let depth = 0; let current = '';
  for (let i = start + 1; i < text.length; i++) {
    const char = text[i];
    if (char === '<') depth++;
    if (char === '>') { if (depth === 0) { args.push(current); break; } depth--; }
    if (char === ',' && depth === 0) { args.push(current); current = ''; } else current += char;
  }
  return args.map(compact);
};

export class CppSymbols {
  private readonly root: Scope;
  private readonly scopes: Scope[];
  private nextSize = 0;
  private nextField = 0;
  readonly variables = new Map<string, string>();
  readonly containers: ContainerSymbol[] = [];
  private readonly reserved = new Set<string>();

  constructor(root: SyntaxNode) {
    this.root = { start: root.startIndex, end: root.endIndex, containers: new Map(), sizes: new Map(), blocked: new Map(), writes: new Map() };
    this.scopes = [this.root];
    this.reserveParameters(root);
    this.collectContainers(root, this.root);
    this.collectAliases(root);
  }

  private reserveParameters(node: SyntaxNode, depth = 0): void {
    if (depth > 160) return;
    if (node.type === 'parameter_declaration' && !kinds.test(node.text)) {
      const name = node.childForFieldName('declarator')?.text.match(/([A-Za-z_]\w*)\s*$/)?.[1];
      if (name && /\b(?:int|long|size_t|short|unsigned)\b/.test(node.text)) this.reserved.add(name);
    }
    for (const child of named(node)) this.reserveParameters(child, depth + 1);
  }

  private symbol(): string {
    let candidate: string;
    do { candidate = ['n', 'm', 'k', 'p', 'q'][this.nextSize++] ?? `n${this.nextSize}`; } while (this.reserved.has(candidate));
    return candidate;
  }

  private collectContainers(node: SyntaxNode, scope: Scope, depth = 0): void {
    if (depth > 160) return;
    let current = scope;
    if (['class_specifier', 'struct_specifier', 'function_definition', 'compound_statement'].includes(node.type)) {
      current = { start: node.startIndex, end: node.endIndex, parent: scope, containers: new Map(), sizes: new Map(), blocked: new Map(), writes: new Map() };
      this.scopes.push(current);
    }
    if (['parameter_declaration', 'declaration', 'field_declaration'].includes(node.type)) {
      const kind = kinds.exec(node.text)?.[1] as ContainerKind | undefined;
      const declarator = node.childForFieldName('declarator');
      const name = declarator?.text.match(/^\s*(?:[&*]\s*)?([A-Za-z_]\w*)/)?.[1] ?? declarator?.text.match(/([A-Za-z_]\w*)\s*$/)?.[1];
      if (kind && name) {
        const args = typeArgs(node.text, kind);
        const key = kind.startsWith('unordered_') || kind === 'map' || kind === 'set' ? args[0] : undefined;
        const element = kind === 'unordered_map' || kind === 'map' ? args[1] : args[0];
        const container: ContainerSymbol = {
          name, kind, sizeSymbol: node.type === 'field_declaration' ? `h${this.nextField++}` : this.symbol(),
          local: node.type !== 'parameter_declaration',
          constantKey: key === undefined || primitive.test(key),
          constantElement: kind === 'string' || element === undefined || primitive.test(element),
          standardComparator: kind === 'unordered_map' || kind === 'map' ? args.length <= 2 : kind === 'unordered_set' || kind === 'set' ? args.length <= 1 : kind === 'priority_queue' ? args.length <= 2 : true,
        };
        current.containers.set(name, { value: container, declaredAt: node.type === 'parameter_declaration' || node.type === 'field_declaration' ? current.start : node.startIndex });
        this.containers.push(container);
        this.variables.set(container.sizeSymbol, `${name}.size()`);
      }
    }
    for (const child of named(node)) this.collectContainers(child, current, depth + 1);
  }

  private collectAliases(node: SyntaxNode, depth = 0): void {
    if (depth > 160) return;
    if (node.type === 'parameter_declaration' && !kinds.test(node.text)) {
      const name = node.childForFieldName('declarator')?.text.match(/([A-Za-z_]\w*)\s*$/)?.[1];
      if (name && this.reserved.has(name)) {
        this.scopeAt(node).sizes.set(name, { value: name, declaredAt: this.scopeAt(node).start });
        this.variables.set(name, `parameter ${name}`);
      }
    }
    if (node.type === 'declaration' && /\b(?:int|long|size_t|auto|short)\b/.test(node.text) && !kinds.test(node.text)) {
      const initializer = named(node).find((child) => child.type === 'init_declarator');
      const name = initializer?.childForFieldName('declarator')?.text ?? node.childForFieldName('declarator')?.text;
      const value = initializer?.childForFieldName('value')?.text;
      if (name && value) {
        const symbol = this.resolveSize(value, node);
        if (symbol) this.scopeAt(node).sizes.set(name, { value: symbol, declaredAt: node.startIndex });
      }
      if (name) this.scopeAt(node).blocked.set(name, node.startIndex);
    }
    if (node.type === 'assignment_expression' || node.type === 'update_expression') {
      const target = (node.childForFieldName('left')?.text ?? node.text.match(/^([A-Za-z_]\w*)\s*(?:\+\+|--)/)?.[1])?.match(/^([A-Za-z_]\w*)$/)?.[1];
      if (target) {
        const scope = this.scopeAt(node);
        scope.writes.set(target, [...(scope.writes.get(target) ?? []), node.startIndex]);
      }
    }
    for (const child of named(node)) this.collectAliases(child, depth + 1);
  }

  private scopeAt(node: SyntaxNode): Scope {
    let found = this.root;
    for (const scope of this.scopes) if (scope.start <= node.startIndex && scope.end >= node.endIndex && scope.end - scope.start <= found.end - found.start) found = scope;
    return found;
  }

  resolveContainer(name: string, node: SyntaxNode): ContainerSymbol | undefined {
    for (let scope: Scope | undefined = this.scopeAt(node); scope; scope = scope.parent) {
      const binding = scope.containers.get(name);
      if (binding && binding.declaredAt <= node.startIndex) return binding.value;
    }
    return undefined;
  }

  resolveSize(raw: string, node: SyntaxNode): string | undefined {
    const text = compact(raw).replace(/^\((.*)\)$/, '$1');
    const member = /^(?:this->)?([A-Za-z_]\w*)\.size\(\)$/.exec(text);
    if (member) return this.resolveContainer(member[1]!, node)?.sizeSymbol;
    const writes: number[] = [];
    for (let scope: Scope | undefined = this.scopeAt(node); scope; scope = scope.parent) {
      writes.push(...(scope.writes.get(text) ?? []));
      const binding = scope.sizes.get(text);
      if (binding && binding.declaredAt <= node.startIndex) return writes.some((at) => at > binding.declaredAt && at < node.startIndex) ? undefined : binding.value;
      const shadow = scope.blocked.get(text);
      if (shadow !== undefined && shadow <= node.startIndex) return undefined;
    }
    return undefined;
  }
}

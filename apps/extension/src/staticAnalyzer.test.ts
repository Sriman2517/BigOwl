import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Language, Parser } from 'web-tree-sitter';
import { analyzeCpp } from './staticAnalyzer';

let parser: Parser;
beforeAll(async () => {
  const runtime = resolve(process.cwd(), 'apps/extension/node_modules/web-tree-sitter/web-tree-sitter.wasm');
  const grammar = resolve(process.cwd(), 'apps/extension/node_modules/tree-sitter-cpp/tree-sitter-cpp.wasm');
  await Parser.init({ locateFile: () => runtime });
  parser = new Parser();
  parser.setLanguage(await Language.load(new Uint8Array(readFileSync(grammar))));
});

describe('bundled C++ Tree-sitter analysis', () => {
  it.each([
    ['two-sum alias', 'vector<int> solve(vector<int>& nums,int target){unordered_map<int,int> seen;int n=nums.size();for(int i=0;i<n;i++){int need=target-nums[i];auto it=seen.find(need);if(it!=seen.end())return {it->second,i};seen[nums[i]]=i;}return {};}', 'O(n) expected', 'O(n)'],
    ['map subscript alias', 'int count(vector<int>& nums){unordered_map<int,int> freq;int n=nums.size();for(int i=0;i<n;i++){freq[nums[i]]++;}return freq.size();}', 'O(n) expected', 'O(n)'],
    ['map find and insert alias', 'int count(vector<int>& nums){unordered_map<int,int> seen;int n=nums.size();for(int i=0;i<n;i++){if(seen.find(nums[i])==seen.end())seen.insert({nums[i],i});}return seen.size();}', 'O(n) expected', 'O(n)'],
    ['set count and insert alias', 'int count(vector<int>& nums){unordered_set<int> seen;int n=nums.size();for(int i=0;i<n;i++){if(!seen.count(nums[i]))seen.insert(nums[i]);}return seen.size();}', 'O(n) expected', 'O(n)'],
  ])('reproduces browser %s', (_name, source, time, space) => {
    const facts = analyzeCpp(source, parser);
    expect(facts.time, facts.derivation).toBe(time);
    expect(facts.auxiliarySpace).toBe(space);
  });
  it('parses a linear loop with evidence lines', () => {
    const facts = analyzeCpp('int f(int n) {\n for (int i=0; i<n; i++) { n += 0; }\n return n;\n}', parser);
    expect(facts.parseErrors).toBe(false);
    expect(facts.time).toBe('O(n)');
    expect(facts.observations).toContainEqual(expect.objectContaining({ range: { startLine: 2, endLine: 2 } }));
  });
  it('adds sequential loops with distinct bounds', () => {
    const facts = analyzeCpp('int f(int n,int m){for(int i=0;i<n;i++){} for(int j=0;j<m;j++){} return 0;}', parser);
    expect(facts.time).toBe('O(n + m)');
  });
  it('multiplies independent nested loops', () => {
    const facts = analyzeCpp('int f(int n,int m){for(int i=0;i<n;i++){for(int j=0;j<m;j++){}} return 0;}', parser);
    expect(facts.time).toBe('O(n * m)');
  });
  it('tracks three nested loops and CRLF line evidence', () => {
    const facts = analyzeCpp('int f(int n,int m,int k){\r\n// café\r\nfor(int i=0;i<n;i++){for(int j=0;j<m;j++){for(int q=0;q<k;q++){}}}\r\nreturn 0;}', parser);
    expect(facts.time).toBe('O(n * m * k)');
    expect(facts.observations.find((item) => item.message.includes('linear loop'))?.range?.startLine).toBe(3);
  });
  it('recognizes a geometric loop', () => {
    const facts = analyzeCpp('int f(int n){for(int i=1;i<n;i*=2){} return 0;}', parser);
    expect(facts.time).toBe('O(log n)');
  });
  it('recognizes a decreasing geometric loop and composes it with a linear outer loop', () => {
    const single = analyzeCpp('int f(int n){for(int i=n;i>1;i/=2){} return 0;}', parser);
    expect(single.time).toBe('O(log n)');
    expect(single.auxiliarySpace).toBe('O(1)');
    const nested = analyzeCpp('int f(int n){for(int j=0;j<n;j++){for(int i=n;i>1;i/=2){}} return 0;}', parser);
    expect(nested.time).toBe('O(n log n)');
  });
  it('names the size of the sorted container', () => {
    const facts = analyzeCpp('void f(std::vector<int>& nums){sort(nums.begin(), nums.end());}', parser);
    expect(facts.time).toBe('O(n log n)');
    expect(facts.assumptions?.join(' ')).toContain('n = nums.size()');
  });
  it('keeps scalar bounds distinct from container size symbols', () => {
    const facts = analyzeCpp('void f(vector<int>& nums,int n){sort(nums.begin(),nums.end());for(int i=0;i<n;i++){}}', parser);
    expect(facts.time).toBe('O(m log m + n)');
    expect(facts.variables).toContainEqual({ symbol: 'm', meaning: 'nums.size()' });
    expect(facts.variables).toContainEqual({ symbol: 'n', meaning: 'parameter n' });
  });
  it('bounds hash lookup and insertion with expected and worst-case costs', () => {
    const source = 'int f(vector<int>& nums,int target){unordered_map<int,int> seen; for(int i=0;i<nums.size();i++){auto it=seen.find(target-nums[i]);if(it!=seen.end())return i;seen[nums[i]]=i;}return -1;}';
    const facts = analyzeCpp(source, parser);
    expect(facts.time).toBe('O(n) expected');
    expect(facts.worstCaseTime).toBe('O(n²)');
    expect(facts.auxiliarySpace).toBe('O(n)');
  });
  it('supports linear factorial recursion with stack depth', () => {
    const facts = analyzeCpp('int factorial(int n){if(n<=1)return 1;return n*factorial(n-1);}', parser);
    expect(facts.time).toBe('O(n)');
    expect(facts.auxiliarySpace).toBe('O(n)');
  });
  it('detects recursion without inventing a recurrence', () => {
    const facts = analyzeCpp('int f(int n){ if(n==0)return 0; return f(n-1); }', parser);
    expect(facts.time).toBe('O(n)');
    expect(facts.observations.some((item) => item.message.includes('recursion'))).toBe(true);
  });
  it('recognizes standard sorting with assumptions', () => {
    const facts = analyzeCpp('void f(std::vector<int>& v){ std::sort(v.begin(), v.end()); }', parser);
    expect(facts.time).toBe('O(n log n)');
    expect(facts.assumptions?.some((item) => item.includes('comparator'))).toBe(true);
  });
  it('abstains on dependent bounds, unknown calls and parse errors', () => {
    expect(analyzeCpp('int f(int n){for(int i=0;i<n;i++){for(int j=0;j<i;j++){}}}', parser).time).toBe('Unknown');
    expect(analyzeCpp('int f(int n){mystery(n); return 0;}', parser).time).toBe('Unknown');
    const broken = analyzeCpp('int f( { for(', parser);
    expect(broken.parseErrors).toBe(true);
    expect(broken.time).toBe('Unknown');
  });
  it('handles compound additive updates and simplifies sequential dominated work', () => {
    const facts = analyzeCpp('int f(int n){for(int i=0;i<n;i+=2){} for(int j=0;j<n;j++){} return 0;}', parser);
    expect(facts.time).toBe('O(n)');
  });
  it('accounts for bounded vector allocation and append growth', () => {
    const allocation = analyzeCpp('int f(int n){vector<int> out(n);return 0;}', parser);
    expect(allocation.time).toBe('O(n)');
    expect(allocation.auxiliarySpace).toBe('O(n)');
    const append = analyzeCpp('int f(int n){vector<int> out;for(int i=0;i<n;i++){out.push_back(i);}return 0;}', parser);
    expect(append.time).toBe('O(n) amortized');
    expect(append.auxiliarySpace).toBe('O(n)');
    expect(analyzeCpp('void f(vector<int>& nums){vector<int> copy=nums;}', parser).time).toBe('Unknown');
  });
  it('rejects wrong direction, zero step, changing bounds, and unknown container types', () => {
    for (const source of [
      'int f(int n){for(int i=0;i<n;i--){} return 0;}',
      'int f(int n){for(int i=0;i<n;i+=0){} return 0;}',
      'int f(int n){for(int i=0;i<n;i++){n--;} return 0;}',
      'int f(int n){for(int i=0;i<n;i*=2){} return 0;}',
      'void f(Foo& x){sort(x.begin(),x.end());}',
      'void f(vector<string>& words){unordered_map<string,int> seen;for(int i=0;i<words.size();i++){seen[words[i]]=i;}}',
    ]) expect(analyzeCpp(source, parser).time).toBe('Unknown');
  });
  it('estimates simple binary search and bounded two pointers', () => {
    const binary = 'int f(vector<int>& nums,int target){int l=0;int r=nums.size()-1;while(l<=r){int mid=l+(r-l)/2;if(nums[mid]==target)return mid;if(nums[mid]<target)l=mid+1;else r=mid-1;}return -1;}';
    expect(analyzeCpp(binary, parser).time).toBe('O(log n)');
    const pointers = 'bool f(vector<int>& nums,int target){int l=0;int r=nums.size()-1;while(l<r){int sum=nums[l]+nums[r];if(sum==target)return true;if(sum<target)l++;else r--;}return false;}';
    expect(analyzeCpp(pointers, parser).time).toBe('O(n)');
  });
  it('abstains from unproven binary search and two-pointer progress', () => {
    const source = 'int f(vector<int>& nums){int l=0;int r=nums.size()-1;while(l<=r){int mid=l+(r-l)/2;if(nums[mid])l=mid+1;}return -1;}';
    expect(analyzeCpp(source, parser).time).toBe('Unknown');
  });
  it('does not infer arbitrary recursive branching or unknown per-call work', () => {
    expect(analyzeCpp('int f(int n){if(n<=1)return 1;return f(n-1)+f(n-2);}', parser).time).toBe('Unknown');
    expect(analyzeCpp('int f(int n){if(n<=1)return 1;mystery(n);return f(n-1);}', parser).time).toBe('Unknown');
  });
});

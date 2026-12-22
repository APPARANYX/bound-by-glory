const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const tstl = require('typescript-to-lua');

// Adapt the BRAID UMD factory, keeping the actual simulation in weapons.js.
// Fail on source drift instead of silently shipping a partly converted module.
function compile(source = fs.readFileSync(path.join(__dirname, '../../braid/weapons.js'), 'utf8')) {
  const ast = ts.createSourceFile('weapons.js', source, ts.ScriptTarget.Latest, true);
  const call = ast.statements[0]?.expression;
  const factory = call && ts.isCallExpression(call) && call.arguments[1];
  if (!factory || !ts.isFunctionExpression(factory) || ast.statements.length !== 1)
    throw Error('Unexpected weapons.js factory');
  const statements = factory.body.statements;
  const result = statements.at(-1);
  if (!ts.isReturnStatement(result) || !ts.isObjectLiteralExpression(result.expression))
    throw Error('Expected a weapons API object');
  let code =
    source.slice(statements[0].getStart(ast), result.getStart(ast)) +
    'export = ' +
    result.expression.getText(ast) +
    ';';
  function adapt(from, to) {
    if (code.split(from).length !== 2) throw Error('Check weapons adapter for ' + from);
    code = code.replace(from, to);
  }
  // Type information controls when TSTL adds the Lua array index offset.
  adapt('function issue(side,', 'function issue(side: number,');
  adapt('function sidearm(side)', 'function sidearm(side: number)');
  adapt('var STATS =', 'var STATS: Record<string,any> =');
  adapt('var s = {},', 'var s: Record<string,any> = {},');
  adapt('GROUND = {', 'GROUND: Record<string,number[]> = {');
  adapt('flights = {},', 'flights: Record<string,{range:number,xs:number[],ys:number[]}> = {},');
  adapt('dragFor(m, st)', 'dragFor(m)');
  adapt('ys = keep ?', 'ys: number[] = keep ?');
  // JS undefined > 0 throws in Lua. Lua 5.1 also lacks bit shifts.
  adapt('w.cyclic > 0', '(w.cyclic || 0) > 0');
  adapt('w.burstClimb > 0', '(w.burstClimb || 0) > 0');
  adapt('(lo + hi) >> 1', 'Math.floor((lo + hi) / 2)');
  adapt('Math.SQRT2', 'Math.sqrt(2)');
  // Keep declaration order. TSTL can hoist a ternary before an earlier
  // initializer in the same statement (e.g. bore height before stance).
  const parsed = ts.createSourceFile('module.ts', code, ts.ScriptTarget.Latest, true);
  const edits = [];
  function visit(node) {
    if (ts.isVariableDeclarationList(node)) {
      const parts = node.declarations.map((d) => d.getText(parsed));
      edits.push([node.getStart(parsed), node.end, 'let ' + parts.join('; let ')]);
    } else ts.forEachChild(node, visit);
  }
  visit(parsed);
  for (const [start, end, text] of edits.reverse()) code = code.slice(0, start) + text + code.slice(end);
  const { file, diagnostics } = tstl.transpileString(code, {
    target: ts.ScriptTarget.ES2020,
    module: ts.ModuleKind.CommonJS,
    luaTarget: tstl.LuaTarget.Lua51,
    luaLibImport: tstl.LuaLibImportKind.Inline,
    noImplicitSelf: true,
    skipLibCheck: true,
    strict: false,
    noHeader: true
  });
  const errors = diagnostics.filter((d) => d.category === ts.DiagnosticCategory.Error);
  if (errors.length || !file?.lua)
    throw Error(
      errors.map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')).join('\n') || 'No Lua output'
    );
  return file.lua;
}
module.exports = { compile };

// The same Python code inside WebAssembly (Pyodide), as a browser would have to run it.   node pyodide.mjs PYODIDE_FOLDER drip.py
import fs from 'node:fs'; import path from 'node:path';
const t0 = performance.now(), { loadPyodide } = await import(path.resolve(process.argv[2], 'pyodide.mjs')), py = await loadPyodide({ indexURL: path.resolve(process.argv[2]) + '/' });
console.log(`runtime ready after ${(performance.now() - t0).toFixed(0)} ms (from local disk)`);
py.FS.writeFile('/home/pyodide/drip.py', fs.readFileSync(process.argv[3])); py.FS.writeFile('/home/pyodide/bench.py', fs.readFileSync(new URL('./bench.py', import.meta.url)));
console.log(py.runPython('import drip, bench; bench.bench(drip, 60000, 5)'));

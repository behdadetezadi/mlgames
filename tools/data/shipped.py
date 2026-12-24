"""Reads what a game ships, by running its data file in Node."""
import json, pathlib, subprocess
ROOT = pathlib.Path(__file__).resolve().parents[2]
def shipped(file, name):
    js = "const vm=require('vm'),fs=require('fs');const w={};w.window=w;w.globalThis=w;vm.createContext(w);vm.runInContext(fs.readFileSync(process.argv[1],'utf8'),w);console.log(JSON.stringify(w[process.argv[2]],(k,v)=>typeof v==='function'&&!v.length?v():v))"
    return json.loads(subprocess.run(["node", "-e", js, str(ROOT / file), name], check=True, capture_output=True, text=True).stdout)

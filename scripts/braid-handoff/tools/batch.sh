#!/bin/sh
# Stuck (13 + 20-seed sweep) and combat audits for the working tree; summary vs .pto/st-eb and .pto/sw/base-*.
# usage: sh .pto/batch.sh [nocombat]
cd /projects/sandbox/bound-by-glory
rm -rf .pto/st; mkdir -p .pto/st .pto/ca; rm -f .pto/sw/head-*
(
  cat .pto/st.jobs
  [ "$1" = nocombat ] || { rm -rf .pto/ca; mkdir -p .pto/ca; cat .pto/ca.jobs; }
  for seed in 1 2 4 5; do for c in meeting-3 defense-7-5v5 village-7-3v3 strongpoint-7-3v3 countryside-7; do
    echo "ROOT=. SEED=$seed node .pto/stoff.js --case $c --json --report-only > .pto/sw/head-$c-$seed.json"
  done; done
) | xargs -P 7 -I{} sh -c '{}'
node -e '
const fs=require("fs");function load(d){const o={};for(const f of fs.readdirSync(d)){if(!f.endsWith(".json"))continue;const j=JSON.parse(fs.readFileSync(d+"/"+f));o[f.replace(".json","")]=(j.results||[j])[0];}return o}
const b=load(".pto/st-eb"),h=load(".pto/st");let T=[0,0,0,0],pass=0,row=[];
for(const k of Object.keys(b)){row.push(k.replace(/-\d+v\d+/,"")+" "+h[k].stuck+"/"+h[k].frozen);T[0]+=b[k].stuck;T[1]+=b[k].frozen;T[2]+=h[k].stuck;T[3]+=h[k].frozen;if(h[k].stuck<=2&&h[k].frozen===0)pass++}
console.log(row.join(" | "));
console.log("STUCK13 ebfbf5f6",T[0]+"/"+T[1],"head",T[2]+"/"+T[3],"passing",pass);
const S={head:[0,0],base:[0,0]};for(const f of fs.readdirSync(".pto/sw")){const r=JSON.parse(fs.readFileSync(".pto/sw/"+f)).results[0];const w=f.split("-")[0];S[w][0]+=r.stuck;S[w][1]+=r.frozen}console.log("SWEEP20",JSON.stringify(S));
const cats={};for(const r of Object.values(h))for(const x of r.failures){const k=x.kind+" "+x.action+"/"+x.mode;cats[k]=(cats[k]||0)+1}console.log(JSON.stringify(Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,10)));
if(fs.readdirSync(".pto/ca").length){const ca=load(".pto/ca");let k=[0,0],g=0,gk=0,ff=0,inv=0,ing=0,uar=0,cap=[0,0],win={};
for(const r of Object.values(ca)){k[0]+=r.kills.us;k[1]+=r.kills.ge;g+=r.grenades;gk+=r.grenadeKills;ff+=r.friendlyKills;for(const v of Object.values(r.invariants))inv+=v;ing+=r.grenadeSafety.postThrowIngress;uar+=r.grenadeSafety.unsafeAtRelease;cap[0]+=r.captures.us;cap[1]+=r.captures.ge;win[r.winner]=(win[r.winner]||0)+1}
console.log("COMBAT",JSON.stringify({kills:k,captures:cap,wins:win,gren:g,grenK:gk,ff,inv,ing,uar}));
for(const c of ["meeting-3","meeting-7","village-7-3v3","strongpoint-7-3v3"]){const f=ca[c].fireMovement;console.log(c.padEnd(18),"fire1s",f.us.contactMovingWithFirePct,f.ge.contactMovingWithFirePct,"covered",f.us.contactMovingCoveredPct,f.ge.contactMovingCoveredPct)}}'

import assert from 'node:assert/strict'
import {geometry,pose,flight} from '../src/features/home/nightfall/scene.mjs'
import {statSync} from 'node:fs'
const mesh=geometry()
assert.ok(mesh.length%24===0&&mesh.every(Number.isFinite))
for(let i=0;i<16;i++)assert.ok(statSync('src/assets/nightfall/frames/'+i+'.webp').size>10000)
function check(a,b){
  assert.equal(a.length,b.length)
  for(const [i,n] of a.entries())assert.ok(Math.abs(n-b[i])<1e-6)
}
for(let n=-4;n<5;n++){
 for(const dir of [-1,1]){
  const leg=flight(n,n+dir),end=leg.duration
  check(leg.sample(0),[n,0]);check(leg.sample(end),[n+dir,0])
  for(let i=0;i<240;i++){
    const [where,speed]=leg.sample(i*end/240)
    assert.ok(speed*dir>=0)
    check(pose(where,3),pose(where+4,3))
    const turn=flight(where,n,speed)
    check(turn.sample(0),[where,speed])
    check(turn.sample(turn.duration),[n,0])
  }
 }
}
console.log('Full circle, inverse motion and 4320 interrupted transitions passed')

const tour=flight(0,4,0,true)
check(tour.sample(0),[0,0]);check(tour.sample(tour.duration),[4,0])
for(let n=1;n<600;n++){
  const t=tour.duration*n/600
  const [p,speed]=tour.sample(t)
  assert.ok(speed>0&&p>0&&p<4)
  const [before]=tour.sample(t-1e-5),[after]=tour.sample(t+1e-5)
  assert.ok(Math.abs((after-before)/2e-5-speed)<1e-5)
  check(flight(p,0,speed).sample(0),[p,speed])
}
console.log("Continuous orbit and retargeting passed")

import assert from 'node:assert/strict'
import {accountView,geometry,pose,flight} from '../src/features/home/nightfall/scene.mjs'
import {statSync} from 'node:fs'
// The all-wallets and first wallet anchors must be at the sign and below it.
// Keep all ordinary swipes on the public face; the back is just for the tour.
assert.ok(Math.abs(pose(accountView(0,4),0)[3]-493)<40)
assert.ok(pose(accountView(1,4),0)[4]<-.64)
for(let n=1;n<=40;n++){
  const stops=Array.from({length:n},(_,i)=>accountView(i,n))
  assert.equal(stops[0],0)
  assert.ok(stops.every(p=>Number.isFinite(p)&&p>=-.25&&p<=.515))
  for(let i=1;i<n;i++) assert.notEqual(stops[i-1],stops[i])
}
const mesh=geometry()
assert.ok(mesh.length%24===0&&mesh.every(Number.isFinite))
for(let i=0;i<16;i++)assert.ok(statSync('src/assets/nightfall/frames/'+i+'.webp').size>10000)
let tip=[0,Infinity,0]
for(let i=0;i<mesh.length;i+=8){
  if(mesh[i+5]===6 && mesh[i+1]<tip[1])tip=Array.from(mesh.slice(i,i+3))
}
assert.equal(tip[1],7)
for(let i=0;i<384;i++){
  // Same perspective and roll as the vertex shader. Leave clearance for
  // the top bar and for the narrower full-height portrait crop.
  const [s,c,d,h,k,j,x,y,f,r,g]=pose(i/96,i/12)
  const z=d+s*tip[0]+c*tip[2], dy=(tip[1]-h)*j-z*k
  const depth=z*j+(tip[1]-h)*k, dx=c*tip[0]-s*tip[2]
  const u=x+(g*dx-r*dy)*f/depth, v=y+(r*dx+g*dy)*f/depth
  assert.ok(depth>0&&u>.45&&u<.95&&v>.14&&v<.37)
}
console.log("Sign, low angle and 384 full-screen beacon positions passed")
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

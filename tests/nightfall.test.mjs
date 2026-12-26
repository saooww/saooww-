import assert from 'node:assert/strict'
import {accountView,geometry,pose,flight} from '../src/features/home/nightfall/scene.mjs'
import {readFileSync} from 'node:fs'

// The fallback is a continuous ring of sixteen 4 × 3 sheets. Validate the
// encoded VP8 dimensions so a stale, lower-resolution sheet cannot slip in.
for(let i=0;i<16;i++){
  const path=new URL('../src/assets/nightfall/frames/'+i+'.webp',import.meta.url)
  const frame=readFileSync(path)
  assert.ok(frame.length>10000)
  assert.equal(frame.toString('ascii',8,16),'WEBPVP8 ')
  assert.equal(frame.readUInt16LE(26)&0x3fff,4*512)
  assert.equal(frame.readUInt16LE(28)&0x3fff,3*512)
}

// Start above the observation deck, then descend past the sign to street level.
// More accounts subdivide the next arc without moving these three stops.
for(let n=1;n<=40;n++){
  const stops=Array.from({length:n},(_,i)=>accountView(i,n))
  assert.equal(stops[0],0)
  assert.ok(stops.every(p=>Number.isFinite(p)&&p>=0&&p<=1.75))
  for(let i=1;i<n;i++){
    assert.ok(stops[i-1]<stops[i])
    const {duration}=flight(stops[i-1],stops[i])
    assert.ok(duration>=.41&&duration<=1.2)
  }
  if(n>=3)assert.deepEqual(stops.slice(0,3),[0,.35,.70])
}
const overview=pose(accountView(0,4),0)
const closeUp=pose(accountView(1,4),0)
const fromBelow=pose(accountView(2,4),0)
assert.ok(overview[3]<-500&&overview[4]>.2)
assert.ok(closeUp[3]>0&&closeUp[3]<300&&closeUp[2]<overview[2]*.7)
assert.ok(fromBelow[3]>1000&&fromBelow[4]<-.64)
// A change of wallet must visibly orbit the tower, not just zoom in.
for(let i=0;i<5;i++){
  const a=accountView(i,6),b=accountView(i+1,6)
  const yaw=p=>Math.atan2(...pose(p,0).slice(0,2))
  const degrees=(yaw(a)-yaw(b))*180/Math.PI
  assert.ok(degrees>(i<2?20:12)&&degrees<26)
  assert.ok(flight(a,b).duration>1)
}
assert.ok(flight(0,1.75).duration<2.7)

const mesh=geometry()
assert.ok(mesh.length%24===0&&mesh.every(Number.isFinite))
let tip=[0,Infinity,0]
let seenLight=false
const sign=[],materials=new Set()
for(let i=0;i<mesh.length;i+=8){
  const mat=mesh[i+5]
  materials.add(mat)
  if(mat===6){
    seenLight=true
    if(mesh[i+1]<tip[1])tip=Array.from(mesh.slice(i,i+3))
  }else assert.ok(!seenLight,'Opaque surfaces must precede the additive pass')
  // UV boundaries of the enamel emblem, sampled on the curved curtain wall.
  if(mat===1&&mesh[i+3]>=.54&&mesh[i+3]<=.86){
    for(const y of [346,567])sign.push([mesh[i],y,mesh[i+2]])
  }
}
assert.deepEqual(tip,[268,7,32])
assert.ok(materials.has(11)&&materials.has(13)&&sign.length>12)

function project([X,Y,Z],[s,c,d,h,k,j,x,y,f,r,g]){
  const z=d+s*X+c*Z, dy=(Y-h)*j-z*k
  const depth=z*j+(Y-h)*k, dx=c*X-s*Z
  assert.ok(depth>0)
  return [x+(g*dx-r*dy)*f/depth,y+(r*dx+g*dy)*f/depth]
}
let sweep=0
for(let i=0;i<=384;i++){
  const angle=i/96, camera=pose(angle,i/12)
  const [u,v]=project(tip,camera)
  assert.ok(u>.60&&u<.91&&v>.14&&v<.22)
  if(angle<=1.75){
    assert.ok(u>.82&&v<.21)
    for(const point of sign){
      const [x,y]=project(point,camera)
      assert.ok(x>.58&&x<.9&&y>.20&&y<.77,'Sign overlaps the header or transfer actions')
    }
  }
  if(i){
    const previous=pose((i-1)/96,(i-1)/12)
    const step=Math.asin(previous[0]*camera[1]-previous[1]*camera[0])
    assert.ok(step>0&&step<.05,'Camera reversed or jumped')
    sweep+=step
  }
}
assert.ok(Math.abs(sweep-2*Math.PI)<.005)
console.log("Terrace, close-up, low angle and 384 full-screen beacon positions passed")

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

// Test both flick directions, interrupted camera moves and long skips.
for(const end of [.001,.14,.35,-.35,.70,-1.75,1.75]){
  for(const initial of [-1,0,1]){
    const leg=flight(0,end,initial)
    check(leg.sample(0),[0,initial])
    check(leg.sample(leg.duration),[end,0])
    let previous=0
    for(let i=1;i<200;i++){
      const t=leg.duration*i/200
      const [p,speed]=leg.sample(t)
      const [before]=leg.sample(t-1e-5),[after]=leg.sample(t+1e-5)
      assert.ok(Math.abs((after-before)/2e-5-speed)<1e-5)
      assert.ok(Math.abs(speed)<1.3,'Travel speed is too high')
      if(initial===0)assert.ok((p-previous)*end>=0)
      previous=p
    }
  }
}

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

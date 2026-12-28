// Ardessa Nightfall. Y increases downwards. Four rail units complete a revolution.
// Scene coordinates are shared by the live renderer and the offline frame baker.
const TAU=Math.PI*2
export function accountView(index,count){
  if(index<=0||count<=1)return 0
  if(index<=2)return index*.35
  // Keep the first three views independent of the number of wallets, and
  // place all following accounts on the same uninterrupted side of the tower.
  return .70+1.05*(index-2)/Math.max(count-3,3)
}

// Rail position, yaw, horizontal distance, height, pitch, focal length,
// and composition of the roof beacon (normalised screen coordinates).
// The first two moves each round the facade by 22 degrees. The lens
// widens as the camera dives, keeping the sign in the right-hand third.
// All six stops share a level horizon and a continuous path into the tour.
const rail=[
  [0,    .303,3000, -760, .300,2.685,.886,.168],
  [.35, -.091,1690,  100, .075,1.678,.904,.154],
  [.70, -.472, 812, 1130,-.741, .894,.868,.178],
  [1.05,-.750,1860,  550,-.133,1.550,.877,.171],
  [1.40,-.986,2180, -145, .222,1.920,.887,.167],
  [1.75,-1.21,2270,-1010, .515,2.120,.868,.192],
  [2.10,-1.94,2150, -760, .551,1.490,.708,.199],
  [2.47,-2.8,4020, -485, .416,1.37,.633,.177],
  [2.81,-3.6,4570,-1430,.561,1.33,.640,.171],
  [3.15,-4.5,2380,-1930,.810,1.73,.659,.185],
  [3.49,-5.24,1790,-1210,.713,1.88,.791,.203],
  [3.79,-5.71,2650, -980,.412,2.28,.870,.185],
  [4,.303-TAU,3000, -760,.300,2.685,.886,.168]
]

// Shape-preserving Hermite tangents. The first and last stops share a
// derivative so that a tour can start on any account, including mid-drag.
const slopes=rail.map((row,i)=>row.map((v,k)=>{
  const left=i||rail.length-1, right=i===rail.length-1?0:i
  const a=(rail[left][k]-rail[left-1][k])/(rail[left][0]-rail[left-1][0])
  const b=(rail[right+1][k]-rail[right][k])/(rail[right+1][0]-rail[right][0])
  return a*b>0?2*a*b/(a+b):0
}))
export function pose(position,t){
  const u=(position%4+4)%4
  let i=0
  while(u>rail[i+1][0])i++
  const a=rail[i],b=rail[i+1],span=b[0]-a[0],p=(u-a[0])/span,q=1-p
  const [,yaw,d,h,pitch,f,tx,ty]=a.map((v,k)=>v+(b[k]-v)*p*p*(1+2*q)
    +span*p*q*(q*slopes[i][k]-p*slopes[i+1][k]))
  const s=Math.sin(yaw+.002*Math.sin(.28*t)),c=Math.cos(yaw+.002*Math.sin(.28*t))
  const k=Math.sin(pitch),j=Math.cos(pitch)
  const z=d+s*268+c*32
  const depth=z*j+(7-h)*k
  const x=tx-f*(c*268-s*32)/depth+.002*Math.sin(.23*t)
  const y=ty-f*((7-h)*j-z*k)/depth+.002*Math.cos(.32*t)
  return [s,c,d,h,k,j,x,y,f,0,1,t]
}

export function geometry(){
  const v=[],lights=[]
  function tri(a,b,c,mat,nx=0,nz=0){
    const dst=mat===6?lights:v
    for(const p of [a,b,c])dst.push(...p,mat,nx,nz)
  }
  function quad(a,b,c,d,mat){
    const X=b[0]-a[0],Z=b[2]-a[2], L=Math.hypot(X,Z)||1
    tri(a,b,c,mat,Z/L,-X/L)
    tri(a,c,d,mat,Z/L,-X/L)
  }
  function light(x,y,z,sz){
    const a=[x,y,z,-sz,-sz],b=[x,y,z,sz,-sz],c=[x,y,z,sz,sz],d=[x,y,z,-sz,sz]
    tri(a,b,c,6,sz)
    tri(a,c,d,6,sz)
  }
  // Two swept steel blades enclose a level viewing deck. Beyond the railing
  // the roof climbs into the mast, leaving the lounge deep behind the eaves.
  function section(t){
    const u=2*t-1,x=268*u
    const tip=1-t**12
    const radius=159*Math.pow(Math.max(0,1-u*u),.41)*(1-.26*u)*Math.sqrt(tip)
    const axis=x*(32/268),z=axis-radius,back=axis+radius, w=radius/160
    const lip=24+493*(1-.18*t-.382*t*t-.438*t**8)
    const end=1-Math.max(0,1-t/.13)**2
    const plaza=lip+(Math.min(444,lip+46*tip)-lip)*end
    const room=axis+radius*(.37-.36*t+.48*Math.max(0,1-t/.29)**2)
    const open=1-Math.max(0,1-t/.23)**2
    const step=Math.min(plaza,plaza+(lip-(68+46*t)*(1-t**8)-plaza)*open)
    const rear=step-(2+open*17)*w
    const canopy=step-6*w*open, aft=axis+radius*.74
    const p=(a,y,v=y)=>[x,y,a,t,v]
    const path=[
      p(z,lip+12),p(z,lip+4),p(z-1.6*w,lip+4),p(z-1.6*w,lip+.9),
      p(z,lip),p(z+12*w,lip+.8*w),p(z+17*w,lip+.2*w),
      p(z+18*w,plaza+6*w),p(z+21*w,plaza+6*w),p(z+21*w,plaza),
      p(room-5*w,plaza),p(room-5*w,plaza-2*w),p(room,plaza-2*w,1),
      p(room,step,0),p(room-13*w,step),p(room-13*w,canopy+1*w),
      p(room-13*w,canopy),p(room+9*w,canopy-2*w),p(aft,canopy-2*w,1),
      p(aft,rear+7*w,0),p(back-10*w,rear+1*w),p(back-4*w,rear),p(back,rear+2*w),
      p(back,rear+7)
    ]
    return {p,t,x,z,back,w,lip,deck:plaza,room,rear,path,axis,step}
  }
  const mats=[4,5,8,5,9,10,16,5,4,13,12,9,11,4,8,5,9,16,11,16,9,5,8]
  const count=140
  let L=section(0)
  for(let i=1;i<=count;i++){
    const t=.5-.5*Math.cos(Math.PI*i/count)
    const R=section(t)
    for(let k=0;k<mats.length;k++)quad(L.path[k],R.path[k],R.path[k+1],L.path[k+1],mats[k])
    for(const side of ['z','back']){
      const a=side==='z'?0:mats.length
      quad(L.path[a],R.path[a],R.p(R[side],2860),L.p(L[side],2860),a===0?1:2)
    }
    quad(L.p(L.z,2860),R.p(R.z,2860),R.p(R.back,2860),L.p(L.back,2860),15)
    L=R
  }
  // Deep mullions with a dark return and narrow metallic face. The sign
  // sits on smoked glass between these structural fingers.
  for(let i=1;i<30;i++){
    const A=section(i/30),B=section(i/30+.001)
    for(const s of [-1,1]){
      const {x,t}=A,front=s<0,z=front?A.z:A.back
      const y0=(front?A.lip:A.rear)+10
      const dx=B.x-x,dz=(front?B.z:B.back)-z,len=Math.hypot(dx,dz)
      const big=i===3||i===4||i===26||i===28
      const depth=big?6:2.08,width=big?2.95:1.38
      function beam(k,d,y){
        return [x+(k*width*dx-s*d*dz)/len,y,z+(k*width*dz+s*d*dx)/len,t,y]
      }
      function rib(a,b,c,d,m,h,bottom){
        quad(beam(a,b,h),beam(c,d,h),beam(c,d,bottom),beam(a,b,bottom),m)
      }
      function rail(h,bottom){
        if(bottom<=h)return
        rib(-1,-.28,-1,depth,4,h,bottom)
        rib(-1,depth,1,depth,8,h,bottom)
        rib(1,depth,1,-.28,4,h,bottom)
        if(big)rib(-1,depth+.2,-.54,depth+.2,5,h,bottom)
        if(i===28)rib(.1,depth+.2,.81,depth+.2,7,h,bottom)
      }
      if(t>=.50&&t<=.855&&front){rail(y0,330);rail(594,2860)}
      else if(!front&&t>.167&&t<.67){rail(y0,348);rail(576,2860)}
      else rail(y0,2860)
    }
  }
  // Freestanding bronze columns and glass rails. Cap and return are separate
  // faces so the light at the edge travels with the camera.
  function pillar(x,z,base,top,rx,rz,mat){
    const p=(k,y)=>[x+(k===0||k===3?-rx:rx),y,z+(k<2?-rz:rz),0,y]
    for(let j=0;j<4;j++)quad(p(j,top),p((j+1)%4,top),p((j+1)%4,base),p(j,base),mat)
    quad(p(0,top),p(1,top),p(2,top),p(3,top),mat)
  }
  for(let i=0;i<36;i++){
    const A=section(.038+i*.014),B=section(.038+(i+1)*.014)
    const rim=(C,j,height)=>C.p(C.z+C.w*(27+j),C.deck-height)
    quad(rim(A,0,17),rim(B,0,17),rim(B,0,18),rim(A,0,18),5)
    quad(rim(A,0,18),rim(B,0,18),rim(B,1.8,18),rim(A,1.8,18),8)
    if(i%3===0)pillar(A.x,A.z+27*A.w,A.deck,A.deck-17,.73,.81,8)
    if(i%3===1)light(A.x,A.deck-2,A.z+27*A.w,6.8)
    if(i%9===3){
      const z=A.z+34*A.w
      pillar(A.x,z,A.deck,A.deck-11,2.4,2.5,8)
      pillar(A.x,z,A.deck-11,A.deck-17,1.9,1.9,18)
      pillar(A.x,z,A.deck-17,A.deck-18,2.5,2.5,5)
      light(A.x,A.deck-14,z-2.7,14)
    }
  }
  for(let i=4;i<23;i++){
    const A=section(i/27)
    pillar(A.x,A.room-1.6,A.deck-1,A.step,1.2,2.1,8)
    if(i%3===0&&i<17){
      const z=A.room-12
      pillar(A.x,z,A.deck,A.deck-9,1.9,2,4)
      pillar(A.x,z,A.deck-9,A.deck-13,1.5,1.5,18)
      light(A.x,A.deck-11,z-2,12)
    }
  }
  for(let j=0;j<12;j++){
    const m=(angle,y,r)=>[268+r*Math.cos(angle*TAU/12),y,32+r*Math.sin(angle*TAU/12),0,y]
    quad(m(j,7,1.6),m(j+1,7,1.6),m(j+1,2860,3.8),m(j,2860,3.8),8)
    quad(m(j,12,2),m(j+1,12,2),m(j+1,15,2),m(j,15,2),5)
  }
  light(268,7,32,38)
  // Pools of pavement lighting below the rotunda and the first city blocks.
  const ground=(x,z)=>[x,2860,z,x,z]
  quad(ground(-2470,-2470),ground(2470,-2470),ground(2470,2470),ground(-2470,2470),17)
  for(let i=0;i<32;i++){
    const a=TAU*i/32
    const x=Math.sign(Math.cos(a))*334*Math.pow(Math.abs(Math.cos(a)),.3)
    const z=Math.sign(Math.sin(a))*241*Math.pow(Math.abs(Math.sin(a)),.3)
    light(x,2848,z,13)
  }
  const towers=[
    [-600,-230,1860,80],[-1320,648,1566,99],[-765,522,1844,76],[-941,-696,1584,110],
    [620,-673,2014,99],[1057,433,2060,146],[652,205,1868,80],[605,680,2230,98],
    [-561,804,2150,102],[1330,-265,1985,130],[785,998,2250,100],[-64,727,2490,103],
    [270,814,2443,133],[-418,-620,2300,108],[109,-774,2110,80],[-1348,197,2250,106]
  ]
  // Shorter, staggered city blocks below the main cluster supply parallax
  // on the lifted part of the orbit. Static geometry stays in one draw.
  for(let i=0;i<34;i++){
    const a=TAU*(i+.22)/34, r=1280+154*(i%4)
    const x=r*Math.cos(a),z=r*Math.sin(a)
    if(towers.every(([bx,bz])=>Math.hypot(x-bx,z-bz)>264))
      towers.push([x,z,2040+(i*179)%608,66+(i*19)%57])
  }
  for(const [x,z,top,half] of towers){
    const aspect=.65+.5*Math.abs(Math.sin(x))
    function B(dx,y,dz){return [x+dx,y,z+dz*aspect,x/234.,y]}
    for(let j=0;j<4;j++){
      const side=k=>[[-1,-1],[1,-1],[1,1],[-1,1]][k%4]
      const p=(j,y,f=1)=>B(half*side(j)[0]*f,y,half*side(j)[1]*f)
      quad(p(j,top),p(j+1,top),p(j+1,3600),p(j,3600),14)
      quad(p(j,top-5),p(j+1,top-5),p(j+1,top),p(j,top),5)
      quad(p(j,top-29,.78),p(j+1,top-29,.78),p(j+1,top,.78),p(j,top,.78),14)
    }
    const deck=(y,f)=>quad(B(-f,y,-f),B(f,y,-f),B(f,y,f),B(-f,y,f),15)
    deck(top,half);deck(top-29,.78*half)
    const lift=half*.36
    pillar(x-half*.19,z,top-29,top-29-lift,half*.29,half*.26,14)
    // Real points along the cornice, concealed by the depth buffer on
    // the opposite side. They share the existing additive light pass.
    if(half>80)for(const edge of [-1,1]){
      light(x+edge*half,top-5,z-half*aspect,11)
      light(x-edge*half,top-5,z+half*aspect,11)
    }
    if(half>90)light(x-half*.19,top-32-lift,z,18)
  }
  tri([-1,-1,0,0,0],[3,-1,0,2,0],[-1,3,0,0,2],0)
  return new Float32Array(v.concat(lights))
}

export const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec2 uv;
layout(location=2) in vec3 surface;
uniform vec4 u[3];
out vec2 st;
out vec3 pos;
flat out vec3 face;
void main(){
  vec4 a=u[0], b=u[1], c=u[2];
  vec2 ground=point.xz;
  float z=a.z+dot(ground,a.xy);
  vec2 xy=vec2(dot(ground,vec2(a.y,-a.x)),(point.y-a.w)*b.y-z*b.x);
  z=z*b.y+(point.y-a.w)*b.x;
  vec2 view=mat2(c.z,c.y,-c.y,c.z)*xy;
  face=surface;
  st=uv;
  pos=point;
  if(surface.x==6.){view+=uv;st/=surface.y;}
  gl_Position=vec4((view*c.x+(b.zw-.5)*z)*vec2(2.,-2.),z*1.001-20.,z);
  if(surface.x==0.)gl_Position=vec4(point.xy,.99999,1.);
}
`
export const fragment=`#version 300 es
precision highp float;
uniform vec4 u[3];
uniform sampler2D sky,front,side,office;
uniform int lighting;
in vec2 st;
in vec3 pos;
flat in vec3 face;
out vec4 outPixel;
float rand(vec2 v){vec3 p=fract(vec3(v.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
vec3 pano(vec2 tc,float blur){
  float sector=step(.5,fract(tc.x*.5));
  tc.x=fract(tc.x)*.878;
  tc.y=clamp(tc.y,.004,.994);
  vec3 c=textureLod(sky,vec2(.5*(tc.x+sector),tc.y),blur).rgb;
  if(tc.x<.122)c=mix(textureLod(sky,vec2(.5*(tc.x+.878+1.-sector),tc.y),blur).rgb,c,smoothstep(.0,.122,tc.x));
  return c;
}
// The material atlas stores four reference crops. Samples are taken on the
// physical deck, windows and mullions, never as a screen-space building.
vec3 material(vec2 p,vec2 tile){
  return texture(side,.5*(tile+clamp(p,.003,.997))).rgb;
}
// One continuous horizon for the entire 360-degree take. Only the lights
// below the skyline come from the panorama. The sky has no moving overlays.
vec3 skybox(vec2 q,float yaw,float pitch,float f){
  float horizon=.525+.68*(.30-pitch);
  float zoom=clamp(1.72/f,.90,1.44);
  float az=yaw+atan((q.x-.59)*zoom*1.51);
  float v=(q.y-horizon)*zoom;
  float cityY=.497+(v>.26?.30+.195*(1.-exp(-6.*(v-.26))):1.154*v);
  vec3 town=pano(vec2(1.543+az*.318309886,cityY),0.);
  float light=max(town.r,max(town.g,town.b));
  float amber=smoothstep(.02,.2,town.r-town.b);
  town*=vec3(.295,.302,.329)+vec3(.197,.155,.095)*amber;
  town+=vec3(.009,.015,.022);
  town*=.83+.17*smoothstep(.04,.19,abs(town.r-town.b)+.30*light);
  // A faint, broad backlight separates wet edges from the night sky.
  float radiance=pow(.5+.5*cos(az-.49),6.);
  vec3 night=mix(vec3(.016,.03,.047),vec3(.070,.103,.139),exp(-3.2*abs(v)));
  night+=vec3(.059,.086,.129)*radiance*exp(-abs(v+.21)*2.8);
  night+=vec3(.045,.065,.09)*smoothstep(.2,.94,q.x)*(1.-smoothstep(.27,.75,q.y));
  vec3 fine=material(vec2(.027+.34*q.x,.042+.49*q.y),vec2(1,0));
  night+=fine*.35-vec3(.011,.018,.028);
  // Light the sky in world coordinates. Leave the red beacon and sail untouched.
  float dusk=smoothstep(-.66,.018,v);
  if(lighting==1) night=night*vec3(.11,.97,.74)+vec3(.0,.08,.063)*dusk;
  if(lighting==2) night=night*vec3(1.48,.94,1.63)+vec3(.18,.062,.27)*dusk;
  if(lighting==3) night=mix(vec3(.81,.73,.695),vec3(.98,.65,.41),dusk)+night*.35;
  town+=vec3(.66,.38,.16)*amber*light;
  town+=vec3(.23,.115,.045)*smoothstep(.42,.91,light);
  if(lighting==3) town+=vec3(.24,.114,.064)*(1.-smoothstep(.0,.14,v));
  float blend=smoothstep(-.043,.044,v);
  // Hold point lights through the skyline fade, without showing the sky tile.
  blend=max(blend,smoothstep(-.017,.014,v)*smoothstep(.19,.62,light));
  vec3 skyline=mix(night,town,blend);
  // A second, more distant row of windows directly on the horizon.
  vec3 windows=pano(vec2(.73+az*.95493,.484+v*1.76),0.);
  skyline+=windows*vec3(.205,.182,.151)*smoothstep(.0,.07,v)*(1.-smoothstep(.13,.25,v));
  return skyline;
}
void main(){
  vec4 a=u[0],b=u[1],c=u[2];
  float t=c.w;
  vec3 col=vec3(0.);
  if(face.x==0.){
    col=skybox(vec2(st.x,1.-st.y),atan(a.x,a.y),b.x,c.x);
  }else if(face.x==6.){
    float r=length(st),blink=face.y<15.?1.:.37+.63*pow(.5+.5*cos(t*3.+pos.x*.018),6.);
    col=(face.y<15.?vec3(.97,.64,.31):vec3(1.,.017,.041))*(2.*exp(-r*7.)+.31*exp(-abs(st.y)*86.-abs(st.x)*3.)+.31*exp(-3.6*r))*blink+vec3(1.,.84,.71)*exp(-r*23.);
    outPixel=vec4(col,1.);return;
  }else if(face.x==17.){
    // Ground plane under the orbit, in world units. Reflected headlights
    // and pavement lines recede with the camera instead of following it.
    vec2 p=pos.xz;
    float d=a.z+dot(p,a.xy);
    vec2 screen=b.zw+vec2(dot(p,vec2(a.y,-a.x)),(pos.y-a.w)*b.y-d*b.x)*c.x/(d*b.y+(pos.y-a.w)*b.x);
    vec2 edge=abs(p)-vec2(344.,254.);
    float drive=length(max(edge,0.))+min(0.,max(edge.x,edge.y));
    vec2 block=abs(fract((p-vec2(425.,331.))/vec2(851.,662.)+.5)-.5);
    float road=min(block.x,block.y);
    vec2 tile=fract((p+vec2(1534.,2490.))/2260.);
    vec3 pavement=texture(side,vec2(.51,.80)+tile*vec2(.135,.163)).rgb;
    float lamps=rand(floor(p*.22)), small=rand(floor(p*.051));
    col=pavement*(.44+.19*small)+vec3(.008,.015,.023);
    col+=vec3(.23,.18,.124)*exp(-road*23.)*(lamps*.39+small*.41);
    col+=vec3(.25,.135,.062)*(1.-smoothstep(.0,.006,abs(road-.038)));
    col+=vec3(.77,.42,.18)*(1.-smoothstep(.007,.057,road))*smoothstep(.84,.92,small)*lamps;
    col+=vec3(.72,.38,.16)*exp(-abs(drive+32.)*.022)*(.09+lamps*.33);
    col+=vec3(.45,.32,.18)*(1.-smoothstep(1.,6.,abs(drive)));
    col=mix(col,skybox(screen,atan(a.x,a.y),b.x,c.x),smoothstep(870.,2240.,length(p)));
  }else{
    // Reflection rays are evaluated in world space. Keep the sky locked to
    // the city while the camera moves, and allow adjacent panes to vary a little.
    vec3 cam=vec3(-a.x*a.z,a.w,-a.y*a.z);
    vec3 dir=normalize(pos-cam);
    float dist=length(pos-cam);
    vec3 n=vec3(face.y,0.,face.z);
    if(face.x>=9.)n=normalize(cross(dFdx(pos),dFdy(pos)));
    float g=abs(dot(dir,n));
    float edge=pow(1.-clamp(g,.0,1.),3.);
    vec2 cell=floor(vec2(pos.x/11.,pos.y/32.));
    float ripple=(rand(cell)-.5)*.009+.0007*sin(pos.y*.52+pos.x*.21-t*1.6);
    vec3 R=reflect(dir,n);
    float angle=atan(R.x,R.z);
    float ru=.293+angle*.31831+.085*(1.+cos(angle-2.46))+ripple;
    float rv=.506+R.y*.61+(rand(cell.yx)-.5)*.015;
    vec3 ref=pano(vec2(ru,rv),.82);
    vec3 steel=vec3(.39,.5,.63);
    vec3 lamp=vec3(1.,.71,.42);
    vec3 red=vec3(1.,.026,.061);
    float sheen=pow(max(0.,dot(R,normalize(vec3(.32,-.35,.8)))),13.);
    float key=pow(max(0.,dot(R,normalize(vec3(-.2,.23,-.88)))),58.);
    // Fine-scale moisture on the metal samples texture detail from the roof.
    vec2 deckPoint=vec2(.522,.565)+vec2(.053,.009)*fract((pos.xz*.011+pos.y*.003));
    float wet=textureLod(side,deckPoint*.5,1.3).r;
    float rain=rand(floor(vec2(pos.x+pos.z,pos.y)*1.62));
    if(face.x==14.){
      vec2 uv=vec2(dot(pos.xz,n.zx*vec2(-1.,1.))/543.+st.x,pos.y/701.);
      vec3 blocks=texture(office,uv).rgb;
      blocks.r=min(blocks.r,.075+blocks.g*1.65);
      float suite=rand(floor(uv*vec2(7.,19.)));
      vec3 tint=mix(vec3(.64,.83,1.19),vec3(1.19,.97,.78),step(.43,rand(vec2(st.x,3.))));
      col=blocks*tint*(.09+suite*.51+.48*smoothstep(.86,.95,suite))+ref*.089+vec3(.005,.010,.016);
      col+=.048*steel*step(.77,fract(uv.x*32.));
    }else if(face.x==15.){
      vec2 roof=abs(fract(pos.xz/34.+.5)-.5);
      col=steel*(.079+.026*rain+.061*step(min(roof.x,roof.y),.04))+ref*.11;
    }
    else if(face.x<3.){
      // The glass and window frames stay on the shell. Interior images are
      // behind the glazing, so desks and downlights shift past the mullions.
      float u=st.x, v=pos.y;
      float floorY=(v-617.)/83.;
      float level=floor(floorY);
      float a=fract(floorY);
      float line=min(a,1.-a);
      float warm=.34+.66*step(.19,rand(vec2(level,floor(u*3.))));
      float zone=smoothstep(.03,.135,u)*(1.-smoothstep(.80,.94,u));
      float lod=clamp(log2(max(.01,fwidth(floorY)*42.)),.0,2.2);
      float tangent=dot(dir.xz,vec2(-n.z,n.x));
      float depth=.039*tangent/max(.55,g);
      float strip=clamp(u+depth,.02,.98);
      float row=clamp((a-.16)*1.12+.11*dir.y,.012,.985);
      float kind=rand(vec2(level,12.));
      vec2 uv=vec2(.466+.349*strip,.887+.088*row-.055*strip*strip);
      vec3 room=textureLod(side,uv*.5+vec2(.5,.0),lod).rgb;
      float windowU=fract(strip*1.72+floor(rand(vec2(level,4.))*9.)*.12);
      vec2 alt=vec2(.425+.345*windowU,.724+.098*row+.042*windowU*windowU);
      vec3 room2=textureLod(side,alt*.5+vec2(0,.5),lod).rgb;
      vec2 lit=vec2(.491+.301*strip,.768+.046*row-.025*strip*strip);
      vec3 room3=textureLod(side,.5*lit,lod).rgb;
      room=mix(room,room2,step(.44,kind));
      room=mix(room,room3,step(.72,kind));
      room*=.81+.38*rand(vec2(level,floor(u*30.)));
      float trace=abs(fract(u*30.+.5)-.5);
      float column=smoothstep(.006,.060+min(.21,fwidth(u*30.)*.28),trace);
      float opening=smoothstep(.22,.255,a)*(1.-smoothstep(.93,.975,a))*zone;
      float dark=smoothstep(613.,624.,v);
      if(v<617.&&u<.494)dark=.48*smoothstep(508.,541.,v);
      if(face.x==2.)dark=.91*smoothstep(511.,645.,v);
      float faceted=.67+rand(vec2(floor(u*30.),3.))*.33;
      vec2 streak=vec2((pos.x+pos.z*.57)*.0035,v*.0009);
      vec3 glass=textureLod(office,vec2(.533,.008)+vec2(.166,.031)*fract(streak),.63).rgb;
      float glint=exp(-abs(u-.19+.096*R.x)*41.);
      col=vec3(.011,.014,.025)+steel*(.004+.044*wet+.018*rain);
      // Sky and traffic share a reflected ray. At grazing angles a faint
      // second ridge follows the varying bevels of the laminated panes.
      float fresnel=.10+.78*edge;
      float horizon=1.-smoothstep(.0,.32,abs(R.y));
      float ribbon=max(0.,dot(R.xz,vec2(.686,-.728)));
      vec3 rim=lighting==3?vec3(1.,.74,.50):lighting==2?vec3(.78,.60,1.):
                lighting==1?vec3(.34,.91,.85):vec3(.51,.76,1.);
      vec3 skyGlow=rim*(.15+.36*horizon)*smoothstep(-.40,.33,-R.y);
      vec3 roadGlow=ref*max(0.,ref.r-.19)*(.56+.36*horizon);
      col+=((ref+skyGlow)*fresnel+roadGlow)*faceted+glass*(.082+.28*edge+.095*faceted);
      col+=rim*pow(ribbon,34.)*(.06+.10*wet)*faceted;
      col+=rim*pow(max(0.,dot(R.xz,vec2(-.909,-.416))),45.)*(.04+.06*wet);
      col+=(.30*steel+glass)*glint*(.48+.38*wet+.17*rain+.26*key);
      col+=steel*sheen*.12;
      col+=red*(.12+.24*wet+glass.r)*exp(-abs(u-.938)*65.);
      col+=(steel*.23+.52*glass)*exp(-abs(u-.98-.007*R.x)*140.);
      col+=steel*exp(-abs(u-.102)*310.)*(.070+.60*wet);
      // Slender recessed strips follow real floor boundaries instead of
      // tracking the camera. Integrate their width at distant zoom levels.
      float zoneLight=smoothstep(.26,.65,rand(vec2(level,floor(u*5.)+5.)));
      float litPane=zoneLight*dark*zone*warm*(1.-.84*edge);
      float band=max(.012,.64*fwidth(floorY));
      float stripLight=(1.-smoothstep(0.,band,abs(a-.254)))*(.012/band);
      col+=lamp*litPane*(.56*stripLight+.105*exp(-abs(a-.27)*22.));
      col+=room*warm*dark*opening*(1.-.84*edge)*vec3(1.34,1.10,.85);
      col*=.70+.30*smoothstep(.0,.034,line);
      col*=.48+.52*column;
      col+=steel*(.05+.19*key+.12*wet)*exp(-64.*abs(trace-.056));
      if(face.x==1.){
        // Logo from the original monogram. Keep the red acrylic physically
        // attached to the panels. The lower wordmark is outside the UVs.
        vec2 mark=vec2(.5+(u-.702)*1.814,.395+(v-457.)/307.);
        if(mark.x>.01&&mark.x<.99&&mark.y>.023&&mark.y<.758){
          float ink=textureLod(front,mark,clamp(log2(max(1.,fwidth(u)*900.)),0.,2.)).r;
          float halo=textureLod(front,mark,4.35).r;
          float glow=textureLod(front,mark,5.63).r;
          col+=red*(.37*halo+.118*glow)*smoothstep(.0,.12,min(mark.y-.023,.758-mark.y));
          col=mix(col,vec3(1.,.012,.077)+vec3(.02,.043,.054)*halo+vec3(.04,.080,.045)*wet,ink);
        }
        col+=red*(.034+.058*wet)*exp(-abs(u-.71)*11.-abs(v-450.)*.013);
      }else{
        vec2 mark=vec2(.5+(.419-u)*1.63,.40+(v-440.)/218.);
        if(mark.x>.01&&mark.x<.99&&mark.y>.012&&mark.y<.975){
          float ink=texture(front,mark).r;
          vec3 enamel=mark.y>.795?vec3(1.,.94,.83):vec3(1.,.038,.106);
          col+=enamel*textureLod(front,mark,4.3).r*.20;
          col=mix(col,enamel,ink);
        }
      }
      // Double-height office lobby and the ground-level canopy.
      if(v>2700.) {
        col+=lamp*column*(.20+.28*wet)*smoothstep(2730.,2830.,v);
        col+=lamp*.34*exp(-abs(v-2773.)*.28);
      }
    }else if(face.x==4.)col=vec3(.010,.014,.026)+ref*.08;
    else if(face.x==5.)col=steel*(.46+.33*wet+.18*sin(pos.x*.03))+ref*.41;
    else if(face.x==7.)col=red*(.36+.48*exp(-abs(474.-pos.y)*.019)+.28*wet);
    else if(face.x==8.)col=vec3(.007,.011,.016)+ref*(.075+.27*edge)+steel*(.013+.18*sheen+.124*key);
    else if(face.x==18.)col=vec3(1.,.79,.49);
    else {
      float u=st.x;
      float x=2.*u-1.;
      float w=max(.001,159.*pow(max(.00001,1.-x*x),.41)*(1.-.26*x)*sqrt(max(0.,1.-pow(u,12.))));
      float z=(pos.z-x*32.)/w;
      float shine=pow(max(0.,dot(R,normalize(vec3(-.25,-.67,.68)))),9.);
      vec3 env=pano(vec2(ru,.46+.32*R.y),1.35);
      float seam=abs(fract(pos.x/19.+.5)-.5);
      if(face.x==11.){
        // Recessed lobby: glass specular, relief between the front posts
        // and the interior, and warmer light at floor level.
        float gallery=clamp(st.y,0.,1.);
        float l=clamp((u-.172)*1.87-.065*dir.x,.0,1.);
        float upper=step(.67,z);
        float ceiling=.528-.089*l+.014*l*l;
        float sill=.552-.009*l-.018*l*l;
        vec2 uv=vec2(.521+.239*l,mix(ceiling,sill,gallery));
        vec3 atrium=material(uv,vec2(0));
        vec2 glass=vec2(.491+.201*l,.461-.156*l+.034*l*l+(.036+.048*l)*gallery);
        vec3 lights=material(glass,vec2(1,0));
        // The tall end has a mezzanine with a recessed shadow line.
        float mezzanine=smoothstep(.42,.58,u)*(1.-smoothstep(.79,.95,u));
        float second=mezzanine*(1.-smoothstep(.40,.42,gallery));
        col=mix(atrium*vec3(1.20,1.10,1.01),lights*.78,max(upper,second));
        col*=1.-mezzanine*.78*(1.-smoothstep(.035,.048,abs(gallery-.39)));
        col+=ref*(.085+.21*edge)+lamp*(.023+.055*wet);
        col*=.36+.64*smoothstep(.018,.074,seam);
        col*=.67+.33*smoothstep(.0,.13,gallery);
        col+=lamp*.34*exp(-39.*abs(gallery-.96));
        col+=lamp*vec3(.38,.28,.13)*smoothstep(.037,.129,seam)*(.32+.68*gallery);
        if(upper>.5)col*=.62;
      }else if(face.x==13.){
        // Rain-darkened plaza, long reflected pools cast by the gallery,
        // expansion joints and broken highlights in the wet stone.
        vec2 grid=abs(fract(pos.xz/vec2(47.,39.)+.5)-.5);
        float joint=min(grid.x,grid.y);
        float s=clamp((u-.034)*1.66,0.,1.);
        vec2 uv=vec2(.353+.186*s,.551-.065*s-.032*z);
        vec3 stone=material(uv,vec2(1,0));
        float glare=exp(-abs(u-.294+.22*R.x)*13.);
        float pool=abs(fract((pos.x+dir.x*pos.z*.49)/59.55+.02+rain*.04)-.5);
        col=stone*.61+env*.18+steel*(.033+.042*rain+.17*shine);
        col+=vec3(.7,.82,.92)*glare*(.32+.31*wet+.09*rain);
        col+=lamp*(.24+.32*rain)*exp(-pool*18.)*smoothstep(-.92,.17,z);
        col*=.52+.48*smoothstep(.004,.024,joint);
        col+=steel*.16*exp(-abs(joint-.027)*85.);
      }else{
        col=steel*(.032+.072*wet+.15*shine+.031*rain)+env*.21;
        if(face.x==9.)col=steel*(.16+1.04*wet+.53*shine+.16*rain)+env*.4+vec3(.46,.51,.55)*exp(-abs(u-.32+.2*R.x)*13.);
        if(face.x==10.)col=steel*(.71+.28*wet)+env*.37;
        if(face.x==12.)col=lamp*(.17+.24*wet);
        col*=.70+.30*smoothstep(.00,.051,seam);
      }
    }
    col=mix(col,vec3(.14,.20,.26),.17*smoothstep(3290.,7190.,dist));
  }
  outPixel=vec4(col,1.);
}
`

// A rail unit moves the image fastest when the camera drops past the
// sign and when it climbs back. Integrate two smooth, finite bumps in
// travel time to give the lens longer on those arcs. This leaves every
// still pose and the baked frame addresses exactly where they were.
function travel(p, rate=false){
  const turn=Math.floor(p/4), angle=p-turn*4
  const down=Math.max(0,Math.min(1,(angle-.224)/.56))
  const up=Math.max(0,Math.min(1,(angle-.66)/.48))
  if(rate)return 1+.256/.56*30*(down*(1-down))**2+.148/.48*30*(up*(1-up))**2
  const smooth=x=>x*x*x*(10+x*(6*x-15))
  return p+(.256+.148)*turn+.256*smooth(down)+.148*smooth(up)
}

// A new swipe carries over angular velocity, including when reversing mid-flight.
export function flight(from,to,velocity=0,tour=false){
  const dist=Math.abs(to-from)
  // About 1.15s for a tap, with more time for a jump across several
  // accounts. The middle of a long traverse follows the optical pacing above.
  const duration=tour?15:.41+.94*Math.sqrt(dist)+.53*dist
  const ramp=tour?.18:Math.max(.20,.43-.14*dist)
  const origin=travel(from), cruise=(travel(to)-origin)/(1-ramp)
  const incoming=velocity*travel(from,true)
  // Blend out inherited motion in real seconds. A long move or a switch
  // into the 360° tour must not coast past the roof for several seconds.
  const decay=Math.max(4,duration/.16)
  return {duration,sample(t){
    if(t>=duration)return [to,0]
    const p=Math.max(0,t/duration),q=1-p
    // Integrate smoothstep velocity so that acceleration also vanishes
    // at both ends and at both joins with the constant-speed section.
    const k=Math.min(1,p/ramp,q/ramp)
    const length=ramp*k*k*k*(1-k*.5)
    const s=p<ramp?length:q<ramp?1-ramp-length:p-ramp*.5
    const carry=incoming*q**(decay-1)
    const lengthAtTime=origin+cruise*s+carry*p*q*duration
    // Derivative is bounded below by one. Seed the inverse with the
    // corresponding physical position and converge in a few scalar steps.
    let at=from+(to-from)*s/(1-ramp)
    for(let i=0;i<6;i++){
      const delta=lengthAtTime-travel(at)
      if(Math.abs(delta)<1e-12)break
      at+=delta/travel(at,true)
    }
    const tangent=cruise*k*k*(3-2*k)/duration+carry*(q-decay*p)
    return [at,tangent/travel(at,true)]
  }}
}

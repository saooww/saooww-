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
// Do not interpolate matrices. The horizon remains level as we descend.
const rail=[
  [0,    .26,3000,-645, .280,2.64,.892,.168],
  [.35, .115,1680, 145, .063,1.717,.893,.150],
  [.70,.055,815,1130,-.745,.886,.839,.178],
  [1.05,-.26,1760, 594,-.147,1.55,.843,.176],
  [1.40,-.48,2270,-195, .210,1.94,.874,.168],
  [1.75,-.78,2390,-1050, .531,2.01,.851,.195],
  [2.10,-1.8,2010,-720, .551,1.49,.708,.199],
  [2.47,-2.8,4020, -485, .416,1.37,.633,.177],
  [2.81,-3.6,4570,-1430,.561,1.33,.640,.171],
  [3.15,-4.5,2380,-1930,.810,1.73,.659,.185],
  [3.49,-5.35,1790,-1210,.713,1.88,.791,.203],
  [3.79,-5.86,2650,-780,.372,2.28,.870,.185],
  [4,.26-TAU,3000,-645,.280,2.64,.892,.168]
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
  // Loft the whole envelope around a wet viewing terrace. The narrower top
  // floor steps back under the opposite rib. Eaves converge at the mast.
  function section(t){
    const u=2*t-1,x=268*u
    const radius=159*Math.pow(Math.max(0,1-u*u),.41)*(1-.26*u)
    const axis=x*(32/268),z=axis-radius,back=axis+radius, w=radius/160
    const lip=30+477*(1-.16*t-.397*t*t-.443*t**8)
    const open=Math.max(0,Math.min(1,(t-.15)*170))
    const deck=lip-32*w,room=axis+radius*.13
    const rear=deck-(2+open*(96-28*t))*w
    const aft=axis+radius*.70
    const roof=rear+2*w,step=roof+w*12*open
    const p=(a,y)=>[x,y,a,t,y]
    const path=[
      p(z,lip+13),p(z,lip+5),p(z-1.6*w,lip+4),p(z-1.6*w,lip+1),
      p(z,lip),p(z+10*w,lip+.9*w),p(z+14*w,lip+.1*w),
      p(z+16*w,deck+8*w),p(z+20*w,deck+7*w),p(z+21*w,deck),
      p(room-5*w,deck),p(room-5*w,deck-2*w),p(room,deck-2*w),
      p(room,step+5*w*open),p(room-5*w,step+5*w*open),p(room-5*w,step+1*w),
      p(room-5*w,step),p(room+9*w,step),p(aft,step),p(aft,roof),
      p(back-9*w,rear+1*w),p(back-4*w,rear),p(back,rear+2*w),
      p(back,rear+7)
    ]
    return {p,t,x,z,back,w,lip,deck,room,rear,path,axis}
  }
  const mats=[4,5,8,5,9,10,16,5,4,13,12,9,11,4,8,5,9,16,11,16,9,5,8]
  const count=112
  let L=section(0)
  for(let i=1;i<=count;i++){
    const t=.5-.5*Math.cos(Math.PI*i/count)
    const R=section(i===28?.15:i===29?.156:t)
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
      else rail(y0,2860)
    }
  }
  // Guardrail on the deck. Lamps are modelled in world space with separate
  // luminous quads so that the blades correctly occlude them from below.
  for(let i=2;i<=18;i++){
    const A=section(i/24),B=section((i+1)/24)
    const rim=(C,j,height)=>C.p(C.z+C.w*(24+j),C.deck-height*C.w)
    quad(rim(A,0,13),rim(B,0,13),rim(B,0,14),rim(A,0,14),5)
    quad(rim(A,0,14),rim(A,1,14),rim(A,1,0),rim(A,0,0),8)
    if(i%2===0)light(A.x,A.deck-8*A.w,A.room-10*A.w,11)
  }
  for(let j=0;j<12;j++){
    const m=(angle,y,r)=>[268+r*Math.cos(angle*TAU/12),y,32+r*Math.sin(angle*TAU/12),0,y]
    quad(m(j,7,1),m(j+1,7,1),m(j+1,2860,3),m(j,2860,3),8)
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
  for(const [x,z,top,half] of [
    [-600,-230,1860,80],[-1320,648,1566,99],[-765,522,1844,76],[-941,-696,1584,110],
    [620,-673,2014,99],[1057,433,2060,146],[652,205,1868,80],[605,680,2230,98],
    [-561,804,2150,102],[1330,-265,1985,130],[785,998,2250,100],[-64,727,2490,103],
    [270,814,2443,133],[-418,-620,2300,108],[109,-774,2110,80],[-1348,197,2250,106]
  ]){
    function B(dx,y,dz){return [x+dx,y,z+dz,x/234.,y]}
    for(let j=0;j<4;j++){
      const side=k=>[[-1,-1],[1,-1],[1,1],[-1,1]][k%4]
      const p=(j,y,f=1)=>B(half*side(j)[0]*f,y,half*side(j)[1]*f)
      quad(p(j,top),p(j+1,top),p(j+1,3600),p(j,3600),14)
      quad(p(j,top-5),p(j+1,top-5),p(j+1,top),p(j,top),5)
      quad(p(j,top-29,.78),p(j+1,top-29,.78),p(j+1,top,.78),p(j,top,.78),14)
    }
    const deck=(y,f)=>quad(B(-f,y,-f),B(f,y,-f),B(f,y,f),B(-f,y,f),15)
    deck(top,half);deck(top-29,.78*half)
    light(x,top-32,z,24)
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
vec3 skybox(vec2 q,float yaw,float pitch,float t,float f){
  float pan=sin(yaw-.26);
  float adj=.27-pitch;
  float v=q.y-.51*adj;
  float cloud=.008*sin(12.*v+.13*t)+.020*sin(t*.06);
  float u=q.x+.62*pan;
  float h=.551+.51*adj;
  float shift=.31+yaw*.318309886+(q.x-.69)*.374/max(1.34,f);
  float panoV=.511+(.5+.4/f)*(q.y-h);
  if(panoV<.121)panoV=.121*exp((panoV-.121)*7.);
  if(panoV>.83)panoV=.83+.161*(1.-exp(-(panoV-.83)*6.));
  vec3 env=pano(vec2(shift+cloud*(1.-smoothstep(.20,.53,panoV)),panoV),.0);
  env*=vec3(.34,.34,.33);
  float sector=smoothstep(.57,.98,cos(yaw-.26));
  float city=smoothstep(.0,.075,u)*(1.-smoothstep(.27,.44,u))*sector;
  float ground=v>.94?.94+.054*(1.-exp(-(v-.94)*19.)):v;
  vec3 river=material(vec2(clamp(u,.002,.438),ground),vec2(0));
  env=mix(env,river,city);
  float corner=.75+.17*pan;
  vec3 mist=material(vec2(.698+.235*q.x,.485+(q.y-.41)*.46),vec2(1));
  env=mix(env,mist,smoothstep(corner-.18,corner+.05,q.x)*smoothstep(h-.13,h+.04,q.y)*sector);
  float x=q.x-.11+.47*pan+cloud;
  float y=(q.y-.55)*.76+.47-.18*adj;
  float limit=.62-.53*smoothstep(.22,.74,x);
  vec3 dusk=material(vec2(x,y),vec2(0));
  env=mix(env,dusk,(1.-smoothstep(limit-.195,limit,y))*sector*smoothstep(.01,.20,x));
  vec2 uv=vec2(q.x-.184-.67*pan+cloud,q.y-.022-.041*adj);
  float safe=.764-.36*smoothstep(.1,.48,uv.y);
  float halo=1.-smoothstep(safe-.19,safe,uv.x);
  float moon=halo*smoothstep(.19,.46,uv.x)*(1.-smoothstep(.28,.50,uv.y))*smoothstep(-.04,.01,uv.y);
  env=mix(env,material(uv,vec2(0,1)),moon*smoothstep(.23,.89,cos(yaw-.26))*(.83+.14*smoothstep(.1,.7,adj)));
  env+=vec3(.024,.043,.066)*exp(-abs(q.y-h)*7.);
  env+=vec3(.019,.032,.05)*smoothstep(.6,1.,q.x)*(1.-smoothstep(.3,.72,q.y));
  return env;
}
void main(){
  vec4 a=u[0],b=u[1],c=u[2];
  float t=c.w;
  vec3 col=vec3(0.);
  if(face.x==0.){
    col=skybox(vec2(st.x,1.-st.y),atan(a.x,a.y),b.x,t,c.x);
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
    vec2 tile=fract((p+vec2(1534.,2490.))/2100.);
    vec3 pavement=texture(side,vec2(.51,.80)+tile*vec2(.135,.163)).rgb;
    float lamps=rand(floor(p*.22)), small=rand(floor(p*.051));
    col=pavement*(.60+.56*small)+vec3(.012,.018,.026);
    col+=vec3(.38,.25,.124)*exp(-road*28.)*(lamps*.69+small*.46);
    col+=vec3(.39,.16,.05)*(1.-smoothstep(.0,.004,abs(road-.024)));
    col+=vec3(.54,.18,.07)*(1.-smoothstep(.0,.088,road))*smoothstep(.79,.91,lamps)*small;
    col+=vec3(.72,.38,.16)*exp(-abs(drive+32.)*.022)*(.09+lamps*.33);
    col+=vec3(.54,.41,.26)*(1.-smoothstep(1.,6.,abs(drive)));
    col=mix(col,skybox(screen,atan(a.x,a.y),b.x,t,c.x),smoothstep(870.,2240.,length(p)));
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
    vec2 deckPoint=vec2(.565,.572)+vec2(.049,.007)*sin(pos.xz*.042+pos.y*.019);
    float wet=textureLod(side,deckPoint*.5,1.3).r;
    float rain=rand(floor(vec2(pos.x+pos.z,pos.y)*1.62));
    if(face.x==14.){
      vec2 uv=vec2(dot(pos.xz,face.zy*vec2(-1.,1.))/934.+st.x,pos.y/927.);
      vec3 blocks=texture(office,uv).rgb;
      col=blocks*(.13+rand(floor(uv*vec2(4.,13.)))*.35)+ref*.082+vec3(.008,.015,.022);
      col+=.048*steel*step(.77,fract(uv.x*32.));
    }else if(face.x==15.){
      vec2 roof=abs(fract(pos.xz/34.+.5)-.5);
      col=steel*(.048+.025*rain+.098*step(min(roof.x,roof.y),.04))+ref*.17;
    }
    else if(face.x<3.){
      // The glass has a second set of deep amber office windows behind it.
      // Fade the interior lighting as rays become tangent to the envelope.
      float u=st.x;
      float v=pos.y;
      float floorY=(v-617.)/83.;
      float level=floor(floorY);
      float a=fract(floorY);
      float line=min(a,1.-a);
      float warm=.26+.74*step(.21,rand(vec2(level,floor(u*3.))));
      float zone=smoothstep(.06,.22,u)*(1.-smoothstep(.80,.95,u));
      float lod=clamp(log2(max(.01,fwidth(floorY)*42.)),.0,2.2);
      float strip=.06+.84*u;
      vec2 uv=vec2(.466+.349*strip,.862+.116*a-.052*strip*strip);
      vec3 room=textureLod(side,uv*.5+vec2(.5,.0),lod).rgb;
      float windowU=fract(u*2.35+floor(rand(vec2(level,4.))*10.)*.10);
      vec2 alternate=vec2(.487+.264*windowU,.743+.095*a+.03*windowU*windowU);
      vec3 room2=textureLod(side,alternate*.5+vec2(0,.5),lod).rgb;
      room=mix(room,room2,step(.49,rand(vec2(level,12.))));
      room*=.67+.55*rand(vec2(level,floor(u*30.)));
      float trace=abs(fract(u*30.+.5)-.5);
      float column=smoothstep(.006,.060+min(.21,fwidth(u*30.)*.28),trace);
      float opening=smoothstep(.19,.25,a)*(1.-smoothstep(.922,.982,a))*zone;
      float dark=smoothstep(613.,624.,v);
      if(v<617.&&u<.494)dark=.31*smoothstep(508.,541.,v);
      if(face.x==2.)dark=.91*smoothstep(511.,645.,v);
      float faceted=.67+rand(vec2(floor(u*30.),3.))*.33;
      col=vec3(.017,.023,.040)+steel*(.009+.064*wet+.023*rain);
      col+=ref*(.074+.29*edge)*faceted;
      col+=vec3(.53,.61,.72)*exp(-55.*abs(u-.18+.078*R.x))*(.1+.36*wet+.05*rain+.22*key);
      col+=steel*sheen*.11;
      col+=red*(.096+.28*wet)*exp(-abs(u-.938)*65.);
      col+=steel*exp(-abs(u-.98)*170.)*(.105+.60*wet);
      col+=steel*exp(-abs(u-.102)*310.)*(.070+.60*wet);
      col+=room*warm*dark*opening*(1.-.84*edge)*.87;
      col*=.53+.47*smoothstep(.0,.034,line);
      col*=.49+.51*column;
      col+=steel*(.05+.19*key+.12*wet)*exp(-64.*abs(trace-.056));
      if(face.x==1.){
        // Logo from the original monogram. Keep the red acrylic physically
        // attached to the panels. The lower wordmark is outside the UVs.
        vec2 mark=vec2(.5+(u-.702)*1.814,.395+(v-457.)/307.);
        if(mark.x>.01&&mark.x<.99&&mark.y>.023&&mark.y<.758){
          float ink=texture(front,mark).r;
          float halo=textureLod(front,mark,4.35).r;
          float glow=textureLod(front,mark,5.63).r;
          col+=red*(.37*halo+.118*glow);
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
        col+=lamp*opening*(.17+.28*wet)*smoothstep(2700.,2812.,v);
        col+=lamp*.34*exp(-abs(v-2773.)*.28);
      }
    }else if(face.x==4.)col=vec3(.010,.014,.026)+ref*.08;
    else if(face.x==5.)col=steel*(.46+.33*wet+.18*sin(pos.x*.03))+ref*.41;
    else if(face.x==7.)col=red*(.35+.56*exp(-abs(474.-pos.y)*.019)+.23*wet);
    else if(face.x==8.)col=vec3(.007,.011,.016)+ref*(.075+.27*edge)+steel*(.013+.18*sheen+.124*key);
    else {
      float u=st.x;
      float x=2.*u-1.;
      float w=max(.001,159.*pow(max(.00001,1.-x*x),.41)*(1.-.26*x));
      float dy=30.+477.*(1.-.16*u-.397*u*u-.443*pow(max(u,0.),8.))-pos.y;
      float local=dy*160./w;
      float z=(pos.z-x*32.)/w;
      float shine=pow(max(0.,dot(R,normalize(vec3(-.25,-.67,.68)))),9.);
      vec3 env=pano(vec2(ru,.46+.32*R.y),1.35);
      float seam=abs(fract(pos.x/19.+.5)-.5);
      if(face.x==11.){
        // Two recessed observation galleries with individual glass panels.
        float gallery=clamp((115.-local-28.*u)/(83.-28.*u),.0,1.);
        if(z>.40)gallery=clamp((128.-local-28.*u)/10.,.0,1.);
        float l=clamp((u-.15)*1.46,0.,1.);
        vec2 uv=vec2(.484+.205*l,.465-.152*l+.062*l*l+(.048+.025*l)*gallery);
        vec3 atrium=material(uv,vec2(1,0));
        col=atrium*.94+ref*.11+lamp*(.010+.046*wet);
        if(z>.40)col*=.32;
        col*=.18+.82*smoothstep(.024,.074,seam);
        col+=lamp*.16*exp(-32.*abs(gallery-.82));
      }else if(face.x==13.){
        // Jointed polished roof with warm linear lights and reflected moon.
        vec2 grid=abs(fract(pos.xz/vec2(49.,55.)+.5)-.5);
        float joint=min(grid.x,grid.y);
        vec2 uv=vec2(.334+.25*u,.566+.045*(.22-z)-.103*u);
        vec3 floorLight=material(uv,vec2(1,0));
        col=floorLight*.60+env*.21+steel*(.051+.061*rain+.31*shine);
        col+=lamp*(.1+.19*rain)*exp(-seam*24.);
        col*=.58+.42*smoothstep(.003,.022,joint);
        col+=steel*.19*exp(-abs(joint-.027)*85.);
      }else{
        col=steel*(.077+.16*wet+.24*shine+.038*rain)+env*.26;
        if(face.x==9.)col=steel*(.37+1.24*wet+.64*shine)+env*.45;
        if(face.x==10.)col=steel*(.89+.12*wet)+env*.42;
        if(face.x==12.)col=lamp*(.16+.18*wet);
        col*=.61+.39*smoothstep(.00,.051,seam);
      }
    }
    float fog=smoothstep(3270.,7330.,dist)*.14;
    float cloud=.5+.24*sin(pos.x*.003+pos.z*.005-t*.18)+.18*cos(pos.y*.017+pos.x*.007-t*.16);
    fog+=.36*cloud*exp(-abs(pos.y-1550.+65.*sin(pos.z*.008+t*.35))* .005);
    col=mix(col,vec3(.218,.284,.345),min(.88,fog));
  }
  outPixel=vec4(col,1.);
}
`

// A new swipe carries over angular velocity, including when reversing mid-flight.
export function flight(from,to,velocity=0,tour=false){
  const dist=Math.abs(to-from)
  const duration=tour?15:Math.min(.90,.55+.32*Math.sqrt(dist))
  const v=velocity*duration
  return {duration,sample(t){
    if(t>=duration)return [to,0]
    const p=Math.max(0,t/duration),q=1-p
    // Ease in and out only at the ends of the panorama. In the middle the
    // camera cruises through all account anchors without braking at each one.
    if(tour){
      const ramp=.18, k=Math.min(1,p/ramp,q/ramp), cruise=1/(1-ramp)
      const length=ramp*k*k*k*(1-k*.5)
      const s=cruise*(p<ramp?length:q<ramp?1-ramp-length:p-ramp*.5)
      return [from+(to-from)*s+v*p*q**8,((to-from)*cruise*k*k*(3-2*k)+v*q**7*(1-9*p))/duration]
    }
    const e=p*p*p*(10+p*(-15+6*p))
    return [from+(to-from)*e+v*p*q*q*q*q,((to-from)*30*p*p*q*q+v*q*q*q*(1-5*p))/duration]
  }}
}

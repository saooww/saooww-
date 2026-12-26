// Ardessa · Nightfall. Y increases downwards. Angle is in quarter-turns.
// Only the explicit tour goes behind the building. A swipe stays on the river side.
const TAU=Math.PI*2
export function accountView(index,count){
  if(index<=0||count<=1)return 0
  const views=[0,.355,-.16,.19,-.25,.515]
  if(index<views.length)return views[index]
  // Alternating subdivisions keep later wallets on the same side and the
  // earlier anchors stable when a wallet is added or archived.
  const n=index-5
  const level=2**Math.floor(Math.log2(n))
  const fraction=(n-level+.5)/level
  return -.25+.765*fraction
}

export function pose(position,t){
  const a=position*TAU/4
  const yaw=.065-a+.004*Math.sin(t*.35)
  const lift=Math.sin(a)
  const high=Math.max(0,-lift)
  const low=Math.max(0,lift)
  const rise=low*low/(.248+.752*low*low)
  const d=1580-575*rise-174*high*high+8*Math.cos(.32*t)
  const height=464+600*lift+1820*rise-1230*high*high+7*Math.sin(.31*t)
  const target=436+318*rise+140*high*high
  const pitch=Math.atan2(target-height,d)
  const roll=.012*Math.sin(a*2)+.0015*Math.sin(.33*t)
  const x=.711+.003*rise+.007*Math.sin(a*2)+.003*Math.sin(.29*t)
  const y=.566+.037*rise-.034*high*high+.002*Math.cos(.32*t)
  const f=1.302+.119*rise+.028*Math.sin(a*2)
  return [Math.sin(yaw),Math.cos(yaw),d,height,Math.sin(pitch),Math.cos(pitch),x,y,f,Math.sin(roll),Math.cos(roll),t]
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
  // Loft the closed roof and its curtain wall from the same cross sections.
  // Two swept steel blades enclose a recessed, glazed observation floor.
  const count=64
  function section(i,side){
    const t=.5-.5*Math.cos(Math.PI*i/count),u=2*t-1
    const width=161*Math.pow(Math.max(0,1-u*u),.765)*(1-.24*u)
    const x=268*u,z=-side*width+.12*x
    const base=374-98*t-72*t*t-174*Math.pow(t,13)
    const arc=width/156
    const lip=base+side*arc*39
    const eave=base-arc*15
    const shelf=eave+arc*33
    const wt=(side===1?1:-1)*t
    function P(f,y,dx=0,dz=0){return [x+dx,y,z+side*f*width+dz,wt,y]}
    return {
      t,x,z,lip,P,
      band:[P(0,lip+22),P(0,lip+14),P(-.015,lip+11),P(-.015,lip+5),
        P(0,lip),P(.044,lip+1),P(.084,lip+arc*4),P(.15,eave),
        P(.19,eave+2),P(.192,shelf),P(.24,shelf+2),
        P(.44,shelf+3),P(.45,shelf-arc*21),P(.465,shelf-arc*23),
        P(.54,shelf-arc*22),P(1,shelf-arc*22)]
    }
  }
  for(const s of [-1,1]){
    let L=section(0,s)
    for(let i=1;i<=count;i++){
      const R=section(i,s)
      const mats=[4,5,8,5,9,10,16,9,11,5,12,11,5,8,13]
      for(let k=0;k<mats.length;k++)quad(L.band[k],R.band[k],R.band[k+1],L.band[k+1],mats[k])
      quad(L.band[0],R.band[0],R.P(0,2860),L.P(0,2860),s>0?1:2)
      // The deep ribs catch light at grazing angles. They are physical returns,
      // so the red reveal disappears behind a fin instead of sliding across it.
      if(i%2===0&&i>4&&i<61){
        const {lip,P,t}=R
        const h=t>.245&&t<.75?Math.max(lip,580):lip
        const large=i===48||i===16||i===54||i===10
        const depth=large?7:2.2, w=large?3.5:1.16
        const dx=(R.x-L.x),dz=R.z-L.z,len=Math.hypot(dx,dz)
        const nx=s*dz/len,nz=-s*dx/len
        const beam=(k,d,y)=>P(0,y,k*w*dx/len+nx*d,k*w*dz/len+nz*d)
        const rib=(k,a,l,b,m)=>quad(beam(k,a,h+18),beam(l,b,h+18),beam(l,b,2550),beam(k,a,2550),m)
        rib(-1,-.4,-1,depth,4)
        rib(-1,depth,1,depth,large?8:4)
        rib(1,depth,1,-.4,4)
        if(i===54||i===10)rib(-.28,depth+.2,.28,depth+.2,7)
        if(i===48||i===16)rib(-1,depth+.15,-.76,depth+.15,5)
      }
      if(i%9===0&&i>=15&&i<=45){const f=R.band[9];light(f[0],f[1]-8,f[2]+s*4,11)}
      L=R
    }
  }
  // Aircraft lamps sit on tapered masts at the ends of the crown.
  for(const i of [0,count]){
    const {x,z,lip}=section(i,1)
    const top=lip-(i?23:12)
    for(let j=0;j<8;j++){
      const v=(a,y,r)=>[x+r*Math.cos(a*Math.PI/4),y,z+r*Math.sin(a*Math.PI/4),0,y]
      quad(v(j,top,1),v(j+1,top,1),v(j+1,lip+165,3),v(j,lip+165,3),8)
    }
    light(x,top,z,i?46:27)
  }
  // Three neighbouring blocks below the helicopter path. The skyline
  // stays anchored while the foreground crosses it at street level.
  for(const [x,z,top,half] of [[-650,-300,990,123],[-1030,48,806,155],[-625,322,934,106],[-941,-696,1304,160]]){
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
void main(){
  vec4 a=u[0],b=u[1],c=u[2];
  float t=c.w;
  vec3 col=vec3(0.);
  if(face.x==0.){
    vec2 ray=mat2(c.z,-c.y,c.y,c.z)*((vec2(st.x,1.-st.y)-b.zw)/c.x);
    float az=atan(a.x,a.y)+atan(ray.x,max(.77,b.y-ray.y*b.x));
    float el=ray.y/sqrt(1.+ray.x*ray.x);
    // The distant skyline has negligible parallax compared with the crown.
    float v=.511+el*.86+b.x*.274;
    if(v<.121)v=.121*exp((v-.121)*7.);
    if(v>.80) v=.80+.187*(1.-exp(-(v-.80)*5.35));
    // Distant clouds, skyline and street lights sit on separate depth planes.
    az+=.046*smoothstep(.57,.98,v)*sin(az*2.+t*.006);
    float U=.293+az*.31830988618+.085*(1.+cos(az-2.46))-.35*min(0.,b.x)+(.017*sin(.049*t)+.005*sin(14.*v+.17*t))*(1.-smoothstep(.24,.54,v));
    col=pano(vec2(U,v),.15);
    col=col*vec3(.80,.83,.94)+vec3(.008,.01,.025);
    col+=.084*vec3(.66,.8,1.)*exp(-abs(v-.51)*8.);
    float backlight=exp(-abs(v-.31)*6.-abs(ray.x-.06)*6.);
    col+=vec3(.18,.26,.33)*backlight;
    col*=1.-.33*smoothstep(.87,1.14,v);
  }else if(face.x==6.){
    float r=length(st),blink=face.y<15.?1.:.37+.63*pow(.5+.5*cos(t*3.+pos.x*.018),6.);
    col=(face.y<15.?vec3(.97,.64,.31):vec3(1.,.017,.041))*(2.*exp(-r*7.)+.31*exp(-abs(st.y)*86.-abs(st.x)*3.)+.31*exp(-3.6*r))*blink+vec3(1.,.84,.71)*exp(-r*23.);
    outPixel=vec4(col,1.);return;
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
    float wet=texture(side,vec2(.70+pos.x*.00045,.44+pos.y*.00073)).r;
    float rain=texture(side,vec2(.8+pos.x*.0031+.002*sin(pos.y*.08),.67+pos.y*.0027)).r;
    if(face.x==14.){
      vec2 uv=vec2(dot(pos.xz,face.zy*vec2(-1.,1.))/934.+st.x,pos.y/927.);
      vec3 blocks=texture(office,uv).rgb;
      col=blocks*(.19+rand(floor(uv*vec2(4.,13.)))*.49)+ref*.138+vec3(.019,.032,.054);
      col+=.048*steel*step(.77,fract(uv.x*32.));
    }else if(face.x==15.)col=steel*.11;
    else if(face.x<3.){
      // Interior detail is recessed behind an independent outer skin.
      float u=face.x==1.?st.x:1.+st.x;
      float v=pos.y;
      vec2 uv=vec2(.319+.658*u,v/493.);
      vec3 room=texture(office,uv).rgb;
      float pix=max(.001,fwidth(v/31.));
      float line=abs(fract(v/31.+.5)-.5);
      float slab=1.-smoothstep(.036-pix*.5,.052+pix*.5,line);
      float f=abs(fract(u*46.+.5)-.5);
      float mull=1.-smoothstep(.012,.065+min(.3,fwidth(u*46.)),f);
      float strake=smoothstep(.04,.12,u)*(1.-smoothstep(.875,.945,u));
      float crown=1.-smoothstep(599.,612.,v+32.*(u-.5));
      float seam=abs(u-.947);
      vec3 glass=room*(vec3(.93,.79,.64)+.6*max(0.,room.r-room.b));
      float level=floor(v/31.);
      glass*=.65+.54*smoothstep(.15,.83,rand(vec2(level,floor(u*8.))));
      glass+=lamp*.4*exp(-abs(v-621.)*.4)*strake;
      glass*=1.-.87*crown*strake;
      glass+=vec3(.012,.022,.035)+steel*(.022*rand(cell)+.21*sheen);
      glass*=1.-.61*slab;
      col=glass*(1.-.58*edge)+ref*(.21+.69*edge+.078*rand(cell));
      col+=steel*(.12*key+.018+.09*wet+.052*rain);
      col+=steel*(.095+rain*.34)*exp(-abs(u-.9+.19*R.x)*41.);
      col+=steel*.47*pow(max(0.,dot(R,normalize(vec3(.41,.44,-.8)))),86.);
      col+=vec3(.11,.14,.18)*exp(-abs(v-607.)*.58);
      col*=1.-.48*mull;
      col+=vec3(.17,.21,.23)*(.2+.8*edge)*mull;
      float blade=exp(-abs(u-.928)*123.)+.27*exp(-abs(u-.914)*42.);
      col+=red*.08*exp(-abs(u-.918)*20.);
      col+=red*blade*(.48+.37*cos(v*.016)+.22*key);
      if(u>.21&&u<.87&&v<650.){
        vec2 signUv=vec2((u-.516)*2.40,(v-493.)/204.)+.5;
        if(all(lessThan(abs(signUv-.5),vec2(.5)))){
          float signInk=texture(front,signUv).r;
          float halo=textureLod(front,signUv,4.7).r;
          float glow=textureLod(front,signUv,5.9).r;
          vec3 enamel=mix(vec3(1.46,.125,.165),vec3(1.46,.77,.57),smoothstep(.20,.80,halo));
          if(signUv.y>.79)enamel=vec3(1.,.95,.89);
          col+=red*(.52*halo+.45*glow)+vec3(1.,.36,.27)*.12*halo;
          col=mix(col,enamel,signInk);
        }
      }
      col+=red*(.115+.28*wet)*exp(-abs(u-.54)*8.-abs(v-485.)*.012);
      // Broken bands of reflected traffic and highlights at the two blade edges.
      col+=vec3(.53,.66,.80)*exp(-48.*abs(u-.124))*(.15+.28*wet+.25*rain+.3*key);
      col+=red*(.15+.12*wet)*exp(-abs(u-.174)*114.);
      col+=vec3(.10,.125,.153)*exp(-abs(v-629.)*.068)*(.6+.65*rain);
    }else if(face.x==4.)col=vec3(.025,.037,.057)+ref*.13;
    else if(face.x==5.)col=steel*(.75+.4*wet+.25*sin(pos.x*.03))+ref*.41;
    else if(face.x==7.)col=red*(.54+.22*sin(pos.y*.02)+.13*wet);
    else if(face.x==8.)col=vec3(.03,.047,.069)+ref*(.26+.54*edge)+steel*(.04+.26*sheen+.145*key);
    else if(face.x==16.){
      // Concave return under the brushed crown. Break up the strip reflections.
      float rib=abs(fract(pos.x/15.+.5)-.5);
      col=vec3(.048,.075,.103)+steel*(.29*wet+.26*sheen+.14*(1.-g))+ref*.38;
      col*=.55+.45*smoothstep(.0,.08,rib);
      col+=.032*lamp*(1.+sin(pos.x*.022));
    }
    else if(face.x==11.){
      vec2 uv=vec2(.42+pos.x*.00127,.417+pos.y*.0011);
      float mullion=abs(fract(pos.x/12.)-.5);
      col=texture(office,uv).rgb*vec3(1.69,1.49,1.2)+lamp*(.13+.19*sin(pos.x*.075));
      col*=smoothstep(.0,.10,mullion);
      col+=ref*.18;
    }else{
      vec2 xy=pos.xz;
      vec2 grid=abs(fract(xy/vec2(56.,84.)+.5)-.5);
      float joint=min(grid.x,grid.y);
      float shine=pow(max(0.,dot(R,normalize(vec3(-.35,-.67,.68)))),11.);
      vec3 env=pano(vec2(ru,.46+.32*R.y),1.35);
      col=vec3(.02,.032,.05)+env*.38+steel*(shine+.12*wet+.02*rand(floor(xy/vec2(56.,84.)+.5)));
      if(face.x==9.)col=steel*.69+env*.5;
      if(face.x==13.){
        col=steel*.09+env*.33+steel*(.17*wet+.66*shine+.13*rain);
        col+=lamp*exp(-abs(pos.x-110.)*.016)*(.073+.46*rain);
        col+=steel*(.11+.19*wet)*smoothstep(.025,.055,abs(fract((pos.z-.12*pos.x)/6.)-.5));
        col+=steel*.19*exp(-abs(pos.z-.12*pos.x)*.13);
      }
      if(face.x==12.)col+=lamp*(.05+.19*wet)*abs(sin(pos.x*.044));
      col*=.65+.35*smoothstep(.003,.022,joint);
      col+=steel*.11*exp(-abs(joint-.027)*85.);
    }
    float fog=smoothstep(1640.,6400.,dist)*.32;
    float cloud=.5+.24*sin(pos.x*.003+pos.z*.005-t*.18)+.18*cos(pos.y*.017+pos.x*.007-t*.16);
    fog+=.19*cloud*exp(-abs(pos.y-1130.+65.*sin(pos.z*.008+t*.35))* .005);
    col=mix(col,vec3(.218,.284,.345),min(.88,fog));

  }
  outPixel=vec4(col,1.);
}
`


// A new swipe carries over angular velocity, including when reversing mid-flight.
export function flight(from,to,velocity=0,tour=false){
  const dist=Math.abs(to-from)
  const duration=tour?15:Math.min(2.2,.51+1.52*Math.sqrt(dist))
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

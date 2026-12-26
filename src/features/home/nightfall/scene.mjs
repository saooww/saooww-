// Ardessa — Nightfall. Coordinates in facade units, with Y pointing down.
// Each account anchors one lens, camera altitude, framing and azimuth.
const TAU=Math.PI*2
const stops=[
 [-.5,1470,-1010,.746,.441,1.66,480],
 [ .35,1800,-475,.714,.487,1.32,502],
 [2.44,1800,-244,.74,.58,1.31,533],
 [3.45,1780,120,.665,.575,1.16,590]
]
export function pose(position,t){
 const k=Math.floor(position),p=position-k,i=((k%4)+4)%4
 const a=stops[i],b=stops[(i+1)%4]
 const q=p*p*(3-2*p),h=16*p*p*(1-p)*(1-p)
 let [yaw,d,height,x,y,f,target]=a.map((v,j)=>v+((i===3&&!j?TAU:0)+b[j]-v)*(j?q:p))
 // Match the angular speed on both sides of each anchor even on a long swipe.
 const span=b[0]-a[0]+(i===3?TAU:0)
 yaw+=(1.27-span)*p*(1-p)*(1-2*p)
 yaw+=.009*Math.sin(.63*t)
 height+=Math.sin(t*.51)*10+[43,-142,35,-60][i]*h
 d+=[-100,202,-85,200][i]*h+14*Math.cos(.47*t)
 x+=.004*Math.sin(t*.49)-h*[.015,.035,.01,.025][i]
 y+=.005*Math.sin(t*.44)
 const pitch=Math.atan2(target-height,d),roll=.016*h*(p-.5)*2+.002*Math.sin(t*.75)
 return [Math.sin(yaw),Math.cos(yaw),d,height,Math.sin(pitch),Math.cos(pitch),x,y,f,Math.sin(roll),Math.cos(roll),t]
}
export function geometry(){
 const v=[]
 function tri(a,b,c,mat,nx=0,nz=0){
   for(const p of [a,b,c])v.push(...p,mat,nx,nz)
 }
 function wall(a,b,c,d,...m){tri(a,b,c,...m);tri(a,c,d,...m)}
 function pane(x,z,X,Z,top,t2,btm,b2,uv,mat){
   const L=Math.hypot(X-x,Z-z)
   const [u,j,U,J,w,h,W,H]=uv
   wall([x,top,z,u,j],[X,t2,Z,U,J],[X,b2,Z,W,H],[x,btm,z,w,h],mat,(Z-z)/L,(x-X)/L)
 }
 function strip(x,z,X,Z,y,Y,u,v,w,h,m){pane(x,z,X,Z,y,y,Y,Y,[u,v,w,v,u,h,w,h],m)}
 function light(x,y,z,sz){
   wall([x,y,z,-sz,-sz],[x,y,z,sz,-sz],[x,y,z,sz,sz],[x,y,z,-sz,sz],6,sz)
 }
 const big=[[460,739],[480,717],[482,569],[525,532],[562,505],[563,436],[602,411],[651,376],[655,339],[693,312],[724,293],[728,264],[776,231],[808,207],[830,189],[847,171],[869,140],[871,201],[889,163],[902,131],[913,92],[917,57],[919,57]]
 const small=[[69,1040],[76,968],[83,954],[85,875],[124,844],[180,797],[214,759],[230,745],[245,724],[250,683],[252,776],[268,779],[270,821],[276,829],[278,906],[291,926]]
 for(let j=0;j<2;j++){
   const start=v.length
   const points=j?small:big, D=j?98:176, center=j?-516:0, cz=j?53:0
   const left=points[0][0],right=points.at(-1)[0],r=(right-left)/2,mid=left+r
   const y0=points.at(-1)[1],y1=points[0][1]
   // Parameterise the roof by its two diagonal ridges. Each point of the
   // exterior, including stepped corners, returns to the same glazed spine.
   const tilt=j?122:285
   function roofPanel(x,z,a,X,Z,b){
     function rib(x,z,y){
       const u=(x-center)/r,w=(z-cz)/D
       const t=(u-w)*.5
       const offset=tilt*.5*(w+1)
       const mid=(j?902:424)-t*(j?30:64)
       const rise=j?25:68
       function p(f,h){
         const X=x+f*(center+t*r-x),Z=z+f*(cz-t*D-z)
         return [X,h-tilt*.5*(1+(Z-cz)/D),Z,X,Z]
       }
       const rim=y+offset
       return [p(0,rim),p(.035,rim+1),p(.12,.72*rim+.28*mid),
         p(.22,mid),p(.25,mid+4),p(.25,mid+rise),p(.31,mid+rise+3),p(1,mid+rise+4)]
     }
     const L=rib(x,z,a),R=rib(X,Z,b)
     const layers=[5,11,13,9,14,12,15]
     for(let i=0;i<layers.length;i++)wall(L[i],R[i],R[i+1],L[i+1],layers[i])
   }
   for(let s of [1,-1]){
     const z=cz-D*s
     // Two independent curtain walls with outward facing, readable signage.
     for(let k=1;k<points.length;k++){
       const [u,a]=points[k-1],[U,b]=points[k]
       const x=center+s*(u-mid),X=center+s*(U-mid)
       pane(x,z,X,z,a,b,1528,1528,[u,a,U,b,u,1528,U,1528],1)
       strip(x,z,X,z,1528,2700,u,1090,U,1528,1)
       roofPanel(x,z,a,X,z,b)
       const A=[x,a,z,u,0],B=[X,b,z,U,0]
       wall(A,B,[X,b+2.6,z-.6*s,U,2.6],[x,a+2.6,z-.6*s,u,2.6],5)
     }
     const x=center+s*r
     const roof=j?[[0,y0],[.12,951],[.45,986],[1,y1]]:[[0,y0],[.028,263],[.67,427],[.68,567],[.96,696],[1,y1]]
     const height=u=>{
       let k=1;while(k<roof.length-1&&roof[k][0]<u)k++
       const [l,h]=roof[k-1],[L,H]=roof[k];return h+(H-h)*(u-l)/(L-l)
     }
     const uv=(a,b)=>{
       // Project the night atrium photograph onto the *side* of the solid.
       const u=(a-.028)/.972, q=u/(1.22-.22*u)
       const f=1-.355*q
       return [818+199*q, f*(b-263)+276+133*q]
     }
     const cuts=[...new Set([...roof.map(d=>d[0]),...Array.from({length:27},(_,l)=>l/26)])].sort((a,b)=>a-b)
     for(let l=1;l<cuts.length;l++){
       const a=cuts[l-1],b=cuts[l],Z=z+2*D*s*a,Z2=z+2*D*s*b,A=height(a),B=height(b)
       let Y=j?1040:265
       if(!j&&a>=.028){
         for(let h of [420,714,1060,1320]){
           const lo=Math.max(A,Y),hi=Math.max(B,Y),m=Math.max(A,h),n=Math.max(B,h)
           if(lo<m||hi<n)pane(x,Z,x,Z2,lo,hi,m,n,[...uv(a,lo),...uv(b,hi),...uv(a,m),...uv(b,n)],2)
           Y=h
         }
       } else if(!j){Y=1320;pane(x,Z,x,Z2,A,B,Y,Y,[896,A,916,B,896,1320,916,1320],1)}
       pane(x,Z,x,Z2,j?A:Y,j?B:Y,2700,2700,[a*920,52,b*920,52,a*920,3000,b*920,3000],3)
       roofPanel(x,Z,A,x,Z2,B)
       wall([x,A,Z,0,0],[x,B,Z2,0,0],[x+s*.5,B+3,Z2,0,3],[x+s*.5,A+3,Z,0,3],5)
       if(l%2===0){
         strip(x,Z,x+s*4,Z,A+1,2310,0,0,1,110,4)
         strip(x+s*4,Z,x+s*4,Z+s*1.35,A+1,2310,0,0,1,110,9)
       }
       if(!j&&a>.03&&b<.69){
         for(const level of [678,698,904,1100]){
           const X=x+7*s
           wall([x,level,Z,0,0],[x,level,Z2,200,0],[X,level,Z2,200,9],[X,level,Z,0,9],11)
           strip(X,Z,X,Z2,level,level+3,0,0,30,3,level===698?12:9)
         }
       }
     }
     for(const [u,y,w] of (j?[[95,875,5],[238,754,6]]:[[501,560,5],[596,424,7],[638,390,4],[880,202,5],[906,127,7]])){
       const X=center+s*(u-mid),Z=z-s*w
       strip(X,z,X,Z,y,2180,u-3,y,u,1520,1)
       strip(X,Z,X+w*s,Z,y,2180,u,y,u+w,1520,1)
       strip(X+w*s,Z,X+w*s,z,y,2180,u+w,y,u+w+3,1520,1)
     }
     // Aviation beacon and lightning pole.
     let u=j?249:916,xx=center+s*(u-mid),yy=j?667:36
     strip(xx-s*1.7,z,xx+s*1.7,z,yy,y0+42,0,0,1,5,4)
     light(xx,yy,z,j?43:53)

   }
   for(let p=start;p<v.length;p+=8){let rel=(v[p+2]-cz+D)/(D*2);v[p+1]+=tilt*rel}
 }
 // Steel truss joining the two lobbies, with glass on both sides.
 for(let s of [-1,1]){
   const x=-318-112*s,X=-318+112*s,Z=-s*67
   strip(x,Z,X,Z,982,1092,268,930,526,1037,1)
   for(let k=1;k<11;k++)strip(x+s*k*20,Z-s,x+s*(k*20+1.6),Z-s,995,1074,0,7,10,80,4)
   const y=s===1?982:1092
   wall([x,y,-67,0,0],[X,y,-67,160,0],[X,y,67,160,134],[x,y,67,0,134],4)
 }
 // Background triangle rendered at infinity.
 tri([-1,-1,0,0,0],[3,-1,0,2,0],[-1,3,0,0,2],0)
 // Transparent beacons must be added after the opaque depth pass.
 const raw=new Float32Array(v),out=new Float32Array(v.length)
 let at=0
 for(const pass of [false,true]){
   for(let t=0;t<raw.length;t+=24){
     if((raw[t+5]===6)===pass){out.set(raw.subarray(t,t+24),at);at+=24}
   }
 }
 return out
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
    float az=atan(a.x,a.y)+atan(ray.x,b.y-ray.y*b.x);
    float el=ray.y/sqrt(1.+ray.x*ray.x);
    // The distant skyline has negligible parallax compared with the crown.
    float v=.415+el*.91+b.x*.072;
    if(v>.80) v=.80+.187*(1.-exp(-(v-.80)*5.35));
    // Distant clouds, skyline and street lights sit on separate depth planes.
    az+=.046*smoothstep(.57,.98,v)*sin(az*2.+t*.006);
    float U=.604+az*.31830988618+.085*(1.+cos(az-2.46))+(.017*sin(.049*t)+.005*sin(14.*v+.17*t))*(1.-smoothstep(.24,.54,v));
    col=pano(vec2(U,v),.15);
    col=col*vec3(.80,.83,.94)+vec3(.008,.01,.025);
    col+=.062*vec3(.66,.8,1.)*exp(-abs(v-.51)*8.);
    col*=1.-.33*smoothstep(.87,1.14,v);
  }else if(face.x==6.){
    float r=length(st),blink=.37+.63*pow(.5+.5*cos(t*3.+pos.x*.018),6.);
    col=vec3(1.,.017,.041)*(2.*exp(-r*7.)+.31*exp(-abs(st.y)*86.-abs(st.x)*3.)+.31*exp(-3.6*r))*blink+vec3(1.,.84,.71)*exp(-r*23.);
    outPixel=vec4(col,1.);return;
  }else{
    vec3 cam=vec3(-a.x*a.z,a.w,-a.y*a.z);
    vec3 dir=normalize(pos-cam);
    vec3 n=vec3(face.y,0.,face.z);
    float dist=length(pos-cam),g=abs(dot(dir,n));
    float edge=pow(1.-clamp(g,.0,1.),3.);
    vec2 cell=floor(st/vec2(15.,36.));
    float ripple=(rand(cell)-.5)*.009+.00085*sin(st.y*.12+st.x*.21-t*2.);
    vec3 R=reflect(dir,n);
    float angle=atan(R.x,R.z);float ru=.604+angle*.31830988618+.085*(1.+cos(angle-2.46))+ripple;
    float rv=.52+R.y*.74+(rand(cell.yx)-.5)*.022;
    if(face.x==1.)col=texture(front,st/vec2(1024,1536)).rgb;
    if(face.x==2.)col=texture(side,st/vec2(1122,1402)).rgb;
    if(face.x==3.)col=texture(office,st/vec2(1024,1536)).rgb*.96;
    if(face.x==9.)col=vec3(.22,.27,.325);
    if(face.x==4.)col=mix(vec3(.05,.07,.092),vec3(.18,.23,.26),.74*edge+.23*step(.84,fract(st.y*.12)));
    if(face.x==5.)col=vec3(.64,.586,.711)*(.74+.26*cos(pos.y*.045));
    if(face.x==11.)col=vec3(.06,.091,.115)+texture(office,st*.003).rgb*.26;
    if(face.x==12.)col=vec3(.83,.721,.51);
    if(face.x>=13.){
      // Reflections use the actual plane on each facet of the sloped roof.
      vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
      vec3 rr=reflect(dir,normal);
      vec3 env=pano(vec2(.62+atan(rr.x,rr.z)*.31831+ripple,.52+rr.y*.31),1.25);
      vec2 xy=pos.xz;
      vec2 grid=abs(fract(xy/vec2(23.,31.)+.5)-.5);
      float joint=min(grid.x,grid.y);
      float sheen=pow(max(0.,dot(rr,normalize(vec3(.25,-.63,.69)))),18.);
      float stripe=sin(dot(xy,vec2(.068,.023)))+.12*cos(pos.x*1.77);
      col=vec3(.028,.046,.065)+env*.47+vec3(.28,.34,.43)*(sheen+.047*stripe);
      if(face.x==14.){
        float bars=abs(fract((pos.x-pos.z)/27.)-.5);
        col+=texture(office,(xy+pos.y)*.002).rgb*.64;
        col+=vec3(.86,.56,.27)*smoothstep(.06,.14,bars)*(.4+.27*sin(pos.x*.11)+.24*sin(pos.z*.11));
      }else{
        if(face.x==15.)col+=texture(office,xy*.004).rgb*.29+vec3(.19,.12,.064)*(.53+.32*stripe);
        col*=.47+.53*smoothstep(.02,.07,joint);
        col+=vec3(.093,.116,.14)*exp(-abs(joint-.065)*62.);
      }
    }
    if(face.x<4.){
      vec3 ref=pano(vec2(ru,rv),1.);
      float env=.054+.35*edge+.037*rand(cell);
      if(face.x==2.){
        // Warm atrium floors and the main navigation beacon reflected in wet glass.
        float mullion=abs(fract(st.x*.073)-.5);
        float floorLight=exp(-abs(st.y-567.)*.013);
        col*=vec3(1.09,1.11,1.15);
        col+=vec3(.17,.089,.036)*floorLight*(.25+.75*smoothstep(.12,.48,mullion));
        col+=vec3(.56,.014,.028)*exp(-abs(st.x-982.+14.*R.x)*.26)*(.76+.22*cos(st.y*.013));
        env+=.067;
      }
      col=col*vec3(1.025,1.04,1.085)*(1.-.35*edge)+ref*env;
      col+=vec3(.23,.29,.35)*pow(max(0.,dot(R,normalize(vec3(.86,-.27,.39)))),60.)*(.22+.43*edge);
      col+=vec3(.46,.19,.15)*pow(max(0.,dot(R,normalize(vec3(-.2,.22,-.91)))),150.)*.38;
    }
    float fog=smoothstep(1750.,8550.,dist)*.58;
    float cloud=.5+.24*sin(pos.x*.003+pos.z*.005-t*.55)+.18*cos(pos.y*.017+pos.x*.007-t*.4);
    fog+=.19*cloud*exp(-abs(pos.y-1130.+65.*sin(pos.z*.008+t*.35))* .005);
    col=mix(col,vec3(.218,.284,.345),min(.88,fog));

  }
  outPixel=vec4(col,1.);
}
`


// A new swipe carries over angular velocity, including when reversing mid-flight.
export function flight(from,to,velocity=0,tour=false){
  const dist=Math.abs(to-from)
  const k=((Math.floor(Math.min(from,to))%4)+4)%4
  const duration=tour?12:Math.max(.4,Math.min(2.15,[1.34,1.81,1.32,1.94][k]*Math.pow(dist,.48)))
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

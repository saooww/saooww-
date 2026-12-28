type Bridge = {postMessage(body:{op:"listen"|"stop"}):Promise<string>};
type Recognition = {
  processLocally:boolean; lang:string; continuous:boolean; interimResults:boolean;
  onresult:(event:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void;
  onerror:()=>void; onend:()=>void; start:()=>void; abort:()=>void;
};
type Speech = {
  new():Recognition;
  available(query:{langs:string[]; processLocally:true}):Promise<string>;
};
type Host = Window & {webkit?:{messageHandlers?:{ardessaVoice?:Bridge}};SpeechRecognition?:Speech};
type Capture = {cancel:()=>void; result:Promise<string>};
export type Listen = ()=>Capture;

function native(bridge:Bridge): Listen {
  return ()=>({
    result:bridge.postMessage({op:"listen"}),
    cancel:()=>{ void bridge.postMessage({op:"stop"}).catch(()=>{}); }
  });
}

// Never fall back to network recognition or download a language pack.
export async function localVoice(host:Host, lang:string):Promise<Listen | null> {
  if (host.top!==host.self) return null;
  const bridge=host.webkit?.messageHandlers?.ardessaVoice;
  if (bridge) return native(bridge);
  const Speech=host.SpeechRecognition;
  if (!host.isSecureContext || !host.navigator.mediaDevices?.getUserMedia ||
      !Speech?.available || !("processLocally" in Speech.prototype)) return null;
  return ()=>{
    const mic=new Speech();
    mic.lang=lang;
    mic.continuous=false;
    mic.interimResults=false;
    mic.processLocally=true;
    let cancelled=false;
    const result=Speech.available({langs:[lang],processLocally:true}).then(status=>new Promise<string>((resolve,reject)=>{
      if(cancelled || status!=="available" || host.document.hidden) return reject();
      if (mic.processLocally!==true) return reject();
      mic.onresult=event=>resolve(event.results[0]?.[0]?.transcript ?? "");
      mic.onerror=mic.onend=()=>reject();
      mic.start();
    }));
    return {result,cancel:()=>{cancelled=true;try {mic.abort();} catch { /* No request started */ }}};
  };
}

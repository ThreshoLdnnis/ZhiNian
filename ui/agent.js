'use strict';
const Desk = (() => {
  const pocket=document.documentElement.dataset.runtime==='pocket'||location.protocol==='file:'||new URLSearchParams(location.search).get('mode')==='pocket';
  const params=new URLSearchParams(location.search);
  const scenario=params.get('print') || params.get('lab') || (params.get('inbox')==='demo'?'inbox':params.get('voice')==='demo'?'voice':null);
  const printExample=pocket && ['sent','interrupted','inbox','offline','proactive','paper','quiet','voice'].includes(scenario);
  const breeds={cow:'tuxedo',orange:'ginger',silver:'silver',calico:'calico',blue:'blue'};
  const voices={quiet:'observant',witty:'playful',steady:'practical'};
  let busy=false, last=null;
  const retryKey='dearbit.unconfirmed.turn.'+(pocket?'pocket':'station');
  try {last=JSON.parse(sessionStorage.getItem(retryKey)||'null');}catch{}
  function keep(x){last=x;try{if(x)sessionStorage.setItem(retryKey,JSON.stringify(x));else sessionStorage.removeItem(retryKey);}catch{}}
  async function request(path,method='GET',body) {
    if(printExample)return Pocket.printExample(scenario,path,method,body);
    if(pocket)return Pocket.request(path,method,body);
    let res;
    try {res=await fetch('/api/'+path,{method,cache:'no-store',headers:{'X-MeowBot':'studio',...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});}
    catch{throw Error('工位暂时连不上，草稿还在。');}
    const data=await res.json();
    if(!res.ok){const e=data.detail;throw Error(typeof e==='string'?e:Array.isArray(e)?e.map(x=>x.msg).join('、'):'工位请求失败，可以重试');}
    return data;
  }
  async function write(path,method,body){
    if(busy)throw Error('请等上一件事处理完');busy=true;
    try{return await request(path,method,body);}finally{busy=false;}
  }
  return {pocket,printExample,scenario,breeds,voices,model:null,profile:null,get busy(){return busy;},
    get mode(){return pocket?'pocket':'station';},get title(){return pocket?'此浏览器':'MeowBot 本机工位';},
    get label(){return printExample?'模拟打印机':pocket?'随身体验':this.model?.mode==='deepseek'?'DeepSeek · 工位':'MeowBot · 工位';},
    statusText(){return scenario==='inbox'?'独立的示例信匣，刷新这个标签页可继续体验。':printExample?'此页使用独立的模拟打印机演示回执，数据只保留在当前页面。':pocket?'基础人格和记忆在本浏览器运行。提醒在打开页面时送达，纸条只存电子版。':
        this.model?.mode==='deepseek'?'已配置 '+this.model.model+'，记忆和工具由 MeowBot 管理。':'正在使用 MeowBot 基础模式。连接 DeepSeek 后可以展开自由对话。';},
    read:()=>request(pocket?'state':'state?full_archive=true'),write,receipt:l=>pocket?l.image:'/api/letters/'+encodeURIComponent(l.id)+'/image',
    origin:id=>request('letters/'+encodeURIComponent(id)+'/source'),
    async turn(text,event,voice_seconds=0){
      if(busy)throw Error('请等上一件事处理完');
      if(!last||last.text!==text||last.event!==event||(last.voice_seconds||0)!==voice_seconds)keep({text,event,voice_seconds,request_id:crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('')});
      const result=await write('turn','POST',last);keep(null);return result;
    }};
})();

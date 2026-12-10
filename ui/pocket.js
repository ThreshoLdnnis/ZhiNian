// Portable, local-only subset for the phone preview. The computer edition uses the Python MeowBot APIs.
const Pocket = (() => {
  const key='dearbit.meowbot.pocket.1'; const id=()=>crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('');
  function empty(){return {profile:{name:'鱼鱼',address:'',breed:'tuxedo',voice:'observant',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,chat_times:[],paper_times:[],quiet_start:'22:00',quiet_end:'08:00',paper_limit:2},
    model:{mode:'local'},device:{ready:false},messages:[],letters:[],memories:[],reminders:[],suggestions:[],pause_until:0,recent:[],slots:{}};}
  let session=empty();
  function load(){
    try{const raw=localStorage.getItem(key);if(raw)session=JSON.parse(raw);}catch{}
    return structuredClone(session);
  }
  function save(s) {
    try{localStorage.setItem(key,JSON.stringify(s));}catch{throw Error('浏览器存储空间不足或已关闭，内容未保存。');}
    session=s;
  }
  function say(s,role,text,source,now,voice_seconds=0){s.messages.push({id:id(),role,text,source,created:now,voice_seconds});s.messages=s.messages.slice(-80);}
  function remember(s,text,t){if(!text||text.length>180)throw Error('每条记忆限 1–180 字');const old=s.memories.find(m=>m.text===text);if(!old && s.memories.length>=256)throw Error('请先整理记忆本');s.memories=[{id:old?.id||id(),text,updated:t},...s.memories.filter(x=>x!==old)];}
  function number(n){if(/^\d+$/.test(n))return +n;const d='零一二三四五六七八九';if(n==='两')return 2;if(n.includes('十')){const [a,b]=n.split('十');return (a?d.indexOf(a):1)*10+(b?d.indexOf(b):0);}return d.indexOf(n);}
  function formatPaper(raw) {
    raw=raw.trim().replace(/^(?:请帮我|帮我|给我|请)?(?:打印|写)(?:一张|一封|一份)?[：:，, ]*/,'');
    if(raw.length>1280)throw Error('一张便笺最多 1280 字，请分成两封');
    const q=raw.match(/^(进度|清单|待办|对照)[：:]\s*([\s\S]+)/);
    if(q){
      const items=q[2].split(/[、，,；;\n]/).map(x=>x.trim()).filter(Boolean);
      if(items.length>8)throw Error('请把超过八项的内容拆成两封。');
      if(q[1]==='清单'||q[1]==='待办')return ['手边清单',items.map(t=>({kind:'check',t})),'清单留好了，做完一项就勾掉一项。'];
      const bars=items.map(x=>x.match(/^(.+?)[：:= ]*\s+(\d{1,3})\s*[%％]$/) || x.match(/^([^\d.．+−-]+?)[：:= ]*(\d{1,3})\s*[%％]$/));
      if(q[1]==='进度'&&bars.length&&bars.every(b=>b&&+b[2]<=100))return ['进度手记',bars.map(b=>({kind:'bar',t:b[1].trim(),v:+b[2]})),'把你给的进度画在纸上了。'];
      if(q[1]==='对照'&&items.length&&items.every(x=>/^[^=]+=.+$/.test(x)))return ['桌边对照',items.map(t=>({kind:'text',t:t.replace('=','　|　')})),'放在两栏里，看起来顺手一点。'];
    }
    return ['给你的便笺',[{kind:'text',t:raw}],'这句话值得有一张自己的纸。'];
  }
  function bitmap(title,blocks,name){
    const c=document.createElement('canvas');c.width=384;
    let ctx=c.getContext('2d'), y=16;const draws=[];
    const line=(t,size,x=20,w=344)=>{
      ctx.font=size+'px sans-serif';
      for(const para of t.split('\n')){let row='';
        for(const ch of para){if(row&&ctx.measureText(row+ch).width>w){draws.push(['text',row,size,x,y]);y+=size+9;row='';}row+=ch;}
        draws.push(['text',row,size,x,y]);y+=size+9;
      }
    };
    line('Dearbit.  /  纸念',16);line(title,29);draws.push(['line',y]);y+=18;
    for(const b of blocks){
      if(b.kind==='pair'){
        const start=y;line(b.t,20,20,170);const leftBottom=y;y=start;
        line(b.right,20,208,156);y=Math.max(y,leftBottom)+7;continue;
      }
      if(b.kind==='check')draws.push(['check',y]);
      line(b.t+(b.kind==='bar'?'  '+b.v+'%':''),20,b.kind==='check'?48:20,b.kind==='check'?316:344);
      if(b.kind==='bar'){draws.push(['bar',y,b.v]);y+=17;}y+=7;
    }
    line(name,16);c.height=y+18;ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='black';ctx.strokeStyle='black';ctx.textBaseline='top';
    for(const [k,a,b,x,z] of draws){if(k==='text'){ctx.font=b+'px sans-serif';ctx.fillText(a,x,z);}
      else if(k==='line')ctx.fillRect(20,a+4,344,2);else if(k==='check')ctx.strokeRect(21,a+2,15,15);
      else {ctx.strokeRect(20,a,344,10);if(b)ctx.fillRect(20,a,344*b/100,10);}}
    const pixels=ctx.getImageData(0,0,c.width,c.height);
    for(let i=0;i<pixels.data.length;i+=4){const v=pixels.data[i]<160?0:255;pixels.data[i]=pixels.data[i+1]=pixels.data[i+2]=v;}ctx.putImageData(pixels,0,0);
    return c.toDataURL('image/png');
  }
  function letter(s,text,source,now){
    const [title,blocks,reply]=formatPaper(text), lid=id();
    if(s.letters.length>=80)throw Error('体验信匣已收满 80 封，可在电脑工位继续使用。');
    s.letters.unshift({id:lid,title,source,created:now,state:null,job:null,body:blocks.map(b=>b.t+(b.kind==='bar'?' '+b.v+'%':'')).join('\n'),favorite:false,pinned:false,image:bitmap(title,blocks,s.profile.name)});
    return {letter:lid,state:'digital',reply};
  }
  function reply(s,text,now){
    const lines=personaLines[s.profile.voice];let m;
    if((m=text.match(/^(?:请|帮我)?(?:记住|记下|记一下)[：:,，\s]+([\s\S]+)$/))){remember(s,m[1].trim(),now);return '记在记忆本里了。你随时可以打开它改掉这条。';}
    if((m=text.match(/^(?:忘掉|忘记|删除记忆)[：:,，\s]+(.+)/))){const had=s.memories.some(x=>x.text===m[1]);s.memories=s.memories.filter(x=>x.text!==m[1]);return had?'已经从记忆本移除了。':'没有找到完全相同的记忆。';}
    if(/记得|记住了什么|我的记忆|喜欢什么/.test(text))return s.memories.length?'你留给我的记忆：\n'+s.memories.slice(0,6).map(m=>m.text).join('\n'):'记忆本还是空的。有什么想让我记住的，可以说“记住：……”。';
    if((m=text.match(/^(?:请|帮我)?([一二两三四五六七八九十\d]{1,3})(秒|分钟|小时)后[，, ]*提醒我[：:,， ]*(.{1,180})$/))){
      const n=number(m[1]);if(n<=0)throw Error('请写一个未来的提醒时间');
      const due=now+n*({秒:1,分钟:60,小时:3600}[m[2]]);s.reminders.push({id:id(),text:m[3],due});return '提醒已设好。'+new Date(due*1000).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})+'，'+m[3]+'。';
    }
    if(text==='今天别打扰我'){const t=new Date(now*1000);t.setHours(24,0,0,0);s.pause_until=t.getTime()/1000;return '好，今天的主动聊天和递纸条都暂停了。你留的提醒还在。';}
    if(text==='恢复主动互动'){s.pause_until=0;return '好，主动互动恢复到你设置的时间。';}
    if(noteIntent(text))return '原话记下了，打开草稿就可以在纸面上改。';
    if(/今天不想解释[。！! ]*$/.test(text))return lines.quiet;
    if(/外壳.*(?:合上了|合起来了)/.test(text)&&!/[没不？?]/.test(text))return lines.milestone;
    if(/累|疲惫|烦|难受/.test(text))return lines.tired;
    if(/你能看到|你看见|你看到|你听见/.test(text))return lines.senses;
    if(/^(你好|在吗|hello|hi|嗨)$/i.test(text))return (s.profile.address?s.profile.address+'，':'')+lines.greet;
    if(/提醒我/.test(text))return '要提醒什么事？体验页支持「十分钟后提醒我喝水」这样的相对时间。';
    return '我在随身体验里能帮你记事、提醒、写纸条。想展开聊，可以在电脑工位的设置里连接 DeepSeek。';
  }
  function tick(s,n){
    let changed=false;
    for(const r of s.reminders.filter(x=>x.due<=n)){say(s,'assistant','你留的提醒：'+r.text,'reminder',n);changed=true;}
    s.reminders=s.reminders.filter(x=>x.due>n);
    const d=new Date(n*1000),hm=d.toTimeString().slice(0,5), day=[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
    if(s.slots.day!==day){s.slots={day,used:0};changed=true;}
    const p=s.profile,quiet=p.quiet_start<=p.quiet_end?hm>=p.quiet_start&&hm<p.quiet_end:hm>=p.quiet_start||hm<p.quiet_end;
    if(!quiet&&s.pause_until<=n){
      if(p.chat_times.includes(hm)&&!s.slots['c'+hm]){s.slots['c'+hm]=1;say(s,'assistant','今天有什么想留在纸上的小事？','auto_chat',n);changed=true;}
      if(p.paper_times.includes(hm)&&!s.slots['p'+hm]&&s.slots.used<p.paper_limit&&s.letters.length<80){
        s.slots['p'+hm]=1;s.slots.used++;letter(s,'给今天留一句话，明天可以从这里接着写。','auto_paper',n);changed=true;}
    }
    return changed;
  }
  function markLetter(s,lid,flags) {
    const l=s.letters.find(x=>x.id===lid);
    if(!l)throw Error('找不到这封信');
    if(typeof flags.favorite==='boolean')l.favorite=flags.favorite;
    if(typeof flags.pinned==='boolean'){
      if(flags.pinned)s.letters.forEach(x=>{x.pinned=false;});
      l.pinned=flags.pinned;
    }
  }
  function saveEdited(s,data,n){
    const note=data.note, signature=JSON.stringify(data);
    const old=s.letters.find(l=>l.compose_id===data.request_id);
    if(old){
      if(old.signature!==signature)throw Error('这份草稿已更新，请重新打开');
      return {letter:old.id,state:'digital'};
    }
    if(s.letters.length>=80)throw Error('体验信匣已收满 80 封，请在电脑工位继续。');
    const blocks=note.blocks.map(b=>({kind:b.kind,t:b.text,right:b.right,v:b.value}));
    const lid=id();
    s.letters.unshift({id:lid,title:note.title,source:data.source,body:blocks.map(b=>[b.t,b.right,b.kind==='bar'?b.v+'%':''].filter(Boolean).join(' ')).join('\n'),
      image:bitmap(note.title,blocks,s.profile.name),created:n,state:null,job:null,source_raw:data.raw,source_seconds:data.seconds,
      favorite:false,pinned:false,compose_id:data.request_id,signature});
    return {letter:lid,state:'digital'};
  }
  function sourceOf(s,path){
    const l=s.letters.find(x=>x.id===path.split('/')[1]);
    if(l?.source_raw==null)throw Error('这封信没有保存原话');
    return {raw:l.source_raw,seconds:l.source_seconds};
  }
  function dispatch(path,method,body){
    const s=load(),n=Date.now()/1000;
    if(path==='state'){if(tick(s,n))save(s);return s;}
    if(path.endsWith('/source') && method==='GET')return sourceOf(s,path);
    if(path==='letters/compose' && method==='POST'){const result=saveEdited(s,body,n);save(s);return result;}
    let result={ok:true};
    if(path==='turn'){
      const {request_id,event,text}=body;const repeat=s.recent.find(x=>x.id===request_id);
      if(repeat)return repeat.result;
      if(!text.trim()||text.length>2000)throw Error('请输入 1–2000 字');
      if(event==='letter'||/^打印(清单|进度|对照|[：: ])/.test(text))result=letter(s,text,'letter',n);
      else result={reply:reply(s,text,n),state:'done'};
      say(s,'user',text,event,n,body.voice_seconds);say(s,'assistant',result.reply,event,n);
      s.recent=[{id:request_id,result},...s.recent].slice(0,30);
    } else if(method==='PUT' && /^letters\/[^/]+\/archive$/.test(path)) {
      markLetter(s,path.split('/')[1],body);
    } else if(path==='profile'){
      const valid=t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
      if(!body.name?.trim()||!personaLines[body.voice]||![body.chat_times,body.paper_times].every(a=>a.length<=3&&a.every(valid)&&new Set(a).size===a.length)||!valid(body.quiet_start)||!valid(body.quiet_end))throw Error('请检查名字与时刻，同组的时刻不能重复。');
      s.profile={...body};
    } else if(method==='DELETE' && /^(memories|reminders)\/[^/]+$/.test(path)){const [k,v]=path.split('/');s[k]=s[k].filter(x=>String(x.id)!==v);}
    else throw Error('这项操作需要连接电脑工位。');
    save(s);return result;
  }
  // Interactive scenarios have no hardware access and never touch the reader's stored letters.
  let example=null;
  function printExample(scenario,path,method,body) {
    const now=Date.now()/1000;
    if(!example && scenario==='inbox'){
      try{example=JSON.parse(sessionStorage.getItem('dearbit.archive.example.v1'));}catch{}
    }
    if(!example){
      example=empty();example.device={ready:true,target:'模拟打印机'};
      if(scenario==='inbox'){
        letter(example,'下班回家时，替我看看花店门口那只橘猫。','letter',now-172800);
        Object.assign(example.letters[0],{id:'demo-cat',title:'下班顺路',favorite:true});
        example.letters[0].image=bitmap('下班顺路',[{kind:'text',t:example.letters[0].body}],'鱼鱼');
        letter(example,'清单：无糖茶、便签纸、窗边的薄荷','letter',now-86400);
        example.letters[0].id='demo-list';
      }
      letter(example,'进度：外壳 30%、程序 70%','letter',now);
      Object.assign(example.letters[0],{id:'demo-letter',job:'demo-job',state:scenario==='interrupted'?'unknown':'submitted',attempt:1});
    }
    if(!example.labSetup){
      example.labSetup=true;
      if(scenario==='proactive')say(example,'assistant','窗边有一点光，给今天留句话吗？','auto_chat',now);
      if(scenario==='paper')letter(example,'下班前，给明天的自己留一张小纸条。','auto_paper',now);
      if(scenario==='quiet'){example.letters=[];example.messages=[];say(example,'assistant','演示记录：23:10 在安静时段内，定时纸条已跳过。','lab',now);}
      if(scenario==='offline')example.device.ready=false;
    }
    const keepExample=()=>{if(scenario==='inbox'){try{sessionStorage.setItem('dearbit.archive.example.v1',JSON.stringify(example));}catch{}}};
    if(path==='state'){
      for(const l of example.letters)if(l.state==='queued' && now>=(l.ackAt||0))l.state='submitted';
      keepExample();return structuredClone(example);
    }
    if(method==='GET' && path.endsWith('/source'))return sourceOf(example,path);
    if(method==='POST' && path==='letters/compose'){const result=saveEdited(example,body,now);keepExample();return result;}
    if(method==='POST' && path==='turn'){
      const old=example.recent.find(x=>x.id===body.request_id);if(old)return old.result;
      const result=body.event==='letter'?letter(example,body.text,'letter',now):{reply:reply(example,body.text,now),state:'done'};
      say(example,'user',body.text,body.event,now,body.voice_seconds);say(example,'assistant',result.reply,body.event,now);
      example.recent.push({id:body.request_id,result});keepExample();return result;
    }
    const [resource, key, action]=path.split('/');
    const l=example.letters.find(note=>resource==='jobs'?note.job===key:note.id===key);
    if(!l)throw Error('此信匣演示支持搜索、收藏、置顶和模拟打印。');
    if(method==='PUT' && resource==='letters' && action==='archive')markLetter(example,key,body);
    else if(method==='POST' && resource==='letters' && action==='print' && !l.job){
      Object.assign(l,{job:'job-'+key,state:'queued',attempt:1,ackAt:now+0.8});
    } else if(method==='POST' && resource==='jobs' && action==='retry' && body?.attempt===l.attempt && ['unknown','confirmed','submitted'].includes(l.state)){
      l.attempt++; l.state='queued'; l.ackAt=now+0.8;
    } else if(method==='POST' && resource==='jobs' && action==='confirm' && l.state==='unknown' && body?.attempt===l.attempt)l.state='confirmed';
    else throw Error('发送状态已更新，查看纸条可见最新状态。');
    keepExample();return {ok:true};
  }
  return {printExample,request(path,m,b){return navigator.locks?navigator.locks.request(key,()=>dispatch(path,m,b)):Promise.resolve().then(()=>dispatch(path,m,b));}};
})();

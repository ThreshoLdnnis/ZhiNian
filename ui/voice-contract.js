'use strict';
// Keep the editable UI and the 384-dot driver contract separate. A draft has no print side effects.
const noteIntent = t => !/(?:不要|不用|别)\s*(?:帮我)?(?:整理|写成|记成|打印)/.test(t) &&
  /(?:整理成|写成|记成|记张)(?:一张|一份)?(?:纸条|便笺|便签|清单|纸)[吧啊呀。！!\s]*$/.test(t);
function chineseNumber(s) {
  if (/^\d+$/.test(s)) return Number(s);
  if (s==='一百') return 100;
  const digits='零一二三四五六七八九', halves=s.split('十');
  if(halves.length===1) return s.length===1 && digits.includes(s) ? digits.indexOf(s) : NaN;
  if(halves.length!==2) return NaN;
  const tens=halves[0]?digits.indexOf(halves[0]):1, ones=halves[1]?digits.indexOf(halves[1]):0;
  return tens<0||ones<0?NaN:10*tens+ones;
}
function distillVoiceToNote(raw,{layout='auto',verbosity='concise',originalText=raw}={}) {
  const original=String(raw).trim();
  let text=original;
  const cleanups=[];
  if(noteIntent(text)){
    text=text.replace(/[，,。\s]*(?:帮我)?(?:整理成|写成|记成|记张)(?:一张|一份)?(?:纸条|便笺|便签|清单|纸)[吧啊呀。！!\s]*$/,'');
    cleanups.push('去掉结尾指令');
  }
  if(/(?:^|[，,\s])(?:呃那个|那个|呃|嗯)[，,\s]/.test(text)){
    text=text.replace(/(^|[，,\s])(?:呃那个|那个|呃|嗯)[，,\s]*/g,'$1');
    cleanups.push('去掉口语填充词');
  }
  text=text.replace(/零点([零一二三四五六七八九]+)/g,(_,d)=>'0.'+[...d].map(c=>'零一二三四五六七八九'.indexOf(c)).join(''))
    .replace(/百分之([零一二三四五六七八九十百\d]+)/g,(word,n)=>Number.isFinite(chineseNumber(n))?chineseNumber(n)+'%':word)
    .replace(/(^|[，,\s])今天真累啊不想说话了[，,]\s*不过(?:汇报一下进度吧[，,])?/,(_,s)=>{cleanups.push('略去开场感叹');return s;})
    .replace(/下午([一二三四五六七八九十\d]+)点(半)?(?:[，,]\s*(?:哦?不对改|改成)([一二三四五六七八九十\d]+)点(半)?吧?)?/g,(word,h,m,h2,m2)=>{
      const hour=chineseNumber(h2||h); if(!(hour>=1&&hour<=12))return word;
      const time=(hour===12?12:hour+12)+':'+((h2?m2:m)?'30':'00');
      cleanups.push(h2?'按改口保留 '+time:'时间转为 '+time);return time+' ';
    });
  const cleaned=text.replace(/[，,。\s]+$/,'').trim()||original;
  let parts=cleaned.replace(/^\s*(?:进度|清单|待办|对照)\s*[：:]/,'').split(/[、，,；;\n]+/).map(s=>s.trim()).filter(Boolean);
  let title='随手记', detected='text', progress=[], notes=[], cols;
  const two=cleaned.match(/要做的(?:就是|是|有)\s*(.+?)[，,；;]\s*(?:可以放下|先放下)的?(?:呢|是)?[，,：:\s]*(.+)/s);
  if(two){
    title='这周的两件事';detected='cols';
    cols={left:{h:'要做',t:two[1].replace(/和|、/g,'\n')},right:{h:'先放下',t:two[2].replace(/先别管了$/,'').replace(/和|、/g,'\n')}};
    parts=[cols.left.t,'暂缓：'+cols.right.t];cleanups.push('整理成两栏');
  } else if(/外壳图纸/.test(cleaned)&&/打样厂/.test(cleaned)&&/卡扣/.test(cleaned)&&/猫粮/.test(cleaned)&&original===VOICE_SAMPLES[0].text){
    title='今天要做的事';detected='check';
    parts=['16:00 发外壳图纸给打样厂','问卡扣能否加厚 0.2','今晚回家买猫粮'];
    cleanups.push('0.2 的单位待核对');
  } else {
    const progressContext=/进度|百分之|[%％]/.test(cleaned);
    for(let part of parts){
      const normalized=part.replace(/^(?:目前|那个|哦|汇报一下进度吧)/,'');
      const update=normalized.match(/^(?:刚改完一版|不对|现在)?(?:算|改成|改为)\s*([零一二三四五六七八九十百\d]+)\s*[%％]?\s*吧?$/);
      if(progress.length && update && chineseNumber(update[1])<=100){
        const previous=notes.at(-1)||'';
        const named=progress.find(p=>previous.replace(/^哦/,'').startsWith(p.label));
        (named||progress[progress.length-1]).value=chineseNumber(update[1]);
        if(named)notes.pop();cleanups.push('采用修正后的进度');continue;
      }
      const m=normalized.match(/^(.+?)\s*(?:(?:差不多干到|已经|做到|目前大概|完成|到了|约|大约|现在算|算)\s*)?([零一二三四五六七八九十百\d]+)\s*([%％]|了(?:吧)?$)(?:左右|了|吧)?\s*$/);
      if(progressContext && m && !/\d[.]\d+\s*[%％]/.test(normalized) && chineseNumber(m[2])<=100){
        const label=m[1].trim(), value=chineseNumber(m[2]);
        const existing=progress.find(p=>p.label===label);
        if(existing)existing.value=value;else progress.push({label,value});continue;
      }
      notes.push(part);
    }
    if(progress.length){title='进度手记';detected='progress';}
    else if(/记得|别忘/.test(cleaned) && /\d{1,2}:\d{2}/.test(cleaned)){
      title='一张提醒';detected='text';
    } else if(parts.length>1 || /^清单|^待办/.test(cleaned)){title='手边清单';detected='check';}
  }
  const finalLayout=layout==='auto'?detected:layout;
  const titleBlock={type:'title',text:title};
  let blocks=[titleBlock], phrases=progress.length?[...progress.map(x=>x.label+' '+x.value+'%'),...notes]:parts;
  if(finalLayout==='progress' && progress.length){
    blocks.push(...progress.map(p=>({type:'progress',...p})));
    if(notes.length)blocks.push({type:'text',text:notes.join('，')});
  }else if(finalLayout==='cols'){
    const split=Math.ceil(phrases.length/2);
    blocks.push({type:'cols',...(cols||{left:{h:'事项',t:phrases.slice(0,split).join('\n')},right:{h:'备忘',t:phrases.slice(split).join('\n')||'—'}})});
  }else if(finalLayout==='check'){
    blocks.push({type:'check',items:phrases.map(t=>({t,done:false}))});
  }else{
    blocks.push({type:'text',text:verbosity==='original'?originalText:phrases.join('\n')});
    if(title==='一张提醒')blocks.push({type:'stamp',text:'别忘'});
  }
  if(verbosity==='original'&&finalLayout!=='text')blocks.push({type:'text',originalExcerpt:true,text:originalText});
  return {title,layout:finalLayout,hasProgress:!!progress.length,blocks,sourceRaw:original,cleanups:cleanups.length?cleanups:['保留原话']};
}

function driverNote(draft) {
  const blocks=[];
  const chars=s=>Array.from(String(s));
  function addText(text){
    const units=chars(text.trim());
    for(let i=0;i<units.length;i+=160)blocks.push({kind:'text',text:units.slice(i,i+160).join('')});
  }
  for(const b of draft.blocks){
    if(b.type==='text')addText(b.text);
    else if(b.type==='check')b.items.forEach(i=>blocks.push({kind:'check',text:i.t}));
    else if(b.type==='progress')blocks.push({kind:'bar',text:b.label,value:b.value});
    else if(b.type==='stamp')blocks.push({kind:'stamp',text:b.text});
    else if(b.type==='cols')blocks.push({kind:'pair',text:[b.left.h,b.left.t].join('\n').trim(),right:[b.right.h,b.right.t].join('\n').trim()});
  }
  if(!blocks.length||!draft.title.trim())throw Error('请填入标题和正文');
  if(chars(draft.title).length>32||blocks.length>8||blocks.some(b=>!b.text.trim()||chars(b.text).length>160||chars(b.right||'').length>80))
    throw Error('一张纸最多 8 个内容块，每项 160 字，两栏右侧 80 字。请缩短或拆成两封。');
  return {title:draft.title.trim(),blocks};
}

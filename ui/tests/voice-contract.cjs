/* Exercise the shipped example specification and keep numerical corrections auditable. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ui=path.resolve(__dirname,'..');
const app=fs.readFileSync(path.join(ui,'app.js'),'utf8');
const ctx=vm.createContext({});
vm.runInContext(app.slice(app.indexOf('const VOICE_SAMPLES ='),app.indexOf('const catSrc'))+
    fs.readFileSync(path.join(ui,'voice-contract.js'),'utf8'),ctx);
function note(raw,options={}){
  ctx.raw=raw;ctx.options=options;
  return JSON.parse(vm.runInContext('JSON.stringify(driverNote(distillVoiceToNote(raw,options)))',ctx));
}
const cases=JSON.parse(fs.readFileSync(path.join(ui,'skills/voice-to-note/test_cases.json')));
const notes=cases.map(c=>note([...(c.input.context_messages||[]),...c.input.selected_messages].map(m=>m.text).join('\n')));
assert.equal(notes[0].blocks[0].text.startsWith('16:00'),true);
assert.match(notes[0].blocks[1].text,/0\.2$/);
assert.deepEqual(notes[1].blocks.filter(b=>b.kind==='bar').map(b=>b.value),[45,80]);
assert.equal(notes[2].blocks[0].right,'先放下\n重写首页\n换配色');
assert.deepEqual(notes[3].blocks.map(b=>b.value),[30,90]);
assert.match(notes[4].blocks[0].text,/17:30/);
assert.equal(notes[4].blocks[1].kind,'stamp');
const decimal=note('外壳进度 12.5%');
assert.match(JSON.stringify(decimal),/12\.5%/);
assert.equal(decimal.blocks.some(b=>b.kind==='bar'),false);
assert.equal(note('外壳 50%',{layout:'check',verbosity:'original',originalText:'外壳约百分之四十五'}).blocks.at(-1).text,'外壳约百分之四十五');
assert.throws(()=>note('字'.repeat(1450)),/最多 8 个/);
console.log('五组口述场景、未指定单位、小数百分比、保留原话及纸面容量检查通过。');

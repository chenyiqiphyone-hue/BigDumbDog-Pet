import './dogUi.css';
import {invoke} from '@tauri-apps/api/core';
import {listen,emit} from '@tauri-apps/api/event';
import {EXPRESSION_NAMES} from './expressionLibrary';
import type {DogSettings} from './dogSettings';
let settings:DogSettings; let busy=false; let sortEditing=false; let commonEditing=false;
const status=document.querySelector('#status')!;
const scale=document.querySelector<HTMLInputElement>('#scale')!;
const fields=['alwaysOnTop','clickThroughLocked','occasionalJump','occasionalKiss','autostart','listeningPaused'] as const;
const intervals=['jumpIntervalMinutes','kissIntervalMinutes','jumpRepeats','kissRepeats'] as const;
function renderAutoExpressions(){ for(const [id,value,title] of [['jumpExpression',settings.jumpExpression,'jump-title'],['kissExpression',settings.kissExpression,'kiss-title']] as const){ const select=document.querySelector<HTMLSelectElement>('#'+id)!; select.replaceChildren(); for(const name of EXPRESSION_NAMES){const option=document.createElement('option');option.value=name;option.textContent=name;option.selected=name===value;select.appendChild(option);} document.querySelector<HTMLElement>('#'+title)!.textContent='偶尔 '+value; } }
const commonKey='bigdumbdog.commonActions.v1'; const orderKey='bigdumbdog.expressionOrder.v1';
const readNames=(key:string, fallback:string[])=>{try{const raw=JSON.parse(localStorage.getItem(key)||'null');if(Array.isArray(raw))return raw.filter((x):x is string=>typeof x==='string');}catch{}return [...fallback];};
let expressionOrder=readNames(orderKey,[...EXPRESSION_NAMES]).filter(n=>EXPRESSION_NAMES.includes(n as typeof EXPRESSION_NAMES[number]));
expressionOrder=[...expressionOrder,...EXPRESSION_NAMES.filter(n=>!expressionOrder.includes(n))];
let commonActions=readNames(commonKey,['亲亲','蹦']).filter(n=>EXPRESSION_NAMES.includes(n as typeof EXPRESSION_NAMES[number]));
if(commonActions.length<2)commonActions=['亲亲','蹦']; if(commonActions.length>6)commonActions=commonActions.slice(0,6);
function persist(){localStorage.setItem(orderKey,JSON.stringify(expressionOrder));localStorage.setItem(commonKey,JSON.stringify(commonActions));}
function render(){
 scale.value=String(Math.round(settings.scale*420)); document.querySelector('output')!.textContent=`${Math.round(settings.scale*420)} px`;
 for(const key of fields)document.querySelector<HTMLInputElement>(`#${key}`)!.checked=settings[key];
 for(const key of intervals)document.querySelector<HTMLInputElement>(`#${key}`)!.value=String(settings[key]);
 document.querySelector<HTMLInputElement>('#jumpIntervalMinutes')!.disabled=!settings.occasionalJump; document.querySelector<HTMLInputElement>('#kissIntervalMinutes')!.disabled=!settings.occasionalKiss; document.querySelector<HTMLInputElement>('#jumpRepeats')!.disabled=!settings.occasionalJump; document.querySelector<HTMLInputElement>('#kissRepeats')!.disabled=!settings.occasionalKiss;
 renderAutoExpressions(); renderCommon(); renderExpressions();
}
async function save(patch:Partial<DogSettings>){if(busy)return;busy=true;document.querySelectorAll<HTMLInputElement>('input').forEach(e=>e.disabled=true);try{settings=await invoke<DogSettings>('update_settings',{patch:{...settings,...patch}});render();status.textContent='设置会自动保存';}catch{status.textContent='保存失败，请重试';render();}finally{busy=false;document.querySelectorAll<HTMLInputElement>('input').forEach(e=>e.disabled=false);render();}}
async function playExpression(name:string){status.textContent='正在播放：'+name;try{if(name==='亲亲')await invoke('bigdumbdog_kiss');else if(name==='蹦')await invoke('bigdumbdog_jump');else{const data=await invoke<ArrayBuffer>('custom_expression',{action:name});await emit('bigdumbdog-expression',{bytes:Array.from(new Uint8Array(data))});}status.textContent='已播放：'+name;}catch{status.textContent='表情播放失败：'+name;}}
function renderCommon(){const host=document.querySelector<HTMLDivElement>('#common-actions')!;host.replaceChildren();for(const name of commonActions){const b=document.createElement('button');b.className='hello';b.textContent=name;b.addEventListener('click',()=>void playExpression(name));host.appendChild(b);}const editor=document.querySelector<HTMLDivElement>('#common-editor')!;editor.hidden=!commonEditing;editor.replaceChildren();if(!commonEditing)return;commonActions.forEach((name,index)=>{const row=document.createElement('div');row.className='editor-row';const select=document.createElement('select');for(const option of EXPRESSION_NAMES){const o=document.createElement('option');o.value=option;o.textContent=option;o.selected=option===name;select.appendChild(o);}select.addEventListener('change',()=>{const v=select.value;commonActions=commonActions.filter((_,i)=>i!==index);commonActions.unshift(v);persist();renderCommon();});const remove=document.createElement('button');remove.type='button';remove.textContent='删除';remove.disabled=commonActions.length<=2;remove.addEventListener('click',()=>{if(commonActions.length<=2)return;commonActions.splice(index,1);persist();renderCommon();});row.append(select,remove);editor.appendChild(row);});if(commonActions.length<6){const add=document.createElement('button');add.type='button';add.className='add-action';add.textContent='添加常用动作';add.addEventListener('click',()=>{const next=EXPRESSION_NAMES.find(n=>!commonActions.includes(n));if(next){commonActions.unshift(next);persist();renderCommon();}});editor.appendChild(add);}}
function renderExpressions(){
 const host=document.querySelector<HTMLDivElement>('#expression-list')!; host.replaceChildren();
 expressionOrder.forEach((name,index)=>{
  const row=document.createElement('div'); row.className='expression-row'; row.draggable=sortEditing; row.dataset.index=String(index);
  row.addEventListener('dragstart',e=>{ if(!sortEditing)return; (e as DragEvent).dataTransfer?.setData('text/plain',String(index)); row.classList.add('dragging'); });
  row.addEventListener('dragend',()=>row.classList.remove('dragging'));
  row.addEventListener('dragover',e=>{ if(sortEditing){e.preventDefault();row.classList.add('drag-over');} });
  row.addEventListener('dragleave',()=>row.classList.remove('drag-over'));
  row.addEventListener('drop',e=>{ if(!sortEditing)return; e.preventDefault();row.classList.remove('drag-over');const from=Number((e as DragEvent).dataTransfer?.getData('text/plain'));if(!Number.isInteger(from)||from===index)return;const [moved]=expressionOrder.splice(from,1);expressionOrder.splice(index,0,moved);persist();renderExpressions(); });
  const b=document.createElement('button'); b.type='button'; b.className='expression-name'; b.textContent=name; b.title=name; b.addEventListener('click',()=>{if(!sortEditing)void playExpression(name);}); row.appendChild(b);
  if(sortEditing){const top=document.createElement('button');top.type='button';top.className='expression-top';top.textContent='置顶';top.disabled=index===0;top.addEventListener('click',e=>{e.stopPropagation();if(index===0)return;expressionOrder.splice(index,1);expressionOrder.unshift(name);persist();renderExpressions();});row.appendChild(top);}
  host.appendChild(row);
 });
}
scale.addEventListener('input',()=>{document.querySelector('output')!.textContent=`${scale.value} px`;});scale.addEventListener('change',()=>void save({scale:Number(scale.value)/420}));
for(const key of fields)document.querySelector<HTMLInputElement>(`#${key}`)!.addEventListener('change',e=>void save({[key]:(e.target as HTMLInputElement).checked}));
document.querySelector<HTMLSelectElement>('#jumpExpression')!.addEventListener('change',e=>void save({jumpExpression:(e.target as HTMLSelectElement).value}));
document.querySelector<HTMLSelectElement>('#kissExpression')!.addEventListener('change',e=>void save({kissExpression:(e.target as HTMLSelectElement).value}));
for(const key of intervals)document.querySelector<HTMLInputElement>(`#${key}`)!.addEventListener('change',e=>{const field=e.target as HTMLInputElement;const value=field.valueAsNumber;const max=key.endsWith('Repeats')?10:1440;if(!Number.isInteger(value)||value<1||value>max){status.textContent=`请输入 1–${max} 的整数`;return;}if(value===settings[key])return;void save({[key]:value});});
document.querySelector('#common-edit')!.addEventListener('click',e=>{e.stopPropagation();commonEditing=!commonEditing;document.querySelector<HTMLButtonElement>('#common-edit')!.textContent=commonEditing?'完成编辑':'编辑';renderCommon();});
document.querySelector('#expression-sort')!.addEventListener('click',e=>{e.stopPropagation();sortEditing=!sortEditing;document.querySelector<HTMLButtonElement>('#expression-sort')!.textContent=sortEditing?'完成排序':'排序编辑';persist();renderExpressions();});
document.querySelector('#close')!.addEventListener('click',()=>void invoke('close_context_menu'));document.querySelector('#reset')!.addEventListener('click',()=>void invoke('reset_position'));document.querySelector('#quit')!.addEventListener('click',()=>void invoke('quit_app'));document.addEventListener('keydown',e=>{if(e.key==='Escape')void invoke('close_context_menu');});
async function start(){await listen<DogSettings>('kuro-settings',e=>{settings=e.payload;render();});settings=await invoke<DogSettings>('get_settings');render();}
window.addEventListener('beforeunload',persist);void start().catch(()=>{status.textContent='暂时无法读取设置';});



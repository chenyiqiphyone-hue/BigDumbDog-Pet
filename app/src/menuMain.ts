import './dogUi.css';
import {invoke} from '@tauri-apps/api/core';
import {listen,emit} from '@tauri-apps/api/event';
import {EXPRESSION_NAMES} from './expressionLibrary';
import type {DogSettings} from './dogSettings';
let settings:DogSettings; let busy=false; let sortEditing=false; let commonEditing=false;
let queuedSave:{patch:Partial<DogSettings>;successMessage:string}|undefined;
let expressionNames:string[]=[...EXPRESSION_NAMES];
type ShortcutSlot={keys:number[];expression:string};
let shortcutRecording=-1; const shortcutHeld=new Set<number>();
const status=document.querySelector('#status')!;
const scale=document.querySelector<HTMLInputElement>('#scale')!;
const fields=['alwaysOnTop','clickThroughLocked','occasionalJump','occasionalKiss','autostart','listeningPaused'] as const;
const intervals=['jumpIntervalMinutes','kissIntervalMinutes','jumpRepeats','kissRepeats'] as const;
function renderAutoExpressions(){ for(const [id,value,title] of [['jumpExpression',settings.jumpExpression,'jump-title'],['kissExpression',settings.kissExpression,'kiss-title']] as const){ const select=document.querySelector<HTMLSelectElement>('#'+id)!; select.replaceChildren(); for(const name of expressionNames){const option=document.createElement('option');option.value=name;option.textContent=name;option.selected=name===value;select.appendChild(option);} document.querySelector<HTMLElement>('#'+title)!.textContent='偶尔 '+value; } }
const commonKey='bigdumbdog.commonActions.v1'; const orderKey='bigdumbdog.expressionOrder.v1';
const readNames=(key:string, fallback:string[])=>{try{const raw=JSON.parse(localStorage.getItem(key)||'null');if(Array.isArray(raw))return raw.filter((x):x is string=>typeof x==='string');}catch{}return [...fallback];};
let expressionOrder:string[]=[];
let commonActions:string[]=[];
function applyExpressionNames(names:string[]){
 const clean=[...new Set(names.map(name=>name.trim()).filter(Boolean))];
 expressionNames=clean.length?clean:[...EXPRESSION_NAMES];
 const savedOrder=readNames(orderKey,expressionNames).filter(name=>expressionNames.includes(name));
 expressionOrder=[...savedOrder,...expressionNames.filter(name=>!savedOrder.includes(name))];
 commonActions=readNames(commonKey,['亲亲','蹦']).filter(name=>expressionNames.includes(name));
 if(commonActions.length<2)commonActions=expressionNames.slice(0,2);
 if(commonActions.length>6)commonActions=commonActions.slice(0,6);
 const count=document.querySelector<HTMLElement>('#expression-count');
 if(count)count.textContent=String(expressionNames.length);
}
function persist(){localStorage.setItem(orderKey,JSON.stringify(expressionOrder));localStorage.setItem(commonKey,JSON.stringify(commonActions));}
function render(){
 settings.shortcutSlots=Array.isArray(settings.shortcutSlots)?settings.shortcutSlots.slice(0,2):[];
 scale.value=String(Math.round(settings.scale*420)); document.querySelector('output')!.textContent=`${Math.round(settings.scale*420)} px`;
 for(const key of fields)document.querySelector<HTMLInputElement>(`#${key}`)!.checked=settings[key];
 for(const key of intervals)document.querySelector<HTMLInputElement>(`#${key}`)!.value=String(settings[key]);
 document.querySelector<HTMLInputElement>('#jumpIntervalMinutes')!.disabled=!settings.occasionalJump; document.querySelector<HTMLInputElement>('#kissIntervalMinutes')!.disabled=!settings.occasionalKiss; document.querySelector<HTMLInputElement>('#jumpRepeats')!.disabled=!settings.occasionalJump; document.querySelector<HTMLInputElement>('#kissRepeats')!.disabled=!settings.occasionalKiss;
 renderAutoExpressions(); renderCommon(); renderShortcuts(); renderExpressions();
}
async function save(patch:Partial<DogSettings>, successMessage='设置会自动保存'){if(busy){queuedSave={patch:{...(queuedSave?.patch||{}),...patch},successMessage};return;}busy=true;document.querySelectorAll<HTMLInputElement>('input').forEach(e=>e.disabled=true);try{settings=await invoke<DogSettings>('update_settings',{patch:{...settings,...patch}});render();status.textContent=successMessage;}catch{status.textContent='保存失败，请重试';render();}finally{busy=false;document.querySelectorAll<HTMLInputElement>('input').forEach(e=>e.disabled=false);render();if(queuedSave){const next=queuedSave;queuedSave=undefined;void save(next.patch,next.successMessage);}}}
async function playExpression(name:string){status.textContent='正在播放：'+name;try{if(name==='蹦')await invoke('bigdumbdog_jump');else{const data=await invoke<ArrayBuffer>('custom_expression',{action:name});await emit('bigdumbdog-expression',{bytes:Array.from(new Uint8Array(data))});}status.textContent='已播放：'+name;}catch{status.textContent='表情播放失败：'+name;}}
const keyLabel=(vk:number)=>vk===162?'左Ctrl':vk===163?'右Ctrl':vk===160?'左Shift':vk===161?'右Shift':vk===164?'左Alt':vk===165?'右Alt':vk===20?'CapsLock':vk===9?'Tab':vk===32?'空格':vk===13?'Enter':vk>=65&&vk<=90?String.fromCharCode(vk):`按键${vk}`;
const blockedShortcutKeys=new Set([8,27,91,92,93]);
const shortcutKeyPriority=(vk:number)=>{
 if(vk===162||vk===163)return 10;
 if(vk===160||vk===161)return 20;
 if(vk===164||vk===165)return 30;
 if(vk===20||vk===9)return 40;
 return vk>=65&&vk<=90?100:50;
};
const orderedShortcutKeys=(keys:number[])=>[...keys].sort((a,b)=>shortcutKeyPriority(a)-shortcutKeyPriority(b)||a-b);
function recordShortcutKey(vk:number){
 if(shortcutRecording<0||settings?.listeningPaused)return;
 if(blockedShortcutKeys.has(vk)){status.textContent='Esc、Backspace 和 Win 键不能设置为快捷键';return;}
 shortcutHeld.add(vk);
 if(shortcutHeld.size<2)return;
 const keys=orderedShortcutKeys([...shortcutHeld]);
 const slots=settings.shortcutSlots||[];
 if(!slots[shortcutRecording])return;
 slots[shortcutRecording].keys=keys;
 shortcutRecording=-1;
 renderShortcuts();
 const message=`快捷键已设置：${keys.map(keyLabel).join(' + ')}`;
 status.textContent=message;
 void save({shortcutSlots:slots},message);
}
function renderShortcuts(){const host=document.querySelector<HTMLDivElement>('#shortcut-list');if(!host)return;host.replaceChildren();const slots:ShortcutSlot[]=settings.shortcutSlots||[];slots.forEach((slot,index)=>{const row=document.createElement('div');row.className='shortcut-row';const rec=document.createElement('button');rec.type='button';rec.textContent=shortcutRecording===index?'请按下组合键':(slot.keys.length?orderedShortcutKeys(slot.keys).map(keyLabel).join(' + '):'设置快捷键');rec.addEventListener('click',()=>{shortcutRecording=index;shortcutHeld.clear();renderShortcuts();status.textContent='正在设置快捷键，请同时按下至少两个按键';});const select=document.createElement('select');for(const name of expressionNames){const o=document.createElement('option');o.value=name;o.textContent=name;o.selected=name===slot.expression;select.appendChild(o);}select.addEventListener('change',()=>{slots[index].expression=select.value;void save({shortcutSlots:slots},'快捷键表情已更新');});const remove=document.createElement('button');remove.type='button';remove.textContent='删除';remove.addEventListener('click',()=>{slots.splice(index,1);void save({shortcutSlots:slots},'快捷键已删除');});row.append(rec,select,remove);host.appendChild(row);});const add=document.querySelector<HTMLButtonElement>('#shortcut-add');if(add){add.disabled=slots.length>=2;add.onclick=()=>{if(slots.length>=2)return;slots.push({keys:[],expression:expressionNames[0]});void save({shortcutSlots:slots},'快捷键已添加，请点击“设置快捷键”录入组合键');};}}
function renderCommon(){const host=document.querySelector<HTMLDivElement>('#common-actions')!;host.replaceChildren();for(const name of commonActions){const b=document.createElement('button');b.className='hello';b.textContent=name;b.addEventListener('click',()=>void playExpression(name));host.appendChild(b);}const editor=document.querySelector<HTMLDivElement>('#common-editor')!;editor.hidden=!commonEditing;editor.replaceChildren();if(!commonEditing)return;commonActions.forEach((name,index)=>{const row=document.createElement('div');row.className='editor-row';const select=document.createElement('select');for(const option of expressionNames){const o=document.createElement('option');o.value=option;o.textContent=option;o.selected=option===name;select.appendChild(o);}select.addEventListener('change',()=>{const v=select.value;commonActions=commonActions.filter((_,i)=>i!==index);commonActions.unshift(v);persist();renderCommon();});const remove=document.createElement('button');remove.type='button';remove.textContent='删除';remove.disabled=commonActions.length<=2;remove.addEventListener('click',()=>{if(commonActions.length<=2)return;commonActions.splice(index,1);persist();renderCommon();});row.append(select,remove);editor.appendChild(row);});if(commonActions.length<6){const add=document.createElement('button');add.type='button';add.className='add-action';add.textContent='添加常用动作';add.addEventListener('click',()=>{const next=expressionNames.find(n=>!commonActions.includes(n));if(next){commonActions.unshift(next);persist();renderCommon();}});editor.appendChild(add);}}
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
const eventVk=(event:KeyboardEvent)=>{
 const code=event.code;
 if(/^Key[A-Z]$/.test(code))return code.charCodeAt(3);
 if(/^Digit[0-9]$/.test(code))return code.charCodeAt(5);
 const map:Record<string,number>={ControlLeft:162,ControlRight:163,ShiftLeft:160,ShiftRight:161,AltLeft:164,AltRight:165,CapsLock:20,Tab:9,Space:32,Enter:13,Escape:27,Backspace:8,MetaLeft:91,MetaRight:92,ContextMenu:93};
 return map[code];
};
document.addEventListener('keydown',event=>{if(shortcutRecording<0)return;const vk=eventVk(event);if(vk===undefined)return;event.preventDefault();event.stopPropagation();recordShortcutKey(vk);},{capture:true});
document.addEventListener('keyup',event=>{const vk=eventVk(event);if(vk!==undefined)shortcutHeld.delete(vk);},{capture:true});
void listen<{kind:string;vk?:number}>('kuro-input',e=>{if(e.payload.vk===undefined)return;const vk=e.payload.vk;if(e.payload.kind==='keyDown')recordShortcutKey(vk);else if(e.payload.kind==='keyUp')shortcutHeld.delete(vk);});
document.querySelector('#close')!.addEventListener('click',()=>void invoke('close_context_menu'));document.querySelector('#reset')!.addEventListener('click',()=>void invoke('reset_position'));document.querySelector('#quit')!.addEventListener('click',()=>void invoke('quit_app'));document.addEventListener('keydown',e=>{if(e.key==='Escape')void invoke('close_context_menu');});
async function start(){await listen<DogSettings>('kuro-settings',e=>{settings=e.payload;render();});applyExpressionNames(await invoke<string[]>('list_expressions'));settings=await invoke<DogSettings>('get_settings');render();}
window.addEventListener('beforeunload',persist);void start().catch(()=>{status.textContent='暂时无法读取设置';});




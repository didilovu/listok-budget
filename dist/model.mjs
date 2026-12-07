export const VERSION=1;
export const CURRENCIES=['RUB','EUR','USD','KZT'];
export const TYPES=['expense','income'];
export const CATS={
 expense:['Продукты','Кафе и доставка','Транспорт','Жильё','Покупки','Здоровье','Развлечения','Образование','Подарки','Другое'],
 income:['Зарплата','Подработка','Подарки','Возврат','Другое']
};
export const COLORS=['#537467','#a981a3','#be8b71','#7b8fae','#c1a061','#729c91','#9783a7','#a1a777','#b37388','#8d877d'];
const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
export const empty=()=>({version:VERSION,currency:'RUB',accounts:[],entries:[],history:[]});
export const MAX_CENTS=99999999999;
const hasMoney=(n, signed=false)=>Number.isSafeInteger(n)&&Math.abs(n)<=MAX_CENTS&&(signed||n>0);
export const cents=(str)=>{
 const input=String(str).trim().replace(/[\u0020\u00a0\u202f]/g,'').replace(',','.');
 if(!/^-?\d{1,9}(?:\.\d{1,2})?$/.test(input))return null;
 const [a,b='']=input.replace('-','').split('.');
 return (input.startsWith('-')?-1:1)*(Number(a)*100+Number(b.padEnd(2,'0')));
};
export const dateLocal=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>='1900-01-01'&&d<='2199-12-31'&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const str=(v,max)=>typeof v==='string'&&v.length<=max;
const ident=v=>str(v,120)&&v.length>0;
const clock=v=>str(v,40)&&!Number.isNaN(Date.parse(v));
const accOK=a=>a&&ident(a.id)&&str(a.name,40)&&a.name.trim().length>0&&hasMoney(a.opening,true)&&typeof a.archived==='boolean';
const entryOK=e=>e&&ident(e.id)&&ident(e.account)&&TYPES.includes(e.type)&&hasMoney(e.amount)&&str(e.category,40)&&e.category.trim().length>0&&validDate(e.date)&&str(e.note,200);
export function unpack(raw){
 const s=typeof raw==='string'?JSON.parse(raw):raw;
 if(!s||s.version!==VERSION||!CURRENCIES.includes(s.currency)||!Array.isArray(s.accounts)||!Array.isArray(s.entries)||!Array.isArray(s.history))throw new Error('Этот файл не похож на резервную копию «Листка».');
 const unique=arr=>new Set(arr.map(x=>x.id)).size===arr.length;
 if(!s.accounts.every(accOK)||!unique(s.accounts))throw new Error('В копии есть некорректные счета.');
 const accounts=new Set(s.accounts.map(a=>a.id));
 if(!s.entries.every(x=>entryOK(x)&&accounts.has(x.account))||!unique(s.entries))throw new Error('В копии есть некорректные операции.');
 if(!s.history.every(h=>h&&ident(h.id)&&clock(h.at)&&['account','entry','settings','restore'].includes(h.kind)&&['create','update','delete','restore'].includes(h.action)&&
 [h.before,h.after].every(x=>x===null||(h.kind==='account'?accOK(x):h.kind==='entry'?entryOK(x)&&(x.accountName===undefined||str(x.accountName,40)):h.kind==='settings'?CURRENCIES.includes(x.currency):Number.isSafeInteger(x.entries)&&x.entries>=0)))||!unique(s.history))throw new Error('Журнал изменений в файле повреждён.');
 return {version:VERSION,currency:s.currency,accounts:s.accounts,entries:s.entries,history:s.history};
}
const entrySnapshot=(s,e)=>e?{...e,accountName:s.accounts.find(a=>a.id===e.account)?.name}:null;
const audited=(s,kind,action,before,after)=>({...s,history:[{id:uid(),at:new Date().toISOString(),kind,action,before,after},...s.history]});
export function account(s,fields,id){
 const old=s.accounts.find(x=>x.id===id); if(id&&!old)throw new Error('Счёт не найден.');
 const next={id:old?.id??uid(),name:fields.name.trim(),opening:fields.opening,archived:fields.archived??old?.archived??false};
 if(!accOK(next))throw new Error('Проверь название и начальный остаток.');
 if(s.accounts.some(a=>a.id!==next.id&&!a.archived&&a.name.toLowerCase()===next.name.toLowerCase())&&!next.archived)throw new Error('Активный счёт с таким названием уже есть.');
 if(old&&JSON.stringify(old)===JSON.stringify(next))return s;
 return audited({...s,accounts:old?s.accounts.map(x=>x.id===id?next:x):[...s.accounts,next]},'account',old?'update':'create',old??null,next);
}
export function entry(s,fields,id){
 const old=s.entries.find(x=>x.id===id); if(id&&!old)throw new Error('Операция не найдена.');
 const next={id:old?.id??uid(),account:fields.account,type:fields.type,amount:fields.amount,category:fields.category.trim(),date:fields.date,note:fields.note.trim()};
 const a=s.accounts.find(a=>a.id===next.account);
 if(!entryOK(next))throw new Error('Проверь сумму, категорию и дату.');
 if(!a||(a.archived&&old?.account!==a.id))throw new Error('Выбери активный счёт.');
 if(old&&JSON.stringify(old)===JSON.stringify(next))return s;
 return audited({...s,entries:old?s.entries.map(x=>x.id===id?next:x):[...s.entries,next]},'entry',old?'update':'create',entrySnapshot(s,old),entrySnapshot(s,next));
}
export function removeEntry(s,id){
 const old=s.entries.find(x=>x.id===id); if(!old)throw new Error('Операция не найдена.');
 return audited({...s,entries:s.entries.filter(x=>x.id!==id)},'entry','delete',entrySnapshot(s,old),null);
}
export function currency(s,c){
 if(!CURRENCIES.includes(c))throw new Error('Эта валюта не поддерживается.');
 if(s.accounts.length||s.entries.length||s.history.some(h=>h.kind==='entry'||h.kind==='account'))throw new Error('Выбери валюту до создания первого счёта.');
 return s.currency===c?s:audited({...s,currency:c},'settings','update',{currency:s.currency},{currency:c});
}
export function restore(s,raw){
 const next=unpack(raw);return audited(next,'restore','restore',{entries:s.entries.length},{entries:next.entries.length});
}
export function balance(s,id){
 return s.entries.reduce((n,e)=>e.account!==id?n:n+(e.type==='income'?e.amount:-e.amount),s.accounts.find(x=>x.id===id)?.opening??0);
}
export function balances(s){const out=new Map(s.accounts.map(a=>[a.id,a.opening]));for(const e of s.entries)out.set(e.account,(out.get(e.account)??0)+(e.type==='income'?e.amount:-e.amount));return out;}
export function select(s,month='',accountId='',filter=''){
 return s.entries.filter(e=>(!month||e.date.startsWith(month+'-'))&&(!accountId||e.account===accountId)&&(!filter||e.type===filter)).slice().sort((a,b)=>b.date.localeCompare(a.date)||s.entries.indexOf(b)-s.entries.indexOf(a));
}
export function summary(items){
 let income=0,expense=0;const m=new Map();
 for(const x of items){if(x.type==='income')income+=x.amount;else{expense+=x.amount;m.set(x.category,(m.get(x.category)??0)+x.amount);}}
 return {income,expense,net:income-expense,categories:[...m].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ru')).map(([name,value])=>({name,value,pct:value/expense*100}))};
}

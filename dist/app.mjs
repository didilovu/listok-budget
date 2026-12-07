import * as model from './model.mjs';

const key='listok-v1';
const el=id=>document.getElementById(id);
const view=el('view'), modal=el('modal'), fields=el('fields');
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state, storageError=false, loaded=null;
try { loaded=localStorage.getItem(key); state=loaded?model.unpack(loaded):model.empty(); }
catch { state=model.empty(); storageError=true; }
let page='overview', month=model.dateLocal().slice(0,7), accountId='', typeFilter='', callback, opener;
const num=(n,code=state.currency)=>new Intl.NumberFormat('ru-RU',{style:'currency',currency:code}).format(n/100);
const amountInput=n=>(n/100).toFixed(2).replace('.',',');
const pct=n=>n>0&&n<.1?'менее 0,1 %':new Intl.NumberFormat('ru-RU',{style:'percent',maximumFractionDigits:1}).format(n/100);
const accountName=id=>state.accounts.find(a=>a.id===id)?.name??'Счёт из архива';
const date=d=>new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
const option=(value,name,selected)=>'<option value="'+esc(value)+'"'+(value===selected?' selected':'')+'>'+esc(name)+'</option>';
const label=(text,control)=>'<label>'+text+control+'</label>';
function announce(message){el('status').textContent=message;}
function commit(next,message,recover=false){
 if(storageError&&!recover)throw new Error('Сначала восстановите данные из резервной копии.');
 const current=localStorage.getItem(key);
 if(current!==loaded)throw new Error('Данные изменились в другой вкладке. Перезагрузите страницу и повторите действие.');
 const serialized=JSON.stringify(next);
 localStorage.setItem(key,serialized); loaded=serialized; state=next; storageError=false;
 render(); announce(message);
}
function overview(){
 const items=model.select(state,month,accountId);
 const stats=model.summary(items);
 const visible=items.filter(e=>!typeFilter||e.type===typeFilter);
 const months=[...new Set([model.dateLocal().slice(0,7),month,...state.entries.map(e=>e.date.slice(0,7))])].filter(Boolean).sort().reverse();
 const monthOptions=months.map(m=>option(m,new Intl.DateTimeFormat('ru-RU',{year:'numeric',month:'long',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z')),month)).join('');
 return '<h1>Обзор</h1><section aria-label="Фильтры"><div class="filters">'+label('Месяц','<select id="month">'+option('','Все месяцы',month)+monthOptions+'</select>')+label('Счёт','<select id="account-filter">'+option('','Все счета',accountId)+state.accounts.map(a=>option(a.id,a.name,accountId)).join('')+'</select>')+'</div><div class="stats"><div class="stat">Расходы<strong class="number">'+num(stats.expense)+'</strong></div><div class="stat">Доходы<strong class="number">'+num(stats.income)+'</strong></div></div><p>Разница <strong class="number">'+num(stats.net)+'</strong></p></section><section><h2>Куда уходят деньги</h2>'+
 (stats.categories.length?stats.categories.map((c,i)=>'<div class="category"><div class="row"><strong>'+esc(c.name)+'</strong><span class="number">'+num(c.value)+' · '+pct(c.pct)+'</span></div><div class="track" aria-hidden="true"><span style="width:'+c.pct+'%;background:'+model.COLORS[i%model.COLORS.length]+'"></span></div></div>').join(''):'<p class="muted">За выбранный период расходов пока нет.</p>')+
 '</section><section><h2>Операции</h2>'+label('Тип','<select id="type-filter">'+option('','Все операции',typeFilter)+option('expense','Расходы',typeFilter)+option('income','Доходы',typeFilter)+'</select>')+
 (visible.length?visible.map(e=>'<article class="entry"><div class="row"><strong>'+esc(e.category)+'</strong><strong class="number '+e.type+'">'+(e.type==='income'?'+':'−')+num(e.amount)+'</strong></div><small>'+date(e.date)+' · '+esc(accountName(e.account))+'</small>'+(e.note?'<p>'+esc(e.note)+'</p>':'')+'<div class="actions"><button data-edit-entry="'+esc(e.id)+'">Изменить</button><button class="danger" data-delete-entry="'+esc(e.id)+'">Удалить</button></div></article>').join(''):'<p class="muted">За выбранный период операций пока нет.</p>')+'</section>';
}
function accounts(){
 const balances=model.balances(state);
 return '<div class="row account-head"><h1>Счета</h1><button class="primary" data-new-account>Новый счёт</button></div><section>'+
 (state.accounts.length?state.accounts.map(a=>'<article class="entry"><div class="row"><strong>'+esc(a.name)+'</strong><strong class="number">'+num(balances.get(a.id))+'</strong></div><small>'+(a.archived?'В архиве · ':'')+'Начальный остаток '+num(a.opening)+'</small><div class="actions"><button data-edit-account="'+esc(a.id)+'">Изменить</button></div></article>').join(''):'<p class="muted">Создайте счёт, чтобы записать первую операцию.</p>')+'</section>';
}
const entity={account:'счёт',entry:'операция',settings:'настройки',restore:'резервная копия'};
const verb={create:'Добавление',update:'Изменение',delete:'Удаление',restore:'Восстановление'};
function snapshot(kind,x){
 if(!x)return '—';
 if(kind==='account')return x.name+'\nНачальный остаток '+num(x.opening)+'\n'+(x.archived?'В архиве':'Активен');
 if(kind==='entry')return (x.type==='income'?'Доход':'Расход')+' '+num(x.amount)+'\n'+x.category+'\n'+(x.accountName??accountName(x.account))+'\n'+date(x.date)+(x.note?'\n'+x.note:'');
 if(kind==='settings')return x.currency;
 return 'Операций: '+x.entries;
}
function history(){
 return '<h1>Журнал изменений</h1><section>'+(state.history.length?state.history.map(h=>'<details class="event"><summary><strong>'+verb[h.action]+' · '+entity[h.kind]+'</strong><br><small>'+esc(new Date(h.at).toLocaleString('ru-RU'))+'</small></summary><div class="changes"><div><strong>До</strong><p>'+esc(snapshot(h.kind,h.before))+'</p></div><div><strong>После</strong><p>'+esc(snapshot(h.kind,h.after))+'</p></div></div></details>').join(''):'<p class="muted">Здесь появятся добавления, правки и удаления.</p>')+'</section>';
}
function dataPage(){
 return '<h1>Данные</h1><section><h2>Резервная копия</h2><p>Записи хранятся в этом браузере. Сохраните JSON-файл для переноса или восстановления.</p><div class="actions"><button id="export" '+(storageError?'disabled':'')+'>Скачать копию</button><button id="import">Восстановить из файла</button></div><input id="file" type="file" accept=".json,application/json" hidden></section><section><h2>Валюта</h2>'+label('Валюта учёта','<select id="currency" '+(state.accounts.length||storageError?'disabled':'')+'>'+model.CURRENCIES.map(c=>option(c,c,state.currency)).join('')+'</select>')+'<p class="muted">Валюту можно выбрать до создания первого счёта.</p></section><section><h2>Установка на телефон</h2><p><strong>iPhone.</strong> Откройте приложение в Safari. В меню «Поделиться» выберите «На экран Домой».</p><p><strong>Android.</strong> Откройте приложение в Chrome. В меню выберите «Установить приложение» или «Добавить на главный экран».</p></section>';
}
const pages={overview,accounts,history,tools:dataPage};
function render(focusId){
 for(const b of document.querySelectorAll('[data-page]')){
  if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 }
 view.innerHTML=(storageError?'<p class="card danger" role="alert">Хранилище недоступно или данные повреждены. Для восстановления откройте раздел «Данные».</p>':'')+pages[page]();
 el('add').disabled=storageError;
 if(focusId)el(focusId)?.focus();
}
function open(title,html,action,text='Сохранить'){
 opener=document.activeElement; callback=action; el('modal-title').textContent=title;fields.innerHTML=html;el('error').textContent='';el('submit').textContent=text;modal.showModal();
}
function editAccount(id,after){
 const a=state.accounts.find(a=>a.id===id);
 open(a?'Изменить счёт':'Новый счёт',label('Название','<input name="name" required maxlength="40" value="'+esc(a?.name)+'" autofocus>')+
 label('Начальный остаток','<input name="opening" inputmode="decimal" required value="'+(a?amountInput(a.opening):'0')+'">')+
 (a?label('Статус','<select name="archived">'+option('active','Активный',a.archived?'archived':'active')+option('archived','В архиве',a.archived?'archived':'active')+'</select>'):''),
 f=>{commit(model.account(state,{name:f.get('name'),opening:model.cents(f.get('opening')),archived:f.get('archived')==='archived'},id),'Счёт сохранён.');return after;});
}
function editEntry(id){
 const e=state.entries.find(e=>e.id===id);
 const available=state.accounts.filter(a=>!a.archived||a.id===e?.account);
 if(!available.length){editAccount(undefined,()=>editEntry());return;}
 const type=e?.type??'expense';
 open(e?'Изменить операцию':'Новая операция',
 label('Тип','<select name="type" autofocus>'+option('expense','Расход',type)+option('income','Доход',type)+'</select>')+
 label('Сумма','<input name="amount" inputmode="decimal" required value="'+(e?amountInput(e.amount):'')+'">')+
 label('Счёт','<select name="account">'+available.map(a=>option(a.id,a.name,e?.account??accountId)).join('')+'</select>')+
 label('Категория','<select name="category"></select>')+
 label('Дата','<input name="date" type="date" min="1900-01-01" max="2199-12-31" required value="'+esc(e?.date??model.dateLocal())+'">')+
 label('Заметка','<textarea name="note" maxlength="200">'+esc(e?.note)+'</textarea>'),
 f=>{const next=model.entry(state,{type:f.get('type'),amount:model.cents(f.get('amount')),account:f.get('account'),category:f.get('category'),date:f.get('date'),note:f.get('note')},id);commit(next,'Операция сохранена.');});
 const typeInput=fields.querySelector('[name=type]'),catInput=fields.querySelector('[name=category]');
 const fill=(kind,current)=>{const options=model.CATS[kind];catInput.innerHTML=[...(current&&!options.includes(current)?[current]:[]),...options].map(c=>option(c,c,current)).join('');};
 fill(type,e?.category);
 typeInput.addEventListener('change',()=>fill(typeInput.value));
}
el('close').onclick=()=>modal.close();
el('form').addEventListener('submit',event=>{
 event.preventDefault();
 try{const then=callback(new FormData(event.currentTarget));modal.close();if(then)setTimeout(then,0);}
 catch(error){el('error').textContent=error.message||'Не удалось сохранить данные.';}
});
modal.addEventListener('close',()=>{if(!modal.open)(opener?.isConnected?opener:document.querySelector('[aria-current]'))?.focus();});
el('add').onclick=()=>editEntry();
document.querySelector('nav').addEventListener('click',e=>{
 if(e.target.dataset.page){page=e.target.dataset.page;render();announce('');}
});
view.addEventListener('click',event=>{
 const target=event.target.closest('button');if(!target)return;
 if(target.hasAttribute('data-new-account'))editAccount();
 if(target.dataset.editAccount)editAccount(target.dataset.editAccount);
 if(target.dataset.editEntry)editEntry(target.dataset.editEntry);
 if(target.dataset.deleteEntry){
  const id=target.dataset.deleteEntry,e=state.entries.find(e=>e.id===id);
  open('Удалить операцию?','<p>'+esc(e.category)+' · '+num(e.amount)+'. Запись об удалении останется в журнале.</p>',()=>{commit(model.removeEntry(state,id),'Операция удалена.');},'Удалить');
 }
 if(target.id==='import')el('file').click();
 if(target.id==='export'){
  const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='listok-'+model.dateLocal()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
});
view.addEventListener('change',async event=>{
 const {id,value}=event.target;
 if(id==='month'){month=value;render(id);}
 if(id==='account-filter'){accountId=value;render(id);}
 if(id==='type-filter'){typeFilter=value;render(id);}
 if(id==='currency'){try{commit(model.currency(state,value),'Валюта сохранена.');}catch(e){announce(e.message);}el(id)?.focus();}
 if(id==='file'){
  const file=event.target.files[0];event.target.value='';if(!file)return;
  try{
   const copy=model.unpack(await file.text());
   open('Заменить данные?','<p>В копии '+copy.accounts.length+' сч. и '+copy.entries.length+' оп. Импорт заменит текущие счета, операции и журнал.</p>',()=>{
    commit(model.restore(state,copy),'Резервная копия восстановлена.',true);accountId='';render();
   },'Заменить данные');
  }catch(e){announce(e instanceof SyntaxError?'Файл не содержит корректный JSON.':e.message);}
 }
});
window.addEventListener('storage',event=>{
 if(event.key===key)announce('Данные изменились в другой вкладке. Обновите страницу перед редактированием.');
});
render();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(error=>console.warn('Листок: service worker',error));

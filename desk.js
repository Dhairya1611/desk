'use strict';
const $=s=>document.querySelector(s);
const main=$('#main'),drawer=$('#drawer'),modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=18)=>`<svg class="ico" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${paths[name]||''}</svg>`;
const btn=(act,label,css='',attrs='')=>`<button class="${css}" data-action="${act}" ${attrs}>${label}</button>`;
function link(url,label,cls=''){
  if(!/^https?:\/\//i.test(url)||/^draft$/i.test(label))return esc(label);
  return `<a class="${cls}" href="${esc(url)}" rel="noreferrer noopener" target="_blank">${esc(label)}</a>`;
}
const bold=s=>esc(s).replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>');
function rich(s){
  let html='',pos=0;
  for(const m of s.matchAll(linkRE)){
    html+=esc(s.slice(pos,m.index))+link(m[2],m[1]);
    pos=m.index+m[0].length;
  }
  return (html+esc(s.slice(pos))).replace(/\*\*(.*?)\*\*/g,'<strong>$1</strong>');
}
let d,source,manual=false,timer,activeKey,reading=false,fileHandle,modified;
let saved=[],notes={};
// The shared Pages origin only remembers the local opening preference.
function persist(){return true}
function toast(s){clearTimeout(timer);$('#toast').textContent=s;$('#toast').hidden=false;timer=setTimeout(()=>$('#toast').hidden=true,3100)}
const initial=()=>({tab:'all',q:'',city:'',stage:'',sort:'priority',page:1});
let filters=initial(),updates='latest',journalQuery='',pageSize=8;
const pages={overview:['layout-dashboard','Overview'],updates:['activity','Updates'],saved:['bookmark','Saved'],log:['notebook-text','Search log']};
const view=()=>Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'overview';
const openPanel=(el,content)=>{el.innerHTML=content;if(!el.open)el.showModal();el.scrollTop=0};
const closeBtn=btn('close',icon('x',20),'plain','aria-label="Close"');
const rowBtn=(r,content,cls='')=>btn('detail',content,cls,`data-row="${r.idx}"`);
const flag=(s,color='blue')=>`<span class="flag ${color}">${esc(s)}</span>`;
const status=r=>flag(r.stage,({ask:'blue',open:'green',hold:'amber',closed:'red'})[r.status]);
function saveButton(r,big=false){
  let yes=saved.includes(r.key);
  return btn('save',icon('bookmark',big?18:17)+(big?(yes?'Saved':'Save role'):''),(big?'secondary':'plain')+' save '+(yes?'kept':''),`aria-label="${yes?'Unsave':'Save'} ${esc(r.company+' '+r.title)}" aria-pressed="${yes}" data-row="${r.idx}"`)
}
function logo(company){
 const tone=['lilac','sea','sky','pink'][company.length%4];
 const name=company.trim().split(/\s+/).slice(0,2).map(x=>x[0]).join('').toUpperCase();
 return '<span aria-hidden="true" class="logo '+tone+'">'+esc(name)+'</span>';
}
function ribbon(){
  return `<svg class="wave" viewBox="0 0 310 148" preserveAspectRatio="none" fill="none" aria-hidden="true">${Array.from({length:32},(_,i)=>`<path d="M ${68+i*3} 161 C ${180+i*1.1} ${51+i*2.6}, ${210+i*2} ${185-i*5.6}, 325 ${4+i*3.5}" stroke="white" stroke-opacity="${.13+i*.005}" stroke-width=".85"/>`).join('')}</svg>`
}
function cards(){
  const m=d.stats;
  return `<div class="metrics">${[
    ['apps','Applications',d.applications.length,`${m.open} active · ${m.closed} closed`,'briefcase-business','primary'],
    ['ask','Awaiting reply',m.ask,`At ${m.companies} companies`,'send','blue'],
    ['hold','On hold',m.hold,'Need verification','clock-3','amber'],
    ['fail','Delivery issues',d.fails.length,'Inquiry emails','mail-warning','red']
  ].map(([k,title,num,caption,pic,tone])=>btn('metric',`${k==='apps'?ribbon():''}<span class="metricTop"><span class="tile ${tone}">${icon(pic,19)}</span>${title}</span><strong>${num}</strong><span class="caption">${caption}</span>`,'metric '+tone,`data-type="${k}"`)).join('')}</div>`
}
function nav(){
  $('nav').innerHTML=Object.entries(pages).map(([p,[sym,name]])=>`<a href="#${p}" ${p===view()?'aria-current="page"':''}>${icon(sym,17)}${name}${p==='saved'&&saved.length?`<small>${saved.length}</small>`:''}</a>`).join('')
}
function heading(title,desc){
  return `<div class="heading"><div><h1>${title}</h1><div class="summary">${desc}</div></div>${btn('sync',icon('clock-3',15)+'Updated '+esc(d.stampText),'plain stamp')}</div>`;
}
const criteria=()=>esc(plain(d.sections[0]?.lines[0]||'').split(' · ').slice(1).join(' · '))||'Your local search log';
function side(){
  return `<aside><section class="card focus">
    <div class="sect"><h2>${icon('list-checks',21)}Next steps</h2></div>
    ${d.actions.map((a,i)=>{
      const job=d.rows.find(r=>r.action===a);
      return btn('action','<span class="eyeline">'+flag('Your action','amber')+'<span>'+(/rolling/i.test(a.text)?'Rolling review':'Check details')+'</span></span><strong>'+esc(job?job.company+' · '+job.title:a.title)+'</strong><span>'+esc(job?a.title:plain(a.text).slice(0,138))+'</span><b>Review steps</b>','task','data-i="'+i+'"')
    }).join('')||'<p class="padded">No personal action recorded.</p>'}
    ${d.deadlines.map(r=>rowBtn(r,`<span class="eyeline">${flag(r.deadline.short,'blue')}<span>${/if eligible|conditional/i.test(r.body)?'Conditional cutoff':'Deadline'}</span></span>
      <strong>${esc(r.company)} · ${esc(r.title)}</strong>
      <span>${esc(plain(r.body).slice(0,110))}</span>`,'task')).join('')}
  </section>
  <section class="card recent"><div class="sect"><h2>Latest updates</h2><a href="#updates">View all</a></div>
    <div class="timeline">${recentItems(4)}</div></section>
  <button class="plain bottomLink" data-action="profile">${icon('settings-2',17)} Search profile</button></aside>`
}
function recentItems(max){
  const latest=d.runs[0], summary=latest?.lines.find(x=>!x.startsWith('|'));
  return (summary?btn('latest',`<span class="node green">${icon('check',15)}</span><span><small>${esc(latest.name)}</small><b>${esc(plain(summary.split('**')[1]||summary).slice(0,146))}</b></span>`,'event'):'')+
  d.inquiries.slice(0,max-1).map(r=>rowBtn(r,`<span class="node blue">${icon('send',14)}</span><span><small>${esc(r.short+(r.time?' · '+r.time:''))}</small><b>${esc(r.company)}</b><span>${r.joint?'One inquiry for two openings':'Inquiry sent'}</span></span>`,'event')).join('')
}
const searchBox=(id,ph,value)=>`<label class="search">${icon('search',17)}<input type="search" id="${id}" value="${esc(value)}" placeholder="${ph}" aria-label="${ph}"></label>`;
function tracker(){
  return `<div id="tracking" class="card"><div class="listTop"><h2>${view()==='saved'?'Saved roles':'Role tracker'}</h2>
    ${searchBox('query','Search roles, companies…',filters.q)}
    ${btn('filters',icon('sliders-horizontal',16)+'Filters','secondary','id="filterBtn"')}</div>
    <div id="tabs" class="tabs"></div><div id="result"></div></div>`;
}
const matchTab=(r,v)=>v==='all'||v===r.status||(v==='apps'&&['open','closed'].includes(r.status));
function visibleRows(){
  const {stage,q,city,sort}=filters;
  const pool=d.rows.filter(r=>(view()!=='saved'||saved.includes(r.key))&&(!stage||r.stage===stage)&&(!city||r.location.includes(city))&&q.toLowerCase().trim().split(/\s+/).every(t=>r.keywords.includes(t)||notes[r.key]?.toLowerCase().includes(t)));
  const rank={open:0,ask:1,hold:2,closed:3};
  return pool.sort((a,b)=>sort==='company'?a.company.localeCompare(b.company):sort==='new'?b.stamp-a.stamp:sort==='old'?a.stamp-b.stamp:rank[a.status]-rank[b.status]||b.stamp-a.stamp)
}
function results(){
  const base=visibleRows(),list=base.filter(r=>matchTab(r,filters.tab));
  const pages=Math.max(1,Math.ceil(list.length/pageSize)); filters.page=Math.min(pages,filters.page);
  const start=(filters.page-1)*pageSize,narrow=filters.city||filters.stage||filters.sort!=='priority';
  $('#filterBtn').classList.toggle('sel',!!narrow);
  $('#tabs').innerHTML=[['all','All roles'],['apps','Applications'],['ask','Inquiries'],['hold','On hold']].map(([k,t])=>btn('tab',`${t} <small>${base.filter(r=>matchTab(r,k)).length}</small>`,'',`aria-pressed="${filters.tab===k}" data-type="${k}"`)).join('');
  const filterText=[filters.city,filters.stage,({company:'Company A–Z',new:'Newest first',old:'Oldest first'})[filters.sort]].filter(Boolean).join(' · ');
  const prev=filters.page===1,next=filters.page===pages;
  $('#result').innerHTML=(narrow?`<div class="filterLine">${esc(filterText)} ${btn('reset','Clear filters','text')}</div>`:'')+
  (list.length?`<div class="cols colHead"><span>Company &amp; role</span><span>Location</span><span>Status</span>${btn('sort','Date '+icon(filters.sort==='old'?'chevron-up':'chevron-down',14),'plain')}</div>
   ${list.slice(start,start+pageSize).map(r=>`<div class="record">
    ${rowBtn(r,`<span class="identity">${logo(r.company)}<span class="narrow"><b>${esc(r.company)}${notes[r.key]?icon('square-pen',14):''}</b><span title="${esc(r.title)}">${esc(r.title)}</span></span></span>
    <span class="loc" title="${esc(r.location)}">${esc(r.location||'—')}</span><span class="stage">${status(r)}</span><span class="date" title="${esc(r.date)}">${esc(r.short)}</span>`,'cols')}
    ${saveButton(r)}</div>`).join('')}
    <div class="pager"><span>${start+1}–${Math.min(list.length,start+pageSize)} of ${list.length} roles</span>
      <div>${btn('page',icon('chevron-left',17),'secondary',`aria-label="Previous page" data-page="${filters.page-1}" ${prev?'disabled':''}`)}
      <span>${filters.page} / ${pages}</span>
      ${btn('page',icon('chevron-right',17),'secondary',`aria-label="Next page" data-page="${filters.page+1}" ${next?'disabled':''}`)}</div></div>`:
    `<div class="empty">${icon('bookmark',28)}<h3>${view()==='saved'&&!saved.length?'No saved roles yet':'No matching roles'}</h3>
      ${view()==='saved'&&!saved.length?'<p>Bookmark a role in the tracker to keep it here.</p><a href="#overview">Browse roles</a>':btn('reset','Reset search and filters','secondary')}</div>`);
}

function prose(lines){
  return lines.map(l=>l.startsWith('>')?`<blockquote>${rich(l.slice(1))}</blockquote>`:`<p>${rich(l.replace(/^- /,''))}</p>`).join('')
}
function journalSection(s,expanded=false){
  let content='',table=false;
  for(let l of s.lines){
    if(l.startsWith('|')){
      if(/^\|\s*:?-+/.test(l))continue;
      const tag=table?'td':'th';
      if(!table){content+='<div class="tableScroll"><table>';table=true}
      content+='<tr>'+parts(l).map(x=>`<${tag}>${rich(x)}</${tag}>`).join('')+'</tr>';
    }else{
      if(table){content+='</table></div>';table=false}
      content+=prose([l]);
    }
  }
  if(table)content+='</table></div>';
  return `<details class="card journal" ${expanded?'open':''}><summary>${esc(s.name)}${icon('chevron-down')}</summary><article>${content}</article></details>`;
}
function renderLog(){
  const q=journalQuery.trim().toLowerCase();
  const chunks=d.sections.map(s=>{
    if(!q||s.name.toLowerCase().includes(q))return s;
    const lines=s.lines.filter(l=>l.toLowerCase().includes(q));
    if(lines.some(l=>l.startsWith('|'))&&!lines.includes(s.lines.find(l=>l.startsWith('|'))))lines.unshift(s.lines.find(l=>l.startsWith('|')));
    return {...s,lines};
  }).filter(s=>s.lines.length);
  $('#journal').innerHTML=chunks.map((s,i)=>journalSection(s,!!q||i===0)).join('')||'<p>No matching entries in the log.</p>';
}
function updatePanel(){
  const cats=[['latest','Search reports'],['mail','Mail & decisions'],['alerts','Job alerts'],['fail','Delivery issues'],['dead','Next steps'],['misc','Drafts & exclusions']];
  $('#updateTabs').innerHTML=cats.map(([k,n])=>btn('updateTab',n,'',`data-type="${k}" aria-pressed="${updates===k}"`)).join('');
  let html='';
  if(updates==='latest')html=d.runs.map((s,i)=>journalSection(s,i===0)).join('');
  if(updates==='alerts'){
    const alerts=d.runs.map(s=>({...s,lines:s.lines.filter(l=>/\balerts?\b/i.test(plain(l)))})).filter(s=>s.lines.length);
    html=alerts.map(s=>journalSection(s,true)).join('');
  }
  if(updates==='misc')html=d.sections.filter(s=>['draft','screen'].includes(s.kind)).map(s=>journalSection(s,true)).join('');
  if(updates==='dead')html=d.sections.filter(s=>s.kind==='action').map(s=>journalSection(s,true)).join('')+d.deadlines.map(r=>`<article class="card pad"><h2>${esc(r.deadline.date)} · ${esc(r.company)}</h2><p>${rich(r.body)}</p>${rowBtn(r,'Review role','secondary')}</article>`).join('');
  if(updates==='fail')html=`<p>These notices concern inquiries. They do not change your submitted applications.</p>`+d.fails.map(f=>`<article class="card pad"><h2>${icon('mail-warning')}${esc(f.company)}</h2><p>${esc(f.when)} · ${rich(f.raw)}</p><p>${rich(f.body)}</p>${d.rows.filter(r=>r.failure===f).map(r=>rowBtn(r,esc(r.title),'text')).join(' ')}</article>`).join('');
  if(updates==='mail'){
    const section=(title,arr)=>!arr.length?'':`<section class="card messages"><h2>${title}</h2>${arr.map(r=>`<div class="correspondence">${rowBtn(r,logo(r.company)+`<span><b>${esc(r.company)} · ${esc(r.title)}${r.joint?' + 1 role':''}</b><small>${r.status==='ask'?'Inquiry':'Applied'} ${esc(r.date)}</small></span>`,'message')}
      <p>${rich(r.body)}</p></div>`).join('')}</section>`;
    const back=r=>/auto-reply|acknowledged receipt|“Email sent”/i.test(r.body);
    html=section('Applications and decisions',d.applications)+section('Automatic replies and form confirmations',d.inquiries.filter(back))+
    section('Other inquiries · delivery unconfirmed',d.inquiries.filter(r=>!back(r)));
  }
  $('#feed').innerHTML=html||'<p>No entries in this category.</p>'
}
function render(){
  nav(); const page=view();
  if(page==='overview'||page==='saved'){
    const home=page==='overview';
    main.innerHTML=(home?heading('Job search overview',criteria())+cards():heading('Saved roles','Your bookmarks and notes stay in this tab.'))+
      `<div class="grid">${tracker()}${side()}</div>`;
    results();
  }else if(page==='updates'){
    main.innerHTML=heading('Updates','Search reports, recruiter messages and follow-ups from the log.')+'<div class="tabs full" id="updateTabs"></div><div id="feed" class="feed"></div>';
    updatePanel()
  }else{
    main.innerHTML=heading('Search log','All recorded checks, source links, decisions and screening notes.')+
      `<div class="bar">${searchBox('look','Search the full log…',journalQuery)}${btn('expand','Expand all','secondary')}${btn('download',icon('download',16)+'Download log','secondary')}</div><div class="feed" id="journal"></div>`;
    renderLog()
  }
  const banner=d.warnings.length?'Some entries need review. Check the search log.':'';
  if(manual)main.insertAdjacentHTML('afterbegin','<div class="notice">Example data · Fictional entries '+btn('import','Open your log','secondary')+'</div>');
  if(banner)main.insertAdjacentHTML('afterbegin',`<div class="notice">${esc(banner)}</div>`);
  main.insertAdjacentHTML('beforeend',`<footer>${icon('lock-keyhole',14)} Local file · Times in IST unless noted <a href="#log">View full log</a></footer>`)
}
function box(title,content){
  openPanel(modal,`<div class="sect"><h2 id="modalTitle">${esc(title)}</h2>${closeBtn}</div><div class="pad">${content}</div>`)
}
function actionBlock(a){
  return `<section class="instruction"><h3>${icon('list-checks',19)}Your next step</h3>${prose([a.text])}
      ${a.note?`<details><summary>Suggested message ${icon('chevron-down',15)}</summary><blockquote>${esc(a.note)}</blockquote></details>${btn('copy',icon('copy',16)+'Copy message','secondary',`data-i="${d.actions.indexOf(a)}"`)}`:''}
    </section>`;
}
function detail(r){
  if(!r)return;
  activeKey=r.key;
  const group=r.status==='ask'?'Inquiry':r.status==='hold'?'Lead':'Application';
  const original=r.status==='open'||r.status==='closed';
  const early=/\bindependent(?:ly)?\b/i.test(r.body+' '+r.next);
  const info=[[original?'Applied':r.status==='ask'?'Asked':'Logged',r.date],['Location',r.location||'Unspecified'],['Job ID',r.jobID||'Not listed'],[original?'Submission':'Application',original?(early?'Independent':'Confirmed'):'Not submitted']];
  const dest=r.url?link(r.url,/\/company\//i.test(r.url)?'Company page':'Job listing','primaryButton'):'';
  openPanel(drawer,`<div class="sect"><span class="muted">${group} details</span>${closeBtn}</div><div class="pad">
    <div class="org">${logo(r.company)}<b>${esc(r.company)}</b>${status(r)}</div>
    <h2 id="sheetTitle">${esc(r.title)}</h2>
    <div class="actions">${dest}${r.mail.length?link(r.mail.at(-1).url,'Open email','secondary'):''}${saveButton(r,true)}</div>
    <dl>${info.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${r.action?actionBlock(r.action):''}
    ${r.deadline?`<div class="notice">${icon('calendar-clock')} ${esc(r.deadline.date)} · ${/if eligible|conditional/i.test(r.body)?'Conditional cutoff':'Deadline'}${/unspecified/i.test(r.body)?' · Time zone unverified':''}</div>`:''}
    <article><h3>${r.status==='closed'?'Decision':original?'Application record':r.status==='ask'?'Inquiry and outstanding questions':'Reason for hold'}</h3>
    ${r.joint?'<p>One inquiry covers two openings at this company.</p>':''}
    <p>${rich(r.body)}</p>${r.next?`<p>${rich(r.next)}</p>`:''}
    ${!original?'<p class="policy">Confirm eligibility, compensation and hours before applying. A sent inquiry does not establish delivery.</p>':''}
    ${r.failure?`<h3>Delivery issue</h3><p>${rich(r.failure.raw)} · ${esc(r.failure.when)}</p><p>${rich(r.failure.body)}</p>`:''}
    ${links(r.source).length>1?`<h3>Listing references</h3><p>${rich(r.source)}</p>`:''}</article>
    <div class="notes"><label for="note">Private notes</label><textarea id="note" placeholder="Add a follow-up or an interview note…" maxlength="5000">${esc(notes[r.key]||'')}</textarea>
    <small id="noteInfo">Cleared when you reload this tab</small></div>
  </div>`);
}
function filterBox(){
  const select=(id,title,options)=>`<label class="entry">${title}<span><select id="${id}">${options.map(([k,t])=>`<option value="${esc(k)}" ${filters[id]===k?'selected':''}>${esc(t)}</option>`).join('')}</select>${icon('chevron-down',16)}</span></label>`;
  const distinct=x=>Array.from(new Set(x)).filter(Boolean).sort().map(s=>[s,s]);
  box('Filter roles',
    select('city','Location',[['','All locations'],...distinct(d.rows.flatMap(r=>r.location.split(/, | or /)))])+
    select('stage','Status',[['','Any status'],...distinct(d.rows.map(r=>r.stage))])+
    select('sort','Sort by',[['priority','Active applications first'],['new','Newest date'],['old','Oldest date'],['company','Company A–Z']])+
    `<div class="actions">${btn('apply-filters','Show roles','primaryButton')}${btn('reset','Reset','secondary')}</div>`)
}
function syncBox(){
 if(!d){chooseFile();return}
 box('Local file', '<article><p>'+esc(d.stampText)+'</p><p>'+(fileHandle?'The page checks your selected file every minute while visible.':'Reopen your file to view newer changes.')+'</p><p>Bookmarks and notes last until this tab is reloaded or disconnected. No log is uploaded.</p><div class="actions">'+(fileHandle?btn('refresh','Refresh now','primaryButton'):'')+btn('import','Open another log','secondary')+btn('disconnect','Disconnect','secondary')+'</div></article>')
}
function profile(){
 box('Search profile','<article>'+prose(d.sections[0].lines)+'<p>External links open only when you select them. No mail or applications are sent from this page.</p></article>')
}
function showUpdates(which){
  updates=which;
  if(view()!=='updates')location.hash='updates';
  else {updatePanel();window.scrollTo(0,0)}
}
function download(){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([source.text+'\n'],{type:'text/markdown'}));
  a.download='Job-search-log.md'; a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
}
function goToTable(){
  if($('#tracking').getBoundingClientRect().top<0||$('#tracking').getBoundingClientRect().top>innerHeight*.45)$('#tracking').scrollIntoView({block:'start'})
}
document.addEventListener('click',async e=>{
  if([drawer,modal].includes(e.target)){
    const b=e.target.getBoundingClientRect();
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)e.target.close()
  }
  const el=e.target.closest('[data-action]');if(!el)return;
  const {action,type,row,page,i}=el.dataset,r=d?.rows[row];
  switch(action){
    case 'close': el.closest('dialog').close(); break;
    case 'sync': syncBox();break;
    case 'disconnect':location.reload();break;
    case 'refresh':modal.close();checkLocal(true);break;
    case 'local':openPrivate(true);break;
    case 'forget':{
      try{localStorage.removeItem(shortcutKey)}catch{}
      welcome();toast('Automatic opening disabled for this browser');break
    }
    case 'sample':sample();break;
    case 'import':chooseFile();break;
    case 'profile':if(d)profile();break;
    case 'detail':detail(r);break;
    case 'action':{
      const a=d.actions[i],job=d.rows.find(j=>j.action===a);
      if(job)detail(job);else box('Review action',actionBlock(a));break
    }
    case 'save':{
      const yes=saved.includes(r.key);
      saved=yes?saved.filter(k=>k!==r.key):[...saved,r.key];
      const stored=persist('saved',saved);
      toast((yes?'Bookmark removed':'Role saved')+(stored?'':' for this session only'));
      nav(); if($('#result'))results();
      if(drawer.open)drawer.querySelector('.save').outerHTML=saveButton(r,true);
      break
    }
    case 'copy':{
      const message=d.actions[i].note;
      try{await navigator.clipboard.writeText(message);toast('Message copied')}
      catch{const block=el.closest('.instruction').querySelector('blockquote');block.parentElement.open=true;getSelection().selectAllChildren(block);toast('Text selected. Copy with ⌘C or Ctrl+C.')}break
    }
    case 'metric':
      if(type==='fail'){showUpdates('fail');break}
      filters={...initial(),tab:type};$('#query').value='';results();goToTable();break;
    case 'tab':filters.tab=type;filters.page=1;results();break;
    case 'filters':filterBox();break;
    case 'apply-filters':
      for(let k of ['city','stage','sort'])filters[k]=$('#'+k).value;
      filters.page=1;
      if(filters.stage&&!d.rows.some(j=>j.stage===filters.stage&&matchTab(j,filters.tab)))filters.tab='all';
      modal.close();results();break;
    case 'reset':modal.close();filters=initial();$('#query').value='';results();break;
    case 'sort':filters.sort=filters.sort==='new'?'old':'new';filters.page=1;results();break;
    case 'page':filters.page=Number(page);results();goToTable();break;
    case 'latest':showUpdates('latest');break;
    case 'updateTab':showUpdates(type);break;
    case 'download':download();break;
    case 'expand':{
      let expand=el.textContent==='Expand all';document.querySelectorAll('#journal details').forEach(t=>t.open=expand);el.textContent=expand?'Collapse all':'Expand all';break
    }
  }
});
document.addEventListener('input',({target:e})=>{
  if(e.id==='query'){filters.page=1;filters.q=e.value;results()}
  if(e.id==='look'){journalQuery=e.value;renderLog();$('#main [data-action="expand"]').textContent=journalQuery?'Collapse all':'Expand all'}
  if(e.id==='note'){
    notes[activeKey]=e.value;
    $('#noteInfo').textContent=persist('notes',notes)?'Saved until this tab reloads':'Available this session only';
    if($('#result'))results()
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!drawer.open&&!modal.open&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){
    const input=$('#query')||$('#look');if(input){e.preventDefault();input.focus()}
  }
});
window.addEventListener('hashchange',()=>{
  drawer.close();modal.close();filters=initial();journalQuery='';
  if(d)render();window.scrollTo(0,0)
});
function applySource(data,temporary=false){
  const parsed=parseJournal(data);
  if(!parsed.sections.length||(!parsed.rows.length&&!/job search/i.test(parsed.sections[0].name)))throw Error('Unrecognized log');
  const hadData=!!d;const changed=!d||data.text!==source.text||manual!==temporary;
  if(changed){
    document.body.classList.remove('welcome');manual=temporary;d=parsed;source=data;
    drawer.close();modal.close();render();
    if(hadData)toast(temporary?'Example ready':'Updated from file')
  }
  return changed;
}


const shortcutKey='desk.openOnMac.v1';
function prefersLocal(){
  try{return localStorage.getItem(shortcutKey)==='yes'}catch{return false}
}
function openPrivate(remember){
  if(remember){try{localStorage.setItem(shortcutKey,'yes')}catch{}}
  const section=['#updates','#log','#saved'].includes(location.hash)?location.hash:'';
  // Top-level navigation only. The public page never reads from the private service.
  location.replace('http://127.0.0.1:49731/'+section);
}
function welcome(){
  document.body.classList.add('welcome');
  main.innerHTML=`<section class="start card">
    <div class="splash">${ribbon()}<span>${icon('briefcase-business',28)}</span><h1>Job Desk</h1>
    <p>Track applications, recruiter replies and deadlines in one place.</p></div>
    <div class="opening">
      <button class="primaryButton launch" data-action="local">Open on this Mac ${icon('chevron-right',18)}</button>
      <p>${icon('lock-keyhole',17)}<span>Use your paired browser on the Mac running Job Desk. This browser will open the dashboard automatically next time. Your data stays on your Mac.</span></p>
      ${prefersLocal()?btn('forget','Stop opening automatically','text'):''}
      <details><summary>Other options</summary>
      <p>Preview the layout with example data or view a local copy in this tab.</p>
      <div class="actions">${btn('sample','View example','secondary')}${btn('import','Offline copy','secondary')}</div></details>
    </div></section>`;
}
function sample(){
 const demo=`# Example job search
Updated 1 Jan 2026 · Example data
These fictional entries illustrate how a local search log appears in Desk.

## Action needed
**Check the example portfolio request.** Review the required attachment before the interview.

## Example search report
**One sample application and two inquiries.** Choose your own Markdown file for real updates.
- This example alert illustrates how a job alert appears in the Updates tab.

## Confirmed applications without a rejection
| Date | Company and role | Latest evidence | Next step |
| --- | --- | --- | --- |
| 1 Jan 2026 | [Northstar Example · Software Engineer](https://example.com/) · Westport | Sample application received. | Review the example portfolio request. |

## Inquiries awaiting answers
| Date | Opening | Evidence |
| --- | --- | --- |
| 1 Jan 2026 | [Orbit Example · Web Developer](https://example.com/) · Eastport | Sample inquiry about the work schedule. |
| 1 Jan 2026 | [Sprucelab Example · Product Engineer](https://example.com/) · Westport | Sample inquiry about employment terms. |

## On hold
| Date | Opening | Status |
| --- | --- | --- |
| 1 Jan 2026 | [Harbor Example · Developer](https://example.com/) · Southport | The example vacancy needs a verified contact. |`;
 applySource({text:demo,mtime:'2026-01-01'},true)
}
async function showFile(f,h){
  try{
    if(!f||f.size>15e6||!/\.(md|txt)$/i.test(f.name))throw Error();
    const payload={text:await f.text(),mtime:new Date(f.lastModified).toISOString()};
    if(!parseJournal(payload).sections.length)throw Error();
    filters=initial();updates='latest';journalQuery='';
    fileHandle=h||null;modified=f.lastModified;
    applySource(payload);modal.close();render();
    if(view()!=='overview')location.hash='overview';
    toast(h?'Connected · checking every minute':'File opened · reselect to refresh')
  }catch{toast('Open a valid Markdown search log.')}
}
async function chooseFile(){
  if(!window.showOpenFilePicker){$('#import').click();return}
  try{
    const [h]=await window.showOpenFilePicker({id:'search-log',multiple:false,types:[{description:'Markdown search log',accept:{'text/plain':['.md','.txt']}}]});
    await showFile(await h.getFile(),h)
  }catch(e){
    if(e.name!=='AbortError')$('#import').click();
  }
}
async function checkLocal(requested=false){
  if(!fileHandle||reading||document.hidden||drawer.open||modal.open)return;
  reading=true;
  const handle=fileHandle;
  try{
    const f=await handle.getFile();
    if(f.size>15e6)throw Error();
    if(requested||f.lastModified!==modified){
      const text=await f.text();
      if(!text||handle!==fileHandle||drawer.open||modal.open)return;
      const changed=applySource({text,mtime:new Date(f.lastModified).toISOString()});
      modified=f.lastModified;
      if(requested&&!changed)toast('Already up to date');
    }
    $('#reconnect')?.remove()
  }catch{
    if(!$('#reconnect'))main.insertAdjacentHTML('afterbegin','<div class="notice" id="reconnect">File unavailable. Showing the last snapshot. '+btn('import','Reconnect','text')+'</div>')
  }finally{reading=false}
}
$('#import').addEventListener('change',async e=>{
 const f=e.target.files[0];if(f)await showFile(f);e.target.value='';
});
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i,16));
if(window.top===window.self && (location.hash==='#mac'||(location.hash!=='#viewer'&&prefersLocal()))){
  openPrivate(false);
}else welcome();
setInterval(checkLocal,60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkLocal()});

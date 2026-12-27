'use strict';
const $=s=>document.querySelector(s);
const main=$('#main'),drawer=$('#drawer'),modal=$('#modal');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(name,size=18)=>`<svg class="ico" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">${paths[name]||''}</svg>`;
const btn=(act,label,css='',attrs='')=>`<button class="${css}" data-action="${act}" ${attrs}>${label}</button>`;
let d,timer,reading=false,previous='',checked,stale=false;
let saved=[];
try{saved=JSON.parse(localStorage.getItem('desk.public.bookmarks')||'[]');if(!Array.isArray(saved))saved=[]}catch{}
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

function criteria(){
 return [['map-pin','India · Hybrid'],['banknote','Above ₹15 LPA'],['clock-3','9 AM – 4, 5 or 6 PM IST'],['calendar-days','30 days’ notice']].map(([sym,v])=>`<span class="criteria">${icon(sym,16)}${v}</span>`).join('');
}
function task(r,deadline=false){
  return rowBtn(r,`<span class="eyeline">${flag(deadline?r.deadline:'Action needed',deadline?'blue':'amber')}<span>${deadline?esc(r.deadlineLabel||'Deadline'):'Follow-up'}</span></span>
    <strong>${esc(r.company)} · ${esc(r.title)}</strong><span>${esc(deadline?r.dueNote||'Review the deadline.':r.action)}</span><b>View details</b>`,'task');
}
function side(){
  const items=d.actions.map(r=>task(r)).join('')+d.deadlines.map(r=>task(r,true)).join('');
  return `<aside><section class="card focus"><div class="sect"><h2>${icon('list-checks',21)}Next steps</h2></div>
    ${items||'<p class="pad">No outstanding actions recorded.</p>'}</section>
    <section class="card recent"><div class="sect"><h2>Latest updates</h2><a href="#updates">View all</a></div>
    <div class="timeline">${d.reports.slice(0,3).map((report,i)=>btn('latest',`<span class="node ${i?'blue':'green'}">${icon(i?'activity':'check',15)}</span><span><small>${esc(report.title)}</small><b>${esc(report.summary)}</b></span>`,'event',`data-i="${i}"`)).join('')}</div></section>
    <button class="plain bottomLink" data-action="profile">${icon('globe',17)} About this public tracker</button></aside>`;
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
  const pool=d.rows.filter(r=>(view()!=='saved'||saved.includes(r.key))&&(!stage||r.stage===stage)&&(!city||r.location.includes(city))&&q.toLowerCase().trim().split(/\s+/).every(t=>r.keywords.includes(t)));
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
    ${rowBtn(r,`<span class="identity">${logo(r.company)}<span class="narrow"><b>${esc(r.company)}</b><span title="${esc(r.title)}">${esc(r.title)}</span></span></span>
    <span class="loc" title="${esc(r.location)}">${esc(r.location||'—')}</span><span class="stage">${status(r)}</span><span class="date" title="${esc(r.date)}">${esc(r.short)}</span>`,'cols')}
    ${saveButton(r)}</div>`).join('')}
    <div class="pager"><span>${start+1}–${Math.min(list.length,start+pageSize)} of ${list.length} roles</span>
      <div>${btn('page',icon('chevron-left',17),'secondary',`aria-label="Previous page" data-page="${filters.page-1}" ${prev?'disabled':''}`)}
      <span>${filters.page} / ${pages}</span>
      ${btn('page',icon('chevron-right',17),'secondary',`aria-label="Next page" data-page="${filters.page+1}" ${next?'disabled':''}`)}</div></div>`:
    `<div class="empty">${icon('bookmark',28)}<h3>${view()==='saved'&&!saved.length?'No saved roles yet':'No matching roles'}</h3>
      ${view()==='saved'&&!saved.length?'<p>Bookmark a role in the tracker to keep it here.</p><a href="#overview">Browse roles</a>':btn('reset','Reset search and filters','secondary')}</div>`);
}

function box(title,content){
  openPanel(modal,`<div class="sect"><h2 id="modalTitle">${esc(title)}</h2>${closeBtn}</div><div class="pad">${content}</div>`)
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
    case 'sync':syncBox();break;
    case 'refresh':modal.close();refresh(true);break;
    case 'profile':profile();break;
    case 'detail':if(r)detail(r);break;
    case 'save':{
      const yes=saved.includes(r.key);
      saved=yes?saved.filter(k=>k!==r.key):[...saved,r.key];
      let persisted=false;
      try{localStorage.setItem('desk.public.bookmarks',JSON.stringify(saved));persisted=true}catch{}
      toast((yes?'Bookmark removed':'Role saved')+(persisted?'':' for this visit only'));
      nav(); if($('#result'))results();
      if(drawer.open)drawer.querySelector('.save').outerHTML=saveButton(r,true);
      break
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
    case 'latest':showUpdates('latest',Number(i));break;
    case 'updateTab':showUpdates(type);break;
  }
});
document.addEventListener('input',({target:e})=>{
  if(e.id==='query'){filters.page=1;filters.q=e.value;results()}
  if(e.id==='look'){journalQuery=e.value;renderLog()}
});
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!e.metaKey&&!e.ctrlKey&&!drawer.open&&!modal.open&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){
    const input=$('#query')||$('#look');if(input){e.preventDefault();input.focus()}
  }
});
window.addEventListener('hashchange',()=>{
  drawer.close();modal.close();filters=initial();journalQuery='';
  if(d)render();window.scrollTo(0,0);scrollReport()
});
function profile(){
  box('About Job Desk',`<article><h3>Public job search tracker</h3>
   <p>Tracking hybrid full-stack, AI, applied AI and forward deployed engineering roles across India.</p>
   <p>New submissions require confirmed annual pay above ₹15 lakh, fixed daytime hours starting around 9 AM IST, matching experience and a 30-day notice period.</p>
   <p>Earlier applications are included in the totals. Each submission requires a receipt or a confirmed portal status. An inquiry, draft or alert does not count as an application.</p>
   <p>Anyone with the link can view this tracker. Bookmarks stay in this browser. Private correspondence and application accounts are excluded.</p></article>`);
}
function syncBox(){
  box('Automatic updates',`<article><h3>${icon('globe',18)} Public dashboard</h3>
   <p>Latest published record · ${esc(d?.updated||'Unavailable')}</p>
   <p>Last successful check · ${checked?esc(checked.toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'}))+' IST':'Waiting for connection'}</p>
   <p>This page checks for published changes every minute while visible and when you return.</p>
   <p>The daily job search runs at noon IST. Mail checks run at 9 AM, 3 PM, 6 PM and 9 PM IST. Only recorded changes update the dashboard.</p>
   ${btn('refresh',icon('refresh-cw',16)+'Check now','primaryButton')}</article>`);
}
function detail(r){
  const applied=['open','closed'].includes(r.status);
  const group=applied?'Application':r.status==='ask'?'Inquiry':'Lead on hold';
  const info=[[applied?'Applied':r.status==='ask'?'Asked':'Logged',r.date],['Location',r.location||'Unspecified'],['Job reference',r.ref||'Not listed'],['Submission',applied?(r.independent?'Independent':'Confirmed'):'Not submitted']];
  const issue=d.issues.find(x=>x.company===r.company);
  const posting=/^\d{8,11}$/.test(r.listing||'')?`<a href="https://www.linkedin.com/jobs/view/${r.listing}/" class="primaryButton" target="_blank" rel="noopener noreferrer">Public listing ${icon('external-link',15)}</a>`:'';
  openPanel(drawer,`<div class="sect"><span class="muted">${group} details</span>${closeBtn}</div><div class="pad">
    <div class="org">${logo(r.company)}<b>${esc(r.company)}</b>${status(r)}</div>
    <h2 id="sheetTitle">${esc(r.title)}</h2>
    <div class="actions">${posting}${saveButton(r,true)}</div>
    <dl>${info.map(([k,v])=>`<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    ${r.action?`<section class="instruction"><h3>${icon('list-checks',18)}Next step</h3><p>${esc(r.action)}</p></section>`:''}
    ${r.deadline?`<section class="instruction"><h3>${icon('calendar-clock',18)}${esc(r.deadlineLabel||'Deadline')} · ${esc(r.deadline)}</h3><p>${esc(r.dueNote)}</p></section>`:''}
    <article><h3>${applied?'Application status':r.status==='ask'?'Inquiry status':'Reason for hold'}</h3><p>${esc(r.detail)}</p>
     ${r.joint&&r.status==='ask'?'<p>One inquiry covers two openings at this company.</p>':''}
     ${issue?`<h3>Delivery issue · ${esc(issue.date)}</h3><p>${esc(issue.detail)}</p>`:''}
     ${!applied?'<p class="policy">Before applying, verify hybrid work, compensation above ₹15 LPA, fixed hours, experience, notice period and an open application route.</p>':''}
    </article></div>`);
}
function roleLine(r){
  return `<div class="card pad">${rowBtn(r,`${logo(r.company)}<span><b>${esc(r.company)} · ${esc(r.title)}</b><small>${esc([r.date,r.location,r.stage].filter(Boolean).join(' · '))}</small></span>${status(r)}${icon('chevron-right')}`,'roleLine')}</div>`;
}
function reportCard(r,idx){
  return `<article class="card pad" id="report-${idx}"><p class="summary">${esc(r.title)}</p><h2>${esc(r.summary)}</h2><p>${esc(r.detail)}</p></article>`;
}
const textCard=r=>`<article class="card pad"><h2>${esc(r.title)}</h2><p>${esc(r.detail)}</p></article>`;
let jump=null;
function scrollReport(){
 if(jump!==null&&view()==='updates'){$('#report-'+jump)?.scrollIntoView({block:'start'});jump=null}
}
function showUpdates(which,i=null){
  updates=which;jump=i;
  if(view()!=='updates')location.hash='updates';
  else{updatePanel();window.scrollTo(0,0);scrollReport()}
}
function updatePanel(){
  const tabs=[['latest','Reports'],['action','Next steps'],['apps','Decisions & applications'],['mail','Acknowledgments'],['fail','Delivery issues'],['screen','Screening'],['other','Drafts & referrals']];
  $('#updateTabs').innerHTML=tabs.map(([k,v])=>btn('updateTab',v,'',`data-type="${k}" aria-pressed="${updates===k}"`)).join('');
  let html='';
  if(updates==='latest')html=d.reports.map(reportCard).join('');
  if(updates==='action')html=d.actions.map(r=>`<section class="card">${task(r)}</section>`).join('')+d.deadlines.map(r=>`<section class="card">${task(r,true)}</section>`).join('');
  if(updates==='apps')html=d.applications.map(roleLine).join('');
  if(updates==='mail')html=d.rows.filter(r=>r.stage==='Auto-reply'||r.stage==='Acknowledged').map(roleLine).join('');
  if(updates==='fail')html=d.issues.map(a=>textCard({title:a.company+' · '+a.date,detail:a.detail})).join('');
  if(updates==='screen')html=d.screening.map(textCard).join('');
  if(updates==='other')html=d.extras.map(textCard).join('');
  $('#feed').innerHTML=html||'<p class="pad card">No updates in this category.</p>';
}
function renderLog(){
  const terms=journalQuery.toLowerCase().trim().split(/\s+/);
  const matches=s=>terms.every(t=>s.toLowerCase().includes(t));
  const records=d.rows.filter(r=>matches(r.keywords));
  const reports=d.reports.filter(r=>matches([r.title,r.summary,r.detail].join(' ')));
  const rest=[...d.issues.map(r=>({title:r.company+' · Delivery issue · '+r.date,detail:r.detail})),...d.extras,...d.screening].filter(r=>matches(r.title+' '+r.detail));
  $('#journal').innerHTML=`<p class="searchSummary">${records.length} roles · ${reports.length} reports · ${rest.length} other records</p>`+
    reports.map(reportCard).join('')+records.map(roleLine).join('')+rest.map(textCard).join('');
}
function render(){
  nav();
  const page=view();
  if(page==='overview'||page==='saved'){
    main.innerHTML=(page==='overview'?heading('Job search overview',criteria())+cards():heading('Saved roles','Bookmarks are saved only in this browser.'))+
      `<div class="grid">${tracker()}${side()}</div>`;
    results();
  }else if(page==='updates'){
    main.innerHTML=heading('Updates','Reports, decisions, follow-ups and deadlines.')+'<div class="tabs full" id="updateTabs"></div><div id="feed" class="feed"></div>';
    updatePanel()
  }else{
    main.innerHTML=heading('Search log','Browse roles, search reports and screening decisions.')+
      `<div class="bar">${searchBox('look','Search public records…',journalQuery)}</div><div class="feed" id="journal"></div>`;
    renderLog()
  }
  main.insertAdjacentHTML('beforeend',`<footer>${icon('globe',15)} Public tracker · Times in IST unless noted <a href="#log">View search log</a></footer>`);
  if(stale)warning();
}
function warning(){
  if(!d)main.innerHTML='<section class="card empty"><h2>Job Desk is reconnecting</h2><p>The latest published dashboard could not be loaded. This page will retry automatically.</p></section>';
  if(!$('#refreshError'))main.insertAdjacentHTML('afterbegin',`<div id="refreshError" role="alert" class="notice">${d?'Showing the last available update.':'Could not reach the latest update.'}${btn('refresh','Retry now','text')}</div>`);
}
async function refresh(requested=false){
  if(reading||modal.open||drawer.open||(!requested&&d&&document.hidden))return;
  reading=true;
  try{
    const res=await fetch('./board.json?minute='+Math.floor(Date.now()/60000)+(requested?'&check='+Date.now():''),{cache:'no-store',credentials:'omit',mode:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!res.ok)throw Error('Unreachable');
    const raw=await res.text();
    if(drawer.open||modal.open)return;
    if(raw!==previous){
      const next=publicBoard(JSON.parse(raw));
      const input=document.activeElement;
      const focus=['query','look'].includes(input?.id)?[input.id,input.selectionStart,input.selectionEnd]:null;
      const top=window.scrollY;
      const updating=!!d;
      d=next;
      saved=saved.filter(k=>d.rows.some(r=>r.key===k));
      render();
      if(updating){
        if(focus){const active=$('#'+focus[0]);active?.focus({preventScroll:true});active?.setSelectionRange(focus[1],focus[2])}
        window.scrollTo(0,top);toast('Dashboard updated');
      }
      previous=raw;
    }else if(requested)toast('Already up to date');
    checked=new Date();stale=false;$('#refreshError')?.remove();
  }catch{stale=true;warning()}
  finally{reading=false;document.body.classList.toggle('stale',stale);$('#syncLabel').textContent=stale?'Retrying':'Auto-sync'}
}
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i,17));
refresh();
setInterval(()=>refresh(),60000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
window.addEventListener('pageshow',e=>{if(e.persisted)refresh()});
for(const el of [drawer,modal])el.addEventListener('close',()=>{if(!checked||Date.now()-checked>60000)refresh()});

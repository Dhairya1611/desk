'use strict';
// The journal is the source of truth. Preserve unmatched sections in the full log.
const linkRE = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi;
const links = s => [...s.matchAll(linkRE)].map(m=>({label:m[1],url:m[2]}));
const plain = s => (s||'').replace(linkRE,'$1').replace(/\*\*|^[- >]+/gm,'').trim();
const parts = line => line.trim().replace(/^\||\|$/g,'').split(/(?<!\\)\|/).map(s=>s.trim().replace(/\\\|/g,'|'));
const dayPattern = /\b([012]?\d|3[01])\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+(20\d\d))?/i;
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function dateParts(s,year) {
  const m=plain(s).match(dayPattern);
  if(!m) return {date:plain(s),stamp:0,short:plain(s)};
  const i=months.findIndex(x=>x.toLowerCase()===m[2].toLowerCase()),y=+(m[3]||year),short=`${+m[1]} ${months[i]}`;
  return {date:short+' '+y,short,stamp:Date.UTC(y,i,+m[1])};
}
function sectionKind(h) {
  if(/closed applications|declined applications|rejected applications/i.test(h))return 'closed';
  if(/^(?:confirmed|active|submitted|pending) applications/i.test(h))return 'open';
  if(/^inquir|awaiting (answers|replies)|pending inquir/i.test(h))return 'ask';
  if(/blocked|verified contact|^on hold|^held leads/i.test(h))return 'hold';
  if(/^(?:delivery fail|bounces|failed deliver)/i.test(h))return 'failure';
  if(/step in|action needed|needs attention|action required|^next steps/i.test(h))return 'action';
  if(/draft|referral/i.test(h))return 'draft';
  if(/screening notes|exclusions|skipped/i.test(h))return 'screen';
  return 'run';
}
function parseJournal(data) {
  const sections=[];
  for(let l of data.text.replace(/\r/g,'').split('\n')){
    if(/^#{1,2} /.test(l)){
      const name=l.replace(/^#+ /,'');
      sections.push({name,kind:l.startsWith('# ')?'intro':sectionKind(name),lines:[]});
    } else if(l.trim() && sections.length)sections.at(-1).lines.push(l.trim());
  }
  const updated=sections.flatMap(x=>x.lines).find(l=>/^Updated/i.test(l))?.split(' · ')[0]||'';
  const year=+(updated.match(/20\d\d/)?.[0]||String(data.mtime).slice(0,4))||new Date().getFullYear();
  const stampText=updated.replace(/^Updated\s*/i,'').replace(/(\d+) ([A-Za-z]{3})[a-z]+ (\d{4}),? /,'$1 $2 $3 · ')||new Date(data.mtime).toLocaleString('en-GB',{timeZone:'Asia/Kolkata'})+' IST';
  const rows=[],fails=[],runs=[],actions=[],deadlines=[],warnings=[];
  for(const sec of sections){
    if(sec.kind==='run')runs.push(sec);
    if(sec.kind==='action'){
      for(let line of sec.lines){
        if(/^>|^suggested|^no |^nothing|^none|^there (are|is) no/i.test(plain(line))||line.startsWith('>')) continue;
        actions.push({text:line, title:plain(line.split('**')[1]||line.split('. ')[0]),url:links(line)[0]?.url,
          note:/letter|recommend/i.test(line)?sec.lines.find(x=>x.startsWith('>'))?.slice(1).trim():null});
      }
    }
    if(!['closed','open','ask','hold','failure'].includes(sec.kind))continue;
    const table=sec.lines.filter(l=>l.startsWith('|'));
    const head=parts(table[0]||'');
    for(let l of table.slice(1)){
      if(/^\|\s*:?-+/.test(l))continue;
      const c=parts(l);
      if(sec.kind==='failure'){
        const title=plain(c[0]).split(' · ');
        fails.push({company:title[0],time:title[1],when:dateParts(head[0],year).short,raw:c[0],body:c.slice(1).join(' ')});
        continue;
      }
      const [day,opening,body,...next]=c;
      if(!opening || !body){warnings.push(l);continue}
      const dates=dateParts(day,year);
      const [identity,location='',listing='']=opening.split(/\s+·\s+(?![^\[]*\]\()/);
      const primary=links(identity);
      const [company,...rest]=plain(primary[0]?.label||identity).split(' · ');
      let jobs=[{title:rest.join(' · ')||plain(identity).replace(company,'').trim()||'See listing',url:primary[0]?.url}];
      if(primary.length>1)jobs.push(...primary.slice(1).map(p=>({title:p.label.replace(company+' · ',''),url:p.url})));
      if(/Engineer and .+ Engineer$/.test(jobs[0].title))
        jobs=jobs[0].title.split(' and ').map(title=>({title,url:primary[0].url}));
      const commonId=plain(listing)||plain(body).match(/\b(?:[A-Z]{1,7}\d{5,}|[A-Z]{2,8}-[A-Z]{2,6}-[A-Z]{2,6}|[A-Z]{2,4}\d[A-Z0-9]{4,}|\d{6,})\b/)?.[0]||primary[0]?.url.match(/\/jobs\/(?:view\/)?(\d{6,})/)?.[1]||'';
      const deadline=plain(body+' '+next.join(' ')).match(/(?:apply by|submit by|deadline(?: is| of)?|due by|due)\s*[:–]?\s*(\d+ [a-z]{3,9}(?: 20\d\d)?)/i)?.[1];
      for(let j of jobs){
        const ownId=j.url?.match(/\/jobs\/(?:view\/)?(\d{6,})/)?.[1];
        const jobID=(jobs.length>1 && ownId)||commonId;
        const specific=plain(location).split(/, | or /).find(city=>city && j.title.endsWith('('+city+')'));
        const city=specific||plain(location);
        const status=sec.kind,desc=plain(body),live=status==='open';
        const stage=live?(/interview (?:scheduled|invitation)|invited to interview/i.test(desc)?'Interview':/assessment invited|invited to (?:an )?assessment/i.test(desc)?'Assessment':'Submitted'):
          status==='closed'?(/declin|not selected|reject/i.test(desc)?'Declined':'Closed'):
          status==='hold'?'On hold':/HR auto-reply/i.test(desc)?'Auto-reply':/acknowledged receipt/i.test(desc)?'Acknowledged':'Awaiting reply';
        const key=[company,j.title,jobID||j.url].join('::');
        const row={...j,...dates,status,stage,company,key,location:city,jobID,body,next:next.join(' '),source:opening,idx:rows.length,
          joint:jobs.length>1,deadline:deadline?dateParts(deadline,year):null};
        const summary=jobs.length>1?plain(body).replace(/\b\d{8,}\b/g,''):body;
        row.keywords=plain([company,j.title,city,jobID,summary,row.next,stage,row.date].join(' ')).toLowerCase();
        rows.push(row);
        if(row.deadline && status!=='closed')deadlines.push(row);
      }
    }
  }
  deadlines.sort((a,b)=>a.deadline.stamp-b.deadline.stamp);
  for(const row of rows){
    row.action=actions.find(a=>(a.url&&a.url===row.url)||(row.jobID&&a.text.includes(row.jobID)));
    row.failure=fails.find(f=>row.company.toLowerCase().startsWith(f.company.toLowerCase()));
    row.refs=links(row.body+' '+row.next);
    row.mail=row.refs.filter(p=>p.url.startsWith('https://mail.google.com/'));
    row.time=plain(row.body).match(/\d{1,2}:\d{2} [AP]M IST/i)?.[0]||'';
  }
  const count=type=>rows.filter(r=>r.status===type).length;
  const unique = list=>list.filter((r,i)=>list.findIndex(t=>t.source===r.source)===i);
  const inquiries=unique(rows.filter(r=>r.status==='ask'));
  const applications=rows.filter(r=>['open','closed'].includes(r.status));
  return {rows,sections,stampText,year,updated,actions,runs,deadlines,fails,applications,inquiries,warnings,
    stats:{open:count('open'),closed:count('closed'),ask:count('ask'),hold:count('hold'),companies:new Set(inquiries.map(r=>r.company)).size}};
}
if(typeof module!=='undefined')module.exports={parseJournal,links,plain,parts};


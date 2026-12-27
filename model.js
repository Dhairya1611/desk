'use strict';
function publicBoard(data){
  if(data.version!==1||!Array.isArray(data.roles)||!data.roles.length||!data.updated||
    !['issues','reports','extras','screening'].every(k=>Array.isArray(data[k])))throw Error('Invalid dashboard data');
  const rows=data.roles.map((r,idx)=>{
    const stamp=Date.parse(r.date+' 00:00:00 UTC');
    if(!Number.isFinite(stamp)||!['open','closed','ask','hold'].includes(r.status)||!r.company||!r.title||!r.detail)throw Error('Invalid role');
    const short=r.date.split(' ').slice(0,2).join(' ');
    const key=[r.company,r.title,r.location].join(' · ');
    const keywords=[key,r.stage,r.ref,r.date,r.detail,r.action,r.deadline].join(' ').toLowerCase();
    return {...r,idx,stamp,short,key,keywords};
  });
  const count=status=>rows.filter(r=>r.status===status).length;
  const inquiries=rows.filter(r=>r.status==='ask');
  return {...data,rows,stampText:data.updated,fails:data.issues,
    applications:rows.filter(r=>['open','closed'].includes(r.status)),
    actions:rows.filter(r=>r.action),deadlines:rows.filter(r=>r.deadline&&r.status!=='closed'),
    stats:{open:count('open'),closed:count('closed'),ask:inquiries.length,hold:count('hold'),companies:new Set(inquiries.map(r=>r.company)).size}
  }
}
if(typeof module!=='undefined')module.exports={publicBoard};

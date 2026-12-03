// Scheduled calendar time, not measured activity or workload. No event identities.
export function calendarSchedule(source,now=Date.now()){
 const at=Date.parse(source?.dailyObservedAt??""),rows=source?.dailyScheduled;
 if(!Number.isFinite(at)||at>now+300000||!Array.isArray(rows)||rows.length!==7)return null;
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Australia/Sydney",year:"numeric",month:"2-digit",day:"2-digit"}).format(at);
 const start=Date.parse(today+"T00:00:00Z");
 if(!Number.isFinite(start))return null;
 for(let i=0;i<7;i++){const r=rows[i];if(r?.date!==new Date(start+i*86400000).toISOString().slice(0,10)||typeof r.hours!=="number"||!Number.isFinite(r.hours)||r.hours<0||r.hours>25)return null;}
 return {dailyObservedAt:new Date(at).toISOString(),dailyScheduled:rows.map(r=>({date:r.date,hours:r.hours})),stale:now-at>5400000};
}

import { useLayoutEffect, useRef, useState } from "react";
import type { Profile } from "./access";
import type { Ticket } from "./records";
import { alarmSummary, clock, today } from "./records";
import { matches } from "./analytics";
import css from "./RequestWorkspace.module.css";

export type IncidentView = {
  group:string; query:string; station:string; owner:string; status:string;
  period:string; start:string; end:string; scroll:number;
};
export function emptyIncidentView(): IncidentView {
  return {group:"all",query:"",station:"",owner:"",status:"",period:"",start:"",end:"",scroll:0};
}
const groups=[["all","Tất cả"],["waiting","Đang theo dõi"],["done","Đã kết thúc"]];
const fold=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replaceAll("đ","d");
const localDate=(value:string)=>value.split("-").reverse().join("/");
const device=(t:Ticket)=>t.device || (t.station==="05"?"Cảm biến mức":t.station==="04"?"PLC trạm":"Bơm 02");
const technician=(t:Ticket)=>t.worker || (t.assignee==="bao" || (!t.assignee && t.id==="INC-102")?"Bảo":
  t.assignee==="minh"?"Minh":t.assignee==="lan"?"Lan":"Chưa phân công");
const supervisor=(t:Ticket)=>t.supervisor==="ha"?"Hà":t.supervisor==="thanh"?"Thành":t.lead || "Chưa xác định";
const timestamp=(ms:number)=>clock(ms)+" · "+today(ms);
export function incidentGroup(t:Ticket,profile:Profile) {
  if(t.status==="Đã xử lý") return "done";
  if(profile.role==="lead" && (t.supervisor || "thanh")===profile.user &&
      (t.status==="Chờ tiếp nhận" || !!t.result)) return "mine";
  const worker=t.assignee || (t.id==="INC-102"?"bao":"");
  return worker===profile.user && !t.result ? "mine" : "waiting";
}
export function incidentMatches(t:Ticket,v:IncidentView) {
  if(v.period==="Khoảng tùy chọn" && v.start && v.end && v.start>v.end) return false;
  const words=fold([t.id,"Trạm",t.station,device(t),t.description,t.owner,technician(t),supervisor(t),
    t.alarmId,t.command,t.review,t.status].join(" "));
  return fold(v.query.trim()).split(/\s+/).every(term=>words.includes(term)) &&
    matches(t,{
      "17Lọc / Trạm":v.station,"17Lọc / Người lập":v.owner,
      "17Lọc / Trạng thái":v.status||"Tất cả","17Lọc / Thời gian":v.period,
      start:localDate(v.start || v.end),end:localDate(v.end || v.start),
    });
}
function Badge({ticket:t}:{ticket:Ticket}) {
  const tone=t.status==="Chờ tiếp nhận"?"wait":t.status==="Đã xử lý"?"ok":"info";
  return <span className={css.badge} data-state={tone}>{t.status}</span>;
}
export function IncidentList({tickets,profile,view,open}:{
  tickets:Ticket[];profile:Profile;view:IncidentView;open:(t:Ticket)=>void;
}) {
  const [v,setView]=useState(()=>({...view}));
  const body=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{if(body.current) body.current.scrollTop=view.scroll},[view]);
  function filter(patch:Partial<IncidentView>) {
    Object.assign(view,patch,{scroll:0});
    setView({...view});
    if(body.current) body.current.scrollTop=0;
  }
  function select(key:"status"|"period"|"station"|"owner",label:string,options:string[]) {
    return <select aria-label={label} value={v[key]} onChange={e=>filter({[key]:e.target.value})}>
      <option value="">{label}</option>
      {options.map(option=><option key={option}>{option}</option>)}
    </select>;
  }
  const results=tickets.filter(t=>incidentMatches(t,v)).sort((a,b)=>(b.occurredAt??b.at)-(a.occurredAt??a.at));
  const byGroup=(key:string)=>results.filter(t=>key==="all" || incidentGroup(t,profile)===key);
  const visible=byGroup(v.group);
  const invalid=v.period==="Khoảng tùy chọn" && v.start && v.end && v.start>v.end;
  return <section aria-label="Danh sách sự cố" className={css.queue+" "+css.incidents}>
    <header><div><h1>Danh sách sự cố</h1></div></header>
    <div className={css.tools}>
      <div role="group" aria-label="Lọc theo tiến độ">{groups.map(([key,label])=>
        <button key={key} aria-pressed={v.group===key} onClick={()=>filter({group:key})}>
          {label} <span>{byGroup(key).length}</span>
        </button>)}</div>
      <label>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" aria-label="Tìm sự cố" placeholder="Tìm mã, trạm, mô tả hoặc tên" value={v.query} onChange={e=>filter({query:e.target.value})}/>
      </label>
    </div>
    <div className={css.filters}>
      {select("status","Trạng thái",["Chưa hoàn thành","Chờ tiếp nhận","Đang xử lý","Đã xử lý"])}
      {select("station","Trạm",["01","02","03","04","05","06"].map(code=>"Trạm "+code))}
      {select("owner","Người lập",[...new Set(tickets.map(t=>t.owner).filter(Boolean))])}
      {select("period","Thời gian lập",["Ca hiện tại","Hôm nay","7 ngày qua","Khoảng tùy chọn"])}
      {v.period==="Khoảng tùy chọn" && <>
        <input aria-label="Từ ngày" type="date" value={v.start} onChange={e=>filter({start:e.target.value})}/>
        <input aria-label="Đến ngày" type="date" value={v.end} onChange={e=>filter({end:e.target.value})}/>
      </>}
      <button type="button" data-layer="Xóa bộ lọc" onClick={()=>filter(emptyIncidentView())}>Xóa bộ lọc</button>
    </div>
    <div className={css.table}>
      <div className={css.columns} aria-hidden>
        <span>Mã hồ sơ</span><span>Thiết bị</span><span>Mô tả sự cố</span><span>Người lập</span>
        <span>Người xử lý</span><span>Phát sinh</span><span>Trạng thái</span>
      </div>
      <div ref={body} onScroll={e=>{view.scroll=e.currentTarget.scrollTop}}>
        {visible.map(t=>{
          const when=t.occurredAt??t.at;
          return <button key={t.id} className={css.row} data-layer={"ticket:"+t.id} onClick={()=>open(t)}>
            <strong>{t.id}</strong>
            <span>Trạm {t.station}<small>{device(t)}</small></span>
            <span className={css.excerpt} title={t.description}>{t.description}</span>
            <span>{t.owner}</span><span>{technician(t).split("·")[0].trim()}</span>
            <span>{clock(when)}<small>{today(when)}</small></span>
            <Badge ticket={t}/><span className={css.chevron} aria-hidden>›</span>
          </button>;
        })}
        {!visible.length && <div className={css.empty} role="status">
          <h2>{invalid?"Ngày bắt đầu phải trước hoặc bằng ngày kết thúc":tickets.length?"Không có sự cố phù hợp":"Chưa có hồ sơ sự cố"}</h2>
          {!!tickets.length && <button onClick={()=>filter(emptyIncidentView())}>Xem tất cả sự cố</button>}
        </div>}
      </div>
    </div>
  </section>;
}

export function IncidentHeading({ticket:t,back}:{ticket:Ticket;back:()=>void}) {
  return <header className={css.heading}>
    <button onClick={back}><span aria-hidden>←</span> Danh sách sự cố</button>
    <h1>{t.id} · Trạm {t.station} / {device(t)}</h1>
    <Badge ticket={t}/>
  </header>;
}
export function IncidentSteps({ticket:t}:{ticket:Ticket}) {
  const stage=t.status==="Chờ tiếp nhận"?1:t.status==="Đã xử lý"?3:2;
  return <ol aria-label="Tiến trình sự cố" className={css.steps}>
    {["Lập sự cố","Tiếp nhận","Xử lý và hoàn thành"].map((label,i)=>
      <li key={label} data-done={i<stage} aria-current={i===stage?"step":undefined}>
        <span>{i<stage?"✓":i+1}</span>{label}
      </li>)}
  </ol>;
}
export function IncidentInfo({ticket:t}:{ticket:Ticket}) {
  return <section className={css.info} aria-label="Thông tin sự cố">
    <h2>Thông tin sự cố</h2>
    <dl>
      <dt>Trạm và thiết bị</dt><dd>Trạm {t.station} / {device(t)}</dd>
      <dt>Phát sinh</dt><dd>{timestamp(t.occurredAt??t.at)}</dd>
      <dt>Thời gian lập</dt><dd>{timestamp(t.at)}</dd>
      <dt>Người lập</dt><dd>{t.owner}</dd>
      <dt>Nguồn</dt><dd>{t.alarmId || t.command || t.review || "Lập trực tiếp"}</dd>
      {t.alarmSource && <>
        {t.review && <><dt>Mã cảnh báo</dt><dd>{t.alarmSource.id}</dd></>}
        <dt>Cảnh báo nguồn</dt><dd>{alarmSummary(t.alarmSource)}</dd>
      </>}
    </dl>
    <h3>Mô tả sự cố</h3><p>{t.description}</p>
    {t.followUp && <><h3>Cần theo dõi</h3><p>{t.followUp}</p></>}
  </section>;
}
export function IncidentTeam({ticket:t}:{ticket:Ticket}) {
  return <section className={css.team} aria-label="Phân công xử lý">
    <h2>{t.status==="Chờ tiếp nhận"?"Tiếp nhận và phân công":t.status==="Đã xử lý"?"Kết quả và lịch sử":"Xử lý sự cố"} · {t.id}</h2>
    <div><span>Trưởng ca phụ trách</span><strong>{supervisor(t)}</strong></div>
    <div><span>Người trực tiếp xử lý</span><strong>{technician(t)}</strong></div>
  </section>;
}

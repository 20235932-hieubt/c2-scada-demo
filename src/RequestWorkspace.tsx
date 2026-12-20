import { useLayoutEffect, useRef, useState } from "react";
import { clock, today, pumpKey, type Job, type Shared } from "./records";
import { readings } from "./stations";
import css from "./RequestWorkspace.module.css";

type Group = "all" | "mine" | "waiting" | "done";
export type RequestView = { group: Group; query: string; scroll: number };
const groups: [Group, string][] = [
  ["all","Tất cả"], ["mine","Cần tôi xử lý"], ["waiting","Đang theo dõi"], ["done","Đã kết thúc"],
];
const fold = (value:string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replaceAll("đ","d");
const timestamp = (value?:string) => Number(value)>0 ? clock(Number(value))+" · "+today(Number(value)) : "—";
const purpose = (job:Job) => job.requestFields?.reqType==="start" ? "Bật bơm" : "Dừng bơm";

// A waiting request has different legacy template IDs on the two workstations.
export function requestState(job:Job, lead:boolean) {
  const f=job.requestFields;
  switch(job.target) {
    case 13: case 14: return { label:"Chờ trưởng ca duyệt", tone:"wait", group:lead?"mine":"waiting" };
    case 15: return { label:"Chờ vận hành xác nhận", tone:"wait", group:lead?"waiting":"mine" };
    case 50: return { label:"Chờ phản hồi PLC", tone:"wait", group:"waiting" };
    case 51: case 86: return { label:"PLC đã xác nhận", tone:"ok", group:"done" };
    case 52: return { label:"PLC từ chối", tone:"error", group:"done" };
    case 53: return f?.reqVerified
      ? { label:"Đã đối soát", tone:"ok", group:"done" }
      : { label:"Quá hạn PLC", tone:"error", group:"waiting" };
    case 54: return { label:"Trưởng ca từ chối", tone:"error", group:"done" };
    default: return { label:job.status, tone:"info", group:"waiting" };
  }
}
function Badge({job}:{job:Job}) {
  const state=requestState(job,false);
  return <span className={css.badge} data-state={state.tone}>{state.label}</span>;
}
export function RequestList({rows,lead,open,create,view}:{
  rows:Job[]; lead:boolean; open:(job:Job)=>void; create:()=>void; view:RequestView;
}) {
  const [query,setQuery]=useState(view.query);
  const [group,setGroup]=useState(view.group);
  const body=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{ if(body.current) body.current.scrollTop=view.scroll; },[view]);
  function filter(next:Group,text:string) {
    view.group=next; view.query=text; view.scroll=0;
    setGroup(next); setQuery(text);
    if(body.current) body.current.scrollTop=0;
  }
  const terms=fold(query.trim()).split(/\s+/);
  const results=rows.filter(job=>{
    const f=job.requestFields;
    const words=fold([job.id,purpose(job),"Trạm",job.station,"Bơm",job.pump,job.actor,f?.reqApprover,
      f?.reqReason,requestState(job,lead).label].join(" "));
    return terms.every(t=>words.includes(t));
  }).sort((a,b)=>Number(b.requestFields?.reqAt||0)-Number(a.requestFields?.reqAt||0));
  const inGroup=(job:Job,key:Group)=>key==="all" || requestState(job,lead).group===key;
  const visible=results.filter(j=>inGroup(j,group));
  return <section className={css.queue} aria-label="Danh sách yêu cầu">
    <header>
      <div><h1>Danh sách xin quyền</h1>
        <span>{lead?"Yêu cầu gửi đến tôi":"Yêu cầu tôi đã gửi"}</span></div>
      {!lead && <button className={css.create} onClick={create}><span aria-hidden>＋</span> Tạo yêu cầu mới</button>}
    </header>
    <div className={css.tools}>
      <div role="group" aria-label="Lọc theo tiến độ">{groups.map(([key,label])=>
        <button key={key} aria-pressed={group===key} onClick={()=>filter(key,query)}>
          {label} <span>{results.filter(j=>inGroup(j,key)).length}</span>
        </button>)}</div>
      <label>
        <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" aria-label="Tìm yêu cầu" placeholder="Tìm mã đơn, trạm, tên hoặc lý do" value={query}
          onChange={e=>filter(group,e.target.value)}/>
      </label>
    </div>
    <div className={css.table}>
      <div className={css.columns} aria-hidden>
        <span>Mã yêu cầu</span><span>Thiết bị</span><span>Thao tác và lý do</span>
        <span>Người gửi</span><span>Trưởng ca duyệt</span><span>Thời gian gửi</span><span>Trạng thái</span>
      </div>
      <div ref={body} onScroll={e=>{view.scroll=e.currentTarget.scrollTop}}>
        {visible.map(job=>{
          const f=job.requestFields;
          const time=Number(f?.reqAt);
          return <button key={job.id} className={css.row} onClick={()=>open(job)}>
            <strong>{job.id}</strong>
            <span>Trạm {job.station}<small>Bơm {job.pump}</small></span>
            <span>{purpose(job)}<small title={f?.reqReason}>{f?.reqReason || "Chưa ghi lý do"}</small></span>
            <span>{job.actor}</span><span>{f?.reqApprover || "—"}</span>
            <span>{time?clock(time):"—"}<small>{time?today(time):""}</small></span>
            <Badge job={job}/><span className={css.chevron} aria-hidden>›</span>
          </button>;
        })}
        {!visible.length && <div className={css.empty} role="status">
          <h2>{rows.length?"Không có yêu cầu phù hợp":"Chưa có yêu cầu"}</h2>
          {rows.length ? <button onClick={()=>filter("all","")}>Xem tất cả yêu cầu</button> :
            <span>{lead?"Các yêu cầu gửi đến bạn sẽ xuất hiện ở đây.":"Chọn Tạo yêu cầu mới để mở biểu mẫu."}</span>}
        </div>}
      </div>
    </div>
  </section>;
}

export function RequestHeading({job,back}:{job?:Job;back:()=>void}) {
  return <header className={css.heading}>
    <button onClick={back}><span aria-hidden>←</span> Danh sách xin quyền</button>
    <h1>{job ? job.id+" · "+purpose(job)+" tại Trạm "+job.station+" / Bơm "+job.pump : "Tạo yêu cầu dừng bơm"}</h1>
    {job && <Badge job={job}/>}
  </header>;
}

export function RequestInfo({job,shared}:{job:Job;shared?:Shared}) {
  const f=job.requestFields;
  const key=pumpKey(job.station,job.pump);
  const pressure=job.station==="03" ? (job.pump==="02"?"6,2":"4,3") : readings[job.station]?.[0];
  const state=!shared || job.station==="04" || shared.unverified?.includes(key) ? "Chưa xác minh"
    : shared.pending?.includes(key) ? "Đang chờ PLC"
    : shared.stopped.includes(key) ? "Đã dừng"
    : pressure ? "Đang chạy · "+pressure+" bar" : "Đang chạy";
  return <section className={css.info} aria-label="Thông tin yêu cầu">
    <h2>Thông tin yêu cầu</h2>
    <dl>
      <dt>Thiết bị</dt><dd>Trạm {job.station} / Bơm {job.pump}</dd>
      <dt>Trạng thái bơm</dt><dd>{state}</dd>
      <dt>Thao tác</dt><dd>{purpose(job)}</dd>
      <dt>Người gửi</dt><dd>{job.actor}</dd>
      <dt>Thời gian gửi</dt><dd>{timestamp(f?.reqAt)}</dd>
      <dt>Trưởng ca duyệt</dt><dd>{f?.reqApprover || "—"}</dd>
    </dl>
    <h3>Lý do</h3><p>{f?.reqReason || "Chưa ghi lý do"}</p>
    {f?.reqComment && <><h3>Ý kiến trưởng ca</h3><p>{f.reqComment}</p></>}
  </section>;
}

export function FollowRequest({job,journal}:{job:Job;journal:()=>void}) {
  const f=job.requestFields;
  const waiting=job.target===13 || job.target===14;
  return <section className={css.info} aria-label="Theo dõi yêu cầu">
    <h2>{waiting?"Đang chờ phê duyệt":job.target===54?"Đã từ chối":"Đã phê duyệt"}</h2>
    <dl>
      <dt>Trưởng ca</dt><dd>{f?.reqApprover || "—"}</dd>
      {!waiting && <><dt>Thời gian phản hồi</dt><dd>{timestamp(f?.reqDecision)}</dd></>}
      <dt>Trạng thái</dt><dd><Badge job={job}/></dd>
      {f?.reqCmd && <><dt>Mã lệnh PLC</dt><dd>{f.reqCmd}</dd><dt>Gửi lệnh</dt><dd>{timestamp(f.reqSent)}</dd></>}
      {Number(f?.reqEnd)>0 && <><dt>Kết quả PLC</dt><dd>{job.status} · {timestamp(f?.reqEnd)}</dd></>}
    </dl>
    {waiting && <p>Chỉ có thể xác nhận lệnh sau khi trưởng ca phê duyệt.</p>}
    {job.target===15 && <p>Đang chờ {job.actor} xác nhận lệnh dừng bơm.</p>}
    <button onClick={journal}>Xem nhật ký</button>
  </section>;
}

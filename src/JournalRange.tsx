import { useState } from "react";
import { DayPicker } from "react-day-picker";
import { vi } from "react-day-picker/locale";
import { today } from "./records";
import css from "./JournalRange.module.css";

// These are calendar dates in the journal, not UTC instants.
function parseDay(value: string) {
  const [day, month, year] = value.split("/").map(Number);
  return new Date(year, month - 1, day);
}
const label = (date: Date) => date.toLocaleDateString("en-GB");

export function JournalRange({start, end, editStart, apply, cancel}: {
  start: string; end: string; editStart: boolean;
  apply: (start: string, end: string) => void;
  cancel: () => void;
}) {
  const current = parseDay(today());
  const [from, setFrom] = useState(() => parseDay(start || today()));
  const [to, setTo] = useState(() => parseDay(end || today()));
  const [first, setFirst] = useState(editStart);
  const [month, setMonth] = useState(first ? from : to);

  function select(day: Date) {
    if (first) {
      setFrom(day);
      if (day > to) setTo(day);
    } else {
      setTo(day);
      if (day < from) setFrom(day);
    }
    setFirst(!first);
  }

  return <div className={css.range}>
    <div className={css.dates} role="group" aria-label="Khoảng thời gian">
      <button type="button" aria-pressed={first} onClick={()=>{setFirst(true);setMonth(from)}}>
        <span>Từ ngày</span>{label(from)}
      </button>
      <button type="button" aria-pressed={!first} onClick={()=>{setFirst(false);setMonth(to)}}>
        <span>Đến ngày</span>{label(to)}
      </button>
    </div>
    <DayPicker locale={vi} weekStartsOn={1} fixedWeeks navLayout="around"
      today={current} month={month} onMonthChange={setMonth}
      mode="range" selected={{from,to}} onSelect={(_,day)=>select(day)}
      labels={{labelPrevious:()=>"Tháng trước",labelNext:()=>"Tháng sau",
        labelDayButton:day=>label(day)}}
      formatters={{
        formatCaption:date=>"Tháng "+(date.getMonth()+1)+", "+date.getFullYear(),
        formatWeekdayName:date=>["CN","T2","T3","T4","T5","T6","T7"][date.getDay()],
      }}
    />
    <footer>
      <button type="button" onClick={()=>{
        setFrom(current); setTo(current); setMonth(current); setFirst(true);
      }}>Hôm nay</button>
      <button type="button" onClick={cancel}>Hủy</button>
      <button type="button" onClick={()=>apply(label(from),label(to))}>Áp dụng</button>
    </footer>
  </div>;
}

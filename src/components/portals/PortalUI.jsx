import { ArrowUpRight, Info } from "lucide-react";
/* ---------- Small reusable portal UI pieces ---------- */
export function PortalBadge({ children, tone = "neutral", }) {
    return <span className={`ptBadge ptBadge--${tone}`}>{children}</span>;
}
export function statusTone(status) {
    const value = status.toLowerCase();
    if (/(paid|confirmed|published|active|submitted|graded|verified|successful|excellent)/.test(value))
        return "success";
    if (/(part|pending|awaiting|due soon|scheduled|new|draft|on leave)/.test(value))
        return "warning";
    if (/(overdue|outstanding|reversed|absent)/.test(value))
        return "danger";
    if (/(open|meeting|event|academic|school|learning|calendar)/.test(value))
        return "info";
    if (/(sample|gold)/.test(value))
        return "gold";
    return "neutral";
}
export function PortalCard({ title, subtitle, action, children, className = "", flush = false, }) {
    return (<section className={`ptCard ${className}`.trim()}>
      {title ? (<header className="ptCardHead">
          <div>
            <h2>{title}</h2>
            {subtitle ? <p>{subtitle}</p> : null}
          </div>
          {action ? <div className="ptCardAction">{action}</div> : null}
        </header>) : null}
      <div className={flush ? "ptCardBody ptCardBody--flush" : "ptCardBody"}>{children}</div>
    </section>);
}
export function SampleNote({ children, dark = false }) {
    return (<p className={`ptSampleNote ${dark ? "ptSampleNote--dark" : ""}`.trim()}>
      <Info size={14} aria-hidden="true"/>
      <span>{children}</span>
    </p>);
}
export function StatCard({ label, value, hint, icon: Icon, tone = "navy", }) {
    return (<article className={`ptStat ptStat--${tone}`}>
      <div className="ptStatTop">
        <p>{label}</p>
        {Icon ? (<span className="ptStatIcon" aria-hidden="true">
            <Icon size={19} strokeWidth={1.7}/>
          </span>) : null}
      </div>
      <p className="ptStatValue">{value}</p>
      {hint ? <p className="ptStatHint">{hint}</p> : null}
    </article>);
}
export function ProgressBar({ value, tone = "gold", label, }) {
    const safe = Math.max(0, Math.min(100, value));
    return (<div className={`ptProgress ptProgress--${tone}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(safe)} aria-label={label ?? `${Math.round(safe)} percent`}>
      <span style={{ width: `${safe}%` }}/>
    </div>);
}
export function DonutChart({ value, label, sublabel, tone = "teal", }) {
    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const dash = (Math.max(0, Math.min(100, value)) / 100) * circumference;
    return (<div className="ptDonutWrap" role="img" aria-label={`${label}: ${value} percent`}>
      <svg viewBox="0 0 132 132" className={`ptDonut ptDonut--${tone}`} aria-hidden="true">
        <circle cx="66" cy="66" r={radius} className="ptDonutTrack"/>
        <circle cx="66" cy="66" r={radius} className="ptDonutValue" strokeDasharray={`${dash} ${circumference - dash}`} transform="rotate(-90 66 66)"/>
      </svg>
      <div className="ptDonutCenter">
        <strong>{value}%</strong>
        {sublabel ? <span>{sublabel}</span> : null}
      </div>
    </div>);
}
export function BarChart({ data, title, unit = "", }) {
    const max = Math.max(...data.map((item) => item.value), 1);
    return (<div className="ptBarChart" role="img" aria-label={`${title}: ${data.map((item) => `${item.label} ${item.value}${unit}`).join(", ")}`}>
      {data.map((item) => (<div key={item.label} className="ptBarCol">
          <span className="ptBarValue">{item.value}{unit}</span>
          <div className="ptBarTrack">
            <span className="ptBarFill" style={{ height: `${Math.max((item.value / max) * 100, 4)}%` }}/>
          </div>
          <span className="ptBarLabel">{item.label}</span>
        </div>))}
    </div>);
}
export function AreaChart({ data, title, unit = "%", }) {
    const width = 560;
    const height = 210;
    const padX = 36;
    const padTop = 18;
    const padBottom = 30;
    const maxY = 100;
    const chartW = width - padX * 2;
    const chartH = height - padTop - padBottom;
    const points = data.map((item, index) => {
        const x = padX + (index / Math.max(data.length - 1, 1)) * chartW;
        const y = padTop + chartH - (item.value / maxY) * chartH;
        return { x, y, ...item };
    });
    const line = points.map((point) => `${point.x},${point.y}`).join(" ");
    const area = `${padX},${padTop + chartH} ${line} ${padX + chartW},${padTop + chartH}`;
    return (<div className="ptAreaChart" role="img" aria-label={`${title}: ${data.map((item) => `${item.month} ${item.value}${unit}`).join(", ")}`}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        <defs>
          <linearGradient id="ptAreaFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity="0.26"/>
            <stop offset="100%" stopColor="currentColor" stopOpacity="0.02"/>
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((tick) => {
            const y = padTop + chartH - (tick / maxY) * chartH;
            return (<g key={tick}>
              <line x1={padX} x2={padX + chartW} y1={y} y2={y} className="ptAreaGrid"/>
              <text x={padX - 8} y={y + 4} textAnchor="end" className="ptAreaAxis">
                {tick}
              </text>
            </g>);
        })}
        <polygon points={area} fill="url(#ptAreaFill)"/>
        <polyline points={line} className="ptAreaLine"/>
        {points.map((point) => (<g key={point.month}>
            <circle cx={point.x} cy={point.y} r="4.5" className="ptAreaDot"/>
            <text x={point.x} y={height - 8} textAnchor="middle" className="ptAreaAxis">
              {point.month}
            </text>
            <text x={point.x} y={point.y - 12} textAnchor="middle" className="ptAreaValue">
              {point.value}{unit}
            </text>
          </g>))}
      </svg>
    </div>);
}
export function TimetableView({ days, periods, compact = false, }) {
    return (<div className="ptTimetableWrap">
      <table className={`ptTimetable ${compact ? "ptTimetable--compact" : ""}`.trim()}>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {periods.map((period, index) => (<th key={period} scope="col">
                <span>Period {index + 1}</span>
                <em>{period}</em>
              </th>))}
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (<tr key={day.day}>
              <th scope="row">{day.day}</th>
              {day.cells.map((cell, index) => (<td key={`${day.day}-${periods[index]}`}>
                  {cell ? (<div className="ptLesson">
                      <strong>{cell.subject}</strong>
                      <span>{cell.className}</span>
                      <em>{cell.room}</em>
                    </div>) : (<span className="ptFree">Free</span>)}
                </td>))}
            </tr>))}
        </tbody>
      </table>
    </div>);
}
export function CalendarList({ entries, }) {
    return (<ol className="ptCalendarList">
      {entries.map((entry) => (<li key={`${entry.date}-${entry.title}`} className="ptCalendarRow">
          <div className="ptCalendarDate" aria-hidden="true">
            <span>{entry.month}</span>
            <strong>{entry.day}</strong>
          </div>
          <div className="ptCalendarInfo">
            <PortalBadge tone={statusTone(entry.kind)}>{entry.kind}</PortalBadge>
            <h3>{entry.title}</h3>
            <p>{entry.detail}</p>
          </div>
        </li>))}
    </ol>);
}
export function AnnouncementList({ items, compact = false, }) {
    const list = compact ? items.slice(0, 3) : items;
    return (<div className="ptAnnouncementList">
      {list.map((item) => (<article key={item.id} className="ptAnnouncement">
          <div className="ptAnnouncementMeta">
            <PortalBadge tone={item.pinned ? "gold" : "neutral"}>{item.pinned ? "Pinned" : item.tag}</PortalBadge>
            <time>{item.date}</time>
          </div>
          <h3>{item.title}</h3>
          <p>{item.body}</p>
        </article>))}
    </div>);
}
export function QuickLinkButton({ label, hint, onClick, }) {
    return (<button type="button" className="ptQuickLink" onClick={onClick}>
      <span>
        <strong>{label}</strong>
        <em>{hint}</em>
      </span>
      <ArrowUpRight size={17} aria-hidden="true"/>
    </button>);
}

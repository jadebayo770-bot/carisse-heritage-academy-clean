export default function SectionHeading({ eyebrow, title, intro, align = "left", center = false, light = false, className = "", action, }) {
    const resolvedAlign = center ? "center" : align;
    return (<div className={`sectionHeading sectionHeading--${resolvedAlign} ${light ? "sectionHeading--light" : ""} ${className}`.trim()}>
      <div className="sectionHeadingMain">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="sectionTitle">{title}</h2>
        {intro ? <div className="sectionIntro">{intro}</div> : null}
      </div>
      {action ? <div className="sectionHeadingAction">{action}</div> : null}
    </div>);
}

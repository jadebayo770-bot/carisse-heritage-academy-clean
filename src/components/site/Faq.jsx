import { Plus } from "lucide-react";
export default function Faq({ items, idPrefix = "faq" }) {
    return (<div className="faqList">
      {items.map((item, index) => (<details key={item.question} className="faqItem" id={`${idPrefix}-${index + 1}`}>
          <summary>
            <span className="faqQuestion">{item.question}</span>
            <span className="faqIcon" aria-hidden="true">
              <Plus size={18}/>
            </span>
          </summary>
          <div className="faqAnswer">
            <p>{item.answer}</p>
          </div>
        </details>))}
    </div>);
}

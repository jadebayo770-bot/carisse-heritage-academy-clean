import { useEffect, useRef, useState } from "react";
export default function Reveal({ children, className = "", delay = 0, as = "div" }) {
    const ref = useRef(null);
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const node = ref.current;
        if (!node)
            return;
        if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
            setVisible(true);
            return;
        }
        const observer = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    setVisible(true);
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.08, rootMargin: "0px 0px -36px 0px" });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    const Tag = as;
    const style = { "--reveal-delay": `${delay}ms` };
    return (<Tag ref={ref} className={`reveal ${visible ? "is-visible" : ""} ${className}`.trim()} style={style}>
      {children}
    </Tag>);
}

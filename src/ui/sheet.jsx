import { useEffect } from "react";
import { Icon } from "./icons.jsx";

/* A card over the page, like Settings. high: it drops from the top, so the keyboard can't cover it */
export function Sheet({ title, high, onClose, children }) {
  useEffect(() => {
    const key = e => e.key === "Escape" && onClose();
    document.documentElement.classList.add("locked"); addEventListener("keydown", key);
    return () => { document.documentElement.classList.remove("locked"); removeEventListener("keydown", key); };
  }, []);
  return (
    <div className={"sheet" + (high ? " high" : "")} role="dialog" aria-modal="true" aria-label={title} onTouchStart={e => e.stopPropagation()} onTouchMove={e => e.stopPropagation()} onTouchEnd={e => e.stopPropagation()}>
      <div className="shade" onClick={onClose} />
      <div className="panel">
        <div className="top"><h2>{title}</h2><button className="x" aria-label="Close" onClick={onClose}><Icon n="close" s={22} /></button></div>
        {children}
      </div>
    </div>
  );
}

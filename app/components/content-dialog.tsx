"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
export default function ContentDialog({ title, children, close }: { title: string; children: React.ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal(); document.body.style.overflow = "hidden";
    return () => { dialog?.close(); document.body.style.overflow = previousOverflow; };
  }, []);
  return <dialog ref={ref} className="content-dialog" aria-label={title} onCancel={close} onClick={(event) => { if (event.target === event.currentTarget) close(); }}><div className="content-dialog-inner"><button className="content-dialog-close" autoFocus aria-label="닫기" onClick={close}><X size={22} /></button>{children}</div></dialog>;
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, X } from "lucide-react";

import { GALLERY } from "../lib/site-data";

export default function SpaceGallery() {
  // 놀이공간 사진은 코드 고정(app/lib/site-data.ts 의 GALLERY)
  const sections = GALLERY.filter((section) => section.enabled);
  const [active, setActive] = useState<{ section: string; image: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const currentSection = sections.find((section) => section.id === active?.section);
  const currentImage = currentSection?.images.find((image) => image.id === active?.image);
  const currentIndex = currentSection?.images.findIndex((image) => image.id === active?.image) ?? 0;
  const isOpen = !!currentImage;

  useEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

  // Replay the staggered float-in every time a space section scrolls into view.
  const sectionKey = sections.map((section) => `${section.id}:${section.images.length}`).join("|");
  useEffect(() => {
    if (!sectionKey || typeof IntersectionObserver === "undefined") return;
    const root = document.querySelector(".space-gallery-page");
    root?.classList.add("gallery-animate");
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.target.classList.toggle("is-in-view", entry.isIntersecting)),
      { threshold: 0.15, rootMargin: "0px 0px -8% 0px" },
    );
    document.querySelectorAll(".space-photo-section").forEach((section) => observer.observe(section));
    return () => {
      observer.disconnect();
      root?.classList.remove("gallery-animate");
    };
  }, [sectionKey]);

  function moveImage(direction: number) {
    if (!currentSection || !currentSection.images.length) return;
    const index = (currentIndex + direction + currentSection.images.length) % currentSection.images.length;
    setActive({ section: currentSection.id, image: currentSection.images[index].id });
  }

  return (
    <>
      <nav className="gallery-jump-links" aria-label="공간별 바로가기">
        {sections.map((section, index) => (
          <Link href={`#${section.id}`} key={section.id}>
            {section.title}
            <span>{String(index + 1).padStart(2, "0")}</span>
          </Link>
        ))}
      </nav>
      {sections.map((section, sectionIndex) => (
        <section className={`space-photo-section section-${section.id}`} id={section.id} key={section.id}>
          <div className="space-photo-heading">
            <div>
              <span className="eyebrow">{section.english}</span>
              <h2>
                {section.title}
                <span>0{sectionIndex + 1}</span>
              </h2>
              <p>{section.description}</p>
            </div>
            <span className="gallery-image-count">{String(section.images.length).padStart(2, "0")} IMAGES</span>
          </div>
          <div className={`space-photo-grid ${section.images.length === 3 ? "three-images" : "two-images"}`}>
            {section.images.map((photo, imageIndex) => (
              <button
                className="space-photo"
                key={photo.id}
                style={{ "--i": imageIndex } as React.CSSProperties}
                onClick={() => setActive({ section: section.id, image: photo.id })}
                aria-label={`${photo.title} 이미지 크게 보기`}
                aria-haspopup="dialog"
              >
                <span className={`space-photo-frame ${photo.position ? "detail-crop" : ""}`}>
                  <Image
                    src={photo.src}
                    unoptimized
                    alt={photo.title}
                    fill
                    sizes="(max-width: 640px) 100vw, 60vw"
                    style={{ objectPosition: photo.position, transformOrigin: photo.position }}
                  />
                  <span className="photo-enlarge">
                    <ArrowUpRight size={20} />
                  </span>
                  <span className="photo-index">{String(imageIndex + 1).padStart(2, "0")}</span>
                </span>
                <span className="space-photo-caption">
                  <strong>{photo.title}</strong>
                  <span>{photo.description}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
      <dialog
        ref={dialogRef}
        className="gallery-lightbox"
        aria-labelledby="gallery-lightbox-title"
        onCancel={() => setActive(null)}
        onClose={() => setActive(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setActive(null);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            moveImage(-1);
          }
          if (event.key === "ArrowRight") {
            event.preventDefault();
            moveImage(1);
          }
        }}
      >
        {currentImage && currentSection && active && (
          <div className="gallery-lightbox-content">
            <div className="lightbox-toolbar">
              <span>
                {currentSection.title} <i>·</i> 공간 사진
              </span>
              <button autoFocus aria-label="이미지 닫기" onClick={() => setActive(null)}>
                <X size={23} />
              </button>
            </div>
            <div className={`lightbox-photo ${currentImage.position ? "detail-crop" : ""}`}>
              <Image
                src={currentImage.src}
                unoptimized
                alt={currentImage.title}
                fill
                sizes="95vw"
                style={{ objectPosition: currentImage.position, transformOrigin: currentImage.position }}
              />
            </div>
            <div className="lightbox-bottom">
              <div aria-live="polite">
                <h2 id="gallery-lightbox-title">{currentImage.title}</h2>
                <p>{currentImage.description}</p>
              </div>
              <div className="lightbox-controls">
                <button aria-label="이전 이미지" onClick={() => moveImage(-1)}>
                  <ChevronLeft size={21} />
                </button>
                <span aria-live="polite">
                  {currentIndex + 1} / {currentSection.images.length}
                </span>
                <button aria-label="다음 이미지" onClick={() => moveImage(1)}>
                  <ChevronRight size={21} />
                </button>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}

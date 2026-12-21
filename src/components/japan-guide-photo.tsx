'use client';

import { useState } from 'react';
import { ArrowUpRight, X, ZoomIn } from 'lucide-react';
import { SafeProductImage } from './product-image';
import styles from './japan-guide-photo.module.css';

type GuidePhotoProps = {
  src: string;
  alt: string;
  name: string;
  japanese: string;
  className: string;
  pack?: string;
  source?: string;
};

function openPhoto(dialog: HTMLDialogElement | null) {
  if (dialog && !dialog.open) dialog.showModal();
}

export function JapanGuidePhoto({ src, alt, name, japanese, className, pack, source }: GuidePhotoProps) {
  const [open, setOpen] = useState(false);
  const unavailable = <span className={styles.unavailable}>사진을 불러올 수 없어요</span>;

  return <>
    <div className={styles.frame + ' ' + className}>
      <SafeProductImage src={src} alt={alt} fallback={unavailable} />
      <button type="button" className={styles.zoom} aria-label={name + ' 사진 확대'}
        aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <ZoomIn size={28} aria-hidden />
      </button>
    </div>
    {open && <dialog ref={openPhoto} className={styles.viewer} aria-label={name + ' 사진'}
      onClose={() => setOpen(false)}
      onClick={event => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}>
      <div className={styles.content}>
        <form method="dialog">
          <strong>{name}</strong>
          <button type="submit" aria-label="사진 닫기"><X size={22} aria-hidden /></button>
        </form>
        <SafeProductImage src={src} alt={alt} loading="eager" fallback={unavailable} />
        <div lang="ja">{japanese}</div>
        {pack && <div>{pack}</div>}
        {source && <a href={source} target="_blank" rel="noreferrer">공식 사진 출처 <ArrowUpRight size={14} aria-hidden /></a>}
      </div>
    </dialog>}
  </>;
}

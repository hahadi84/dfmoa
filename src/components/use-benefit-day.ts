'use client';

import { useSyncExternalStore } from 'react';
import { benefitDay, untilNextBenefitDay } from '@/lib/benefit-period.mjs';

// The exported report can be several days old. Keep its dated entries intact for readers without JS.
function subscribeToDay(refresh: () => void) {
  let timer: number;
  function schedule() {
    window.clearTimeout(timer);
    timer = window.setTimeout(schedule, untilNextBenefitDay());
    refresh();
  }
  schedule();
  document.addEventListener('visibilitychange', schedule);
  window.addEventListener('pageshow', schedule);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener('visibilitychange', schedule);
    window.removeEventListener('pageshow', schedule);
  };
}

export function useBenefitDay() {
  return useSyncExternalStore(subscribeToDay, benefitDay, () => '');
}

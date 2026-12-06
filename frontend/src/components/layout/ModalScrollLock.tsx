'use client';

import { useEffect } from 'react';

export default function ModalScrollLock() {
  useEffect(() => {
    // We observe the body for any added nodes that match the modal class.
    // The standard WefikHR modal backdrop class is "fixed inset-0".
    const checkModals = () => {
      // Find any element that acts as a modal backdrop
      const hasModal = document.querySelector('.fixed.inset-0.z-\\[120\\], .fixed.inset-0.z-\\[100\\], .fixed.inset-0.z-40');

      if (hasModal) {
        document.body.style.overflow = 'hidden';
      } else {
        document.body.style.overflow = '';
      }
    };

    // Run once on mount in case a modal is already open
    checkModals();

    const observer = new MutationObserver(() => {
      checkModals();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true, // In case a modal toggles display via classes
      attributeFilter: ['class', 'style']
    });

    return () => {
      observer.disconnect();
      document.body.style.overflow = ''; // Cleanup on unmount
    };
  }, []);

  return null; // This component doesn't render anything visually
}

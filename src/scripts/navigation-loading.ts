// Keep this list in sync with the public navigation recovery worker.
const publicPage = /^\/(?:guides(?:\/[^/]+)?|(?:resources|scenarios)\/[^/]+|about|feedback|updates)?\/?$/;
const dialog = document.querySelector<HTMLDialogElement>('#navigation-loading');

if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/navigation-recovery.js').catch(() => {});
}

if (dialog && typeof dialog.showModal === 'function') {
  let timer: number | undefined;
  const clear = () => {
    window.clearTimeout(timer);
    if (dialog.open) dialog.close();
  };
  const cancel = () => {
    window.stop();
    clear();
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>('a[href]');
    if (!link || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || !publicPage.test(url.pathname)) return;
    if (url.hash && url.pathname === location.pathname && url.search === location.search) return;
    clear();
    timer = window.setTimeout(() => dialog.showModal(), 350);
  });
  dialog.querySelector('[data-cancel-navigation]')?.addEventListener('click', cancel);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    cancel();
  });
  window.addEventListener('pagehide', clear);
}

export {};

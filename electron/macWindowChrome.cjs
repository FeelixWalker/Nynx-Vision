function installMacWindowChrome(document, ipcRenderer, platform = process.platform) {
  if (platform !== 'darwin') return;
  const mount = () => {
    const host = document.createElement('div');
    host.id = 'nynx-mac-fullscreen-controls';
    host.hidden = true;
    const shadow = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = `:host{position:fixed;inset:0 0 auto;z-index:2147483647;height:36px;box-sizing:border-box;color:var(--text,#eee);background:var(--chrome-fill,#161616);border-bottom:1px solid var(--border,#555);font:13px system-ui;letter-spacing:0}
      :host([hidden]){display:none}nav{height:100%;display:flex;align-items:center;justify-content:space-between;padding:0 8px;box-sizing:border-box}div{display:flex;gap:6px}button{font:inherit;color:inherit;background:transparent;border:1px solid var(--border,#666);border-radius:4px;min-height:28px;padding:2px 10px;cursor:pointer}button:hover,button:focus-visible{background:var(--panel,#333);outline:2px solid var(--accent,#aaa);outline-offset:0}`;
    const nav = document.createElement('nav');
    nav.setAttribute('aria-label', 'Mac window controls');
    const title = document.createElement('span');
    title.textContent = 'Nynx';
    nav.append(title);
    const actions = document.createElement('div');
    for (const [label, action] of [['Exit Full Screen', 'exit-fullscreen'], ['Close Window', 'close']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => { void ipcRenderer.invoke('desktop:mac-window-action', action); });
      actions.append(button);
    }
    nav.append(actions);
    shadow.append(style, nav);
    const layout = document.createElement('style');
    layout.textContent = `html.nynx-mac-fullscreen body{padding-top:36px!important;box-sizing:border-box}
      html.nynx-mac-fullscreen .app-shell.workspace-shell{min-height:calc(100dvh - 36px)!important}
      html.nynx-mac-fullscreen :is(.workspace-sidebar,.workspace-live-feed){top:36px!important;height:calc(100dvh - 36px)!important}
      html.nynx-mac-fullscreen .workspace-shell.page-map .workspace-center{height:calc(100dvh - 36px)!important}`;
    document.head.append(layout);
    document.body.append(host);
    let revision = 0;
    const apply = (state) => {
      revision += 1;
      const fullscreen = state?.fullscreen === true;
      host.hidden = !fullscreen;
      document.documentElement.classList.toggle('nynx-mac-fullscreen', fullscreen);
    };
    ipcRenderer.on('desktop:mac-window-state', (_event, state) => apply(state));
    const requestedAt = revision;
    void ipcRenderer.invoke('desktop:mac-window-state').then(state => {
      if (revision === requestedAt) apply(state);
    }).catch(() => {});
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
}

module.exports = { installMacWindowChrome };

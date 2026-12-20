const webLink = (value) => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
};

function attachExternalLinks(contents, openExternal) {
  const open = (value) => {
    const url = webLink(value);
    if (url) Promise.resolve(openExternal(url)).catch(error => console.warn("External link could not be opened:", error.message));
  };
  contents.setWindowOpenHandler(({ url }) => {
    open(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event, value) => {
    const url = webLink(value);
    if (!url) return;
    const current = webLink(contents.getURL());
    // Keep navigation within the development app, but send websites to the OS browser.
    if (current && new URL(current).origin === new URL(url).origin) return;
    event.preventDefault();
    open(url);
  });
}

module.exports = { attachExternalLinks, webLink };

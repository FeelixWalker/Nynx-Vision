const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

function configureMacRuntimePaths(app, options = {}) {
  if ((options.platform ?? process.platform) !== 'darwin') return null;
  const paths = options.path ?? path;
  const mkdir = options.mkdir ?? fs.mkdirSync;
  const checkedPath = (value) => {
    if (!paths.isAbsolute(value) || /(?:\.asar(?:[\\/]|$)|\.app[\\/]Contents(?:[\\/]|$))/i.test(value)) {
      throw new Error('Nynx writable directories must be absolute paths outside the application bundle.');
    }
    return paths.normalize(value);
  };
  const override = app.commandLine?.getSwitchValue('user-data-dir');
  const userData = checkedPath(override || paths.join(app.getPath('appData'), 'Nynx Mac Test'));
  const temp = checkedPath(paths.join(options.tempDirectory ?? os.tmpdir(), 'nynx-mac-test'));
  const logs = checkedPath(paths.join(userData, 'logs'));
  // Electron requires existing directories; set these before any session is created.
  for (const directory of [userData, temp, logs]) mkdir(directory, { recursive: true });
  app.setPath('userData', userData);
  app.setPath('sessionData', userData);
  app.setPath('temp', temp);
  app.setAppLogsPath(logs);
  return { userData, sessionData: userData, temp, logs };
}

module.exports = { configureMacRuntimePaths };

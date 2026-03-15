const { app, BrowserWindow, Menu, dialog } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

// Logging for updater (optional but recommended)
autoUpdater.logger = require('electron-log');
autoUpdater.logger.transports.file.level = 'info';

// Keep a global reference of the window object to avoid garbage collection
let mainWindow;

function createWindow () {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1024,
    minHeight: 768,
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    },
    // Customize the initial window state
    show: false,
    backgroundColor: '#0f172a'
  });

  mainWindow.loadFile('index.html');

  // Remove the default Windows top menu bar for a modern look
  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize();
    mainWindow.show();
    
    // Check for updates after the window is shown
    autoUpdater.checkForUpdatesAndNotify();
  });

  mainWindow.on('closed', function () {
    mainWindow = null;
  });
}

// Auto-Updater Events
autoUpdater.on('update-available', () => {
    console.log('Update available.');
});

autoUpdater.on('update-downloaded', (info) => {
    dialog.showMessageBox({
        type: 'info',
        title: 'Update Ready',
        message: 'A new version has been downloaded. Restart the application to apply the updates?',
        buttons: ['Restart', 'Later']
    }).then((result) => {
        if (result.response === 0) autoUpdater.quitAndInstall();
    });
});

autoUpdater.on('error', (err) => {
    console.error('Error in auto-updater: ', err);
});

// App lifecycle
app.whenReady().then(() => {
  createWindow();

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', function () {
  if (process.platform !== 'darwin') app.quit();
});

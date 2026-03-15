console.log("Loading electron...");
const electron = require('electron');
console.log("Type of electron module:", typeof electron);
console.log("Keys available:", electron ? Object.keys(electron) : null);
if (electron && electron.app) {
    console.log("APP found. Exiting gracefully.");
    process.exit(0);
} else {
    console.log("APP MISSING. This indicates a severely broken Electron installation.");
    process.exit(1);
}

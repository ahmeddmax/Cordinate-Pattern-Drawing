@echo off
echo Starting Cordinate Pattern Drawing (Desktop Mode)...

:: CLEAR ELECTRON_RUN_AS_NODE TO PREVENT HEADLESS NODE EXECUTION
set ELECTRON_RUN_AS_NODE=

:: Start the electron application
.\node_modules\.bin\electron.cmd .

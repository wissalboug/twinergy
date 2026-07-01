const { app, BrowserWindow, net } = require('electron')
const { spawn } = require('child_process')
const path = require('path')

let backendProcess = null
let frontendProcess = null
let mainWindow = null

function startBackend() {
  const pythonPath =
    'C:\\Users\\laptop caba\\anaconda3\\python.exe'
  const backendPath = path.join(__dirname, '..', '..', 'twinergy_backend')

  backendProcess = spawn(pythonPath,
    ['-m', 'uvicorn', 'main:app', '--host', '0.0.0.0', '--port', '8000'],
    { cwd: backendPath, detached: false, windowsHide: true }
  )

  backendProcess.stdout.on('data', d => console.log('Backend:', d.toString()))
  backendProcess.stderr.on('data', d => console.log('Backend:', d.toString()))
  backendProcess.on('error', err => console.error('Backend failed to start:', err))
}

function startFrontend() {
  frontendProcess = spawn('npm', ['run', 'dev'],
    { cwd: path.join(__dirname, '..'), detached: false, windowsHide: true, shell: true }
  )
  frontendProcess.stdout.on('data', d => console.log('Frontend:', d.toString()))
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1200,
    minHeight: 700,
    title: 'Twinergy — AI-Powered Energy Optimization',
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  })

  mainWindow.setMenuBarVisibility(false)

  const tryLoad = (attempts) => {
    const request = net.request('http://localhost:5173')
    request.on('response', () => { mainWindow.loadURL('http://localhost:5173') })
    request.on('error', () => {
      if (attempts > 0) setTimeout(() => tryLoad(attempts - 1), 2000)
      else mainWindow.loadURL('http://localhost:5173')
    })
    request.end()
  }

  setTimeout(() => tryLoad(15), 5000)
  mainWindow.on('closed', () => { mainWindow = null })
}

app.whenReady().then(() => {
  startBackend()
  startFrontend()
  createWindow()
})

app.on('window-all-closed', () => {
  if (backendProcess) backendProcess.kill()
  if (frontendProcess) frontendProcess.kill()
  app.quit()
})

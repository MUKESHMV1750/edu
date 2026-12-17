const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const backendDir = path.join(rootDir, 'backend');
const frontendDir = path.join(rootDir, 'frontend');
const viteBin = path.join(frontendDir, 'node_modules', 'vite', 'bin', 'vite.js');

function startNodeProcess(label, color, args, cwd) {
  const child = spawn(process.execPath, args, {
    cwd,
    stdio: ['inherit', 'pipe', 'pipe'],
  });

  const prefix = `${color}[${label}]\x1b[0m `;
  const pipeLines = (stream, target) => {
    let buffer = '';
    stream.on('data', (chunk) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      lines.forEach((line) => {
        if (line.length > 0) target.write(`${prefix}${line}\n`);
      });
    });
    stream.on('end', () => {
      if (buffer.length > 0) target.write(`${prefix}${buffer}\n`);
    });
  };

  pipeLines(child.stdout, process.stdout);
  pipeLines(child.stderr, process.stderr);

  child.on('exit', (code) => {
    if (code !== null && code !== 0) {
      console.error(`${prefix}exited with code ${code}`);
    }
  });

  return child;
}

console.log('Starting Annamalai University CSE — SEDMS (Backend + Frontend)...\n');

const backend = startNodeProcess('BACKEND', '\x1b[36m', ['--watch', 'server.js'], backendDir);
const frontend = startNodeProcess('FRONTEND', '\x1b[35m', [viteBin], frontendDir);

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

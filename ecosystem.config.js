// ─────────────────────────────────────────────────────────────────────────────
//  WefikHR — PM2 process definitions
//  Used by deploy.sh:  pm2 reload ecosystem.config.js --env production
// ─────────────────────────────────────────────────────────────────────────────
const path = require('path');

const API_PORT = process.env.API_PORT || 3000;
const FE_PORT = process.env.FE_PORT || 3001;
const LOG_DIR = path.join(__dirname, '.deploy', 'logs');

// deploy.sh exports API_ENTRY after locating main.js in the build output, and
// passes it through with `pm2 reload --update-env`. The fallback covers a
// manual `pm2 start` outside the deploy script.
const API_ENTRY = process.env.API_ENTRY || 'dist/main.js';

module.exports = {
  apps: [
    {
      name: process.env.API_NAME || 'wefikhr-api',
      cwd: path.join(__dirname, 'backend'),
      script: API_ENTRY,

      // Cluster mode is what makes `pm2 reload` zero-downtime. A fixed count,
      // not 'max' — otherwise a large box spawns workers that each hold a
      // Postgres connection pool.
      exec_mode: 'cluster',
      instances: Number(process.env.API_INSTANCES || 2),

      // No --watch in production. File changes must never restart the API.
      watch: false,
      autorestart: true,

      // FIX: exp_backoff_restart_delay effectively overrides max_restarts —
      // PM2 keeps retrying with a growing delay and never gives up. That is
      // why the restart counter ran to 62 instead of stopping at 10. Pick one
      // policy. This one gives up, stays errored, and lets the deploy health
      // check catch it. (Swap to backoff-without-max_restarts if you would
      // rather it ride out a transient DB outage.)
      max_restarts: 10,
      min_uptime: '30s',
      max_memory_restart: '600M',

      kill_timeout: 10000,   // let in-flight requests drain
      listen_timeout: 15000,
      wait_ready: false,     // set true once main.ts calls process.send('ready')

      env_production: {
        NODE_ENV: 'production',
        PORT: API_PORT,
      },

      error_file: path.join(LOG_DIR, 'api-error.log'),
      out_file: path.join(LOG_DIR, 'api-out.log'),
      merge_logs: true,
      time: true,
    },

    {
      name: process.env.FE_NAME || 'wefikhr-fe',
      cwd: path.join(__dirname, 'frontend'),

      // Call the Next binary directly rather than `npm run start -- -p 3001`.
      // npm as the PM2 entrypoint adds a shell layer that swallows signals, so
      // graceful shutdown and cluster reload stop working properly.
      script: path.join(__dirname, 'frontend', 'node_modules', 'next', 'dist', 'bin', 'next'),
      args: `start -p ${FE_PORT}`,

      // Cluster mode confirmed working here — both instances stayed online at
      // ~130MB. Keep it unless the restart counter climbs while the app is
      // otherwise healthy.
      exec_mode: 'cluster',
      instances: Number(process.env.FE_INSTANCES || 2),

      watch: false,
      autorestart: true,
      max_restarts: 10,
      min_uptime: '30s',
      max_memory_restart: '800M',

      kill_timeout: 10000,

      // FIX: 15s is tight for a Next cold start on a small VPS with a large
      // route table. PM2 kills an instance that was merely slow to bind.
      listen_timeout: 30000,

      env_production: {
        NODE_ENV: 'production',
        PORT: FE_PORT,
      },

      error_file: path.join(LOG_DIR, 'fe-error.log'),
      out_file: path.join(LOG_DIR, 'fe-out.log'),
      merge_logs: true,
      time: true,
    },
  ],
};
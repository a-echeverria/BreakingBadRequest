#!/usr/bin/env node
// Reproducible build script for store/reviewer source-code submissions.
// Installs the exact dependencies pinned in package-lock.json, then builds
// both the Firefox and Chrome versions of the extension into dist/.
//
// Usage: node build.mjs
// Requirements: Node.js ^18.0.0 || ^20.0.0 || >=22.0.0, and npm (see README.md).

import { spawnSync } from 'node:child_process'

function run(args) {
  const command = `npm ${args.join(' ')}`
  console.log(`\n> ${command}`)
  // shell: true is required on Windows, where npm is a .cmd shim that
  // Node's spawnSync cannot execute directly (EINVAL); it is harmless on
  // macOS/Linux, where it just runs npm via /bin/sh -c. Passed as a single
  // string (all args are fixed literals below, not external input) to avoid
  // Node's shell-array-argument deprecation warning.
  const result = spawnSync(command, { stdio: 'inherit', shell: true })
  if (result.error) {
    console.error(`\nBuild failed: could not run "${command}": ${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    console.error(`\nBuild failed: "${command}" exited with code ${result.status}`)
    process.exit(result.status ?? 1)
  }
}

run(['ci'])
run(['run', 'build:firefox'])
run(['run', 'build:chrome'])

console.log('\nBuild complete. Output: dist/firefox and dist/chrome')

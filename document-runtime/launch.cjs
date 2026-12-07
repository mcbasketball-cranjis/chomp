// SPDX-License-Identifier: AGPL-3.0-or-later
// CommonJS entry point for Electron's isolated Node utility process.
import('./convert.mjs').then(()=>{process.exitCode=process.exitCode||0;}).catch(error=>{console.error('Document conversion: '+String(error?.message||error));process.exitCode=1;});

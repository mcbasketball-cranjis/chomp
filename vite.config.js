import {defineConfig} from 'vite';
import {resolve} from 'node:path';
import {buildProfile} from './scripts/product-profiles.mjs';
export default defineConfig(({mode})=>{const profile=buildProfile(mode);return {base:'./',worker:{format:'es'},build:{target:'chrome140',outDir:profile.outDir,rollupOptions:{input:resolve(profile.entry)}}};});

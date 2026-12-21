import { build } from 'esbuild'
import { rm,cp,readFile,writeFile } from 'node:fs/promises'
import { basename } from 'node:path'
await rm('dist', { recursive: true, force: true })
await cp('public','dist',{recursive:true})
const built=await build({
  entryPoints:['app/main.tsx'],outdir:'dist',entryNames:'[name]-[hash]',bundle:true,
  minify:true,jsx:'automatic',target:['es2022'],charset:'utf8',format:'esm',metafile:true,
  external:['/night.webp'],define:{'process.env.NODE_ENV':'"production"'}
})
const output=Object.keys(built.metafile.outputs)
const file=ext=>basename(output.find(k=>k.endsWith(ext)))
const html=(await readFile('app/index.html','utf8')).replace('__MAIN__',file('.js')).replace('__CSS__',file('.css'))
await writeFile('dist/index.html',html)
// Let maintainers match a Workers Builds release to its public Git commit.
const commit=process.env.WORKERS_CI_COMMIT_SHA
if(commit && /^[a-f0-9]{40}$/i.test(commit)){
  await writeFile('dist/version.json',JSON.stringify({commit})+'\n')
}
console.log(output.join(', '))
